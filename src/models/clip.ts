import * as THREE from 'three';
import { FINGERS, frame, P, type FingerPose, type Pose } from './pose';

/**
 * Animation clips. A key names only the parts it moves; every part has its own track, so hips can start
 * before the chest and the chest before the blade. That overlap is what makes a swing feel heavy.
 */
type Three = readonly [number, number, number];
export type Ease = 'lin' | 'in' | 'out' | 'io' | 'whip' | 'back' | 'snap';
const EASE: Record<Ease, (t: number) => number> = {
  lin: (t) => t, in: (t) => t * t * t, out: (t) => 1 - (1 - t) ** 3, io: (t) => t * t * (3 - 2 * t),
  // Slow, violently fast in the middle, slow: the smear of a cut.
  whip: (t) => { const a = t ** 2.25, b = (1 - t) ** 2.25; return a / (a + b); },
  back: (t) => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2,
  snap: (t) => (t >= 1 ? 1 : 1 - 2 ** (-9 * t)),
};

/** A hand at a fixed spot: position, direction of the blade (or thumb) and of its edge (or fingers). */
interface Fixed { p: Three; d: Three; e: Three }
/**
 * A hand somewhere on a circular cut. `rho` is the direction of travel seen from behind: 0 goes left, 90 down,
 * 180 right, 270 up. `th` is the angle along the cut (0 is straight ahead, negative is wound up).
 * `lag` turns the blade past the arm, `c` is the centre of the circle.
 */
interface Swing { rho: number; th: number; r: number; lag: number; c: Three }
export type HandKey = Fixed | Swing;
export const at = (x: number, y: number, z: number, d: Three, e: Three): Fixed => ({ p: [x, y, z], d, e });
export const sw = (rho: number, th: number, r = 0.46, lag = 0, c: Three = [0.05, -0.08, -0.02]): Swing => ({ rho, th, r, lag, c });

export interface Key {
  t: number; e?: Ease;
  /** Turn and somersault of the whole body, degrees. */
  yaw?: number; flip?: number;
  hips?: Three; hr?: Three; chest?: Three; head?: Three;
  R?: HandKey; L?: HandKey; grip?: number; gripAt?: number; slide?: number; elR?: number; elL?: number;
  /** Feet: x, z, yaw, lift, toe-down pitch. */
  FL?: readonly number[]; FR?: readonly number[];
  fR?: FingerPose; fL?: FingerPose;
}
export interface ClipDef {
  dur: number;
  /** Contact moment, 0..1. Found from the blade's path when missing. */
  hit?: number;
  keys: Key[];
  /** Keeps the last pose until something else plays. */
  hold?: boolean;
  /** Keeps the last pose until the feet touch the ground. */
  air?: boolean;
  loop?: boolean;
  /** Where a charging rite waits, 0..1. */
  wait?: number;
  /** Seconds to blend in and out. */
  in?: number; out?: number;
  /** Legs keep walking under the pose. Attacks do this only while the player steers. */
  upper?: boolean;
  /** Hides the weapon, for two-handed signs. */
  stow?: boolean;
  /** Hands that glow with cast power. */
  glow?: 'L' | 'R' | 'both';
  /** Trembles while held. */
  shake?: number;
}

const DEG = Math.PI / 180, _d = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

function swingTo(out: Pose, op: number, oq: number, rho: number, th: number, r: number, lag: number, cx: number, cy: number, cz: number) {
  const sx = -Math.cos(rho * DEG), sy = -Math.sin(rho * DEG), a = th * DEG, b = (th + lag) * DEG;
  out[op] = cx + Math.sin(a) * sx * r; out[op + 1] = cy + Math.sin(a) * sy * r; out[op + 2] = cz - Math.cos(a) * r;
  _d.set(Math.sin(b) * sx, Math.sin(b) * sy, -Math.cos(b));
  _e.set(Math.cos(b) * sx, Math.cos(b) * sy, Math.sin(b));
  frame(_d, _e, _q).toArray(out as unknown as number[], oq);
}
function placeHand(out: Pose, op: number, oq: number, k: HandKey) {
  if ('p' in k) {
    out[op] = k.p[0]; out[op + 1] = k.p[1]; out[op + 2] = k.p[2];
    frame(_d.set(...k.d), _e.set(...k.e), _q).toArray(out as unknown as number[], oq);
  } else swingTo(out, op, oq, k.rho, k.th, k.r, k.lag, k.c[0], k.c[1], k.c[2]);
}

interface Track { t: number[]; e: Ease[]; to: number; v: number[][]; lead: number }
interface HandTrack { t: number[]; e: Ease[]; op: number; oq: number; k: HandKey[]; pq: Float32Array[] }

