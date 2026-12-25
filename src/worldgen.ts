import { Noise, clamp, hash3, lerp, rng, smoothstep } from './noise';
import * as B from './blocks';
import { Places } from './structures/places';
import { makeLayout, type Anchor } from './structures/layout';
import { BIOME_COUNT, CLIMATE, GRASS_TINT, GROUND, cover, topBlock } from './structures/biomes';
import { BONES, CH, CHUNK_VOLUME, CRIMSON, CS, INK_SEA, MEADOW, ORCHARD, SCAR, SCORCH, SEA, SHORE, STORM, TUNDRA, WASTE, cellIndex } from './structures/grid';
import { Brush } from './structures/brush';
import { plantFlora } from './structures/flora';

export { BIOMES, CH, CHUNK_VOLUME, CS, SEA, cellIndex } from './structures/grid';

export interface Column {
  h: number; biome: number; temp: number; moist: number;
  /** The biome this would be if it were dry land. */
  land: number;
  /** 0..1, how much a place has flattened the ground here. Wild features stay away from it. */
  pad: number;
  /** Distance to the centre of the closest road, or 99. */
  road: number;
}

/** Caves are sampled on this lattice and interpolated, which is much cheaper than noise per block. */
const STEP = 4, LX = CS / STEP + 1, LY = CH / STEP + 1;
const G = CS + 2;

/**
 * Deterministic terrain. Every function depends only on world coordinates and the
 * seed, so chunks can be generated in any order, on any thread, and still line up.
 */
export class WorldGen {
  private a: Noise; private b: Noise; private c: Noise; private d: Noise;
  readonly anchors: Anchor[];
  private weights = new Float32Array(BIOME_COUNT);
  /** How close the last blended spot was to an anchor, 0..1. */
  private court = 0;
  private places: Places | null = null;

  constructor(readonly seed: number) {
    this.a = new Noise(seed ^ 0x1f3a);
    this.b = new Noise(seed ^ 0x77c1);
    this.c = new Noise(seed ^ 0x2be5);
    this.d = new Noise(seed ^ 0x590d);
    this.anchors = makeLayout(seed);
  }

  /** Sanctuary, arenas, dungeons, landmarks and everything placed in them. */
  get structures(): Places { return (this.places ??= new Places(this, this.d)); }

  climate(x: number, z: number): [temp: number, moist: number] {
    return [
      this.c.fbm2(x / 520 + 31.7, z / 520 - 12.2, 2) * 1.5,
      this.d.fbm2(x / 460 - 71.3, z / 460 + 44.9, 2) * 1.5,
    ];
  }

  /** Fills `weights` with how much each biome shapes this spot, and returns the climate. */
  private blend(x: number, z: number): [number, number] {
    const w = this.weights, climate = this.climate(x, z), [temp, moist] = climate;
    let sum = 0;
    w.fill(0);
    this.court = 0;
    for (const [b, t, m, pull] of CLIMATE) {
      const v = Math.exp(-26 * ((temp - t) ** 2 + (moist - m) ** 2)) * pull;
      w[b] = v; sum += v;
    }
    for (const c of CLIMATE) { const v = w[c[0]] / sum; w[c[0]] = v < 0.04 ? 0 : v; }
    // Each Sovereign's court bends the land around it.
    for (const s of this.anchors) {
      const dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz;
      if (d2 > 250 * 250) continue;
      const near = 1 - smoothstep(s.sovereign ? 120 : 90, s.sovereign ? 205 : 165, Math.sqrt(d2) + this.b.n2(x / 60, z / 60) * 26);
      if (near <= 0) continue;
      this.court = near;
      for (let i = 0; i < w.length; i++) w[i] *= 1 - near;
      w[s.biome] += near;
    }
    return climate;
  }

