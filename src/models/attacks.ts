import type { HeroAnim } from '../core/contract';
import { at, cut, sw, type ClipDef, type HandKey, type Key } from './clip';
import { KNEEL, LUNGE_L, LUNGE_R, plunge, WIDE } from './moves';
import type { Style } from './stance';

export type AttackAnim = Extract<HeroAnim, 'slash1' | 'slash2' | 'slash3' | 'slash4' | 'heavyCharge' | 'heavy' | 'airSlash' | 'plunge' | 'guard' | 'parry' | 'dashSlash' | 'execute'>;
type AttackSet = Record<AttackAnim, ClipDef>;

/** Holds a pose with a quick settle. */
const hold = (k: Omit<Key, 't'>, o: Partial<ClipDef> = {}): ClipDef => ({ dur: 0.3, hit: 0.5, hold: true, in: 0.08, out: 0.14, upper: true, keys: [{ t: 0, ...k }, { t: 1, ...(k.R ? { R: k.R } : {}) }], ...o });
/** The same cut seen in a mirror, for the left hand. */
const left = (rho: number, th: number, r = 0.46, lag = 0, c: readonly [number, number, number] = [-0.05, -0.08, -0.02]): HandKey => sw(180 - rho, th, r, lag, c);
const OUT_L = at(-0.42, -0.16, 0.06, [0.2, 0.85, 0.3], [-0.8, 0.2, -0.3]);
const HIP_L = at(-0.2, -0.45, -0.1, [0.25, 0.35, -0.9], [0.5, -0.7, -0.1]);

const katana: AttackSet = {
  slash1: cut({ dur: 0.38, rho: 42, from: -128, to: 98, lag1: 42 }),
  slash2: cut({ dur: 0.36, rho: 202, from: -112, to: 112, step: -1, lag1: 40, twist: 0.46 }),
  // Full turn, blade level.
  slash3: cut({ dur: 0.46, rho: 4, from: -95, to: 85, spin: 360, r1: 0.54, drop: 0.14, ws: 0.24, we: 0.7, oneHand: OUT_L }),
  // Draw-cut from an imagined sheath at the left hip.
  slash4: { dur: 0.5, keys: [
    { t: 0, e: 'out', R: sw(196, -118, 0.28, -32, [-0.02, -0.3, -0.05]), L: HIP_L, fL: 'grip', grip: 0, chest: [34, 44, 0], hr: [16, 26, 0], head: [6, 6, 0], hips: [0, -0.2, 0.08], ...LUNGE_L, yaw: 0 },
    { t: 0.36, e: 'out', R: sw(196, -126, 0.27, -36, [-0.02, -0.32, -0.04]), chest: [40, 56, 0], hr: [18, 34, 0], hips: [0, -0.27, 0.1] },
    { t: 0.6, e: 'whip', R: sw(196, 116, 0.54, 26, [0.06, -0.06, -0.06]), L: OUT_L, fL: 'claw', chest: [8, -52, -8], hr: [6, -30, 0], head: [2, -6, 0], hips: [0, -0.2, -0.24], FR: [0.12, -0.52, -10], FL: [-0.18, 0.42, 50, 0.03, 34] },
    { t: 1, e: 'out', R: sw(196, 130, 0.52, 32, [0.06, -0.06, -0.06]), chest: [4, -60, -9], hr: [4, -34, 0], hips: [0, -0.17, -0.22] },
  ] },
  heavyCharge: hold({ R: sw(200, -120, 0.27, -34, [-0.02, -0.3, -0.04]), L: HIP_L, fL: 'grip', chest: [46, 58, 0], hr: [20, 34, 0], head: [8, 4, 0], hips: [0, -0.32, 0.12], ...LUNGE_L }, { dur: 0.6, shake: 1, upper: false, glow: 'R' }),
  heavy: cut({ dur: 0.72, rho: 88, from: -158, to: 68, ws: 0.36, we: 0.62, r0: 0.34, r1: 0.52, lag0: -46, lag1: 14, hop: 0.34, drop: 0.24, bend: 20, reach: 0.22, c0: [0.02, 0.02, 0] }),
  airSlash: cut({ dur: 0.4, rho: 52, from: -130, to: 100, spin: 360, r1: 0.52, lag1: 36, oneHand: OUT_L }),
  plunge: plunge(at(0.07, 0.26, -0.2, [0, 0.4, 0.9], [0, 0.9, -0.4]), at(0.05, -0.2, -0.3, [0, -1, -0.12], [0, 0.12, -1])),
  guard: hold({ R: at(0.24, 0.02, -0.34, [-0.93, 0.32, -0.18], [-0.1, 0.2, -1]), L: at(-0.2, 0.14, -0.38, [0.3, 0.1, 0.9], [0.1, 0.95, -0.3]), fL: 'open', grip: 0, chest: [10, -22, 0], hr: [4, -16, 0], head: [4, 0, 0], hips: [0, -0.12, 0.04], ...LUNGE_L }),
  parry: { dur: 0.34, hit: 0.18, in: 0.03, keys: [
    { t: 0, e: 'out', R: at(0.2, 0.02, -0.36, [-0.85, 0.5, -0.2], [-0.2, 0.1, -1]), grip: 1, gripAt: 0.19, chest: [12, 18, 0], hips: [0, -0.12, 0], ...LUNGE_R },
    { t: 0.36, e: 'snap', R: at(0.34, 0.16, -0.34, [0.55, 0.78, -0.28], [0.75, -0.55, -0.35]), chest: [-6, -34, -8], hr: [0, -18, 0], head: [-4, 0, -4], hips: [0, -0.06, -0.1] },
    { t: 1, e: 'out', R: at(0.33, 0.1, -0.32, [0.6, 0.72, -0.2], [0.7, -0.6, -0.35]), chest: [-2, -28, -6], hips: [0, -0.07, -0.06] },
  ] },
  dashSlash: { dur: 0.44, keys: [
    { t: 0, e: 'out', R: sw(184, -116, 0.3, -34, [0, -0.26, -0.02]), L: HIP_L, fL: 'grip', grip: 0, chest: [54, 40, 0], hr: [28, 24, 0], head: [8, 0, 0], hips: [0, -0.3, 0], FL: [-0.1, -0.34, 4, 0.05], FR: [0.12, 0.44, -10, 0.08, 58] },
    { t: 0.24, e: 'out', R: sw(184, -122, 0.29, -36, [0, -0.26, -0.02]), chest: [58, 48, 0] },
    { t: 0.58, e: 'whip', R: sw(184, 124, 0.56, 24, [0.05, -0.1, -0.02]), L: at(-0.44, -0.1, 0.2, [0.1, 0.8, 0.4], [-0.7, 0, 0.6]), fL: 'claw', chest: [46, -46, -8], hr: [24, -28, 0], hips: [0, -0.34, -0.2], FR: [0.14, -0.58, -8], FL: [-0.16, 0.56, 40, 0.05, 50] },
    { t: 1, e: 'out', R: sw(184, 136, 0.54, 28, [0.05, -0.1, -0.02]), chest: [36, -54, -10], hips: [0, -0.28, -0.16] },
  ] },
  execute: { dur: 1.15, hit: 0.56, keys: [
    { t: 0, e: 'out', R: at(0.16, -0.24, -0.36, [-0.1, 0.8, -0.6], [0, -0.6, -0.8]), grip: 1, gripAt: 0.19, chest: [8, -14, 0], hr: [4, -8, 0], head: [16, 0, 0], hips: [0, -0.06, 0], ...WIDE },
    { t: 0.4, e: 'io', R: sw(74, -146, 0.38, -30, [0.02, 0.04, 0]), chest: [-20, -34, 4], hr: [-8, -18, 0], head: [18, 6, 0], hips: [0, 0.01, 0.05] },
    { t: 0.5, e: 'lin', R: sw(74, -152, 0.38, -34, [0.02, 0.04, 0]), chest: [-23, -37, 4] },
    { t: 0.62, e: 'whip', R: sw(74, 66, 0.55, 22), chest: [56, 26, 0], hr: [28, 14, 0], head: [26, 0, 0], hips: [0, -0.34, -0.2], ...LUNGE_R },
    { t: 0.8, e: 'out', R: sw(74, 72, 0.53, 26), chest: [58, 28, 0] },
    // Flick the blood off and straighten.
    { t: 1, e: 'back', grip: 0, R: at(0.46, -0.36, -0.12, [0.72, -0.5, -0.45], [0.2, -0.7, 0.6]), chest: [4, -14, 0], hr: [2, -8, 0], head: [10, 8, 0], hips: [0, -0.06, -0.06], L: at(-0.27, -0.52, 0, [0.1, 0, -1], [0, -1, 0]) },
  ] },
};