/** Seconds by which a part runs ahead of the blade. */
const LEAD: Record<number, number> = { [P.hips]: 0.03, [P.hipRot]: 0.035, [P.chest]: 0.02, [P.yaw]: 0.012, [P.footL]: 0.025, [P.footR]: 0.025, [P.head]: 0.03 };

export class Clip {
  readonly hit: number;
  private tracks: Track[] = [];
  private hands: HandTrack[] = [];

  constructor(readonly def: ClipDef) {
    const num = (to: number, get: (k: Key) => number[] | undefined) => {
      const ks = def.keys.filter((k) => get(k));
      if (ks.length) this.tracks.push({ t: ks.map((k) => k.t), e: ks.map((k) => k.e ?? 'io'), to, v: ks.map((k) => get(k)!), lead: (LEAD[to] ?? 0) / def.dur });
    };
    const deg = (v?: Three) => v && [v[0] * DEG, v[1] * DEG, v[2] * DEG], one = (v?: number) => (v === undefined ? undefined : [v]);
    num(P.yaw, (k) => one(k.yaw === undefined ? undefined : k.yaw * DEG));
    num(P.flip, (k) => one(k.flip === undefined ? undefined : k.flip * DEG));
    num(P.hips, (k) => k.hips && [...k.hips]);
    num(P.hipRot, (k) => deg(k.hr)); num(P.chest, (k) => deg(k.chest)); num(P.head, (k) => deg(k.head));
    num(P.grip, (k) => one(k.grip)); num(P.gripAt, (k) => one(k.gripAt)); num(P.slide, (k) => one(k.slide));
    num(P.elbowR, (k) => one(k.elR)); num(P.elbowL, (k) => one(k.elL));
    const foot = (f?: readonly number[]) => f && [f[0], f[3] ?? 0, f[1], (f[4] ?? 0) * DEG, (f[2] ?? 0) * DEG];
    num(P.footL, (k) => foot(k.FL)); num(P.footR, (k) => foot(k.FR));
    num(P.fingersR, (k) => k.fR && [...FINGERS[k.fR]]); num(P.fingersL, (k) => k.fL && [...FINGERS[k.fL]]);
    for (const [side, op, oq] of [['R', P.handR, P.quatR], ['L', P.handL, P.quatL]] as const) {
      const ks = def.keys.filter((k) => k[side]);
      if (!ks.length) continue;
      this.hands.push({
        t: ks.map((k) => k.t), e: ks.map((k) => k.e ?? 'io'), op, oq, k: ks.map((k) => k[side]!),
        pq: ks.map((k) => { const o = new Float32Array(7); placeHand(o, 0, 3, k[side]!); return o; }),
      });
    }
    this.hit = def.hit ?? this.contact();
  }

  /** The moment the blade passes straight ahead. */
  private contact(): number {
    for (const h of this.hands) for (let i = 1; i < h.k.length; i++) {
      const a = h.k[i - 1], b = h.k[i];
      if ('p' in a || 'p' in b || a.th >= 0 || b.th <= 0) continue;
      for (let j = 0; j <= 40; j++) if (a.th + (b.th - a.th) * EASE[h.e[i]](j / 40) >= 0) return h.t[i - 1] + ((h.t[i] - h.t[i - 1]) * j) / 40;
    }
    return 0.5;
  }

  /** Writes the pose at `u` (0..1) over `out`; parts without keys keep what is there. */
  sample(u: number, out: Pose) {
    for (const k of this.tracks) {
      const t = Math.min(1, u + k.lead), i = seek(k.t, t), n = k.v[0].length;
      if (i === 0) { for (let j = 0; j < n; j++) out[k.to + j] = k.v[0][j]; continue; }
      if (i >= k.t.length) { const v = k.v[k.v.length - 1]; for (let j = 0; j < n; j++) out[k.to + j] = v[j]; continue; }
      const a = k.v[i - 1], b = k.v[i], s = (t - k.t[i - 1]) / (k.t[i] - k.t[i - 1]), w = EASE[k.e[i]](s);
      for (let j = 0; j < n; j++) out[k.to + j] = a[j] + (b[j] - a[j]) * w;
      // Feet that travel are lifted off the ground on the way.
      if (k.to === P.footL || k.to === P.footR) out[k.to + 1] += Math.min(0.16, Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.3) * Math.sin(Math.PI * w);
    }
    for (const h of this.hands) {
      const i = seek(h.t, u);
      if (i === 0 || i >= h.t.length) { const v = h.pq[i === 0 ? 0 : h.pq.length - 1]; copyHand(out, h, v); continue; }
      const a = h.k[i - 1], b = h.k[i], w = EASE[h.e[i]]((u - h.t[i - 1]) / (h.t[i] - h.t[i - 1]));
      if (!('p' in a) && !('p' in b)) {
        const m = (x: number, y: number) => x + (y - x) * w;
        swingTo(out, h.op, h.oq, m(a.rho, b.rho), m(a.th, b.th), m(a.r, b.r), m(a.lag, b.lag), m(a.c[0], b.c[0]), m(a.c[1], b.c[1]), m(a.c[2], b.c[2]));
      } else {
        const x = h.pq[i - 1], y = h.pq[i];
        for (let j = 0; j < 3; j++) out[h.op + j] = x[j] + (y[j] - x[j]) * w;
        _q.fromArray(x as unknown as number[], 3).slerp(_q2.fromArray(y as unknown as number[], 3), Math.min(1, Math.max(0, w))).toArray(out as unknown as number[], h.oq);
      }
    }
  }
}
const copyHand = (out: Pose, h: HandTrack, v: Float32Array) => { for (let j = 0; j < 3; j++) out[h.op + j] = v[j]; for (let j = 0; j < 4; j++) out[h.oq + j] = v[3 + j]; };
const seek = (t: number[], u: number) => { let i = 0; while (i < t.length && t[i] <= u) i++; return i; };