  /** Terrain before any place or road has touched it. */
  raw(x: number, z: number): Column {
    const [temp, moist] = this.blend(x, z), w = this.weights;
    const core = 0.5 * (1 - smoothstep(560, 900, Math.hypot(x, z)));
    const continent = this.a.fbm2(x / 520 + 3.1, z / 520 + 8.4, 3) * 1.5 + 0.22 + core;
    const hills = this.b.fbm2(x / 125, z / 125, 4);
    const ridge = Math.pow(1 - Math.abs(this.a.fbm2(x / 170 - 40, z / 170 + 13, 4)), 3);
    const cliff = this.d.fbm2(x / 150 + 9.9, z / 150 - 5.5, 3);
    const detail = this.c.n2(x / 23, z / 23);

    let land = 0, total = 0, biome = MEADOW, best = -1;
    for (let i = 0; i < w.length; i++) {
      if (w[i] <= 0) continue;
      land += w[i] * this.shape(i, x, z, hills, ridge, cliff, detail);
      total += w[i];
      if (w[i] > best) { best = w[i]; biome = i; }
    }
    land /= total;

    let h = lerp(SEA - 15 + hills * 7, SEA + land, smoothstep(-0.1, 0.16, continent));
    // Gorges cut deep, narrow slots; rivers are wide and reach the sea level.
    const gorge = Math.abs(this.a.n2(x / 210 + 70, z / 210 - 33) + detail * 0.03);
    const wild = 1 - w[MEADOW] * 0.4 - w[ORCHARD] * 0.8 - w[BONES] * 0.7 - w[SCAR];
    if (gorge < 0.075 && h > SEA + 6) h = Math.max(SEA + 1, h - (1 - smoothstep(0.03, 0.06, gorge)) * 24 * wild);
    const river = Math.abs(this.b.fbm2(x / 420 + 55, z / 420 - 21, 3)) + Math.max(0, h - SEA - 26) * 0.004 + this.court * 0.09;
    if (h > SEA - 4) h = lerp(SEA - 5, h, smoothstep(0.01, 0.055, river));

    return settle({ h: clamp(h, 8, 116), biome, land: biome, temp, moist, pad: 0, road: 99 });
  }

  /** Height above the sea for one biome, given shared noise samples. */
  private shape(biome: number, x: number, z: number, hills: number, ridge: number, cliff: number, detail: number): number {
    switch (biome) {
      case MEADOW: return 8 + hills * 11 + smoothstep(0.14, 0.2, cliff) * 12 + smoothstep(0.38, 0.43, cliff) * 13;
      case CRIMSON: return 10 + hills * 17 + smoothstep(0.02, 0.07, cliff) * 9 + smoothstep(0.3, 0.35, cliff) * 14;
      case ORCHARD: return terrace(8 + (hills + 0.5) * 22, 4, 0.72);
      case BONES: {
        const wave = Math.abs(Math.sin(x * 0.042 + z * 0.019 + this.c.n2(x / 90, z / 90) * 2.6));
        return 5 + hills * 9 + Math.pow(1 - wave, 1.6) * 10 + smoothstep(0.28, 0.33, cliff) * 22;
      }
      case TUNDRA: return 9 + hills * 8 + ridge * 52 * smoothstep(-0.25, 0.3, cliff) + detail * 2;
      case STORM: return terrace(10 + Math.max(0, cliff + 0.34) * 56 + hills * 12, 11, 0.8) + detail * 0.8;
      case SCORCH: return 9 + hills * 12 + ridge * 30 * smoothstep(-0.1, 0.35, cliff) + Math.abs(detail) * 6;
      case WASTE: return 8 + terrace((hills + 0.55) * 34, 9, 0.85) + detail * 1.5;
      case SCAR: return 6 + detail * 1.2 + hills * 5;
      default: return 6;
    }
  }

  column(x: number, z: number): Column {
    const c = this.raw(x, z);
    this.structures.shape(x, z, c);
    c.h = Math.floor(clamp(c.h, 6, 119));
    return settle(c);
  }

  private carved(n1: number, n2: number, n3: number, y: number, h: number, mouth: number): boolean {
    const depth = h - y;
    // Tunnels close up near the surface, except in a few areas that get real cave mouths.
    const width = 0.085 * Math.max(smoothstep(3, 14, depth), depth < 14 ? mouth : 0);
    return (Math.abs(n1) < width && Math.abs(n2) < width) || (depth > 10 && n3 > 0.5);
  }

  /** Lowest solid cover a cave may leave, so lakes and floors never hang over empty space. */
  private roof(c: Column) { return c.pad > 0.05 || c.road < 8 ? 14 : c.h <= SEA + 2 ? 7 : 0; }