const greatsword: AttackSet = {
  slash1: cut({ dur: 0.5, rho: 24, from: -145, to: 104, ws: 0.36, we: 0.72, r0: 0.38, r1: 0.52, lag0: -48, lag1: 44, gripAt: 0.28, twist: 0.54, drop: 0.13, reach: 0.18 }),
  slash2: cut({ dur: 0.5, rho: 192, from: -118, to: 128, ws: 0.34, we: 0.72, r0: 0.4, r1: 0.52, lag0: -44, lag1: 46, gripAt: 0.28, twist: 0.56, drop: 0.14, step: -1, reach: 0.16 }),
  slash3: cut({ dur: 0.5, rho: 80, from: -160, to: 60, ws: 0.4, we: 0.68, r0: 0.34, r1: 0.52, lag0: -56, lag1: 12, gripAt: 0.28, bend: 26, drop: 0.2, reach: 0.2 }),
  slash4: cut({ dur: 0.56, rho: 8, from: -120, to: 96, spin: 360, ws: 0.3, we: 0.76, r0: 0.44, r1: 0.55, lag0: -52, lag1: 40, gripAt: 0.26, twist: 0.3, drop: 0.2, bend: 18 }),
  heavyCharge: hold({ R: sw(82, -168, 0.33, -40, [0.05, 0.02, 0.02]), grip: 1, gripAt: 0.28, fL: 'grip', chest: [-12, -52, 6], hr: [-4, -30, 0], head: [6, 4, 0], hips: [0, -0.2, 0.12], FL: [-0.16, -0.36, 8], FR: [0.18, 0.36, -50] }, { dur: 0.8, shake: 1.2, upper: false, glow: 'R' }),
  heavy: cut({ dur: 0.88, rho: 84, from: -170, to: 62, ws: 0.4, we: 0.64, r0: 0.32, r1: 0.54, lag0: -58, lag1: 10, gripAt: 0.28, hop: 0.42, spin: 0, bend: 34, drop: 0.3, reach: 0.26, c0: [0.03, 0.04, 0] }),
  // A somersault that brings the slab down from behind.
  airSlash: cut({ dur: 0.48, rho: 88, from: -150, to: 80, r1: 0.52, lag0: -50, lag1: 16, gripAt: 0.28, bend: 20, extra: [{ t: 0.05, flip: 0 }, { t: 0.72, e: 'io', flip: 360 }] }),
  plunge: plunge(at(0.06, 0.3, -0.16, [0, 0.2, 1], [0, 1, -0.2]), at(0.05, -0.16, -0.34, [0, -1, -0.16], [0, 0.16, -1]), { gripAt: 0.26 }),
  guard: hold({ R: at(0.13, 0.17, -0.38, [-0.16, -1, -0.12], [-1, 0.16, 0]), L: at(-0.12, -0.26, -0.42, [0.9, 0.2, 0.2], [0.1, 1, -0.2]), fL: 'open', chest: [16, -8, 0], hr: [8, -6, 0], head: [8, 0, 0], hips: [0, -0.2, 0.08], ...LUNGE_L, elR: 0.5 }),
  parry: { dur: 0.4, hit: 0.2, in: 0.035, keys: [
    { t: 0, e: 'out', R: at(0.12, 0.06, -0.36, [-0.4, 0.88, -0.2], [-0.8, -0.4, -0.3]), grip: 1, gripAt: 0.28, chest: [20, 26, 0], hips: [0, -0.18, 0.04], ...LUNGE_R },
    { t: 0.38, e: 'snap', R: at(0.3, 0.06, -0.38, [0.7, 0.62, -0.35], [0.6, -0.75, -0.2]), chest: [6, -40, -6], hr: [2, -22, 0], hips: [0, -0.12, -0.16] },
    { t: 1, e: 'out', R: at(0.31, 0.0, -0.34, [0.74, 0.56, -0.3], [0.56, -0.78, -0.2]), chest: [8, -34, -5], hips: [0, -0.1, -0.1] },
  ] },
  dashSlash: cut({ dur: 0.52, rho: 250, from: -80, to: 118, ws: 0.34, we: 0.68, r0: 0.5, r1: 0.52, lag0: -30, lag1: 40, gripAt: 0.28, bend: 30, drop: 0.22, reach: 0.28 }),
  execute: { ...katana.execute, keys: katana.execute.keys.map((k) => (k.t === 0 ? { ...k, gripAt: 0.28 } : k)) },
};

