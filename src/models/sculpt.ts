import * as THREE from 'three';

/**
 * Small modelling kit. Everything a character or weapon is made of comes from these few shapes,
 * all merged into one geometry whose vertices carry colour, glow and bone weights.
 */

export type V3 = readonly [number, number, number];
/** Up to four [bone, weight] pairs. */
export type Weights = readonly (readonly [number, number])[];

export interface Paint {
  c: number;
  /** 0..1, how strongly the surface shines by itself. */
  glow?: number;
  /** 0..1, how much the enchantment colour replaces the paint. */
  tint?: number;
  metal?: number;
  /** Baked shade, 1 is open and 0 is fully hidden. */
  ao?: number;
}
export const paint = (c: number, o: Omit<Paint, 'c'> = {}): Paint => ({ c, ...o });

export interface Ring {
  y: number; rx: number; rz: number;
  x?: number; z?: number;
  /** Squareness: 2 is an ellipse, 4 is nearly a box. */
  sq?: number;
  p?: Paint; w?: Weights;
  /** Tilts the ring around X so tubes can bend. */
  tilt?: number;
}
export interface BladeSection {
  /** Point on the spine curve, in the weapon's YZ plane. */
  y: number; z: number;
  /** Extent towards the cutting edge and towards the back. */
  f: number; b: number;
  /** Half thickness. */
  t: number;
  /** Direction of the cutting edge in degrees: 0 is -Z, 90 is +Y. */
  a?: number;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const spow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
const HALF_PI = Math.PI / 2;
const mixRing = (a: Ring, b: Ring, t: number): Ring => {
  const m = (x = 0, y = 0) => x + (y - x) * t;
  return { ...b, y: m(a.y, b.y), rx: m(a.rx, b.rx), rz: m(a.rz, b.rz), x: m(a.x, b.x), z: m(a.z, b.z), tilt: m(a.tilt, b.tilt) };
};

export class Sculpt {
  private pos: number[] = []; private nor: number[] = []; private hull: number[] = [];
  private col: number[] = []; private fx: number[] = []; private uvs: number[] = [];
  private si: number[] = []; private sw: number[] = []; private idx: number[] = [];
  private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = [];
  private bone: Weights = [[0, 1]];
  /** Chooses weights from the final position; used for limbs and torsos that bend. */
  private auto: ((x: number, y: number, z: number) => Weights) | null = null;
  /** Projects the face atlas onto front-facing vertices. */
  private project: ((x: number, y: number, z: number) => [number, number]) | null = null;
  /** Outline width of whatever is drawn next, 0..1. */
  ink = 1;

  constructor(private binds: THREE.Matrix4[] = []) {}

