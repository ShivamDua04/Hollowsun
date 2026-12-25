import * as THREE from 'three';

/**
 * Sculpting kit: low-poly solids that are merged into one skinned mesh per creature,
 * so a body of a hundred shaped parts still costs a single draw call.
 */

export type V3 = readonly [x: number, y: number, z: number];

/** Triangle soup. `along` runs 0..1 from root to tip and drives colour gradients and soft skinning. */
export interface Solid { pos: number[]; along: number[] }

const rand = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function soup(points: number[][], along: number[], faces: number[][]): Solid {
  const out: Solid = { pos: [], along: [] };
  let volume = 0;
  for (const [a, b, c] of faces) {
    const p = points[a], q = points[b], r = points[c];
    volume += p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  for (const [a, b, c] of faces) for (const i of volume < 0 ? [a, c, b] : [a, b, c]) { out.pos.push(...points[i]); out.along.push(along[i]); }
  return out;
}

export interface Ring { y: number; rx: number; rz?: number; x?: number; z?: number; turn?: number }
/** Skin stretched over horizontal rings: torsos, skulls, helmets, robes. */
export function loft(rings: Ring[], sides = 6, o: { open?: boolean; rough?: number; seed?: number } = {}): Solid {
  const pts: number[][] = [], along: number[] = [], faces: number[][] = [], n = rings.length;
  rings.forEach((r, i) => {
    for (let s = 0; s < sides; s++) {
      const a = ((s + 0.5) / sides) * Math.PI * 2 + (r.turn ?? 0), k = 1 + (rand((o.seed ?? 1) * 31 + i * 17 + s * 7) - 0.5) * (o.rough ?? 0);
      pts.push([(r.x ?? 0) + Math.sin(a) * r.rx * k, r.y, (r.z ?? 0) + Math.cos(a) * (r.rz ?? r.rx) * k]);
      along.push(i / (n - 1));
    }
  });
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + ((s + 1) % sides);
    faces.push([a, b, b + sides], [a, b + sides, a + sides]);
  }
  if (!o.open) for (const [ring, flip] of [[0, true], [n - 1, false]] as const) {
    const r = rings[ring], c = pts.length;
    if (r.rx < 0.001) continue;
    pts.push([r.x ?? 0, r.y, r.z ?? 0]); along.push(ring ? 1 : 0);
    for (let s = 0; s < sides; s++) { const a = ring * sides + s, b = ring * sides + ((s + 1) % sides); faces.push(flip ? [c, b, a] : [c, a, b]); }
  }
  return soup(pts, along, faces);
}

/** Tapered prism from the origin along Y. A negative length hangs down, which is how limbs are built. */
export function taper(len: number, r0: number, r1: number, o: { sides?: number; bulge?: number; flat?: number; segs?: number } = {}): Solid {
  const n = o.segs ?? (o.bulge ? 3 : 1), rings: Ring[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = r0 + (r1 - r0) * t + (o.bulge ?? 0) * Math.sin(Math.PI * Math.min(1, t * 1.35));
    rings.push({ y: len * t, rx: r, rz: r * (o.flat ?? 1) });
  }
  return loft(rings, o.sides ?? 5);
}

/** Rough boulder shape. */
export function blob(rx: number, ry: number, rz: number, o: { detail?: number; rough?: number; seed?: number } = {}): Solid {
  const g = new THREE.IcosahedronGeometry(1, o.detail ?? 1), p = g.attributes.position, out: Solid = { pos: [], along: [] };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (rand(Math.round(x * 50) * 3.1 + Math.round(y * 50) * 7.7 + Math.round(z * 50) * 1.3 + (o.seed ?? 1)) - 0.5) * (o.rough ?? 0.15);
    out.pos.push(x * rx * k, y * ry * k, z * rz * k); out.along.push((y + 1) / 2);
  }
  g.dispose();
  return out;
}

