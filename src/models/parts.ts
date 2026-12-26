import * as THREE from 'three';
import type { GarbId, HumanoidLook } from '../core/contract';
import { rng } from '../noise';
import { BONE as B, DIM as D, Rig, type Chain } from './skeleton';
import { paint, Sculpt, type Paint, type Ring, type V3, type Weights } from './sculpt';
import { shade } from './face';

/** Details only the hero (and whoever wears his face) has. */
export interface HeroLook extends HumanoidLook {
  /** Black flame in an open chest, a white streak of hair, a bandaged sword arm. */
  chosen?: boolean;
  /** Something the player can wear, in place of `outfit`. */
  garb?: GarbId;
}

const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): Weights => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Everything the outfit, hair and mask builders share while one body is being made. */
export class Tailor {
  readonly s: Sculpt;
  readonly rand: () => number;
  readonly skin: Paint; readonly hair: Paint; readonly hairLit: Paint;
  readonly main: Paint; readonly mainDark: Paint; readonly second: Paint; readonly secondDark: Paint; readonly trim: Paint; readonly trimDark: Paint;
  readonly leather = paint(0x231a1c); readonly iron = paint(0x6f6a78, { metal: 0.7 }); readonly wrapping = paint(0xb9ab98);
  /** Body width factor. */
  readonly bulk: number;
  readonly soft: boolean;

  constructor(readonly rig: Rig, readonly look: HeroLook) {
    this.s = new Sculpt(rig.binds);
    this.rand = rng(look.primary * 31 + look.hair * 7 + look.accent + look.height * 1000);
    const c = (v: number, k = 1, o: Omit<Paint, 'c'> = {}) => paint(k === 1 ? v : shade(v, k), o);
    this.skin = c(look.skin); this.hair = c(look.hair); this.hairLit = c(shade(look.hair, 1.16));
    const plate = look.outfit === 'armor' ? { metal: 0.5 } : {};
    this.main = c(look.primary, 1, plate); this.mainDark = c(look.primary, 0.62, plate);
    this.second = c(look.secondary); this.secondDark = c(look.secondary, 0.62);
    this.trim = c(look.accent); this.trimDark = c(look.accent, 0.55);
    this.soft = look.outfit === 'dress' || look.hairStyle === 'bob';
    this.bulk = this.soft ? 0.88 : look.outfit === 'armor' ? 1.12 : look.height > 2.3 ? 1.14 : 1;
  }

  // --- Weights ---

  torsoW = (_x: number, y: number): Weights => (y < 1.1 ? mix(B.hips, B.spine, step(0.99, 1.1, y)) : y < 1.42 ? mix(B.spine, B.chest, step(1.12, 1.26, y)) : [[B.chest, 1]]);
  neckW = (_x: number, y: number): Weights => mix(B.chest, B.head, step(1.47, 1.55, y));
  armW = (side: number) => (_x: number, y: number): Weights => {
    const a = side > 0 ? B.armR : B.armL;
    return y > 1.3 ? mix(a, a - 1, step(1.44, 1.5, y)) : mix(a + 1, a, step(D.shoulder - D.upper - 0.045, D.shoulder - D.upper + 0.045, y));
  };
  legW = (side: number) => (_x: number, y: number): Weights => {
    const l = side > 0 ? B.legR : B.legL, knee = D.hip - D.thigh;
    if (y > 0.8) return mix(l, B.hips, step(0.88, 0.99, y));
    if (y > 0.25) return mix(l + 1, l, step(knee - 0.05, knee + 0.05, y));
    return mix(l + 2, l + 1, step(D.ankle - 0.02, D.ankle + 0.05, y));
  };

  /** Rings of a limb hanging at `x`. */
  tube(rows: [y: number, rx: number, rz?: number, z?: number, p?: Paint][], x: number, p: Paint, o: { n?: number; cap?: 'both' | 'top' | 'bottom' | 'none'; sq?: number; flat?: boolean; lean?: number } = {}) {
    this.s.loft(rows.map(([y, rx, rz, z, q]): Ring => ({ y, rx, rz: rz ?? rx, x, z: z ?? 0, p: q, sq: o.sq })), { p, n: o.n ?? 10, cap: o.cap, flat: o.flat });
  }

  // --- Skirts, tails and capes ---

