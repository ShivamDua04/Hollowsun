import * as B from './blocks';
import { CH, CHUNK_VOLUME, CS, WorldGen } from './worldgen';
import { hash3 } from './noise';

/**
 * Turns a chunk plus its eight neighbours into geometry.
 *
 * Light travels at most 15 blocks, so a 3x3 chunk neighbourhood holds everything that
 * can influence the centre chunk. That lets each job recompute light from scratch,
 * with no shared state between workers and no seams between chunks.
 */

const W = CS * 3;
const LAYER = W * W;
const H = CH + 2; // one padding layer below and above
const vol = new Uint8Array(LAYER * H);
const sky = new Uint8Array(LAYER * H);
const glow = new Uint8Array(LAYER * H);
/** Block id that each lit cell got its light from, which gives the light its colour. */
const source = new Uint8Array(LAYER * H);
const queue = new Int32Array(LAYER * H * 2);
const lowestLit = new Int16Array(LAYER);

const at = (x: number, y: number, z: number) => ((y + 1) * W + z) * W + x;

/** Position units per block. Chunk meshes are scaled by 1 / UNITS. */
export const UNITS = 16;
export const MAX_QUADS = 60000;

export interface MeshData {
  position: Int16Array; normal: Int8Array; tex: Uint8Array; light: Uint8Array; tint: Uint8Array; quads: number;
  /** Quads before the plants. Plants come last and in scattered order, so drawing fewer of them thins a field evenly. */
  fixed: number;
}

class Buf {
  position = new Int16Array(4096 * 16);
  normal = new Int8Array(4096 * 16);
  tex = new Uint8Array(4096 * 16);
  light = new Uint8Array(4096 * 16);
  tint = new Uint8Array(4096 * 16);
  quads = 0;
  fixed = 0;

  reserve() {
    if ((this.quads + 1) * 16 <= this.position.length) return;
    const grow = <T extends Int16Array | Int8Array | Uint8Array>(a: T): T => {
      const n = new (a.constructor as new (l: number) => T)(a.length * 2);
      n.set(a);
      return n;
    };
    this.position = grow(this.position);
    this.normal = grow(this.normal);
    this.tex = grow(this.tex);
    this.light = grow(this.light);
    this.tint = grow(this.tint);
  }

  take(): MeshData | null {
    if (!this.quads) return null;
    const n = this.quads * 16;
    return {
      position: this.position.slice(0, n), normal: this.normal.slice(0, n), tex: this.tex.slice(0, n),
      light: this.light.slice(0, n), tint: this.tint.slice(0, n), quads: this.quads, fixed: this === cutout ? this.fixed : this.quads,
    };
  }
}

const solid = new Buf(), cutout = new Buf(), water = new Buf();
/** Faces no sky light reaches, and leaf faces inside a canopy. Kept apart because they are only drawn nearby. */
const deep = new Buf(), inner = new Buf();

interface Face { o: number[]; u: number[]; v: number[]; dn: number; du: number; dv: number }
const off = (d: number[]) => (d[1] * W + d[2]) * W + d[0];
/** Order: +X, -X, +Y, -Y, +Z, -Z. Corners run o, o+u, o+u+v, o+v (counter-clockwise). */
const FACES: Face[] = ([
  [[1, 0, 0], [1, 0, 1], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 1, 1], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [0, 0, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0]],
] as number[][][]).map(([n, o, u, v]) => ({ o, u, v, dn: off(n), du: off(u), dv: off(v) }));
const CU = [0, 1, 1, 0], CV = [0, 0, 1, 1];

/** Unit normals per face, as signed bytes. */
const NORMALS = [127, 0, 0, -127, 0, 0, 0, 127, 0, 0, -127, 0, 0, 0, 127, 0, 0, -127];
const FLAG_PLANT = 8, FLAG_LEAF = 16;

function gather(chunks: Uint8Array): number {
  vol.fill(B.AIR);
  vol.fill(B.BEDROCK, 0, LAYER);
  for (let c = 0; c < 9; c++) {
    const bx = (c % 3) * CS, bz = Math.floor(c / 3) * CS;
    const base = c * CHUNK_VOLUME;
    for (let y = 0; y < CH; y++) {
      for (let z = 0; z < CS; z++) {
        const s = base + ((y << 8) | (z << 4));
        const d = at(bx, y, bz + z);
        for (let x = 0; x < CS; x++) vol[d + x] = chunks[s + x];
      }
    }
  }
  let i = LAYER * (CH + 1) - 1;
  while (i >= 0 && vol[i] === B.AIR) i--;
  return Math.max(0, Math.floor(i / LAYER) - 1); // highest non-air y
}