const twinR = (rho: number, from: number, to: number, o: Partial<Parameters<typeof cut>[0]>): ClipDef => cut({ dur: 0.36, rho, from, to, r0: 0.4, r1: 0.52, lag0: -30, lag1: 50, twist: 0.5, ...o });
const twin: AttackSet = {
  // The left blade follows the right one a beat later.
  slash1: twinR(40, -120, 96, { dur: 0.34, oneHand: undefined, extra: [{ t: 0, grip: 0, fL: 'grip', L: at(-0.3, -0.02, -0.24, [0.1, 0.8, -0.6], [0.2, -0.6, -0.8]) }, { t: 0.42, L: left(196, -90, 0.44, -36), e: 'out' }, { t: 0.82, L: left(196, 84, 0.5, 40), e: 'whip' }, { t: 1, L: left(196, 94, 0.48, 46), e: 'out' }] }),
  slash2: { dur: 0.34, keys: [
    { t: 0, e: 'out', L: left(36, -110, 0.42, -34), R: at(0.3, -0.24, -0.2, [0.1, 0.7, -0.7], [0.2, -0.7, -0.7]), grip: 0, fL: 'grip', chest: [10, 46, 0], hr: [4, 26, 0], head: [4, 4, 0], hips: [0, -0.08, 0.03], ...LUNGE_R, yaw: 0 },
    { t: 0.28, e: 'out', L: left(36, -126, 0.42, -40), chest: [12, 54, 0], hr: [4, 30, 0] },
    { t: 0.6, e: 'whip', L: left(36, 96, 0.52, 44), chest: [12, -44, 0], hr: [4, -26, 0], hips: [0, -0.13, -0.14], ...LUNGE_L },
    { t: 0.46, e: 'out', R: sw(200, -96, 0.42, -34) }, { t: 0.86, e: 'whip', R: sw(200, 88, 0.52, 40), chest: [8, -56, 0] },
    { t: 1, e: 'out', L: left(36, 106, 0.5, 48), R: sw(200, 98, 0.5, 44), chest: [8, -58, 0], hips: [0, -0.1, -0.12] },
  ].sort((a, b) => a.t - b.t) as Key[] },
  slash3: { dur: 0.46, hit: 0.42, keys: [
    { t: 0, e: 'out', yaw: 0, R: sw(4, -84, 0.44, -34), L: left(184, -60, 0.4, -40), grip: 0, fL: 'grip', chest: [14, -40, 0], hr: [6, -26, 0], head: [6, 0, 0], hips: [0, -0.12, 0], ...WIDE },
    { t: 0.2, e: 'out', yaw: -24, R: sw(4, -96, 0.44, -38), L: left(184, -70, 0.4, -44) },
    { t: 0.82, e: 'io', yaw: 720, R: sw(10, 64, 0.56, 30), L: left(176, 96, 0.56, 30), chest: [10, 24, 0], hr: [6, 10, 0], hips: [0, -0.16, -0.06], FL: [-0.18, 0.1, 30], FR: [0.18, -0.12, -10] },
    { t: 1, e: 'out', yaw: 720, R: sw(10, 72, 0.54, 34), L: left(176, 104, 0.54, 34) },
  ] },
  // Both fangs cross in an X.
  slash4: { dur: 0.44, keys: [
    { t: 0, e: 'out', R: sw(58, -120, 0.42, -40, [0.12, 0.02, 0]), L: left(58, -120, 0.42, -40, [-0.12, 0.02, 0]), grip: 0, fL: 'grip', chest: [-12, 0, 0], hr: [-6, 0, 0], head: [4, 0, 0], hips: [0, 0.0, 0.04], ...LUNGE_L, yaw: 0 },
    { t: 0.34, e: 'out', R: sw(58, -138, 0.4, -46, [0.12, 0.04, 0]), L: left(58, -138, 0.4, -46, [-0.12, 0.04, 0]), chest: [-20, 0, 0], hips: [0, 0.1, 0.02], FL: [-0.13, 0.02, 8, 0.2, 40], FR: [0.13, 0.2, -10, 0.14, 50] },
    { t: 0.62, e: 'whip', R: sw(58, 74, 0.52, 36, [0.06, -0.06, 0]), L: left(58, 74, 0.52, 36, [-0.06, -0.06, 0]), chest: [40, 0, 0], hr: [18, 0, 0], head: [16, 0, 0], hips: [0, -0.24, -0.18], ...LUNGE_R },
    { t: 1, e: 'out', R: sw(58, 84, 0.5, 42, [0.06, -0.06, 0]), L: left(58, 84, 0.5, 42, [-0.06, -0.06, 0]), chest: [36, 0, 0], hips: [0, -0.2, -0.16] },
  ] },
  heavyCharge: hold({ R: at(-0.12, 0.04, -0.34, [-0.55, 0.82, 0.1], [-0.4, -0.2, -0.9]), L: at(0.12, 0.0, -0.38, [0.55, 0.82, 0.1], [0.4, -0.2, -0.9]), grip: 0, fL: 'grip', chest: [30, 0, 0], hr: [14, 0, 0], head: [2, 0, 0], hips: [0, -0.3, 0.06], ...LUNGE_L }, { dur: 0.5, shake: 1, upper: false, glow: 'both' }),
  heavy: { dur: 0.78, hit: 0.34, keys: [
    { t: 0, e: 'out', yaw: 0, R: sw(20, -90, 0.42, -36), L: left(200, -76, 0.42, -36), grip: 0, fL: 'grip', chest: [24, -44, 0], hr: [10, -26, 0], head: [6, 0, 0], hips: [0, -0.2, 0.02], ...WIDE },
    { t: 0.18, e: 'out', yaw: -40, hips: [0, -0.26, 0] },
    { t: 0.66, e: 'io', yaw: 1080, R: sw(6, 70, 0.57, 26), L: left(188, 80, 0.57, 26), chest: [8, 20, 0], hips: [0, 0.3, -0.1], FL: [-0.12, 0.08, 10, 0.4, 50], FR: [0.1, 0.16, -10, 0.52, 70] },
    { t: 0.86, e: 'in', yaw: 1080, R: sw(76, 78, 0.52, 34, [0.08, -0.08, 0]), L: left(76, 78, 0.52, 34, [-0.08, -0.08, 0]), chest: [48, 0, 0], hr: [22, 0, 0], hips: [0, -0.34, -0.14], ...LUNGE_L },
    { t: 1, e: 'out', yaw: 1080, chest: [40, 0, 0], hips: [0, -0.28, -0.12] },
  ] },
  airSlash: { dur: 0.42, hit: 0.4, keys: [
    { t: 0, e: 'out', flip: 0, R: sw(70, -120, 0.42, -30, [0.1, 0, 0]), L: left(70, -120, 0.42, -30, [-0.1, 0, 0]), grip: 0, fL: 'grip', chest: [-10, 0, 0], hips: [0, 0, 0] },
    { t: 0.85, e: 'io', flip: 360, R: sw(70, 70, 0.54, 30, [0.1, 0, 0]), L: left(70, 70, 0.54, 30, [-0.1, 0, 0]), chest: [36, 0, 0] }, { t: 1, flip: 360 },
  ] },
  plunge: { ...plunge(at(0.22, 0.3, -0.12, [0.1, 0.4, 0.9], [0, 0.9, -0.4]), at(0.14, -0.3, -0.3, [0.05, -1, -0.2], [0, 0.2, -1]), { grip: 0, L: at(-0.22, 0.3, -0.12, [-0.1, 0.4, 0.9], [0, 0.9, -0.4]) }), keys: [...plunge(at(0.22, 0.3, -0.12, [0.1, 0.4, 0.9], [0, 0.9, -0.4]), at(0.14, -0.3, -0.3, [0.05, -1, -0.2], [0, 0.2, -1]), { grip: 0, L: at(-0.22, 0.3, -0.12, [-0.1, 0.4, 0.9], [0, 0.9, -0.4]) }).keys, { t: 0.61, e: 'in', L: at(-0.14, -0.3, -0.3, [-0.05, -1, -0.2], [0, 0.2, -1]) }] },
  guard: hold({ R: at(-0.06, 0.02, -0.38, [-0.6, 0.78, -0.12], [-0.2, 0, -1]), L: at(0.06, 0.0, -0.42, [0.6, 0.78, -0.12], [0.2, 0, -1]), grip: 0, fL: 'grip', chest: [14, 0, 0], hr: [6, 0, 0], head: [6, 0, 0], hips: [0, -0.16, 0.04], ...LUNGE_L }),
  parry: { dur: 0.32, hit: 0.18, in: 0.03, keys: [
    { t: 0, e: 'out', R: at(-0.06, 0.02, -0.38, [-0.6, 0.78, -0.12], [-0.2, 0, -1]), L: at(0.06, 0.0, -0.42, [0.6, 0.78, -0.12], [0.2, 0, -1]), grip: 0, fL: 'grip', chest: [18, 0, 0], hips: [0, -0.14, 0], ...LUNGE_L },
    { t: 0.36, e: 'snap', R: at(0.44, 0.1, -0.22, [0.7, 0.65, 0], [0.7, -0.6, -0.3]), L: at(-0.44, 0.1, -0.22, [-0.7, 0.65, 0], [-0.7, -0.6, -0.3]), chest: [-14, 0, 0], head: [2, 0, 0], hips: [0, -0.08, -0.1] },
    { t: 1, e: 'out', R: at(0.42, 0.0, -0.2, [0.7, 0.6, 0.1], [0.7, -0.6, -0.3]), L: at(-0.42, 0.0, -0.2, [-0.7, 0.6, 0.1], [-0.7, -0.6, -0.3]), chest: [-6, 0, 0] },
  ] },
  dashSlash: { dur: 0.42, hit: 0.42, keys: [
    { t: 0, e: 'out', R: sw(180, -70, 0.36, -50, [0, -0.1, 0]), L: left(180, -70, 0.36, -50, [0, -0.06, 0]), grip: 0, fL: 'grip', chest: [52, 0, 0], hr: [26, 0, 0], head: [8, 0, 0], hips: [0, -0.28, 0], FL: [-0.1, -0.34, 4, 0.05], FR: [0.12, 0.44, -10, 0.08, 58] },
    { t: 0.24, e: 'out', chest: [58, 0, 0], R: sw(180, -76, 0.34, -54, [0, -0.1, 0]), L: left(180, -76, 0.34, -54, [0, -0.06, 0]) },
    { t: 0.6, e: 'whip', R: sw(180, 122, 0.56, 24), L: left(180, 122, 0.56, 24), chest: [34, 0, 0], hips: [0, -0.32, -0.2], FR: [0.14, -0.56, -8], FL: [-0.16, 0.54, 40, 0.05, 50] },
    { t: 1, e: 'out', R: sw(180, 134, 0.54, 28), L: left(180, 134, 0.54, 28), chest: [26, 0, 0], hips: [0, -0.26, -0.16] },
  ] },
  execute: { dur: 1.1, hit: 0.54, keys: [
    { t: 0, e: 'out', R: at(0.26, -0.2, -0.26, [0, 0.4, -0.9], [0, -0.9, -0.4]), L: at(-0.26, -0.2, -0.26, [0, 0.4, -0.9], [0, -0.9, -0.4]), grip: 0, fL: 'grip', chest: [6, 0, 0], head: [16, 0, 0], hips: [0, -0.06, 0], ...WIDE },
    { t: 0.42, e: 'io', R: at(-0.16, 0.06, -0.3, [-0.8, 0.5, 0.2], [-0.4, -0.4, -0.8]), L: at(0.16, 0.1, -0.26, [0.8, 0.5, 0.2], [0.4, -0.4, -0.8]), chest: [16, 0, 0], head: [12, 0, 6], hips: [0, -0.16, 0.06] },
    { t: 0.6, e: 'snap', R: at(0.5, -0.02, -0.2, [0.85, 0.2, -0.3], [0.3, -0.2, 0.9]), L: at(-0.5, -0.02, -0.2, [-0.85, 0.2, -0.3], [-0.3, -0.2, 0.9]), chest: [-12, 0, 0], hr: [-6, 0, 0], head: [6, 0, 0], hips: [0, -0.1, -0.2], ...LUNGE_L },
    { t: 1, e: 'io', R: at(0.36, -0.44, -0.08, [0.4, -0.5, -0.7], [0, -0.7, 0.6]), L: at(-0.36, -0.44, -0.08, [-0.4, -0.5, -0.7], [0, -0.7, 0.6]), chest: [4, 0, 0], head: [10, 0, 0] },
  ] },
};