  /** A fan of hanging strands around the body at the given angles, sharing joint heights. */
  strands(parent: number, angles: number[], rings: Ring[], o: { soft: number; k: number; drag: number; skirt?: boolean }): { angles: number[]; chains: Chain[] } {
    const chains = angles.map((a) => {
      const rad = a * THREE.MathUtils.DEG2RAD;
      return this.rig.chain({
        parent, points: rings.map((r) => Sculpt.ringPoint(r, rad)), soft: o.soft, k: o.k, drag: o.drag,
        skirt: o.skirt ? V(Math.sin(rad), 0, -Math.cos(rad)) : undefined,
      });
    });
    return { angles, chains };
  }
  /** Weights for cloth hung on strands: `v` is the ring index. */
  hang(st: { angles: number[]; chains: Chain[] }, a: number, v: number): Weights {
    const { angles, chains } = st, n = angles.length;
    let i = angles.findIndex((x) => x > a);
    let t = 1;
    if (i === -1) i = n - 1; else if (i === 0) t = 1; else t = (a - angles[i - 1]) / (angles[i] - angles[i - 1]);
    const A = chains[Math.max(0, i - 1)], C = chains[i], out: [number, number][] = [];
    for (const [c, w] of [[A, 1 - t], [C, t]] as const) {
      if (w < 0.004) continue;
      if (v === 0) out.push([c.first, w]);
      else if (v >= c.count) out.push([c.first + c.count - 1, w]);
      else out.push([c.first + v - 1, w * 0.5], [c.first + v, w * 0.5]);
    }
    return out;
  }
  /** Ragged lower edge. `depth` is how much of the last segment is torn away at most. */
  torn(nu: number, depth: number) {
    const cut = Array.from({ length: nu }, (_, i) => 1 - depth * (i % 2 ? 0.55 + this.rand() * 0.45 : this.rand() * 0.35));
    return (u: number) => cut[u];
  }

  // --- Body under the clothes ---