function flood(level: Uint8Array, tail: number, from: Uint8Array | null) {
  let head = 0;
  const cap = queue.length;
  while (head !== tail) {
    const i = queue[head++];
    if (head === cap) head = 0;
    const l = level[i];
    if (l <= 1) continue;
    const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / LAYER);
    for (let d = 0; d < 6; d++) {
      let n: number;
      if (d === 0) { if (x === W - 1) continue; n = i + 1; }
      else if (d === 1) { if (x === 0) continue; n = i - 1; }
      else if (d === 2) { if (z === W - 1) continue; n = i + W; }
      else if (d === 3) { if (z === 0) continue; n = i - W; }
      else if (d === 4) { if (y >= H - 1) continue; n = i + LAYER; }
      else { if (y <= 1) continue; n = i - LAYER; }
      const id = vol[n];
      if (B.OPAQUE[id]) continue;
      const nl = l - 1 - B.ABSORB[id];
      if (nl > level[n]) {
        level[n] = nl;
        if (from) from[n] = from[i];
        queue[tail++] = n;
        if (tail === cap) tail = 0;
      }
    }
  }
}

function computeLight(top: number) {
  sky.fill(0);
  sky.fill(15, LAYER * (top + 2));
  glow.fill(0);

  // Straight-down sunlight
  for (let z = 0; z < W; z++) {
    for (let x = 0; x < W; x++) {
      let l = 15, y = top, lit = top + 1;
      for (; y >= 0; y--) {
        const i = at(x, y, z), id = vol[i];
        if (B.OPAQUE[id]) break;
        l -= B.ABSORB[id];
        if (l <= 0) break;
        sky[i] = l;
        if (l === 15) lit = y;
      }
      lowestLit[z * W + x] = lit;
    }
  }
  // Only cells next to something darker need to spread sideways.
  let tail = 0;
  for (let z = 0; z < W; z++) {
    for (let x = 0; x < W; x++) {
      const k = z * W + x, lit = lowestLit[k];
      let hi = lit;
      if (x > 0) hi = Math.max(hi, lowestLit[k - 1]);
      if (x < W - 1) hi = Math.max(hi, lowestLit[k + 1]);
      if (z > 0) hi = Math.max(hi, lowestLit[k - W]);
      if (z < W - 1) hi = Math.max(hi, lowestLit[k + W]);
      for (let y = Math.min(hi, top + 1); y >= 0; y--) {
        const i = at(x, y, z);
        if (sky[i] === 0) break;
        queue[tail++] = i;
      }
    }
  }
  flood(sky, tail, null);

  tail = 0;
  for (let i = LAYER, end = LAYER * (top + 2); i < end; i++) {
    const e = B.EMIT[vol[i]];
    if (e) { glow[i] = e; source[i] = vol[i]; queue[tail++] = i; }
  }
  if (tail) flood(glow, tail, source);
}

// Per-corner scratch values for the current quad
const qs = [0, 0, 0, 0], qg = [0, 0, 0, 0], qa = [0, 0, 0, 0];
/** Share of red and blue in the block light, 0..255. The shader derives green as the rest. */
const qr = [0, 0, 0, 0], qb = [0, 0, 0, 0];
let sumR = 0, sumB = 0, sumW = 0;
function addHue(i: number) {
  const w = glow[i], id = source[i];
  sumR += w * B.GLOW_R[id]; sumB += w * B.GLOW_B[id]; sumW += w;
}

/** Smooth light and ambient occlusion for the four corners of a face. */
function shadeFace(i: number, f: Face) {
  const p = i + f.dn;
  const s0 = sky[p], g0 = glow[p];
  for (let c = 0; c < 4; c++) {
    const a = p + (CU[c] ? f.du : -f.du), b = p + (CV[c] ? f.dv : -f.dv);
    const d = a + b - p;
    const ia = vol[a], ib = vol[b], id = vol[d];
    const oa = B.OCCLUDES[ia], ob = B.OCCLUDES[ib];
    qa[c] = oa && ob ? 0 : 3 - oa - ob - B.OCCLUDES[id];
    let s = s0, g = g0, n = 1;
    sumR = sumB = sumW = 0;
    if (g0) addHue(p);
    const ta = !B.OPAQUE[ia], tb = !B.OPAQUE[ib];
    if (ta) { s += sky[a]; g += glow[a]; n++; if (glow[a]) addHue(a); }
    if (tb) { s += sky[b]; g += glow[b]; n++; if (glow[b]) addHue(b); }
    if ((ta || tb) && !B.OPAQUE[id]) { s += sky[d]; g += glow[d]; n++; if (glow[d]) addHue(d); }
    qs[c] = (s / n) * 17;
    qg[c] = (g / n) * 17;
    qr[c] = sumW ? sumR / sumW : 0; qb[c] = sumW ? sumB / sumW : 0;
  }
}