/** Tube through points: ribs, horns, tails, chains, roots. */
export function tube(path: V3[], radii: number[] | number, sides = 5, flat = 1): Solid {
  const pts: number[][] = [], along: number[] = [], faces: number[][] = [], n = path.length;
  const dir = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(), last = new THREE.Vector3();
  const total = path.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) : 0), 0);
  let run = 0;
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    side.addScaledVector(dir, -side.dot(dir));
    if (side.lengthSq() < 0.01) side.set(0, 0, 1).addScaledVector(dir, -dir.z);
    side.normalize(); up.crossVectors(dir, side);
    if (i) run += last.distanceTo(new THREE.Vector3(...p));
    last.set(...p);
    const r = typeof radii === 'number' ? radii : radii[Math.min(i, radii.length - 1)];
    for (let s = 0; s < sides; s++) {
      const t = (s / sides) * Math.PI * 2, c = Math.cos(t) * r, d = Math.sin(t) * r * flat;
      pts.push([p[0] + side.x * c + up.x * d, p[1] + side.y * c + up.y * d, p[2] + side.z * c + up.z * d]); along.push(run / total);
    }
  });
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const a = i * sides + s, b = i * sides + ((s + 1) % sides);
    faces.push([a, b, b + sides], [a, b + sides, a + sides]);
  }
  for (const i of [0, n - 1]) for (let s = 1; s < sides - 1; s++) faces.push(i ? [i * sides, i * sides + s, i * sides + s + 1] : [0, s + 1, s]);
  return soup(pts, along, faces);
}

/** Piece of a hollow sphere: jaws, masks, pauldrons. Angles in radians; yaw 0 faces -Z, pitch 0 is level. */
export function shell(r: V3, yaw: [number, number], pitch: [number, number], thick = 0.1, segs: [number, number] = [6, 3]): Solid {
  const pts: number[][] = [], along: number[] = [], faces: number[][] = [], [nu, nv] = segs;
  for (const k of [1, 1 - thick]) for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) {
    const a = yaw[0] + ((yaw[1] - yaw[0]) * u) / nu, b = pitch[0] + ((pitch[1] - pitch[0]) * v) / nv;
    pts.push([Math.sin(a) * Math.cos(b) * r[0] * k, Math.sin(b) * r[1] * k, -Math.cos(a) * Math.cos(b) * r[2] * k]); along.push(v / nv);
  }
  const w = nu + 1, inner = w * (nv + 1), id = (u: number, v: number, k: number) => k * inner + v * w + u;
  const quad = (a: number, b: number, c: number, d: number) => faces.push([a, b, c], [a, c, d]);
  for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { quad(id(u, v, 0), id(u + 1, v, 0), id(u + 1, v + 1, 0), id(u, v + 1, 0)); quad(id(u, v, 1), id(u, v + 1, 1), id(u + 1, v + 1, 1), id(u + 1, v, 1)); }
  for (let u = 0; u < nu; u++) { quad(id(u, 0, 1), id(u + 1, 0, 1), id(u + 1, 0, 0), id(u, 0, 0)); quad(id(u, nv, 0), id(u + 1, nv, 0), id(u + 1, nv, 1), id(u, nv, 1)); }
  for (let v = 0; v < nv; v++) { quad(id(0, v, 0), id(0, v + 1, 0), id(0, v + 1, 1), id(0, v, 1)); quad(id(nu, v, 1), id(nu, v + 1, 1), id(nu, v + 1, 0), id(nu, v, 0)); }
  return soup(pts, along, faces);
}

/** Hanging cloth with a torn hem. Hangs down -Y, spans X, bows by `curve` in Z. */
export function sheet(w0: number, w1: number, len: number, o: { cols?: number; rows?: number; torn?: number; curve?: number; seed?: number } = {}): Solid {
  const cols = o.cols ?? 4, rows = o.rows ?? 3, pts: number[][] = [], along: number[] = [], out: Solid = { pos: [], along: [] };
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const t = r / rows, u = (c / cols) * 2 - 1, w = w0 + (w1 - w0) * t, tear = r === rows ? (rand((o.seed ?? 1) * 13 + c * 5) - 0.35) * (o.torn ?? 0.3) * len : 0;
    pts.push([(u * w) / 2, -len * t + tear, (o.curve ?? 0) * (1 - u * u) + (rand((o.seed ?? 1) + r * 3 + c * 11) - 0.5) * 0.05 * w]); along.push(t);
  }
  const push = (i: number) => { out.pos.push(...pts[i]); out.along.push(along[i]); };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r * (cols + 1) + c, b = a + 1, d = a + cols + 1, e = d + 1;
    for (const i of (r + c) % 2 ? [a, d, b, b, d, e] : [a, d, e, a, e, b]) push(i);
  }
  return out;
}

export function box(w: number, h: number, d: number, top = 1): Solid {
  return loft([{ y: -h / 2, rx: w * Math.SQRT1_2, rz: d * Math.SQRT1_2 }, { y: h / 2, rx: w * Math.SQRT1_2 * top, rz: d * Math.SQRT1_2 * top }], 4);
}