  /** Works in a bone's own space, bound to that bone. */
  on(bone: number, fn: () => void) {
    const keep = this.m.clone(), was = this.bone, auto = this.auto;
    this.m.copy(this.binds[bone]); this.bone = [[bone, 1]]; this.auto = null;
    fn();
    this.m.copy(keep); this.bone = was; this.auto = auto;
  }
  /** Works in model space with weights chosen per vertex. */
  skin(auto: (x: number, y: number, z: number) => Weights, fn: () => void) {
    const keep = this.m.clone(), was = this.auto;
    this.m.identity(); this.auto = auto;
    fn();
    this.m.copy(keep); this.auto = was;
  }
  /** Moves, turns (degrees) and scales what `fn` draws. */
  at(p: V3, r: V3, fn: () => void, s: V3 | number = 1) {
    this.stack.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * THREE.MathUtils.DEG2RAD, r[1] * THREE.MathUtils.DEG2RAD, r[2] * THREE.MathUtils.DEG2RAD, 'YXZ'));
    const k = typeof s === 'number' ? _v.setScalar(s) : _v.set(s[0], s[1], s[2]);
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q, k.clone()));
    fn();
    this.m.copy(this.stack.pop()!);
  }
  withFace(project: (x: number, y: number, z: number) => [number, number], fn: () => void) {
    this.project = project; fn(); this.project = null;
  }

  private vertex(p: THREE.Vector3, n: THREE.Vector3, hull: THREE.Vector3, k: Paint, w: Weights | undefined): number {
    const uv = this.project ? this.project(p.x, p.y, p.z) : null;
    _a.copy(p).applyMatrix4(this.m);
    this.pos.push(_a.x, _a.y, _a.z);
    const weights = w ?? (this.auto ? this.auto(_a.x, _a.y, _a.z) : this.bone);
    _b.copy(n).transformDirection(this.m); this.nor.push(_b.x, _b.y, _b.z);
    _b.copy(hull).transformDirection(this.m); this.hull.push(_b.x, _b.y, _b.z);
    this.col.push((k.c >> 16) & 255, (k.c >> 8) & 255, k.c & 255, Math.round((k.ao ?? 1) * 255));
    this.fx.push(Math.round((k.glow ?? 0) * 255), Math.round((k.tint ?? 0) * 255), Math.round((k.metal ?? 0) * 255), Math.round(this.ink * 255));
    this.uvs.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
    let sum = 0;
    for (let i = 0; i < 4; i++) sum += weights[i]?.[1] ?? 0;
    for (let i = 0; i < 4; i++) { this.si.push(weights[i]?.[0] ?? 0); this.sw.push(Math.round(((weights[i]?.[1] ?? 0) / (sum || 1)) * 255)); }
    return this.pos.length / 3 - 1;
  }

  /**
   * A quad grid. `points` holds rows of `nu` points. Smooth by default; `flat` gives every face its own normal.
   * The surface faces away from the side where u then v turn clockwise, i.e. normal = du x dv.
   */
  grid(points: THREE.Vector3[][], o: { p: (u: number, v: number) => Paint; w?: (u: number, v: number) => Weights | undefined; wrap?: boolean; flat?: boolean; edges?: boolean }) {
    const nv = points.length, nu = points[0].length, cols = o.wrap ? nu : nu - 1;
    const at = (u: number, v: number) => points[v][o.wrap ? (u + nu) % nu : u];
    const faceN = (u: number, v: number, out: THREE.Vector3) => {
      const A = at(u, v), B = at(u + 1, v), C = at(u + 1, v + 1), D = at(u, v + 1);
      return out.crossVectors(_a.subVectors(C, A), _b.subVectors(D, B)).normalize();
    };
    const smooth: THREE.Vector3[][] = [];
    for (let v = 0; v < nv; v++) {
      const row: THREE.Vector3[] = [];
      for (let u = 0; u < nu; u++) {
        const n = new THREE.Vector3();
        for (const du of [-1, 0]) for (const dv of [-1, 0]) {
          const fu = u + du, fv = v + dv;
          if (fv < 0 || fv >= nv - 1 || (!o.wrap && (fu < 0 || fu >= cols))) continue;
          const f = faceN(o.wrap ? (fu + nu) % nu : fu, fv, _n);
          if (Number.isFinite(f.x)) n.add(f);
        }
        row.push(n.lengthSq() > 0 ? n.normalize() : n.set(0, 1, 0));
      }
      smooth.push(row);
    }
    // Open sheets get their outline pushed sideways at the borders, or the ink would vanish there.
    const hull = (u: number, v: number) => {
      const n = smooth[v][o.wrap ? u % nu : u].clone();
      if (!o.edges) return n;
      if (!o.wrap && u === 0) n.addScaledVector(_v.subVectors(at(0, v), at(1, v)).normalize(), 1.6);
      if (!o.wrap && u === nu - 1) n.addScaledVector(_v.subVectors(at(nu - 1, v), at(nu - 2, v)).normalize(), 1.6);
      if (v === nv - 1) n.addScaledVector(_v.subVectors(at(u, v), at(u, v - 1)).normalize(), 1.6);
      return n.normalize();
    };
    if (o.flat) {
      const f = new THREE.Vector3();
      for (let v = 0; v < nv - 1; v++) for (let u = 0; u < cols; u++) {
        faceN(u, v, f);
        const n = f.clone();
        if (!Number.isFinite(n.x)) continue;
        const q = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].map(([a, b]) => this.vertex(at(a, b), n, hull(o.wrap ? a % nu : a, b), o.p(u, v), o.w?.(o.wrap ? a % nu : a, b)));
        this.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
      return;
    }
    const base: number[][] = points.map((row, v) => row.map((pt, u) => this.vertex(pt, smooth[v][u], hull(u, v), o.p(u, v), o.w?.(u, v))));
    for (let v = 0; v < nv - 1; v++) for (let u = 0; u < cols; u++) {
      const a = base[v][u], b = base[v][(u + 1) % nu], c = base[v + 1][(u + 1) % nu], d = base[v + 1][u];
      this.idx.push(a, b, c, a, c, d);
    }
  }

  private fan(ring: THREE.Vector3[], up: boolean, p: Paint, w?: Weights) {
    const c = new THREE.Vector3();
    for (const v of ring) c.add(v);
    c.divideScalar(ring.length);
    const n = new THREE.Vector3().crossVectors(_a.subVectors(ring[1], ring[0]), _b.subVectors(ring[2], ring[0])).normalize();
    if (!up) n.negate();
    const mid = this.vertex(c, n, n, p, w);
    const ids = ring.map((v) => this.vertex(v, n, _v.subVectors(v, c).normalize().addScaledVector(n, 0.7).normalize().clone(), p, w));
    for (let i = 0; i < ids.length; i++) {
      const j = (i + 1) % ids.length;
      if (up) this.idx.push(mid, ids[i], ids[j]); else this.idx.push(mid, ids[j], ids[i]);
    }
  }

  static ringPoint(r: Ring, a: number, out = new THREE.Vector3()) {
    const e = 2 / (r.sq ?? 2), x = r.rx * spow(Math.sin(a), e), z = -r.rz * spow(Math.cos(a), e);
    const t = (r.tilt ?? 0) * THREE.MathUtils.DEG2RAD;
    return out.set((r.x ?? 0) + x, r.y + z * Math.sin(t), (r.z ?? 0) + z * Math.cos(t));
  }

  /** Closed tube through rings, listed from top to bottom. */
  loft(rings: Ring[], o: { p: Paint; n?: number; flat?: boolean; cap?: 'both' | 'top' | 'bottom' | 'none' }) {
    const n = o.n ?? 12;
    const pts = rings.map((r) => Array.from({ length: n }, (_, i) => Sculpt.ringPoint(r, ((i + 0.5) / n) * Math.PI * 2)));
    this.grid(pts, { p: (_u, v) => rings[v].p ?? o.p, w: (_u, v) => rings[v].w, wrap: true, flat: o.flat });
    const cap = o.cap ?? 'both', last = rings.length - 1;
    if (cap === 'both' || cap === 'top') this.fan(pts[0], false, rings[0].p ?? o.p, rings[0].w);
    if (cap === 'both' || cap === 'bottom') this.fan(pts[last], true, rings[last].p ?? o.p, rings[last].w);
  }

  /**
   * Cloth: a two-sided sheet wrapped from angle `a0` to `a1` (degrees, 0 is the front, 90 the right side).
   * `hem` lengthens or shortens the lower edge per column, which is how torn edges are made.
   */
  wrap(rings: Ring[], o: { a0: number; a1: number; nu: number; out: Paint; inn: Paint; thick?: number; hem?: (u: number) => number; w?: (a: number, v: number, p: THREE.Vector3) => Weights; trim?: Paint }) {
    const rad = THREE.MathUtils.DEG2RAD, th = o.thick ?? 0.008, bands = rings.length - 1, closed = o.a1 - o.a0 >= 360;
    // A trim gets its own narrow row and columns; doubling them where the colour changes keeps its border crisp.
    const us = Array.from({ length: o.nu }, (_, u) => u), rowOf = rings.map((_, v) => v);
    if (o.trim) {
      const f = o.hem ? 0.06 : Math.min(0.5, 0.02 / Math.max(0.02, Math.abs(rings[bands].y - rings[bands - 1].y)));
      const line = mixRing(rings[bands - 1], rings[bands], 1 - f);
      rings = [...rings.slice(0, bands), line, line, rings[bands]]; rowOf.splice(bands, 0, bands, bands);
      if (!closed) { us.splice(1, 0, 0.35, 0.35); us.splice(us.length - 1, 0, o.nu - 1.35, o.nu - 1.35); }
    }
    const nu = us.length, last = rings.length - 1, hem = o.hem && ((u: number) => { const i = Math.floor(us[u]), t = us[u] - i; return o.hem!(i) * (1 - t) + o.hem!(Math.min(o.nu - 1, i + 1)) * t; });
    const angle = (u: number) => (o.a0 + ((o.a1 - o.a0) * us[u]) / (o.nu - 1)) * rad;
    const outer: THREE.Vector3[][] = [], inner: THREE.Vector3[][] = [];
    for (let v = 0; v <= last; v++) {
      const a: THREE.Vector3[] = [], b: THREE.Vector3[] = [];
      for (let u = 0; u < nu; u++) {
        const p = Sculpt.ringPoint(rings[v], angle(u));
        if (hem && rowOf[v] === bands) p.lerpVectors(Sculpt.ringPoint(rings[bands - 1], angle(u)), p, hem(u));
        a.push(p);
        b.push(new THREE.Vector3(p.x - Math.sin(angle(u)) * th, p.y, p.z + Math.cos(angle(u)) * th));
      }
      outer.push(a); inner.push(b);
    }
    const w = o.w ? (u: number, v: number) => o.w!(angle(u) / rad, rowOf[v], outer[v][u]) : (_u: number, v: number) => rings[v].w;
    const rim = (u: number, v: number) => o.trim && (v >= last - 1 || (!closed && (u <= 1 || u >= nu - 2)));
    this.grid(outer, { p: (u, v) => (rim(u, v) ? o.trim! : rings[v].p ?? o.out), w, edges: true });
    this.grid(inner.map((r) => [...r].reverse()), { p: () => o.inn, w: (u, v) => w(nu - 1 - u, v), edges: true });
  }

  /** Two-sided cloth through explicit rows of points, seen from the side where u x v points. */
  sheet(rows: THREE.Vector3[][], o: { out: Paint; inn: Paint; thick?: number; w?: (u: number, v: number) => Weights; trim?: Paint }) {
    const nu = rows[0].length, nv = rows.length, th = o.thick ?? 0.007, w = o.w;
    const back = rows.map((r, v) => r.map((p, u) => {
      const a = rows[v][Math.min(u + 1, nu - 1)], b = rows[v][Math.max(u - 1, 0)], c = rows[Math.min(v + 1, nv - 1)][u], d = rows[Math.max(v - 1, 0)][u];
      return p.clone().addScaledVector(new THREE.Vector3().crossVectors(_a.subVectors(a, b), _b.subVectors(c, d)).normalize(), -th);
    }).reverse());
    this.grid(rows, { p: (u) => (o.trim && (u === 0 || u === nu - 1) ? o.trim : o.out), w, edges: true });
    this.grid(back, { p: () => o.inn, w: w && ((u, v) => w(nu - 1 - u, v)), edges: true });
  }

  /** Flat-shaded block with chamfered edges, centred, `taper` shrinks the top. */
  box(w: number, h: number, d: number, p: Paint, o: { bevel?: number; taper?: number; taperZ?: number } = {}) {
    const b = Math.min(o.bevel ?? 0.008, w / 2.1, h / 2.1, d / 2.1), tx = o.taper ?? 1, tz = o.taperZ ?? tx;
    const rect = (y: number, x: number, z: number, c: number) => {
      const X = x / 2, Z = z / 2;
      return ([[X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c], [-X + c, -Z]] as const).map(([a, e]) => new THREE.Vector3(a, y, e));
    };
    const rows = [rect(h / 2, w * tx - b * 2, d * tz - b * 2, b * 0.5), rect(h / 2 - b, w * tx, d * tz, b), rect(-h / 2 + b, w, d, b), rect(-h / 2, w - b * 2, d - b * 2, b * 0.5)];
    this.grid(rows, { p: () => p, wrap: true, flat: true });
    this.fan(rows[0], false, p); this.fan(rows[3], true, p);
  }

  /** Curved tapering lock, used for hair, horns, claws and flames of cloth. */
  spike(p0: V3, p1: V3, p2: V3, o: { w: number; t: number; p: Paint; tip?: Paint; side?: V3; seg?: number; belly?: number; bones?: (k: number) => Weights; blunt?: number }) {
    const seg = o.seg ?? 4, A = new THREE.Vector3(...p0), B = new THREE.Vector3(...p1), C = new THREE.Vector3(...p2);
    const hint = new THREE.Vector3(...(o.side ?? [1, 0, 0])), rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= seg; i++) {
      const k = i / seg, j = 1 - k;
      const c = new THREE.Vector3().addScaledVector(A, j * j).addScaledVector(B, 2 * j * k).addScaledVector(C, k * k);
      const d = new THREE.Vector3().addScaledVector(A, -2 * j).addScaledVector(B, 2 * j - 2 * k).addScaledVector(C, 2 * k).normalize();
      const s = hint.clone().addScaledVector(d, -hint.dot(d)).normalize(), u = new THREE.Vector3().crossVectors(d, s);
      const f = Math.max(o.blunt ?? 0.015, (1 - Math.pow(k, 1.5)) * (1 + (o.belly ?? 0.35) * Math.sin(k * Math.PI)));
      const W = o.w * f * 0.5, T = o.t * f * 0.5;
      rows.push(([[0, 1], [-0.8, 0.45], [-0.8, -0.45], [0, -1], [0.8, -0.45], [0.8, 0.45]] as const).map(([x, y]) => c.clone().addScaledVector(s, x * W * 1.25).addScaledVector(u, y * T)));
    }
    const w = o.bones ? (_u: number, v: number) => o.bones!(v / seg) : undefined;
    this.grid(rows, { p: (_u, v) => (o.tip && v >= seg - 1 ? o.tip : o.p), w, wrap: true });
    this.fan(rows[0], false, o.p, w?.(0, 0));
  }

  /** Blade through sections: a bright cutting edge, a dark flat and a spine. */
  blade(s: BladeSection[], o: { edge: Paint; flat: Paint; spine: Paint; bevel?: number; both?: boolean }) {
    const m = o.bevel ?? 0.3, rows: THREE.Vector3[][] = [];
    for (const k of s) {
      const a = (k.a ?? 0) * THREE.MathUtils.DEG2RAD, dy = Math.sin(a), dz = -Math.cos(a);
      const pt = (e: number, x: number) => new THREE.Vector3(x, k.y + dy * e, k.z + dz * e);
      // Seen from the tip the outline runs clockwise, starting at the edge.
      rows.push(o.both
        ? [pt(k.f, 0), pt(k.f * (1 - m), k.t), pt(-k.b * (1 - m), k.t), pt(-k.b, 0), pt(-k.b * (1 - m), -k.t), pt(k.f * (1 - m), -k.t)]
        : [pt(k.f, 0), pt(k.f - (k.f + k.b) * m, k.t), pt(-k.b, k.t * 0.7), pt(-k.b, -k.t * 0.7), pt(k.f - (k.f + k.b) * m, -k.t)]);
    }
    const paints = o.both ? [o.edge, o.flat, o.edge, o.edge, o.flat, o.edge] : [o.edge, o.flat, o.spine, o.flat, o.edge];
    this.grid([...rows].reverse(), { p: (u) => paints[u], wrap: true, flat: true });
    this.fan(rows[0], true, o.spine); this.fan(rows[rows.length - 1], false, o.edge);
  }

  /** Round bar between two points. */
  rod(a: V3, b: V3, r0: number, r1: number, p: Paint, n = 7) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = _v.subVectors(B, A), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)));
    this.loft([{ y: 0, rx: r0, rz: r0 }, { y: -len, rx: r1, rz: r1 }], { p, n });
    this.m.copy(this.stack.pop()!);
  }

  /** Ring or arc lying in the local XY plane. Angles in degrees. */
  torus(R: number, r: number, p: Paint, o: { from?: number; to?: number; n?: number; m?: number; flatten?: number } = {}) {
    const from = (o.from ?? 0) * THREE.MathUtils.DEG2RAD, to = (o.to ?? 360) * THREE.MathUtils.DEG2RAD, n = o.n ?? 20, m = o.m ?? 6, rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      rows.push(Array.from({ length: m }, (_, j) => {
        const b = -(j / m) * Math.PI * 2, k = R + Math.cos(b) * r;
        return new THREE.Vector3(Math.cos(a) * k, Math.sin(a) * k, Math.sin(b) * r * (o.flatten ?? 1));
      }));
    }
    this.grid(rows, { p: () => p, wrap: true });
    if (to - from < 6.2) { this.fan(rows[0], false, p); this.fan(rows[n], true, p); }
  }

  ball(c: V3, rx: number, ry: number, rz: number, p: Paint, n = 10, m = 6) {
    const rings: Ring[] = [];
    for (let i = 0; i <= m; i++) { const a = HALF_PI - (i / m) * Math.PI, k = Math.max(0.04, Math.cos(a)); rings.push({ y: c[1] + Math.sin(a) * ry, x: c[0], z: c[2], rx: rx * k, rz: rz * k }); }
    this.loft(rings, { p, n });
  }

  build(skinned: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aHull', new THREE.Float32BufferAttribute(this.hull, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.setAttribute('aFx', new THREE.BufferAttribute(new Uint8Array(this.fx), 4, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (skinned) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.sw), 4, true));
    }
    g.setIndex(this.idx);
    return g;
  }
}