/** A thrust: both hands on the shaft, drawn back and driven through. */
const thrust = (dur: number, y: number, o: { twist?: number; from?: number; reach?: number; tail?: Key[]; def?: Partial<ClipDef> } = {}): ClipDef => ({ dur, hit: 0.46, keys: [
  { t: 0, e: 'out', yaw: 0, R: at(0.27, -0.3, 0.1, [-0.2, 0.06 + y * 0.3, -0.98], [0, -1, 0]), grip: 1, gripAt: -0.46, fL: 'grip', slide: -0.08, chest: [8, (o.from ?? -46) * 0.8, 0], hr: [4, -26, 0], head: [4, 0, 0], hips: [0, -0.1, 0.08], ...LUNGE_L, elR: 0.3 },
  { t: 0.3, e: 'out', R: at(0.28, -0.26, 0.2, [-0.24, 0.04 + y * 0.3, -0.98], [0, -1, 0]), slide: -0.12, chest: [6, o.from ?? -56, 0], hr: [4, -34, 0], hips: [0, -0.15, 0.14] },
  { t: 0.5, e: 'snap', R: at(0.06, -0.12 + y * 0.25, -0.5, [-0.05, y, -1], [0, -1, 0]), gripAt: -0.12, slide: 0.18, chest: [20, 38 + (o.twist ?? 0), 0], hr: [10, 22, 0], hips: [0, -0.2, -0.26 - (o.reach ?? 0)], FL: [-0.13, -0.5 - (o.reach ?? 0), 6], FR: [0.17, 0.44, -46, 0.03, 34] },
  { t: 1, e: 'io', R: at(0.12, -0.18 + y * 0.2, -0.36, [-0.08, y * 0.8, -1], [0, -1, 0]), gripAt: -0.24, slide: 0.08, chest: [16, 20, 0], hr: [8, 12, 0], hips: [0, -0.16, -0.18 - (o.reach ?? 0)] },
  ...(o.tail ?? []),
], ...o.def });
const spear: AttackSet = {
  slash1: thrust(0.38, 0.02),
  slash2: thrust(0.34, 0.26, { twist: 14, from: -40 }),
  slash3: cut({ dur: 0.46, rho: 184, from: -110, to: 112, gripAt: 0.4, r0: 0.42, r1: 0.54, lag0: -30, lag1: 30, twist: 0.5, drop: 0.2, step: -1, bend: 18 }),
  // Twirl over the head, then the shaft comes down.
  slash4: { dur: 0.56, keys: [
    { t: 0, e: 'out', yaw: 0, R: sw(20, -100, 0.3, -20, [0.1, 0.34, -0.05]), grip: 0, fL: 'claw', L: at(-0.3, 0.1, -0.3, [0.5, 0.8, 0], [0, 0.5, -0.8]), chest: [-4, -20, 0], hr: [0, -12, 0], head: [2, 0, 0], hips: [0, -0.04, 0.04], ...WIDE },
    { t: 0.42, e: 'io', R: sw(60, -140, 0.34, 330, [0.06, 0.24, -0.02]), chest: [-18, -26, 0], hips: [0, 0.06, 0.03], FL: [-0.13, 0.0, 8, 0.12, 40] },
    { t: 0.66, e: 'whip', R: sw(84, 62, 0.54, 372, [0.04, -0.04, 0]), chest: [44, 14, 0], hr: [20, 8, 0], head: [18, 0, 0], hips: [0, -0.26, -0.2], ...LUNGE_L, L: at(-0.42, 0, 0.1, [0.3, 0.8, 0.2], [-0.8, 0, 0.3]) },
    { t: 1, e: 'out', R: sw(84, 66, 0.52, 374, [0.04, -0.04, 0]), chest: [40, 16, 0], hips: [0, -0.22, -0.18] },
  ] },
  heavyCharge: hold({ R: at(0.32, -0.2, 0.3, [-0.26, 0.02, -0.97], [0, -1, 0]), grip: 1, gripAt: -0.5, fL: 'grip', slide: -0.2, chest: [16, -76, 0], hr: [8, -46, 0], head: [4, 6, 0], hips: [0, -0.3, 0.2], FL: [-0.14, -0.42, 6], FR: [0.18, 0.42, -54, 0.02, 20], elR: 0.5 }, { dur: 0.6, shake: 1, upper: false, glow: 'R' }),
  heavy: thrust(0.7, 0.0, { from: -78, reach: 0.22, twist: 14, def: { hit: 0.42 } }),
  airSlash: cut({ dur: 0.44, rho: 62, from: -140, to: 96, spin: 360, gripAt: 0.4, r1: 0.52, lag0: -40, lag1: 24 }),
  plunge: plunge(at(0.14, 0.36, -0.1, [0, -0.9, -0.35], [0, 0.35, -0.9]), at(0.06, -0.12, -0.32, [0, -1, -0.06], [0, 0.06, -1]), { gripAt: -0.36 }),
  guard: hold({ R: at(0.28, 0.06, -0.36, [-0.96, 0.24, 0], [0, 0, -1]), grip: 1, gripAt: -0.54, fL: 'grip', slide: -0.4, chest: [12, 0, 0], hr: [6, -8, 0], head: [6, 0, 0], hips: [0, -0.16, 0.05], ...LUNGE_L }),
  parry: { dur: 0.36, hit: 0.2, in: 0.03, keys: [
    { t: 0, e: 'out', R: sw(200, -40, 0.38, -50, [0.05, 0.02, -0.05]), grip: 1, gripAt: -0.4, fL: 'grip', chest: [14, 24, 0], hips: [0, -0.14, 0.02], ...LUNGE_L },
    { t: 0.4, e: 'snap', R: sw(200, 48, 0.44, 60, [0.05, 0.04, -0.05]), chest: [-4, -34, -6], hr: [0, -18, 0], hips: [0, -0.08, -0.1] },
    { t: 1, e: 'out', R: sw(200, 52, 0.42, 66, [0.05, 0.02, -0.05]), chest: [0, -28, -4] },
  ] },
  dashSlash: thrust(0.44, -0.02, { from: -64, reach: 0.18, twist: 8 }),
  execute: { dur: 1.15, hit: 0.56, keys: [
    { t: 0, e: 'out', R: at(0.26, -0.2, -0.1, [-0.1, 0.8, -0.5], [0, -0.5, -0.8]), grip: 1, gripAt: -0.4, fL: 'grip', chest: [4, -20, 0], hr: [2, -12, 0], head: [16, 0, 0], hips: [0, -0.06, 0.02], ...WIDE },
    { t: 0.44, e: 'io', R: at(0.22, 0.42, -0.02, [-0.1, -0.62, -0.78], [0, 0.78, -0.62]), gripAt: -0.42, slide: -0.2, chest: [-22, -30, 6], hr: [-8, -18, 0], head: [22, 4, 0], hips: [0, 0.02, 0.06] },
    { t: 0.6, e: 'in', R: at(0.08, -0.26, -0.42, [-0.04, -0.72, -0.7], [0, 0.7, -0.72]), slide: 0.12, chest: [50, 14, 0], hr: [24, 8, 0], head: [24, 0, 0], hips: [0, -0.32, -0.2], ...LUNGE_L },
    { t: 0.8, e: 'out', hips: [0, -0.34, -0.2] },
    { t: 1, e: 'back', R: at(0.24, -0.24, -0.16, [-0.1, 0.9, -0.3], [0, -0.3, -0.9]), slide: 0, chest: [4, -10, 0], hr: [2, -6, 0], head: [8, 0, 0], hips: [0, -0.06, -0.04] },
  ] },
};