/**
 * `extra` (light.w) is water depth on water, and the blue share of block light on everything else.
 * `red` (tint.w) is the red share of block light.
 */
function vertex(buf: Buf, v: number, x: number, y: number, z: number, tu: number, tv: number, layer: number, flags: number,
  s: number, g: number, ao: number, extra: number, tint: ArrayLike<number>, ti: number, red = 0) {
  const k = (buf.quads * 4 + v) * 4;
  buf.position[k] = x; buf.position[k + 1] = y; buf.position[k + 2] = z;
  const n = (flags & 7) * 3;
  buf.normal[k] = NORMALS[n]; buf.normal[k + 1] = NORMALS[n + 1]; buf.normal[k + 2] = NORMALS[n + 2];
  buf.tex[k] = tu; buf.tex[k + 1] = tv; buf.tex[k + 2] = layer; buf.tex[k + 3] = flags;
  buf.light[k] = s; buf.light[k + 1] = g; buf.light[k + 2] = ao; buf.light[k + 3] = extra;
  buf.tint[k] = tint[ti]; buf.tint[k + 1] = tint[ti + 1]; buf.tint[k + 2] = tint[ti + 2]; buf.tint[k + 3] = red;
}

const WHITE = [255, 255, 255];
const LEAF_TINT = { oak: [0.78, 0.81, 0.74], birch: [1.0, 0.95, 0.84], spruce: [0.62, 0.74, 0.92] };
const tintGrid = new Float32Array((CS + 1) * (CS + 1) * 3);
const tintOut = [0, 0, 0];

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function buildMesh(chunks: Uint8Array, cx: number, cz: number, gen: WorldGen) {
  const top = gather(chunks);
  computeLight(top);
  solid.quads = cutout.quads = water.quads = deep.quads = inner.quads = 0;
  const plants: number[] = [];

  const ox = cx * CS, oz = cz * CS;
  for (let z = 0; z <= CS; z++) {
    for (let x = 0; x <= CS; x++) {
      gen.grassTint(ox + x, oz + z, tintOut);
      tintGrid.set(tintOut, (z * (CS + 1) + x) * 3);
    }
  }

  for (let y = 0; y <= top; y++) {
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
        const i = at(x + CS, y, z + CS);
        const id = vol[i];
        if (id === B.AIR) continue;
        const block = B.BLOCKS[id];
        switch (block.shape) {
          case 'plant': plants.push(x, y, z); break;
          case 'torch': torch(block, x, y, z); break;
          case 'thin': thin(block, i, x, y, z); break;
          case 'liquid': liquid(i, x, y, z); break;
          default: cube(block, i, x, y, z);
        }
      }
    }
  }

  cutout.fixed = cutout.quads;
  const n = plants.length / 3;
  let step = Math.max(1, Math.round(n * 0.618));
  while (gcd(step, n) > 1) step++;
  for (let j = 0, k = 0; j < n; j++, k = (k + step) % n) {
    const x = plants[k * 3], y = plants[k * 3 + 1], z = plants[k * 3 + 2], i = at(x + CS, y, z + CS);
    plant(B.BLOCKS[vol[i]], i, x, y, z, ox + x, oz + z);
  }

  // Light for the centre chunk goes back to the main thread to shade the player and items.
  const light = new Uint8Array(CHUNK_VOLUME);
  for (let y = 0; y < CH; y++) {
    for (let z = 0; z < CS; z++) {
      const s = at(CS, y, z + CS), d = (y << 8) | (z << 4);
      for (let x = 0; x < CS; x++) light[d + x] = (sky[s + x] << 4) | glow[s + x];
    }
  }
  return { solid: solid.take(), cutout: cutout.take(), water: water.take(), deep: deep.take(), inner: inner.take(), light, top };
}