  private caveNoise(out: Float32Array, x: number, y: number, z: number, i: number) {
    out[i] = this.a.n3(x / 46, y / 30, z / 46);
    out[i + 1] = this.b.n3(x / 46 + 91, y / 30, z / 46 - 37);
    out[i + 2] = this.c.n3(x / 34, y / 20, z / 34);
  }

  /** Tint for grass, as sRGB bytes. */
  grassTint(x: number, z: number, out: number[]): void {
    this.blend(x, z);
    const w = this.weights;
    let r = 0, g = 0, b = 0, sum = 0;
    for (let i = 0; i < w.length; i++) if (w[i] > 0) { const t = GRASS_TINT[i]; r += t[0] * w[i]; g += t[1] * w[i]; b += t[2] * w[i]; sum += w[i]; }
    // Slow drifts towards blood and bruise keep large fields from looking flat.
    const shift = this.c.n2(x / 44 + 5, z / 44), tone = (1 + this.d.n2(x / 17, z / 17) * 0.13) / sum;
    out[0] = clamp((r + Math.max(0, shift) * 34) * tone, 0, 255);
    out[1] = clamp((g - Math.abs(shift) * 14) * tone, 0, 255);
    out[2] = clamp((b + Math.max(0, -shift) * 30) * tone, 0, 255);
  }