const scythe: AttackSet = {
  slash1: cut({ dur: 0.5, rho: 12, from: -140, to: 106, ws: 0.36, we: 0.74, gripAt: 0.46, r0: 0.4, r1: 0.55, lag0: -34, lag1: 40, twist: 0.6, drop: 0.18, bend: 16, reach: 0.14 }),
  slash2: cut({ dur: 0.48, rho: 194, from: -124, to: 124, ws: 0.34, we: 0.74, gripAt: 0.46, r0: 0.42, r1: 0.55, lag0: -30, lag1: 38, twist: 0.58, drop: 0.16, step: -1 }),
  // Low reaping spin.
  slash3: cut({ dur: 0.52, rho: 0, from: -110, to: 92, spin: 360, ws: 0.24, we: 0.76, gripAt: 0.4, r0: 0.46, r1: 0.58, lag0: -40, lag1: 26, drop: 0.3, bend: 30, c0: [0.05, -0.2, 0], c1: [0.05, -0.24, 0] }),
  // Hooked over the top and dragged back.
  slash4: cut({ dur: 0.54, rho: 74, from: -150, to: 64, ws: 0.4, we: 0.68, gripAt: 0.44, r0: 0.36, r1: 0.55, lag0: -30, lag1: 12, bend: 30, drop: 0.22, extra: [{ t: 0.86, e: 'in', slide: -0.1 }, { t: 0, slide: 0 }] }),
  heavyCharge: hold({ R: sw(14, -160, 0.36, -38, [0.06, 0.02, 0.02]), grip: 1, gripAt: 0.46, fL: 'grip', chest: [6, -82, 6], hr: [2, -48, 0], head: [4, 8, 0], hips: [0, -0.26, 0.12], FL: [-0.18, -0.34, 10], FR: [0.2, 0.32, -60] }, { dur: 0.7, shake: 1, upper: false, glow: 'R' }),
  heavy: cut({ dur: 0.84, rho: 16, from: -150, to: 112, spin: 720, ws: 0.26, we: 0.8, gripAt: 0.4, r0: 0.42, r1: 0.6, lag0: -38, lag1: 34, drop: 0.24, bend: 18, twist: 0.35 }),
  airSlash: cut({ dur: 0.46, rho: 66, from: -140, to: 96, spin: 360, gripAt: 0.44, r1: 0.54, lag0: -34, lag1: 26 }),
  plunge: plunge(at(0.1, 0.36, -0.1, [0, 0.5, 0.86], [0, 0.86, -0.5]), at(0.08, -0.18, -0.4, [0, -0.25, -1], [0, -1, 0.25]), { gripAt: 0.42 }),
  guard: hold({ R: at(0.22, 0.06, -0.36, [-0.62, 0.78, -0.05], [-0.7, -0.5, -0.4]), grip: 1, gripAt: 0.5, fL: 'grip', chest: [12, 0, 0], hr: [6, 0, 0], head: [6, 0, 0], hips: [0, -0.16, 0.05], ...LUNGE_L }),
  parry: { ...greatsword.parry, keys: greatsword.parry.keys.map((k) => (k.t === 0 ? { ...k, gripAt: 0.46 } : k)) },
  dashSlash: cut({ dur: 0.5, rho: 172, from: -120, to: 128, ws: 0.3, we: 0.7, gripAt: 0.46, r1: 0.57, lag0: -36, lag1: 30, twist: 0.6, drop: 0.28, bend: 34, reach: 0.24 }),
  execute: { dur: 1.2, hit: 0.58, keys: [
    { t: 0, e: 'out', R: at(0.2, -0.2, -0.3, [0.3, 0.9, 0], [-0.9, 0.2, -0.4]), grip: 1, gripAt: 0.44, fL: 'grip', chest: [6, -20, 0], head: [16, 0, 0], hips: [0, -0.06, 0], ...WIDE },
    { t: 0.46, e: 'io', R: sw(8, -150, 0.4, -40, [0.05, 0.02, 0]), chest: [-4, -70, 6], hr: [0, -40, 0], head: [12, 10, 0], hips: [0, -0.1, 0.08] },
    { t: 0.66, e: 'whip', R: sw(8, 110, 0.58, 36), chest: [22, 58, 0], hr: [10, 34, 0], head: [10, 4, 0], hips: [0, -0.26, -0.16], ...LUNGE_R },
    { t: 1, e: 'out', R: sw(8, 118, 0.56, 42), chest: [16, 62, 0], hips: [0, -0.2, -0.14] },
  ] },
};