/** A whole cut from a handful of numbers. */
export interface CutSpec {
  dur: number; rho: number; from: number; to: number;
  /** When the wind-up ends and when the cut ends, 0..1. */
  ws?: number; we?: number;
  r0?: number; r1?: number; lag0?: number; lag1?: number; c0?: Three; c1?: Three;
  /** How far the body turns with the arm. */
  twist?: number; bend?: number;
  gripAt?: number; oneHand?: HandKey;
  /** Foot that steps in: 1 right, -1 left, 0 none. */
  step?: number; drop?: number; hop?: number; spin?: number; reach?: number;
  extra?: Key[]; def?: Partial<ClipDef>;
}
export function cut(o: CutSpec): ClipDef {
  const ws = o.ws ?? 0.3, we = o.we ?? 0.66, tw = o.twist ?? 0.5, r0 = o.r0 ?? 0.42, r1 = o.r1 ?? 0.5, end = o.to + (o.to - o.from) * 0.06;
  const cos = Math.cos(o.rho * DEG), sin = Math.sin(o.rho * DEG), bend = o.bend ?? 15, drop = o.drop ?? 0.11, reach = o.reach ?? 0.16, st = o.step ?? 1;
  const chest = (th: number, k = 1): Three => [bend + th * sin * 0.17 * k, th * cos * tw * k, th * cos * sin * -0.08 * k];
  const hr = (th: number, k = 1): Three => [bend * 0.3 + th * sin * 0.07 * k, th * cos * tw * 0.55 * k, 0];
  const head = (th: number): Three => [4, th * cos * 0.08, th * cos * 0.05];
  const c0 = o.c0, c1 = o.c1 ?? c0, l0 = o.lag0 ?? -38, l1 = o.lag1 ?? 34, L = o.oneHand;
  const stance = (front: number, k: number) => ({
    FR: front > 0 ? [0.14, -0.42 * k, -14] : [0.19, 0.36 * k, -48, 0.02, 24], FL: front > 0 ? [-0.19, 0.38 * k, 40, 0.03, 28] : [-0.14, -0.42 * k, 12],
  });
  const keys: Key[] = [
    { t: 0, R: sw(o.rho, o.from * 0.86, r0, l0 * 0.6, c0), chest: chest(o.from, 0.7), hr: hr(o.from, 0.6), head: head(o.from), hips: [0, -0.05, 0.03], grip: L ? 0 : 1, gripAt: o.gripAt ?? 0.19, ...stance(-st || -1, 0.7), fR: 'grip', fL: L ? 'claw' : 'grip', yaw: 0, L },
    { t: ws, e: 'out', R: sw(o.rho, o.from, r0, l0, c0), chest: chest(o.from), hr: hr(o.from), hips: [cos * 0.05, -drop * 0.9, 0.06], ...stance(-st || -1, 0.8), yaw: 0 },
    { t: we, e: 'whip', R: sw(o.rho, o.to, r1, l1, c1), chest: chest(o.to), hr: hr(o.to), head: head(o.to), hips: [-cos * 0.05, -drop * 1.5, -reach], ...stance(st || 1, 1.05), yaw: o.spin ?? 0, L },
    { t: 1, e: 'out', R: sw(o.rho, end, r1 * 0.94, l1 * 1.25, c1), chest: chest(end, 1.04), hr: hr(end), hips: [-cos * 0.05, -drop * 1.15, -reach * 0.9], ...stance(st || 1, 1), yaw: o.spin ?? 0 },
  ];
  if (o.hop) keys.push({ t: (ws + we) / 2 - 0.08, e: 'out', hips: [0, o.hop, -0.02], FR: [0.12, -0.05, -10, o.hop + 0.12, 40], FL: [-0.12, 0.2, 10, o.hop + 0.05, 50] });
  return { dur: o.dur, keys: [...keys, ...(o.extra ?? [])].sort((a, b) => a.t - b.t), ...o.def };
}