export interface Paint {
  c: number;
  /** Colour at the tip. */
  c2?: number;
  /** Emissive strength at root and tip. */
  glow?: number; glow2?: number;
  at?: V3; rot?: V3; scale?: V3 | number;
}

export interface BoneSpec { name: string; parent: number; at: THREE.Vector3; rest: THREE.Vector3 }
export interface Blueprint { geometry: THREE.BufferGeometry; bones: BoneSpec[] }

/** Collects parts on named bones and bakes them into one geometry. */
export class Sculpt<B extends string = string> {
  private bones: BoneSpec[] = [];
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glow: number[] = [];
  private index: number[] = []; private weight: number[] = [];

  /** `at` is relative to the parent joint. Every joint rests unrotated. */
  bone(name: B, parent: B | null, x: number, y: number, z: number): this {
    const p = parent === null ? -1 : this.find(parent), rest = new THREE.Vector3(x, y, z);
    this.bones.push({ name, parent: p, rest, at: p < 0 ? rest.clone() : rest.clone().add(this.bones[p].at) });
    return this;
  }
  private find(name: string) {
    const i = this.bones.findIndex((b) => b.name === name);
    if (i < 0) throw new Error(`No bone ${name}`);
    return i;
  }

  add(bone: B, solid: Solid, o: Paint): this {
    const i = this.find(bone);
    return this.bake(solid, o, this.bones[i].at, () => [i, 0, 1]);
  }
  /** Adds the part twice, mirrored in X, to two bones (or both sides of one). */
  pair(left: B, right: B, solid: Solid, o: Paint): this {
    this.add(right, solid, o);
    const m: Solid = { pos: solid.pos.map((v, i) => (i % 3 ? v : -v)), along: solid.along };
    const [x, y, z] = o.at ?? [0, 0, 0], [rx, ry, rz] = o.rot ?? [0, 0, 0];
    return this.add(left, m, { ...o, at: [-x, y, z], rot: [rx, -ry, -rz] });
  }
  /** Part that bends smoothly over a chain of bones, following its `along` value. */
  soft(chain: B[], solid: Solid, o: Paint): this {
    const ids = chain.map((b) => this.find(b)), n = ids.length;
    return this.bake(solid, o, this.bones[ids[0]].at, (t) => {
      const f = t * n, k = Math.min(n - 1, Math.floor(f)), past = f - k - 0.5, other = Math.max(0, Math.min(n - 1, k + Math.sign(past)));
      return [ids[k], ids[other], 1 - Math.min(0.5, Math.abs(past))];
    });
  }

  private bake(s: Solid, o: Paint, origin: THREE.Vector3, bind: (along: number) => [number, number, number]): this {
    const sc = o.scale ?? 1, m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.at ?? [0, 0, 0])).add(origin),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')),
      typeof sc === 'number' ? new THREE.Vector3(sc, sc, sc) : new THREE.Vector3(...sc));
    const c0 = new THREE.Color(o.c), c1 = new THREE.Color(o.c2 ?? o.c), mix = new THREE.Color();
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
    for (let i = 0; i < s.along.length; i += 3) {
      for (let k = 0; k < 3; k++) tri[k].fromArray(s.pos, (i + k) * 3).applyMatrix4(m);
      n.subVectors(tri[1], tri[0]).cross(e.subVectors(tri[2], tri[0]));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize();
      // Uneven facets read as carved or brushed rather than computed.
      const tone = o.glow ? 1 : 0.82 + rand(this.pos.length * 0.37) * 0.36;
      for (let k = 0; k < 3; k++) {
        const t = s.along[i + k], [a, b, w] = bind(t);
        this.pos.push(tri[k].x, tri[k].y, tri[k].z); this.nor.push(n.x, n.y, n.z);
        mix.lerpColors(c0, c1, t).multiplyScalar(tone); this.col.push(mix.r, mix.g, mix.b);
        this.glow.push((o.glow ?? 0) + ((o.glow2 ?? o.glow ?? 0) - (o.glow ?? 0)) * t);
        this.index.push(a, b, 0, 0); this.weight.push(w, 1 - w, 0, 0);
      }
    }
    return this;
  }

  build(): Blueprint {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.index, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4));
    g.computeBoundingSphere();
    return { geometry: g, bones: this.bones };
  }
}