const hammer: AttackSet = {
  slash1: cut({ dur: 0.52, rho: 18, from: -150, to: 98, ws: 0.4, we: 0.74, gripAt: 0.34, r0: 0.36, r1: 0.54, lag0: -44, lag1: 34, twist: 0.58, drop: 0.16, reach: 0.2 }),
  // Golfed upwards from the ground.
  slash2: cut({ dur: 0.5, rho: 248, from: -72, to: 124, ws: 0.36, we: 0.72, gripAt: 0.34, r0: 0.5, r1: 0.52, lag0: -26, lag1: 34, bend: 8, drop: 0.2, step: -1 }),
  slash3: cut({ dur: 0.56, rho: 6, from: -120, to: 94, spin: 360, ws: 0.3, we: 0.78, gripAt: 0.32, r1: 0.57, lag0: -46, lag1: 28, drop: 0.2, bend: 16 }),
  slash4: cut({ dur: 0.56, rho: 90, from: -165, to: 64, ws: 0.44, we: 0.68, gripAt: 0.34, r0: 0.32, r1: 0.54, lag0: -52, lag1: 6, bend: 34, drop: 0.28, reach: 0.18, twist: 0.3 }),
  heavyCharge: { ...greatsword.heavyCharge, dur: 0.9 },
  heavy: cut({ dur: 0.95, rho: 90, from: -180, to: 66, ws: 0.44, we: 0.66, gripAt: 0.34, r0: 0.3, r1: 0.55, lag0: -60, lag1: 4, hop: 0.6, bend: 44, drop: 0.38, reach: 0.24, c0: [0.03, 0.05, 0] }),
  airSlash: { ...greatsword.airSlash, dur: 0.52 },
  plunge: plunge(at(0.06, 0.3, -0.06, [0, 0.1, 1], [0, 1, -0.1]), at(0.05, -0.3, -0.42, [0, -0.7, -0.7], [0, -0.7, 0.7]), { gripAt: 0.32 }),
  guard: hold({ R: at(0.24, 0.02, -0.36, [-0.86, 0.5, 0], [0, 0, -1]), grip: 1, gripAt: 0.42, fL: 'grip', slide: -0.2, chest: [16, 0, 0], hr: [8, 0, 0], head: [8, 0, 0], hips: [0, -0.2, 0.06], ...LUNGE_L }),
  parry: { ...greatsword.parry, dur: 0.42 },
  dashSlash: cut({ dur: 0.54, rho: 10, from: -130, to: 96, ws: 0.34, we: 0.7, gripAt: 0.34, r1: 0.56, lag0: -46, lag1: 30, twist: 0.5, bend: 30, drop: 0.24, reach: 0.28 }),
  execute: { ...greatsword.execute, dur: 1.25 },
};