const leafTint = [0, 0, 0];

function cube(block: B.Block, i: number, x: number, y: number, z: number) {
  const id = block.id;
  const isCube = block.shape === 'cube', isLeaf = block.shape === 'leaves';
  for (let fi = 0; fi < 6; fi++) {
    const f = FACES[fi];
    const nid = vol[i + f.dn];
    if (B.OPAQUE[nid]) continue;
    // Shared leaf faces are drawn once (they are double-sided). Glass hides its inner faces.
    if (nid === id && (block.shape === 'glass' || (isLeaf && (fi & 1)))) continue;
    shadeFace(i, f);
    const buf = isCube ? (qs[0] + qs[1] + qs[2] + qs[3] > 0 ? solid : deep) : isLeaf && nid === id ? inner : cutout;
    if (buf.quads >= MAX_QUADS) continue;
    if (block.light) { qg.fill(255); qr.fill(B.GLOW_R[id]); qb.fill(B.GLOW_B[id]); }
    buf.reserve();
    const layer = block.faces[fi];
    const flags = fi | (isLeaf ? FLAG_LEAF : 0);
    // Split the quad along the diagonal that interpolates occlusion best.
    const b0 = qa[0] * 85 + qs[0] + qg[0], b1 = qa[1] * 85 + qs[1] + qg[1];
    const b2 = qa[2] * 85 + qs[2] + qg[2], b3 = qa[3] * 85 + qs[3] + qg[3];
    const start = b0 + b2 >= b1 + b3 ? 0 : 1;
    for (let v = 0; v < 4; v++) {
      const c = (v + start) & 3, cu = CU[c], cv = CV[c];
      const px = x + f.o[0] + f.u[0] * cu + f.v[0] * cv;
      const py = y + f.o[1] + f.u[1] * cu + f.v[1] * cv;
      const pz = z + f.o[2] + f.u[2] * cu + f.v[2] * cv;
      let tint: ArrayLike<number> = WHITE, ti = 0;
      if (block.tint !== 'none') {
        ti = (pz * (CS + 1) + px) * 3;
        tint = tintGrid;
        if (block.tint !== 'grass') {
          const m = LEAF_TINT[block.tint];
          for (let k = 0; k < 3; k++) leafTint[k] = Math.min(255, tintGrid[ti + k] * m[k]);
          tint = leafTint; ti = 0;
        }
      }
      vertex(buf, v, px * UNITS, py * UNITS, pz * UNITS, cu * 16, (1 - cv) * 16, layer, flags, qs[c], qg[c], qa[c] * 85, qb[c], tint, ti, qr[c]);
    }
    buf.quads++;
  }
}

function plant(block: B.Block, i: number, x: number, y: number, z: number, wx: number, wz: number) {
  if (cutout.quads + 2 >= MAX_QUADS) return;
  const s = sky[i] * 17, g = glow[i] * 17;
  const jx = Math.round((hash3(wx, 7, wz) - 0.5) * 6), jz = Math.round((hash3(wx, 8, wz) - 0.5) * 6);
  const height = block.id === B.TALL_GRASS ? 11 + Math.floor(hash3(wx, 9, wz) * 6) : 16;
  const tinted = block.tint === 'grass';
  const ti = tinted ? (z * (CS + 1) + x) * 3 : 0;
  const tint = tinted ? tintGrid : WHITE;
  for (let q = 0; q < 2; q++) {
    cutout.reserve();
    for (let v = 0; v < 4; v++) {
      const cu = CU[v], cv = CV[v];
      const px = x * UNITS + (cu ? 15 : 1) + jx;
      const pz = z * UNITS + ((q ? 1 - cu : cu) ? 15 : 1) + jz;
      vertex(cutout, v, px, y * UNITS + cv * height, pz, cu * 16, (1 - cv) * 16, block.faces[0], 2 | FLAG_PLANT, s, g, cv ? 255 : 150, B.GLOW_B[source[i]], tint, ti, B.GLOW_R[source[i]]);
    }
    cutout.quads++;
  }
}