  torso(p: Paint, below?: Paint) {
    const k = this.bulk, w = this.soft ? 0.9 : 1, bust = this.soft ? 0.018 : 0;
    const rows: Ring[] = [
      { y: 1.49, rx: 0.056 * k, rz: 0.05 * k, z: 0.012 }, { y: 1.468, rx: 0.1 * k, rz: 0.066 * k, z: 0.012, sq: 2.3 },
      { y: 1.43, rx: 0.158 * k, rz: 0.084 * k, z: 0.008, sq: 2.6 }, { y: 1.36, rx: 0.166 * k, rz: 0.102 * k + bust * 0.6, z: 0.004 - bust * 0.5, sq: 2.6 },
      { y: 1.29, rx: 0.152 * k, rz: 0.106 * k + bust, z: 0.004 - bust * 0.8, sq: 2.5 }, { y: 1.19, rx: 0.128 * k * w, rz: 0.09 * k, z: 0, sq: 2.4 },
      { y: 1.08, rx: 0.112 * k * w, rz: 0.08 * k, sq: 2.3 }, { y: 1.0, rx: 0.13 * k, rz: 0.09 * k, sq: 2.3 }, { y: 0.9, rx: 0.142 * k, rz: 0.098 * k, sq: 2.3 }, { y: 0.84, rx: 0.1 * k, rz: 0.08 * k },
    ];
    this.s.skin(this.torsoW, () => {
      const waist = rows.findIndex((r) => r.y < 1.1);
      this.s.loft(rows.slice(0, waist + 1), { p, n: 16, cap: 'top' });
      this.s.loft(rows.slice(waist), { p: below ?? p, n: 16, cap: 'bottom' });
    });
  }
  neck() {
    this.s.skin(this.neckW, () => this.s.loft([
      { y: 1.6, rx: 0.04, rz: 0.043, z: 0.01 }, { y: 1.53, rx: 0.041, rz: 0.043, z: 0.012, p: { ...this.skin, ao: 0.35 } }, { y: 1.48, rx: 0.05, rz: 0.048, z: 0.014, p: { ...this.skin, ao: 0.6 } }, { y: 1.44, rx: 0.075, rz: 0.055, z: 0.012 },
    ], { p: this.skin, n: 10 }));
  }
  /** Trousers down to the ankle, or bare legs if painted so. */
  legs(p: Paint, wide = 1, top = 1) {
    const k = this.bulk;
    for (const s of [1, -1]) this.s.skin(this.legW(s), () => this.tube([
      [0.96, 0.07 * k, 0.082 * k], [0.88, 0.079 * k * wide, 0.09 * k * wide], [0.7, 0.068 * k * wide, 0.076 * k * wide, -0.004], [0.56, 0.053 * k * wide, 0.06 * k * wide, -0.006],
      [0.49, 0.049 * k * wide, 0.056 * k * wide, -0.006], [0.38, 0.05 * k * wide, 0.058 * k * wide, 0.01], [0.24, 0.041 * k * wide, 0.046 * k * wide, 0.008], [0.1, 0.034 * k, 0.038 * k, 0.004],
    ].filter((r) => r[0] < top) as [number, number, number, number?][], D.hipX * s, p));
  }
  foot(s: number, p: Paint, sole: Paint, o: { heel?: number; toe?: number } = {}) {
    const k = this.bulk, x = D.hipX * s, h = o.heel ?? 0.018, t = o.toe ?? 1;
    this.s.skin(() => [[s > 0 ? B.footR : B.footL, 1]], () => {
      // Lying loft: heel to toe.
      this.s.at([x, 0, 0], [-90, 0, 0], () => this.s.loft([
        { y: 0.19 * t + 0.01, rx: 0.012 * k, rz: 0.01, z: 0.026 }, { y: 0.165 * t, rx: 0.036 * k, rz: 0.022, z: 0.032, sq: 2.6 }, { y: 0.1, rx: 0.045 * k, rz: 0.032, z: 0.04, sq: 2.8 },
        { y: 0.03, rx: 0.04 * k, rz: 0.05, z: 0.058, sq: 2.6 }, { y: -0.03, rx: 0.038 * k, rz: 0.052, z: 0.062, sq: 2.6 }, { y: -0.062, rx: 0.026 * k, rz: 0.036, z: 0.05 },
      ], { p, n: 10 }));
      this.s.at([x, 0.009, -0.09], [0, 0, 0], () => this.s.box(0.084 * k, 0.018, 0.2 * t, sole, { bevel: 0.006 }));
      this.s.at([x, h / 2, 0.035], [0, 0, 0], () => this.s.box(0.066 * k, h, 0.07, sole, { bevel: 0.006 }));
    });
  }
  /** Knee-high boot with straps. */
  boot(s: number, p: Paint, o: { top?: number; strap?: Paint; heel?: number } = {}) {
    const k = this.bulk, x = D.hipX * s, top = o.top ?? 0.43;
    this.s.skin(this.legW(s), () => {
      this.tube([[top + 0.012, 0.064 * k, 0.072 * k, 0.002], [top - 0.03, 0.06 * k, 0.068 * k, 0.004], [top - 0.09, 0.056 * k, 0.064 * k, 0.012], [0.22, 0.045 * k, 0.05 * k, 0.01], [0.13, 0.042 * k, 0.05 * k, 0.004], [0.075, 0.042 * k, 0.056 * k, -0.004]], x, p, { n: 12 });
      for (const y of [top - 0.055, 0.26, 0.15]) {
        const r = y > 0.3 ? 0.061 : 0.05;
        this.tube([[y + 0.012, r * k, r * 1.12 * k, 0.008], [y - 0.012, (r - 0.001) * k, r * 1.12 * k, 0.008]], x, o.strap ?? this.leather, { n: 12 });
        this.s.at([x + 0.012 * s, y, -r * 1.12 * k + 0.006], [0, 0, 0], () => this.s.box(0.022, 0.024, 0.01, this.iron, { bevel: 0.004 }));
      }
    });
    this.foot(s, p, paint(shade(p.c, 0.5)), { heel: o.heel ?? 0.024 });
  }
  /** Sleeve or bare arm between two heights. */
  arm(s: number, p: Paint, rows?: [y: number, r: number, p?: Paint][], o: { cap?: 'both' | 'top' | 'bottom' | 'none' } = {}) {
    const k = this.bulk, thin = this.soft ? 0.86 : 1;
    this.s.skin(this.armW(s), () => this.tube((rows ?? [[1.478, 0.03], [1.46, 0.05], [1.41, 0.056], [1.32, 0.05], [1.2, 0.042], [1.145, 0.04], [1.08, 0.041], [0.97, 0.034], [0.87, 0.026], [0.85, 0.02]])
      .map(([y, r, q]) => [y, r * k * thin, r * 1.06 * k * thin, 0, q]), D.shoulderX * s + (k - 1) * 0.05 * s, p, o));
  }
  /** Palm, four fingers and a thumb. `cuff` paints the wrist. */
  hand(s: number, p: Paint, o: { claws?: Paint; knuckles?: Paint } = {}) {
    const first = s > 0 ? B.fingersR : B.fingersL, hand = s > 0 ? B.handR : B.handL, k = this.soft ? 0.86 : this.look.outfit === 'armor' ? 1.1 : 1, z = this.s;
    z.on(hand, () => {
      // Palm: a flattened loft running down -Z.
      z.at([0, 0, 0], [-90, 0, 0], () => z.loft([
        { y: 0.094, rx: 0.013 * k, rz: 0.036 * k, z: 0.004, sq: 3 }, { y: 0.07, rx: 0.018 * k, rz: 0.042 * k, z: 0.003, sq: 3 }, { y: 0.03, rx: 0.019 * k, rz: 0.038 * k, sq: 2.8 }, { y: -0.012, rx: 0.02 * k, rz: 0.025 * k }, { y: -0.03, rx: 0.02 * k, rz: 0.024 * k },
      ], { p, n: 10 }));
      if (o.knuckles) z.at([0.017 * s * k, 0.003, -0.055], [0, 0, 0], () => z.box(0.012, 0.07 * k, 0.05, o.knuckles!, { bevel: 0.005 }));
    });
    const finger = (bone: number, r: number, len: number, tall: number, tip: boolean) => z.on(bone, () => {
      z.at([0, 0, 0], [-90, 0, 0], () => z.loft(tip
        ? [{ y: len + 0.006, rx: r * 0.45, rz: r * 0.45 * tall }, { y: len - 0.004, rx: r * 0.82, rz: r * 0.82 * tall }, { y: 0, rx: r, rz: r * tall }]
        : [{ y: len, rx: r, rz: r * tall }, { y: 0, rx: r * 1.08, rz: r * 1.08 * tall }, { y: -0.012, rx: r, rz: r * tall }], { p, n: 7 }));
      if (tip && o.claws) z.spike([0, 0, -len + 0.01], [0.006 * s, 0, -len - 0.02], [-0.004 * s, 0, -len - 0.045], { w: r * 1.7, t: r * 1.4, p: o.claws, seg: 2 });
    });
    [[0.0105, 1], [0.011, 1], [0.0105, 1.9]].forEach(([r, tall], f) => {
      finger(first + f * 2, r * k, f === 2 ? 0.036 : 0.042, tall, false);
      finger(first + f * 2 + 1, r * 0.92 * k, f === 2 ? 0.032 : 0.036, tall, true);
    });
    finger(first + 6, 0.0125 * k, 0.05, 1, true);
  }
  /** Wound cloth strips, each turn a little proud of the last. */
  bandage(s: number, from: number, to: number, r0: number, r1: number, p = this.wrapping) {
    const n = Math.round((from - to) / 0.022), k = this.bulk, dark = paint(shade(p.c, 0.72)), x = D.shoulderX * s + (k - 1) * 0.05 * s;
    this.s.skin(this.armW(s), () => {
      for (let i = 0; i < n; i++) {
        const y = from - ((from - to) * i) / n, r = (r0 + ((r1 - r0) * i) / n) * k, tilt = (i % 3 - 1) * 9;
        this.s.loft([{ y, rx: r, rz: r * 1.05, x, tilt }, { y: y - 0.026, rx: r + 0.0035, rz: r * 1.05 + 0.0035, x, tilt }], { p: i % 4 === 2 ? dark : p, n: 10 });
      }
    });
  }
  belt(y: number, h: number, p: Paint, o: { r?: number; tilt?: number; buckle?: Paint; grow?: number } = {}) {
    const k = this.bulk, r = o.r ?? 0.132, z = 0.76;
    this.s.skin(this.torsoW, () => {
      this.s.loft([{ y: y + h / 2, rx: r * k - 0.004, rz: r * z * k - 0.004, tilt: o.tilt, sq: 2.3 }, { y: y + h / 2 - 0.006, rx: r * k, rz: r * z * k, tilt: o.tilt, sq: 2.3 }, { y: y - h / 2 + 0.006, rx: (r + (o.grow ?? 0.004)) * k, rz: (r + (o.grow ?? 0.004)) * z * k, tilt: o.tilt, sq: 2.3 }, { y: y - h / 2, rx: r * k - 0.002, rz: r * z * k - 0.002, tilt: o.tilt, sq: 2.3 }], { p, n: 18 });
      if (o.buckle) {
        const zf = -r * z * k - 0.004, yf = y + Math.sin((o.tilt ?? 0) * THREE.MathUtils.DEG2RAD) * zf;
        this.s.at([0.012, yf, zf], [0, 0, 0], () => { this.s.torus(h * 0.62, 0.0065, o.buckle!, { n: 8, m: 5 }); this.s.box(0.008, h * 1.1, 0.01, o.buckle!); });
      }
    });
  }
  /** Bone used for things on the shoulder. */
  shoulder(s: number, fn: (x: number) => void) { this.s.skin(() => [[s > 0 ? B.clavR : B.clavL, 0.55], [s > 0 ? B.armR : B.armL, 0.45]], () => fn(D.shoulderX * s)); }
  /** Hanging sleeve: a flat bell around the forearm whose underside is a strand. */
  bell(s: number, p: Paint, inn: Paint, o: { from?: number; to?: number; drop?: number; r?: number } = {}) {
    const x = D.shoulderX * s, from = o.from ?? 1.2, to = o.to ?? 0.89, drop = o.drop ?? 0.3, r = o.r ?? 0.058, fore = s > 0 ? B.foreR : B.foreL;
    const mid = (from + to) / 2;
    const chain = this.rig.chain({ parent: fore, points: [V(x, mid, r * 0.6), V(x, mid - 0.02, r + drop * 0.55), V(x, mid - 0.04, r + drop)], soft: 0.85, k: 90, drag: 0.35 });
    const rings: Ring[] = [
      { y: from, rx: r * 0.92, rz: r }, { y: from - (from - to) * 0.35, rx: r * 1.02, rz: r + drop * 0.2, z: drop * 0.2 },
      { y: from - (from - to) * 0.7, rx: r * 1.05, rz: r + drop * 0.42, z: drop * 0.42 }, { y: to, rx: r * 1.02, rz: r + drop * 0.5, z: drop * 0.5 },
    ].map((q) => ({ ...q, x, sq: 2.3 }));
    this.s.wrap(rings, { a0: 0, a1: 360, nu: 17, out: p, inn, trim: this.trim, w: (_a, _v, q) => {
      const t = step(r * 0.5, r + drop * 0.55, q.z), u = step(r + drop * 0.45, r + drop, q.z);
      return t < 0.02 ? this.armW(s)(q.x, q.y) : [[fore, 1 - t], [chain.first, t * (1 - u * 0.6)], [chain.first + 1, t * u * 0.6]];
    } });
  }
  /** One flat strip of cloth hanging from a point. */
  ribbon(parent: number, from: V3, dir: V3, len: number, width: number, p: Paint, inn: Paint, o: { seg?: number; soft?: number; k?: number; drag?: number; side?: V3; taper?: number; torn?: boolean } = {}) {
    const seg = o.seg ?? 4, d = V(...dir).normalize(), side = V(...(o.side ?? [1, 0, 0])), pts = Array.from({ length: seg + 1 }, (_, i) => V(...from).addScaledVector(d, (len * i) / seg));
    const chain = this.rig.chain({ parent, points: pts, soft: o.soft ?? 0.8, k: o.k ?? 70, drag: o.drag ?? 0.7 });
    const rows = pts.map((c, i) => {
      const w = (width / 2) * (1 + ((o.taper ?? 0.2) * i) / seg);
      return [-1, 0, 1].map((u) => c.clone().addScaledVector(side, u * w).addScaledVector(d, i === seg && o.torn !== false ? (u === 0 ? 0.03 : -0.05 * this.rand()) : 0));
    });
    this.s.sheet(rows, { out: p, inn, w: (_u, v) => (v === 0 ? [[chain.first, 1]] : v === seg ? [[chain.first + seg - 1, 1]] : [[chain.first + v - 1, 0.5], [chain.first + v, 0.5]]) });
  }
}