const BACK_ARM = at(-0.14, -0.38, 0.18, [0.85, 0.2, 0], [0.6, -0.4, 0.2]), FLING = at(-0.44, 0.06, 0.16, [0.2, 0.8, 0.3], [-0.85, 0.3, 0.3]);
/** Lunge: arm first, then the body, then the back foot. */
const lunge = (dur: number, y: number, o: { reach?: number; roll?: number; def?: Partial<ClipDef> } = {}): ClipDef => ({ dur, hit: 0.42, keys: [
  { t: 0, e: 'out', yaw: 0, R: at(0.2, -0.16 + y * 0.1, -0.2, [-0.12, 0.12 + y * 0.4, -1], [0, -1, -0.1]), L: BACK_ARM, fL: 'fist', grip: 0, chest: [4, 26, 0], hr: [2, 18, 0], head: [3, 0, 0], hips: [0, -0.08, 0.08], ...LUNGE_R, slide: 0 },
  { t: 0.26, e: 'out', R: at(0.24, -0.12 + y * 0.1, -0.1, [-0.14, 0.14 + y * 0.4, -1], [0, -1, -0.1]), chest: [0, 34, 0], hips: [0, -0.12, 0.13] },
  { t: 0.46, e: 'snap', R: at(0.1, 0.0 + y * 0.28, -0.62, [-0.02, y * 0.5, -1], [o.roll ?? 0, -1, 0]), L: FLING, fL: 'open', chest: [26, -46, 0], hr: [12, -28, 0], hips: [0, -0.26, -0.3 - (o.reach ?? 0)], FR: [0.12, -0.6 - (o.reach ?? 0), -4], FL: [-0.17, 0.44, 52, 0.03, 34] },
  { t: 0.7, e: 'out', R: at(0.1, 0.0 + y * 0.28, -0.6, [-0.02, y * 0.5, -1], [o.roll ?? 0, -1, 0]) },
  { t: 1, e: 'io', R: at(0.18, -0.08 + y * 0.2, -0.46, [-0.08, 0.1 + y * 0.4, -1], [0, -1, -0.1]), chest: [16, -30, 0], hr: [8, -20, 0], hips: [0, -0.18, -0.2 - (o.reach ?? 0) * 0.8] },
], ...o.def });
const jabs = (n: number): Key[] => Array.from({ length: n }, (_, i): Key[] => {
  const t = 0.16 + (i / n) * 0.74, d = 0.74 / n, y = [0.1, -0.16, 0.2, -0.04, 0.12, -0.2][i % 6], x = [0.16, 0.06, 0.12, 0.2, 0.02, 0.1][i % 6];
  return [{ t, e: 'io', R: at(0.24, -0.12, -0.18, [-0.1, 0.1, -1], [0, -1, 0]), chest: [8, 6, 0] }, { t: t + d * 0.45, e: 'snap', R: at(x, -0.04 + y, -0.6, [x * -0.4, y * 0.6, -1], [0, -1, 0]), chest: [20, -36, 0] }];
}).flat();
const rapier: AttackSet = {
  slash1: lunge(0.34, 0),
  slash2: lunge(0.32, 0.36, { roll: 0.5 }),
  slash3: cut({ dur: 0.34, rho: 150, from: -84, to: 88, r0: 0.4, r1: 0.52, lag0: -40, lag1: 40, twist: 0.3, step: 1, oneHand: BACK_ARM }),
  slash4: { dur: 0.5, hit: 0.24, keys: [
    { t: 0, e: 'out', yaw: 0, R: at(0.24, -0.12, -0.18, [-0.1, 0.1, -1], [0, -1, 0]), L: BACK_ARM, fL: 'fist', grip: 0, chest: [6, 14, 0], hr: [4, 10, 0], head: [3, 0, 0], hips: [0, -0.12, 0.02], ...LUNGE_R },
    ...jabs(4), { t: 0.5, hips: [0, -0.16, -0.12] }, { t: 1, e: 'io', R: at(0.16, -0.06, -0.52, [-0.06, 0.1, -1], [0, -1, 0]), chest: [16, -30, 0], hr: [8, -18, 0], hips: [0, -0.18, -0.2] },
  ] },
  heavyCharge: hold({ R: at(0.26, 0.1, 0.04, [-0.2, -0.04, -1], [-0.9, 0.3, 0.1]), L: at(-0.12, 0.02, -0.52, [0.7, 0.6, 0], [0, 0.15, -1]), fL: 'sign', chest: [4, -58, 0], hr: [2, -36, 0], head: [4, 4, 4], hips: [0, -0.22, 0.16], FL: [-0.13, -0.38, 4], FR: [0.17, 0.32, -56], elR: 0.9 }, { dur: 0.55, shake: 0.7, upper: false, glow: 'both' }),
  heavy: lunge(0.64, 0.02, { reach: 0.3, def: { hit: 0.4 } }),
  airSlash: { ...lunge(0.38, -0.5), keys: [...lunge(0.38, -0.5).keys] },
  plunge: plunge(at(0.2, 0.34, -0.1, [-0.05, -0.6, -0.8], [0, 0.8, -0.6]), at(0.08, -0.28, -0.4, [0, -1, -0.2], [0, 0.2, -1]), { grip: 0, L: FLING, fL: 'open' }),
  guard: hold({ R: at(0.14, 0.0, -0.4, [-0.24, 0.96, -0.12], [-0.6, -0.1, -0.8]), L: BACK_ARM, fL: 'fist', grip: 0, chest: [6, 24, 0], hr: [2, 16, 0], head: [2, 0, 0], hips: [0, -0.1, 0.05], ...LUNGE_R }),
  parry: { dur: 0.32, hit: 0.2, in: 0.03, keys: [
    { t: 0, e: 'out', R: sw(170, -50, 0.4, -30, [0.05, 0, -0.08]), L: BACK_ARM, fL: 'fist', grip: 0, chest: [8, 20, 0], hips: [0, -0.1, 0], ...LUNGE_R },
    { t: 0.4, e: 'snap', R: sw(216, 44, 0.5, 34, [0.08, 0.02, -0.08]), chest: [-6, -16, -8], hips: [0, -0.06, -0.08], head: [-4, 0, -4] },
    { t: 1, e: 'out', R: sw(216, 50, 0.48, 40, [0.08, 0, -0.08]), chest: [-2, -12, -6] },
  ] },
  dashSlash: lunge(0.42, -0.02, { reach: 0.24 }),
  execute: { dur: 1.05, hit: 0.54, keys: [
    // A salute, then one clean thrust.
    { t: 0, e: 'out', R: at(0.06, -0.02, -0.26, [0, 1, -0.05], [-1, 0, 0]), L: BACK_ARM, fL: 'fist', grip: 0, chest: [0, 0, 0], head: [6, 0, 0], hips: [0, -0.03, 0], ...WIDE },
    { t: 0.4, e: 'io', R: at(0.28, 0.1, 0.06, [-0.18, -0.08, -1], [-0.9, 0.3, 0.1]), chest: [2, -50, 0], hr: [2, -30, 0], head: [8, 6, 0], hips: [0, -0.16, 0.12], elR: 0.8 },
    { t: 0.58, e: 'snap', R: at(0.06, -0.02, -0.62, [0, -0.02, -1], [0, -1, 0]), L: FLING, fL: 'open', chest: [28, -40, 0], hr: [14, -24, 0], hips: [0, -0.28, -0.34], FR: [0.12, -0.66, -4], FL: [-0.17, 0.44, 52, 0.03, 34], elR: 0 },
    { t: 0.82, e: 'out', hips: [0, -0.29, -0.34] },
    { t: 1, e: 'io', R: at(0.34, -0.42, -0.16, [0.4, -0.6, -0.7], [0, -0.7, 0.6]), L: BACK_ARM, chest: [2, 0, 0], hr: [0, 0, 0], head: [8, 0, 0], hips: [0, -0.05, -0.1] },
  ] },
};