function torch(block: B.Block, x: number, y: number, z: number) {
  if (cutout.quads + 5 >= MAX_QUADS) return;
  for (let fi = 0; fi < 6; fi++) {
    if (fi === 3) continue;
    const f = FACES[fi];
    cutout.reserve();
    for (let v = 0; v < 4; v++) {
      const cu = CU[v], cv = CV[v];
      const c = (a: number) => f.o[a] + f.u[a] * cu + f.v[a] * cv;
      const topFace = fi === 2;
      vertex(cutout, v,
        x * UNITS + 7 + c(0) * 2, y * UNITS + c(1) * 10, z * UNITS + 7 + c(2) * 2,
        7 + cu * 2, topFace ? 6 + (1 - cv) * 2 : 16 - cv * 10, block.faces[0], fi, 255, 255, 255, B.GLOW_B[block.id], WHITE, 0, B.GLOW_R[block.id]);
    }
    cutout.quads++;
  }
}

/** Small boxes inside one cell. They use the solid material, whose tiles have no holes. */
function thin(block: B.Block, i: number, x: number, y: number, z: number) {
  const s = sky[i] * 17, g = glow[i] * 17, red = B.GLOW_R[source[i]], blue = B.GLOW_B[source[i]];
  for (const b of block.boxes) {
    if (solid.quads + 6 >= MAX_QUADS) return;
    const size = [b.to[0] - b.from[0], b.to[1] - b.from[1], b.to[2] - b.from[2]];
    for (let fi = 0; fi < 6; fi++) {
      const f = FACES[fi], wide = fi < 2 ? size[2] : size[0], tall = fi === 2 || fi === 3 ? size[2] : size[1];
      solid.reserve();
      for (let v = 0; v < 4; v++) {
        const cu = CU[v], cv = CV[v];
        const c = (a: number) => b.from[a] + (f.o[a] + f.u[a] * cu + f.v[a] * cv) * size[a];
        vertex(solid, v, x * UNITS + c(0), y * UNITS + c(1), z * UNITS + c(2), cu * wide, (1 - cv) * tall, b.layer, fi, s, b.lit ? 255 : g, 255, blue, WHITE, 0, red);
      }
      solid.quads++;
    }
  }
}

/** Surface height of water at a cell corner, averaged so flowing water slopes smoothly. */
function waterCorner(i: number, dx: number, dz: number): number {
  let sum = 0, n = 0;
  for (let k = 0; k < 4; k++) {
    const j = i + (k & 1 ? dx : 0) + (k & 2 ? dz * W : 0);
    const l = B.waterLevel(vol[j]);
    if (!l) continue;
    if (B.waterLevel(vol[j + LAYER])) return 16;
    sum += l === 8 ? 14 : (l * 13) / 8;
    n++;
  }
  return n ? sum / n : 14;
}

/** Average depth of the water around a corner, so the colour fades towards the shore. */
function waterDepth(i: number, dx: number, dz: number): number {
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    let j = i + (k & 1 ? dx : 0) + (k & 2 ? dz * W : 0);
    for (let d = 0; d < 10 && j >= LAYER && B.waterLevel(vol[j]); d++, j -= LAYER) sum++;
  }
  return Math.min(255, (sum / 40) * 255);
}

function liquid(i: number, x: number, y: number, z: number) {
  const s = sky[i] * 17, g = glow[i] * 17;
  const hs = [waterCorner(i, -1, -1), waterCorner(i, 1, -1), waterCorner(i, -1, 1), waterCorner(i, 1, 1)];
  for (let fi = 0; fi < 6; fi++) {
    const f = FACES[fi];
    const nid = vol[i + f.dn];
    if (B.waterLevel(nid) || (B.OPAQUE[nid] && !(fi === 2 && hs[0] + hs[1] + hs[2] + hs[3] < 64))) continue;
    if (water.quads >= MAX_QUADS) return;
    water.reserve();
    for (let v = 0; v < 4; v++) {
      const cu = CU[v], cv = CV[v];
      const px = f.o[0] + f.u[0] * cu + f.v[0] * cv;
      const py = f.o[1] + f.u[1] * cu + f.v[1] * cv;
      const pz = f.o[2] + f.u[2] * cu + f.v[2] * cv;
      const h = py ? hs[px + pz * 2] : 0;
      const depth = fi === 2 ? waterDepth(i, px ? 1 : -1, pz ? 1 : -1) : 110;
      // The surface only ripples where it is open water.
      const ripple = py && h < 16 ? 255 : 0;
      vertex(water, v, (x + px) * UNITS, y * UNITS + h, (z + pz) * UNITS, cu * 16, (1 - cv) * 16, 0, fi, s, g, ripple, depth, WHITE, 0);
    }
    water.quads++;
  }
}