  generate(cx: number, cz: number): Uint8Array {
    const out = new Uint8Array(CHUNK_VOLUME), ox = cx * CS, oz = cz * CS;
    const cols: Column[] = [];
    for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) cols.push(this.column(ox + x, oz + z));
    this.fillTerrain(out, ox, oz, cols);
    this.placeOres(out, cx, cz);
    const brush = new Brush(out, ox, oz);
    plantFlora(brush, this);
    this.structures.build(brush);
    this.placeCover(out, ox, oz, cols);
    return out;
  }

  private fillTerrain(out: Uint8Array, ox: number, oz: number, cols: Column[]) {
    const lat = new Float32Array(LX * LX * LY * 3);
    let top = 0;
    for (const c of cols) if (c.h > top) top = c.h;
    const levels = Math.min(LY, Math.ceil(top / STEP) + 2);
    for (let j = 0; j < levels; j++) for (let k = 0; k < LX; k++) for (let i = 0; i < LX; i++) this.caveNoise(lat, ox + i * STEP, j * STEP, oz + k * STEP, ((j * LX + k) * LX + i) * 3);
    const row = LX * 3, layer = LX * LX * 3;
    /** Trilinear sample of channel `ch`. */
    const at = (ch: number, x: number, y: number, z: number) => {
      const i = x >> 2, j = y >> 2, k = z >> 2, u = (x & 3) / STEP, v = (y & 3) / STEP, w = (z & 3) / STEP;
      const p = ((j * LX + k) * LX + i) * 3 + ch, q = p + layer;
      const a = lat[p] + (lat[p + 3] - lat[p]) * u, b = lat[p + row] + (lat[p + row + 3] - lat[p + row]) * u;
      const c = lat[q] + (lat[q + 3] - lat[q]) * u, d = lat[q + row] + (lat[q + row + 3] - lat[q + row]) * u;
      const lo = a + (b - a) * w, hi = c + (d - c) * w;
      return lo + (hi - lo) * v;
    };

    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const i = (z + 1) * G + x + 1, col = cols[i], { h, biome } = col, wx = ox + x, wz = oz + z;
      const low = Math.min(cols[i - 1].h, cols[i + 1].h, cols[i - G].h, cols[i + G].h);
      const steep = h - low, ground = GROUND[biome];
      const patch = this.d.n2(wx / 26 + 40, wz / 26) + this.c.n2(wx / 9, wz / 9) * 0.25;
      let surface = steep > 2 ? ground.rock : topBlock(biome, wx, wz, h, patch, this.seed), fill = ground.fill;
      if (biome === SCORCH && steep <= 3) {
        // Molten cracks follow the zero line of a noise, so they read as one net of rivers.
        const crack = Math.abs(this.a.n2(wx / 31, wz / 31) + this.b.n2(wx / 11, wz / 11) * 0.22);
        if (crack < 0.03) surface = B.EMBER_ROCK; else if (crack < 0.075) surface = B.OBSIDIAN;
      }
      if (col.road < 2.7) { surface = this.paving(wx, wz, col); fill = B.BLACKSTONE; }
      const soil = steep > 2 ? 0 : 2 + Math.floor(hash3(wx, 0, wz, this.seed) * 2);
      const mouth = h > 0 && col.pad === 0 ? smoothstep(0.25, 0.45, this.d.n2(wx / 70 + 13, wz / 70 - 29)) : 0;
      const roof = this.roof(col), band = this.c.n2(wx / 60, wz / 60) * 9;

      for (let y = 0; y <= h; y++) {
        let id: number;
        if (y === 0 || (y < 4 && hash3(wx, y, wz, 5) < 0.55 - y * 0.12)) id = B.BEDROCK;
        else if (y >= 4 && h - y >= roof && this.carved(at(0, x, y, z), at(1, x, y, z), at(2, x, y, z), y, h, mouth)) continue;
        else if (y === h) id = surface;
        else if (y > h - soil) id = fill;
        else if (y > 34) id = ((y + band + 200) % 13) < 3.4 ? ground.vein : ground.rock;
        else id = y < 20 ? B.BLACKSTONE : B.STONE;
        out[cellIndex(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) out[cellIndex(x, y, z)] = B.WATER;
      if (h < SEA && col.temp < -0.35 && biome !== SCORCH) out[cellIndex(x, SEA, z)] = B.ICE;
    }
  }

  /** Worn paving of the pilgrim roads, fraying at the edges. */
  private paving(x: number, z: number, c: Column): number {
    const r = hash3(x, 21, z, this.seed);
    if (c.road > 1.9 && r < 0.45) return GROUND[c.biome].fill;
    return r < 0.2 ? B.CRACKED_BRICKS : r < 0.3 ? B.GRAVEL : r < 0.42 ? B.BLACKSTONE : r < 0.5 ? B.MOSS_BRICK : B.BLACKSTONE_BRICKS;
  }

  private placeCover(out: Uint8Array, ox: number, oz: number, cols: Column[]) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const c = cols[(z + 1) * G + x + 1], k = cellIndex(x, c.h, z);
      if (c.h < SEA || c.road < 3 || out[k + 256] !== B.AIR) continue;
      const wx = ox + x, wz = oz + z, id = cover(c.biome, out[k], wx, wz, this.b.n2(wx / 21 + 300, wz / 21) + this.a.n2(wx / 7, wz / 7) * 0.18, this.seed);
      if (id) out[k + 256] = id;
    }
  }

  private placeOres(out: Uint8Array, cx: number, cz: number) {
    const r = rng(Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ this.seed);
    const vein = (ore: number, tries: number, size: number, minY: number, maxY: number) => {
      for (let t = 0; t < tries; t++) {
        let x = Math.floor(r() * CS), y = minY + Math.floor(r() * (maxY - minY)), z = Math.floor(r() * CS);
        for (let i = 0; i < size; i++) {
          if (x >= 0 && x < CS && z >= 0 && z < CS && y > 0 && y < CH && ROCK[out[cellIndex(x, y, z)]]) out[cellIndex(x, y, z)] = ore;
          const d = Math.floor(r() * 6);
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
        }
      }
    };
    vein(B.IRON_ORE, 7, 8, 8, 84);
    vein(B.HOLLOW_ORE, 4, 6, 6, 58);
    vein(B.BONE, 3, 9, 24, 64);
    vein(B.BLOOD_CRYSTAL, 1, 5, 8, 36);
    vein(B.STORM_CRYSTAL, 1, 4, 8, 34);
    vein(B.SUNSHARD_ORE, 1, 4, 4, 17);
  }
}

/** Low ground becomes sea or shore. Called again whenever something has moved the ground. */
export function settle(c: Column): Column {
  c.biome = c.h < SEA - 1 ? INK_SEA : c.h < SEA + 2 && c.land !== TUNDRA && c.land !== SCORCH && c.land !== WASTE ? SHORE : c.land;
  return c;
}

const ROCK = new Uint8Array(256);
for (const id of [B.STONE, B.BLACKSTONE, B.STORM_SLATE, B.VOID_STONE, B.SANDSTONE, B.OBSIDIAN]) ROCK[id] = 1;

/** Turns a slope into flat treads with steep risers. `edge` is where in each step the riser starts. */
function terrace(v: number, step: number, edge: number): number {
  const k = Math.floor(v / step);
  return (k + smoothstep(edge, 1, v / step - k)) * step;
}