const CLAW = (rho: number, th: number, r = 0.5) => sw(rho, th, r, -88), CLAW_L = (rho: number, th: number, r = 0.5) => left(rho, th, r, -88);
const unarmed: AttackSet = {
  slash1: { ...cut({ dur: 0.4, rho: 38, from: -120, to: 84, r1: 0.55, lag0: -88, lag1: -80, twist: 0.6, bend: 24, drop: 0.14, oneHand: at(-0.3, -0.2, -0.2, [0.3, 0.8, -0.2], [0, 0.4, -0.9]), extra: [{ t: 0.05, fR: 'claw' }] }) },
  slash2: { dur: 0.4, keys: [
    { t: 0, e: 'out', yaw: 0, L: CLAW_L(38, -104, 0.44), R: at(0.3, -0.2, -0.2, [-0.3, 0.8, -0.2], [0, 0.4, -0.9]), fR: 'claw', fL: 'claw', grip: 0, chest: [20, 40, 0], hr: [8, 24, 0], head: [6, 0, 0], hips: [0, -0.1, 0.04], ...LUNGE_R },
    { t: 0.32, e: 'out', L: CLAW_L(38, -120, 0.44), chest: [20, 54, 0], hr: [8, 32, 0] },
    { t: 0.66, e: 'whip', L: CLAW_L(38, 84, 0.55), chest: [26, -48, 0], hr: [10, -28, 0], hips: [0, -0.2, -0.18], ...LUNGE_L }, { t: 1, e: 'out', L: CLAW_L(38, 92, 0.52), chest: [22, -52, 0] },
  ] },
  slash3: { dur: 0.46, keys: [
    { t: 0, e: 'out', yaw: 0, R: CLAW(70, -110, 0.46), L: CLAW_L(70, -110, 0.46), fR: 'claw', fL: 'claw', grip: 0, chest: [-14, 0, 0], hr: [-6, 0, 0], head: [-6, 0, 0], hips: [0, 0, 0.05], ...WIDE },
    { t: 0.38, e: 'out', R: CLAW(70, -128, 0.46), L: CLAW_L(70, -128, 0.46), chest: [-24, 0, 0], hips: [0, 0.03, 0.06] },
    { t: 0.64, e: 'whip', R: CLAW(76, 70, 0.55), L: CLAW_L(76, 70, 0.55), chest: [54, 0, 0], hr: [24, 0, 0], head: [16, 0, 0], hips: [0, -0.26, -0.18], ...LUNGE_L }, { t: 1, e: 'out', chest: [48, 0, 0], hips: [0, -0.22, -0.16] },
  ] },
  slash4: { dur: 0.5, hit: 0.5, keys: [
    // Turning back-kick.
    { t: 0, e: 'out', yaw: 0, chest: [10, -30, 0], hr: [4, -20, 0], head: [4, 0, 0], hips: [0, -0.1, 0], ...WIDE, R: at(0.24, -0.16, -0.28, [-0.3, 0.9, 0], [0, 0.3, -1]), L: at(-0.2, -0.12, -0.34, [0.3, 0.9, 0], [0, 0.3, -1]), fR: 'fist', fL: 'fist', grip: 0 },
    { t: 0.3, e: 'in', yaw: 150, hips: [0, -0.08, 0], chest: [20, 0, 0], FL: [-0.08, 0, 10], FR: [0.1, 0.1, 0, 0.34, 20] },
    { t: 0.52, e: 'snap', yaw: 186, hips: [0.04, -0.02, -0.02], hr: [48, 0, 0], chest: [66, 0, 0], head: [40, 50, 0], FR: [0.1, 0.8, 0, 0.92, -4], R: at(0.4, -0.2, 0.0, [0.2, 0.8, 0], [0.5, -0.5, -0.6]), L: at(-0.4, -0.2, 0.0, [-0.2, 0.8, 0], [-0.5, -0.5, -0.6]) },
    { t: 1, e: 'io', yaw: 360, hips: [0, -0.1, 0], hr: [6, -10, 0], chest: [14, -16, 0], head: [4, 0, 0], FL: [-0.14, 0.18, 30], FR: [0.14, -0.2, -10] },
  ] },
  heavyCharge: hold({ R: at(0.3, -0.36, 0.06, [0.2, 0.3, -0.9], [0.2, 1, 0.2]), L: at(-0.3, -0.36, 0.06, [-0.2, 0.3, -0.9], [-0.2, 1, 0.2]), fR: 'claw', fL: 'claw', grip: 0, chest: [34, 0, 0], hr: [16, 0, 0], head: [2, 0, 0], hips: [0, -0.3, 0.06], ...LUNGE_L }, { dur: 0.6, shake: 1.2, upper: false, glow: 'both' }),
  heavy: { dur: 0.8, hit: 0.54, keys: [
    { t: 0, e: 'out', R: at(0.14, 0.38, -0.04, [-0.6, 0.4, 0.5], [0, 0.9, 0.3]), L: at(-0.14, 0.38, -0.04, [0.6, 0.4, 0.5], [0, 0.9, 0.3]), fR: 'fist', fL: 'fist', grip: 0, chest: [-20, 0, 0], hr: [-8, 0, 0], head: [-8, 0, 0], hips: [0, -0.06, 0.06], ...WIDE },
    { t: 0.4, e: 'out', chest: [-30, 0, 0], hips: [0, 0.32, 0], FL: [-0.12, 0.1, 8, 0.36, 50], FR: [0.12, 0.16, -8, 0.42, 60] },
    { t: 0.55, e: 'in', R: at(0.07, -0.5, -0.36, [-0.8, 0.2, -0.4], [0, -0.8, -0.5]), L: at(-0.07, -0.5, -0.36, [0.8, 0.2, -0.4], [0, -0.8, -0.5]), chest: [62, 0, 0], hr: [32, 0, 0], head: [26, 0, 0], hips: [0, -0.42, -0.1], ...KNEEL },
    { t: 1, e: 'io', chest: [50, 0, 0], hips: [0, -0.36, -0.08] },
  ] },
  airSlash: cut({ dur: 0.4, rho: 60, from: -120, to: 84, r1: 0.55, lag0: -88, lag1: -80, spin: 360, oneHand: OUT_L, extra: [{ t: 0.05, fR: 'claw' }] }),
  plunge: plunge(at(0.12, 0.36, -0.08, [-0.6, 0.4, 0.5], [0, 0.9, 0.3]), at(0.08, -0.34, -0.36, [-0.8, 0.2, 0.2], [0, -1, -0.2]), { grip: 0, L: at(-0.3, 0.0, 0.1, [0.4, 0.6, 0.4], [-0.6, 0.2, 0.4]), fR: 'fist' }),
  guard: hold({ R: at(0.08, 0.04, -0.3, [-0.5, 0.85, 0], [-0.3, 0.6, -0.6]), L: at(-0.08, 0.0, -0.34, [0.5, 0.85, 0], [0.3, 0.6, -0.6]), fR: 'fist', fL: 'fist', grip: 0, chest: [22, 0, 0], hr: [10, 0, 0], head: [10, 0, 0], hips: [0, -0.18, 0.05], ...LUNGE_L, elR: 0.35, elL: 0.35 }),
  parry: { dur: 0.32, hit: 0.2, in: 0.03, keys: [
    { t: 0, e: 'out', L: at(0.02, 0.0, -0.36, [0.4, 0.9, 0], [0.3, 0.3, -0.9]), R: at(0.26, -0.24, -0.16, [-0.3, 0.8, -0.2], [0, 0.3, -1]), fL: 'open', fR: 'fist', grip: 0, chest: [10, -20, 0], hips: [0, -0.12, 0], ...LUNGE_L },
    { t: 0.4, e: 'snap', L: at(-0.42, 0.08, -0.32, [0.2, 0.9, 0.2], [-0.7, 0.3, -0.5]), chest: [2, 28, 0], hr: [0, 16, 0], hips: [0, -0.1, -0.08] }, { t: 1, e: 'out', chest: [4, 22, 0] },
  ] },
  dashSlash: cut({ dur: 0.42, rho: 10, from: -100, to: 88, r1: 0.56, lag0: -88, lag1: -80, twist: 0.55, bend: 44, drop: 0.28, reach: 0.24, oneHand: at(-0.4, -0.2, 0.2, [0, 0.8, 0.4], [-0.6, -0.2, 0.6]), extra: [{ t: 0.05, fR: 'claw' }] }),
  execute: { dur: 1.1, hit: 0.55, keys: [
    { t: 0, e: 'out', R: at(0.26, -0.3, -0.1, [0.2, 0.3, -0.9], [0.1, 0.9, -0.3]), L: at(-0.12, -0.08, -0.46, [0.8, 0.4, 0], [0, 0.3, -1]), fR: 'claw', fL: 'claw', grip: 0, chest: [6, -20, 0], hr: [2, -12, 0], head: [16, 0, 0], hips: [0, -0.06, 0], ...LUNGE_L },
    { t: 0.44, e: 'io', R: at(0.3, -0.2, 0.2, [0.3, 0.3, -0.8], [0.1, 0.9, 0.2]), chest: [2, -56, 0], hr: [2, -34, 0], hips: [0, -0.16, 0.12] },
    { t: 0.58, e: 'snap', R: at(0.04, -0.12, -0.6, [0.9, 0.2, 0], [0, 0.05, -1]), fR: 'open', L: at(-0.34, -0.2, 0.04, [0.2, 0.7, 0.3], [-0.5, -0.4, -0.5]), chest: [24, 40, 0], hr: [10, 24, 0], hips: [0, -0.24, -0.24], ...LUNGE_R },
    { t: 1, e: 'io', fR: 'claw', R: at(0.12, -0.1, -0.44, [0.8, 0.4, 0.2], [0, 0.5, -0.8]), chest: [14, 24, 0], hips: [0, -0.16, -0.16] },
  ] },
};

export const ATTACKS: Record<Exclude<Style, 'block'>, AttackSet> = { katana, greatsword, twin, spear, scythe, hammer, rapier, unarmed };
