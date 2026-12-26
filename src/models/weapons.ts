import * as THREE from 'three';
import { ELEMENT_COLOR, WEAPON_CLASS, type Element, type WeaponId } from '../core/contract';
import { paint, Sculpt, type BladeSection, type Paint, type V3 } from './sculpt';
import { temper } from '../rpg/tempering';
import { embers, edgeOf as blade, halo, runeUniforms, TEMPER_GLOW } from './tempered';
import { bodyMaterial, inkMaterial, shimmerMaterial, toonUniforms, type ToonUniforms } from './toon';

/** Everything a hand can hold. The pick is a tool, so it is not a WeaponId. */
export type ArmId = WeaponId | 'gravepick';
export const ARM_IDS: ArmId[] = [...(Object.keys(WEAPON_CLASS) as WeaponId[]), 'gravepick'];
interface Arm {
  geometry: THREE.BufferGeometry; offhand?: THREE.BufferGeometry;
  /** Cutting part along the handle axis, from the grip. */
  base: number; tip: number;
  /** Where the blade starts and ends along -Z, if it lies across the handle. */
  lies?: [number, number];
  /** Where forging light runs, when it should reach further down than the cutting part. */
  shine?: [number, number];
  /** Colour it burns in when nothing is enchanted. */
  aura: number;
}

// Weapons stand on their handle: +Y is the tip, -Z the edge, the origin is the right hand's grip.
const steel = paint(0x8d8a9a, { metal: 0.9 }), dark = paint(0x211d28, { metal: 0.55 }), black = paint(0x100d13, { metal: 0.4 }), iron = paint(0x4a4450, { metal: 0.8 });
const bone = paint(0xddd0b8, { metal: 0.1 }), boneDark = paint(0x9c8c72), gold = paint(0xc59a4a, { metal: 1 }), wood = paint(0x2a1c1a), cloth = paint(0xb8a894), cord = paint(0x7a1420);
/** Shines on its own, and takes the enchantment's colour when there is one. */
const hot = (c: number, glow = 0.85): Paint => paint(c, { glow, tint: 1 });
const edgeOf = (c: number, glow = 0.35): Paint => paint(c, { glow, tint: 0.85, metal: 0.8 });

/** Wrapped handle from `a` down to `b`, with diamond gaps. */
function handle(s: Sculpt, a: number, b: number, r: number, wrap: Paint, core: Paint) {
  s.loft([{ y: a, rx: r * 0.8, rz: r }, { y: b, rx: r * 0.8, rz: r }], { p: core, n: 8 });
  const n = Math.max(3, Math.round((a - b) / 0.03));
  for (let i = 0; i < n; i++) { const y = a - ((i + 0.5) * (a - b)) / n; s.loft([{ y: y + 0.011, rx: r * 0.95, rz: r * 1.14, tilt: i % 2 ? 16 : -16 }, { y: y - 0.011, rx: r * 0.95, rz: r * 1.14, tilt: i % 2 ? 16 : -16 }], { p: wrap, n: 8 }); }
}
/** Smooth blade outline: width along the length, bending backwards by `curve` at the tip. */
function sweep(from: number, to: number, n: number, curve: number, f: (k: number) => [front: number, back: number, thick: number]): BladeSection[] {
  return Array.from({ length: n + 1 }, (_, i) => { const k = i / n, [a, b, t] = f(k); return { y: from + (to - from) * k, z: curve * k * k, f: a, b, t, a: Math.atan2(curve * 2 * k, to - from) * THREE.MathUtils.RAD2DEG }; });
}
const chain = (s: Sculpt, a: V3, b: V3, n: number, p: Paint, r = 0.014) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * 0.05; s.at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t], [0, i % 2 ? 90 : 0, 30], () => s.torus(r, r * 0.32, p, { n: 7, m: 4 })); } };

const BUILD: Record<ArmId, (s: Sculpt, off: Sculpt) => Omit<Arm, 'geometry' | 'offhand'>> = {
  // Dug up with its owner: an oversized black odachi, cracked and still burning along the edge.
  gravebrand(s) {
    handle(s, 0.1, -0.3, 0.017, bone, cord);
    s.loft([{ y: -0.3, rx: 0.016, rz: 0.022 }, { y: -0.335, rx: 0.02, rz: 0.028 }, { y: -0.35, rx: 0.01, rz: 0.014 }], { p: iron, n: 6, flat: true });
    // Guard: a broken grave ring held by four nails.
    s.at([0, 0.115, 0], [90, 0, 0], () => { s.torus(0.062, 0.0105, iron, { from: 40, to: 330, n: 9, m: 4 }); });
    s.at([0, 0.115, 0], [0, 0, 0], () => s.box(0.034, 0.018, 0.1, dark));
    for (const a of [70, 150, 215, 300]) { const r = (a * Math.PI) / 180; s.spike([Math.sin(r) * 0.055, 0.115, Math.cos(r) * 0.055], [Math.sin(r) * 0.08, 0.118, Math.cos(r) * 0.08], [Math.sin(r) * 0.104, 0.128, Math.cos(r) * 0.104], { w: 0.014, t: 0.014, p: iron, seg: 2 }); }
    const S = sweep(0.12, 1.42, 13, 0.13, (k) => { const chip = [0, 0, 0.006, 0, 0, 0.012, 0, 0, 0.004, 0, 0.01, 0, 0, 0][Math.round(k * 13)]; return k > 0.99 ? [-0.004, 0.012, 0.001] : [0.03 - chip - (k > 0.88 ? (k - 0.88) * 0.18 : 0), 0.021, 0.0085 - k * 0.003]; });
    s.blade(S, { edge: edgeOf(0xff3b30, 0.8), flat: black, spine: dark, bevel: 0.24 });
    // Cracks glowing through the flat.
    for (const [y, l, d] of [[0.24, 0.13, 1], [0.44, 0.16, -1], [0.7, 0.12, 1], [0.93, 0.15, -1], [1.14, 0.1, 1]]) for (const e of [1, -1]) { const z = 0.13 * ((y - 0.12) / 1.3) ** 2; s.spike([0.0082 * e, y, z - 0.012], [0.0085 * e, y + l * 0.5, z + 0.012 * d], [0.007 * e, y + l, z + 0.004], { w: 0.007, t: 0.004, p: hot(0xff2a1c), seg: 3, side: [0, 0, 1] }); }
    s.loft([{ y: 0.17, rx: 0.013, rz: 0.03 }, { y: 0.122, rx: 0.014, rz: 0.032 }], { p: gold, n: 6, flat: true });
    // Torn grave cloth tied under the guard.
    for (const [x, l] of [[0.02, 0.2], [-0.015, 0.15]]) s.spike([x * 0.4, 0.1, 0.03], [x, 0.04, 0.09], [x * 1.6, 0.1 - l, 0.1], { w: 0.03, t: 0.005, p: cord, seg: 4, belly: 0.1, side: [1, 0, 0.3] });
    return { base: 0.14, tip: 1.42, aura: ELEMENT_COLOR.cleave };
  },
  // A tombstone with an edge.
  mournweight(s) {
    handle(s, 0.12, -0.42, 0.021, cloth, wood);
    s.at([0, -0.45, 0], [90, 0, 0], () => s.torus(0.036, 0.011, iron, { n: 10, m: 5 }));
    s.at([0, 0.155, 0], [0, 0, 0], () => s.box(0.075, 0.06, 0.32, iron, { bevel: 0.018, taper: 0.8, taperZ: 0.86 }));
    for (const e of [1, -1]) s.spike([0, 0.15, 0.14 * e], [0, 0.15, 0.24 * e], [0, 0.26, 0.25 * e], { w: 0.05, t: 0.05, p: iron, seg: 4 });
    // Coffin outline: shoulders wide, foot narrow, broken tip.
    const w = (k: number) => (k < 0.1 ? 0.09 + k * 0.5 : k < 0.68 ? 0.14 + (k - 0.1) * 0.1 : k < 0.9 ? 0.198 - (k - 0.68) * 0.12 : 0.17 - (k - 0.9) * 0.9);
    const S = sweep(0.18, 1.78, 12, 0, (k) => [k > 0.99 ? -0.02 : w(k), k > 0.99 ? 0.09 : w(k) * 0.92, 0.024 - k * 0.008]);
    s.blade(S, { edge: edgeOf(0xa9a2b4, 0.12), flat: paint(0x2b2733, { metal: 0.45 }), spine: iron, bevel: 0.14, both: true });
    // Engraved name nobody can read, and a hole where the light got in.
    const rune = hot(0xb56bff, 0.95);
    for (const e of [1, -1]) {
      for (let i = 0; i < 7; i++) { const y = 0.5 + i * 0.125, x = 0.0235 * e - i * 0.0007 * e; s.at([x, y, (i % 2 ? 0.018 : -0.012)], [0, 0, 0], () => { s.box(0.006, 0.062, 0.01, rune, { bevel: 0.001 }); }); s.at([x, y + (i % 3) * 0.014, 0.006], [i % 2 ? 50 : -40, 0, 0], () => s.box(0.006, 0.05, 0.009, rune, { bevel: 0.001 })); }
      s.at([0.018 * e, 1.5, 0], [0, 90, 0], () => s.torus(0.044, 0.011, iron, { n: 12, m: 5 }));
      s.at([0.0205 * e, 1.5, 0], [0, 90, 0], () => s.torus(0.029, 0.005, rune, { n: 12, m: 4 }));
    }
    chain(s, [0.04, 0.2, 0.12], [0.03, 0.44, -0.13], 9, iron); chain(s, [-0.04, 0.42, 0.13], [-0.04, 0.2, -0.12], 9, iron);
    return { base: 0.3, tip: 1.78, aura: ELEMENT_COLOR.void };
  },
  // A pair of tusks.
  twinfangs(s, off) {
    for (const [q, m] of [[s, 1], [off, -1]] as const) {
      handle(q, 0.07, -0.13, 0.016, cord, wood);
      q.at([0, -0.165, 0], [0, 90, 0], () => q.torus(0.03, 0.0085, bone, { n: 12, m: 5 }));
      q.at([0, 0.085, 0], [0, 0, 0], () => q.box(0.03, 0.03, 0.1, iron));
      q.spike([0, 0.08, 0.045], [0, 0.05, 0.12], [0, 0.17, 0.15], { w: 0.03, t: 0.022, p: bone, seg: 4 });
      // Curves forwards like a jaw, with teeth on the spine.
      const S = Array.from({ length: 12 }, (_, i): BladeSection => { const k = i / 11, z = 0.045 * Math.sin(k * 3.1) - 0.17 * k * k; return { y: 0.09 + k * 0.7, z, f: k > 0.99 ? 0 : 0.036 + 0.026 * Math.sin(k * Math.PI) - k * 0.012, b: k > 0.99 ? 0.004 : 0.03 * (1 - k * 0.7), t: 0.0125 - k * 0.007, a: k * 34 - 8 }; });
      q.blade(S, { edge: edgeOf(0xff4a52, 0.7), flat: bone, spine: boneDark, bevel: 0.26 });
      for (let i = 1; i < 6; i++) { const k = i / 7, z = 0.045 * Math.sin(k * 3.1) - 0.17 * k * k + 0.026; q.spike([0, 0.09 + k * 0.7, z], [0, 0.12 + k * 0.7, z + 0.03], [0, 0.17 + k * 0.7, z + 0.038], { w: 0.036, t: 0.013, p: i % 2 ? bone : boneDark, seg: 3 }); }
      for (const e of [1, -1]) q.spike([0.0105 * e, 0.14, 0.004], [0.012 * e, 0.38, 0.03], [0.006 * e, 0.62, -0.05], { w: 0.012, t: 0.004, p: hot(0xff2036), seg: 5, side: [0, 0, 1] });
      q.spike([0.01 * m, -0.15, 0], [0.05 * m, -0.24, 0.02], [0.03 * m, -0.33, 0.05], { w: 0.022, t: 0.004, p: cord, seg: 3 });
    }
    return { base: 0.1, tip: 0.79, aura: ELEMENT_COLOR.blood };
  },
  // Eight barbs around one long needle.
  widowpike(s) {
    s.loft([{ y: 1.12, rx: 0.014, rz: 0.014 }, { y: 0.4, rx: 0.0165, rz: 0.0165 }, { y: -0.9, rx: 0.0155, rz: 0.0155 }], { p: paint(0x1a1016, { metal: 0.5 }), n: 8 });
    for (const y of [1.08, 0.72, -0.5, -0.82]) s.loft([{ y: y + 0.02, rx: 0.02, rz: 0.02 }, { y, rx: 0.025, rz: 0.025 }, { y: y - 0.02, rx: 0.02, rz: 0.02 }], { p: gold, n: 8, flat: true });
    handle(s, 0.18, -0.2, 0.0175, cord, wood);
    s.spike([0, -0.9, 0], [0, -1.0, 0], [0, -1.12, 0], { w: 0.04, t: 0.04, p: iron, seg: 2 });
    s.ball([0, 1.15, 0], 0.036, 0.05, 0.036, hot(0xd01030, 0.55), 8, 6);
    s.blade(sweep(1.16, 1.82, 8, 0, (k) => { const w = k > 0.99 ? 0.001 : 0.016 + 0.034 * Math.sin(Math.min(1, k * 1.5 + 0.12) * Math.PI * 0.62) * (1 - k * 0.55); return [w, w, 0.012 - k * 0.007]; }), { edge: edgeOf(0xe23a4a, 0.55), flat: dark, spine: iron, both: true, bevel: 0.3 });
    // Legs folded back from the head.
    for (const e of [1, -1]) for (let i = 0; i < 3; i++) s.spike([0, 1.14 + i * 0.018, 0.02 * e], [0.02 * (i - 1), 1.3 - i * 0.05, (0.17 + i * 0.02) * e], [0.05 * (i - 1), 1.0 - i * 0.09, (0.2 + i * 0.035) * e], { w: 0.024 - i * 0.003, t: 0.014, p: i ? dark : iron, tip: hot(0xe02038, 0.5), seg: 6, belly: 0.1 });
    for (const [x, l] of [[0.02, 0.42], [-0.02, 0.3]]) s.spike([0, 1.06, 0.015], [x, 0.98, 0.13], [x * 2, 1.06 - l, 0.13], { w: 0.045, t: 0.005, p: cord, seg: 5, belly: 0.15 });
    // A thread wound up the shaft. Dull until forged, then it burns: in first person the head is far away and the shaft is what you see.
    const thread = hot(0x3a1620, 0);
    for (let i = 0; i < 54; i++) { const a = (i / 54) * Math.PI * 9, b = ((i + 1) / 54) * Math.PI * 9, y = 0.24 + i * 0.0155; s.rod([Math.sin(a) * 0.0172, y, Math.cos(a) * 0.0172], [Math.sin(b) * 0.0172, y + 0.0155, Math.cos(b) * 0.0172], 0.0042, 0.0042, thread, 4); }
    return { base: 1.0, tip: 1.82, shine: [0.24, 1.82], aura: ELEMENT_COLOR.blood };
  },
  // A spine for a shaft and a whole harvest moon for a blade.
  lastharvest(s) {
    const bend = (y: number) => 0.05 * Math.sin((y + 0.7) * 1.9);
    let last: V3 = [0, -0.85, bend(-0.85)];
    for (let i = 1; i <= 14; i++) { const y = -0.85 + i * 0.15, p: V3 = [0, y, bend(y)]; s.rod(last, p, 0.0165, 0.0165, wood, 7); if (i % 2 || i > 9) { s.ball([0, y, p[2]], 0.027, 0.018, 0.029, boneDark, 7, 4); if (i > 5) s.spike([0, y, p[2] + 0.02], [0, y + 0.02, p[2] + 0.06], [0, y + 0.05, p[2] + 0.075], { w: 0.022, t: 0.014, p: bone, seg: 2 }); } last = p; }
    handle(s, 0.16, -0.16, 0.0185, cloth, wood);
    s.spike([0, -0.85, bend(-0.85)], [0, -0.95, 0], [0, -1.04, 0.03], { w: 0.036, t: 0.036, p: iron, seg: 2 });
    // Bird skull where the blade is set.
    const hy = 1.27, hz = bend(1.25);
    s.ball([0, hy, hz], 0.05, 0.058, 0.066, bone, 9, 6);
    s.spike([0, hy - 0.005, hz + 0.045], [0, hy + 0.03, hz + 0.14], [0, hy - 0.05, hz + 0.24], { w: 0.052, t: 0.044, p: bone, seg: 4 });
    for (const e of [1, -1]) s.ball([0.043 * e, hy + 0.012, hz + 0.02], 0.012, 0.015, 0.015, hot(0x8dff7a, 1), 6, 4);
    // The crescent runs forward and down along -Z.
    const S = Array.from({ length: 15 }, (_, i): BladeSection => { const k = i / 14, a = 0.36 - k * 1.95, R = 0.86, w = 0.105 * Math.pow(1 - k, 0.62) + 0.004; return { y: hy - 0.3 + Math.cos(a) * R * 0.42 - 0.03 * k, z: hz - 0.02 - k * 1.16 + 0.02 * Math.sin(k * 6), f: w * 0.72, b: w * 0.42, t: 0.013 - k * 0.0085, a: -90 + Math.sin(k * 2.2) * 26 - k * 14 }; });
    s.blade(S, { edge: edgeOf(0xc8f0c0, 0.55), flat: dark, spine: iron, bevel: 0.32 });
    for (let i = 2; i < 9; i++) { const q = S[i]; s.spike([0, q.y + q.b * 0.8, q.z], [0, q.y + q.b + 0.03, q.z + 0.012], [0, q.y + q.b + 0.066 - i * 0.004, q.z + 0.04], { w: 0.036, t: 0.012, p: boneDark, seg: 2, side: [0, 0, 1] }); }
    for (const [x, l, z] of [[0.02, 0.28, 0.03], [-0.02, 0.2, 0.05], [0, 0.34, 0.0]]) s.spike([x, 1.18, hz + z], [x * 2, 1.08, hz + z + 0.05], [x * 3, 1.18 - l, hz + z + 0.03], { w: 0.04, t: 0.006, p: black, seg: 4, belly: 0.5 });
    return { base: 1.1, tip: 1.5, lies: [0.1, 1.16], aura: 0x9dff8a };
  },
  // Six shards of six duels, hanging together out of spite.
  thousandcuts(s) {
    handle(s, 0.1, -0.28, 0.0165, paint(0x8e0f1c), bone);
    s.loft([{ y: -0.28, rx: 0.017, rz: 0.023 }, { y: -0.32, rx: 0.013, rz: 0.018 }], { p: gold, n: 8 });
    // Mask-shaped guard.
    s.at([0, 0.11, 0], [90, 0, 0], () => s.loft([{ y: 0.008, rx: 0.05, rz: 0.066, sq: 2.6 }, { y: -0.008, rx: 0.05, rz: 0.066, sq: 2.6 }], { p: paint(0xe9e4dc), n: 12 }));
    s.at([0, 0.11, 0], [90, 0, 0], () => s.torus(0.06, 0.006, gold, { n: 14, m: 4 }));
    let y = 0.13;
    for (let i = 0; i < 6; i++) {
      const len = [0.2, 0.22, 0.2, 0.23, 0.2, 0.26][i], z = 0.09 * ((y - 0.1) / 1.4) ** 2, off = [0, 0.011, -0.008, 0.013, -0.006, 0.006][i], a = -5 - i * 1.4, w = 0.033 - i * 0.0012;
      s.at([[0, 0.004, -0.004, 0.003, -0.003, 0][i], y, z + off], [a * -1, 0, 0], () => s.blade(i < 5
        ? [{ y: 0, z: 0, f: w * 0.7, b: 0.014, t: 0.0062 }, { y: 0.03, z: 0, f: w, b: 0.02, t: 0.0066 }, { y: len - 0.035, z: 0, f: w * 0.96, b: 0.019, t: 0.0062 }, { y: len - 0.012, z: 0.004, f: w * 0.3, b: 0.013, t: 0.005 }]
        : [{ y: 0, z: 0, f: w * 0.7, b: 0.014, t: 0.006 }, { y: 0.03, z: 0, f: w, b: 0.018, t: 0.006 }, { y: len * 0.7, z: 0, f: w * 0.8, b: 0.015, t: 0.005 }, { y: len, z: 0.012, f: 0.001, b: 0.003, t: 0.001 }],
      { edge: edgeOf(0xffffff, 0.45), flat: paint(0xcfcad6, { metal: 1 }), spine: steel, bevel: 0.34 }));
      if (i < 5) s.at([0, y + len + 0.001, z + off + 0.002], [0, 0, 0], () => s.box(0.005, 0.03, 0.03, hot(0xff1f38, 1), { bevel: 0.001 }));
      y += len + 0.006;
    }
    for (const x of [0.018, -0.018]) s.spike([x * 0.5, -0.3, 0], [x, -0.38, 0.04], [x * 1.6, -0.5, 0.05], { w: 0.02, t: 0.006, p: paint(0x9c1220), seg: 3 });
    return { base: 0.14, tip: 1.46, aura: ELEMENT_COLOR.cleave };
  },
  // A bolt that stayed.
  stormpiercer(s) {
    s.loft([{ y: 0.98, rx: 0.015, rz: 0.015 }, { y: -0.86, rx: 0.015, rz: 0.015 }], { p: paint(0x20263c, { metal: 0.6 }), n: 6, flat: true });
    for (let i = 0; i < 5; i++) s.at([0, -0.66 + i * 0.32, 0], [0, i * 40, 0], () => s.box(0.038, 0.016, 0.038, gold, { bevel: 0.006 }));
    handle(s, 0.16, -0.18, 0.017, paint(0xd8dcf0), paint(0x2b3d78));
    s.spike([0, -0.86, 0], [0.01, -0.96, 0.03], [0, -1.08, -0.01], { w: 0.034, t: 0.034, p: gold, seg: 3 });
    // Halo of small drums behind the head.
    s.at([0, 1.06, 0], [0, 90, 0], () => { s.torus(0.15, 0.0075, gold, { n: 24, m: 5 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; s.at([Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0], [90, 0, 0], () => { s.loft([{ y: 0.017, rx: 0.026, rz: 0.026 }, { y: -0.017, rx: 0.026, rz: 0.026 }], { p: paint(0x29345e), n: 9 }); s.loft([{ y: 0.02, rx: 0.015, rz: 0.015 }, { y: -0.02, rx: 0.015, rz: 0.015 }], { p: hot(0x9fd4ff, 0.9), n: 7 }); }); } });
    // Zigzag blade.
    const Z = [[1.0, 0, 0.03], [1.14, -0.05, 0.05], [1.2, 0.045, 0.046], [1.38, -0.035, 0.042], [1.43, 0.04, 0.036], [1.64, -0.018, 0.028], [1.68, 0.024, 0.022], [1.98, 0, 0.001]];
    s.blade(Z.map(([y, z, w]) => ({ y, z, f: w, b: w, t: w * 0.32 + 0.002 })), { edge: hot(0x8ccaff, 0.95), flat: paint(0xe4eeff, { metal: 0.9, glow: 0.25, tint: 0.4 }), spine: steel, both: true, bevel: 0.24 });
    for (const e of [1, -1]) s.spike([0, 1.04, 0.03 * e], [0, 1.1, 0.13 * e], [0, 1.27, 0.12 * e], { w: 0.034, t: 0.014, p: gold, tip: hot(0x9fd4ff, 0.8), seg: 4 });
    return { base: 1.0, tip: 1.98, aura: ELEMENT_COLOR.storm };
  },
  // A furnace on a pole.
  furnacemaul(s) {
    s.loft([{ y: 0.98, rx: 0.022, rz: 0.022 }, { y: -0.56, rx: 0.0195, rz: 0.0195 }], { p: iron, n: 8 });
    handle(s, 0.16, -0.46, 0.0215, paint(0x5b3a28), wood);
    s.at([0, -0.58, 0], [0, 0, 0], () => s.box(0.06, 0.05, 0.06, iron, { bevel: 0.014 }));
    const brick = paint(0x3a2f30, { metal: 0.35 }), fire = hot(0xff8a28, 1), y = 1.12;
    s.at([0, y, 0], [0, 0, 0], () => {
      s.box(0.24, 0.27, 0.34, brick, { bevel: 0.03 });
      for (const e of [1, -1]) {
        // Striking faces with rivets, grates with fire behind.
        s.at([0, 0, 0.215 * e], [90 * e, 0, 0], () => { s.box(0.29, 0.09, 0.31, iron, { bevel: 0.022, taper: 0.9 }); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.ball([0.105 * a, 0.046, 0.115 * b], 0.018, 0.012, 0.018, steel, 6, 4); });
        s.at([0.121 * e, 0, 0], [0, 0, 0], () => { s.box(0.008, 0.17, 0.19, fire, { bevel: 0.002 }); for (let i = -2; i <= 2; i++) s.at([0.006 * e, 0, i * 0.04], [0, 0, 0], () => s.box(0.016, 0.19, 0.012, black, { bevel: 0.003 })); for (const v of [1, -1]) s.at([0.006 * e, 0.095 * v, 0], [0, 0, 0], () => s.box(0.024, 0.024, 0.23, iron)); });
      }
      // Chimneys still smoking.
      for (const [x, z, h] of [[0.05, 0.08, 0.15], [-0.04, -0.02, 0.2], [0.055, -0.1, 0.1]]) { s.at([x, 0.13, z], [0, 0, 0], () => { s.loft([{ y: h, rx: 0.034, rz: 0.034 }, { y: h - 0.02, rx: 0.034, rz: 0.034 }, { y: h - 0.022, rx: 0.026, rz: 0.026 }, { y: 0, rx: 0.03, rz: 0.03 }], { p: iron, n: 8, flat: true }); s.loft([{ y: h + 0.002, rx: 0.022, rz: 0.022 }, { y: h - 0.004, rx: 0.022, rz: 0.022 }], { p: fire, n: 8 }); }); }
      for (const e of [1, -1]) s.at([0, -0.15, 0.06 * e], [0, 0, 0], () => s.box(0.12, 0.05, 0.05, iron, { bevel: 0.012 }));
    });
    chain(s, [0.03, 0.92, 0.06], [0.03, 0.52, 0.02], 11, iron, 0.017); chain(s, [-0.03, 0.9, -0.06], [-0.03, 0.62, 0.0], 8, iron, 0.017);
    return { base: 0.92, tip: 1.32, aura: ELEMENT_COLOR.ember };
  },
  // A conductor's baton grown from glass and porcelain feathers.
  choirglass(s) {
    handle(s, 0.04, -0.13, 0.0135, paint(0xe8edf2), paint(0x9fb8c8));
    s.ball([0, -0.16, 0], 0.024, 0.028, 0.024, hot(0xb8f4ff, 0.7), 8, 6);
    const pale = paint(0xe9eef4, { metal: 0.4 });
    // Wing guard sweeping round the knuckles.
    for (let i = 0; i < 6; i++) s.spike([0, 0.055, -0.01], [0.01 * (i % 2 ? 1 : -1), 0.07 - i * 0.03, -0.09 - i * 0.008], [0.006 * (i - 2), 0.02 - i * 0.036, -0.135 + i * 0.014], { w: 0.03, t: 0.01, p: i % 2 ? pale : paint(0xb9ccda, { metal: 0.4 }), seg: 4, belly: 0.3, side: [0, 1, 0.4] });
    for (let i = 0; i < 4; i++) s.spike([0, 0.055, 0.01], [0, 0.1 + i * 0.024, 0.06], [0.004 * i, 0.1 + i * 0.052, 0.13 - i * 0.02], { w: 0.026, t: 0.01, p: i % 2 ? pale : paint(0xb9ccda, { metal: 0.4 }), seg: 4, belly: 0.3 });
    s.at([0, 0.062, 0], [90, 0, 0], () => s.torus(0.034, 0.007, gold, { n: 14, m: 5 }));
    // Needle with staff lines spiralling up it.
    s.blade(sweep(0.06, 1.34, 9, 0, (k) => { const w = k > 0.99 ? 0.0005 : 0.0155 * (1 - k * 0.72); return [w, w, w * 0.62]; }), { edge: hot(0xc8f8ff, 0.8), flat: paint(0xcfeaf6, { metal: 1, glow: 0.3, tint: 0.4 }), spine: pale, both: true, bevel: 0.4 });
    for (let i = 0; i < 26; i++) { const a = i * 0.62, b = a + 0.62, r = (y: number) => 0.03 * (1 - y / 1.1), y0 = 0.12 + i * 0.024, y1 = y0 + 0.024; s.rod([Math.cos(a) * r(y0), y0, Math.sin(a) * r(y0)], [Math.cos(b) * r(y1), y1, Math.sin(b) * r(y1)], 0.0028, 0.0028, i % 5 === 4 ? hot(0xc8f8ff, 0.9) : gold, 4); }
    return { base: 0.1, tip: 1.34, aura: ELEMENT_COLOR.frost };
  },
  // Two halves of a blade around nothing, held up by a crown of hands.
  nullcrown(s) {
    handle(s, 0.11, -0.4, 0.02, paint(0x3b2552), black);
    s.at([0, -0.44, 0], [0, 0, 0], () => s.ball([0, 0, 0], 0.032, 0.04, 0.032, hot(0xa45cff, 0.8), 8, 6));
    const flesh = paint(0x2a2038, { metal: 0.5 }), nail = paint(0xcabfe0, { metal: 0.5 });
    // Fingers of the guard.
    for (const e of [1, -1]) for (let i = 0; i < 4; i++) { const z = (0.05 + i * 0.048) * e, tall = [0.3, 0.27, 0.2, 0.11][i]; s.spike([0.01 * (i % 2 ? 1 : -1), 0.12, z * 0.6], [0.02 * (i % 2 ? 1 : -1), 0.15, z * 1.3], [0.012 * (i % 2 ? 1 : -1), 0.13 + tall, z * 1.12], { w: 0.036, t: 0.034, p: flesh, tip: nail, seg: 5, belly: 0.3, blunt: 0.18 }); }
    s.at([0, 0.13, 0], [0, 0, 0], () => s.box(0.07, 0.05, 0.16, flesh, { bevel: 0.018 }));
    for (const e of [1, -1]) {
      const S = Array.from({ length: 11 }, (_, i): BladeSection => { const k = i / 10; return { y: 0.2 + k * 1.44, z: e * (0.052 - 0.02 * Math.sin(k * Math.PI) + (k > 0.85 ? -(k - 0.85) * 0.2 : 0)), f: k > 0.99 ? 0.004 : 0.075 + 0.02 * Math.sin(k * 5) - k * 0.03, b: k > 0.99 ? 0 : 0.02, t: 0.014 - k * 0.008, a: e > 0 ? 180 : 0 }; });
      s.blade(S, { edge: paint(0x15101f, { metal: 0.9 }), flat: black, spine: hot(0xb070ff, 1), bevel: 0.42 });
    }
    // Pieces floating in the gap.
    for (const [y, r] of [[0.42, 0.022], [0.68, 0.016], [0.92, 0.024], [1.2, 0.015], [1.72, 0.028]]) s.spike([0, y - r * 1.7, 0], [0, y, 0.001], [0, y + r * 1.7, 0], { w: r * 1.3, t: r * 1.3, p: hot(0xc79bff, 1), seg: 4, belly: 1.4 });
    s.at([0, 0.98, 0], [0, 0, 0], () => { for (const e of [1, -1]) s.ball([0.012 * e, 0, -0.088], 0.008, 0.026, 0.017, hot(0xd9b8ff, 0.9), 7, 5); });
    return { base: 0.26, tip: 1.72, aura: ELEMENT_COLOR.void };
  },
  // Vey's own: a jawbone that learned to be a sword.
  sixthmouth(s) {
    handle(s, 0.1, -0.3, 0.0175, paint(0x5c0a18), black);
    const gum = paint(0x32060e, { metal: 0.35 }), tooth = paint(0xe8dcc6, { metal: 0.2 });
    s.spike([0, -0.29, 0], [0, -0.36, 0.05], [0, -0.42, -0.02], { w: 0.036, t: 0.03, p: tooth, seg: 4 });
    // The eye in the guard never closes.
    s.ball([0, 0.13, 0], 0.036, 0.05, 0.066, gum, 10, 6);
    for (const e of [1, -1]) { s.ball([0.026 * e, 0.132, 0], 0.016, 0.024, 0.032, tooth, 9, 6); s.ball([0.038 * e, 0.132, 0], 0.007, 0.02, 0.0105, hot(0xff1836, 1), 8, 6); s.spike([0, 0.13, 0.05 * e], [0, 0.09, 0.13 * e], [0, 0.22, 0.15 * e], { w: 0.032, t: 0.026, p: gum, tip: tooth, seg: 4 }); }
    const z = (k: number) => 0.17 * k * k - 0.05 * Math.sin(k * Math.PI), S = Array.from({ length: 13 }, (_, i): BladeSection => { const k = i / 12; return { y: 0.17 + k * 1.3, z: z(k), f: k > 0.99 ? 0 : 0.034 - k * 0.008, b: k > 0.99 ? 0.004 : 0.03 - k * 0.012, t: 0.0125 - k * 0.007, a: k * 10 }; });
    s.blade(S, { edge: hot(0xff1a34, 0.9), flat: gum, spine: black, bevel: 0.3 });
    for (let i = 0; i < 13; i++) { const k = 0.03 + i * 0.066, y = 0.17 + k * 1.3, l = 0.05 * (1 - k * 0.45) * (i % 3 === 1 ? 1.35 : 0.9); s.spike([0, y, z(k) - 0.026], [0, y + 0.01, z(k) - 0.034 - l * 0.6], [0, y + 0.034, z(k) - 0.03 - l], { w: 0.034, t: 0.014, p: tooth, seg: 3 }); }
    for (let i = 0; i < 7; i++) { const k = 0.1 + i * 0.12, y = 0.17 + k * 1.3; s.spike([0, y, z(k) + 0.02], [0, y + 0.04, z(k) + 0.055], [0, y + 0.1, z(k) + 0.06], { w: 0.04, t: 0.016, p: black, seg: 3 }); for (const e of [1, -1]) s.spike([0.0105 * e, y - 0.05, z(k)], [0.012 * e, y, z(k) + 0.016], [0.0075 * e, y + 0.07, z(k + 0.05)], { w: 0.008, t: 0.004, p: hot(0xff1a34, 0.8), seg: 3, side: [0, 0, 1] }); }
    return { base: 0.18, tip: 1.47, aura: ELEMENT_COLOR.blood };
  },
  gravepick(s) {
    s.loft([{ y: 0.62, rx: 0.018, rz: 0.021 }, { y: 0.1, rx: 0.0155, rz: 0.019 }, { y: -0.2, rx: 0.018, rz: 0.022 }], { p: wood, n: 8 });
    handle(s, 0.09, -0.14, 0.0185, cloth, wood);
    s.at([0, 0.62, 0], [0, 0, 0], () => s.box(0.06, 0.075, 0.075, iron, { bevel: 0.014 }));
    s.spike([0, 0.62, -0.03], [0, 0.69, -0.2], [0, 0.55, -0.36], { w: 0.06, t: 0.05, p: steel, tip: edgeOf(0xff6a50, 0.5), seg: 6, belly: 0.05, side: [1, 0, 0] });
    s.spike([0, 0.62, 0.03], [0, 0.67, 0.14], [0, 0.59, 0.22], { w: 0.075, t: 0.045, p: iron, seg: 4, belly: 0.05, blunt: 0.7 });
    for (const e of [1, -1]) s.spike([0.031 * e, 0.61, -0.02], [0.032 * e, 0.64, 0], [0.031 * e, 0.62, 0.025], { w: 0.01, t: 0.004, p: hot(0xff3a30), seg: 3, side: [0, 1, 0] });
    s.spike([0, 0.56, 0.01], [0.03, 0.5, 0.06], [0.02, 0.38, 0.07], { w: 0.03, t: 0.005, p: cord, seg: 3 });
    return { base: 0.4, tip: 0.66, aura: ELEMENT_COLOR.cleave };
  },
};

const built = new Map<ArmId, Arm>();
function arm(id: ArmId): Arm {
  const hit = built.get(id);
  if (hit) return hit;
  const s = new Sculpt(), off = new Sculpt(), info = BUILD[id](s, off), a: Arm = { ...info, geometry: s.build(false), offhand: id === 'twinfangs' ? off.build(false) : undefined };
  built.set(id, a);
  return a;
}

/** One weapon in the world: solid, ink line, and more light the further it was forged. */
export interface WeaponModel {
  readonly id: ArmId;
  readonly root: THREE.Object3D;
  /** Left-hand half of a pair. */
  readonly offhand: THREE.Object3D | null;
  readonly base: number; readonly tip: number;
  /** Extra light on top of what it always has, for a moment of pride. */
  blaze: number;
  dispose(): void;
}
/**
 * Builds a weapon. `uniforms` lets it share light and hit flash with whoever holds it.
 * Geometry is shared between all copies; only materials belong to the caller.
 */
export function makeWeapon(id: ArmId, enchant: Element | null = null, uniforms: ToonUniforms = toonUniforms(), level = 0): WeaponModel {
  const a = arm(id), tier = temper(level), glow = TEMPER_GLOW[tier] + (enchant ? 0.25 : 0);
  const u: ToonUniforms = { ...uniforms, uTint: { value: new THREE.Color(enchant ? ELEMENT_COLOR[enchant] : a.aura) }, uTintGlow: { value: glow } };
  const materials: THREE.Material[] = [], groups: THREE.Group[] = [];
  const build = (g: THREE.BufferGeometry) => {
    const group = new THREE.Group(), edge = blade(g, ...(a.lies ?? a.shine ?? [a.base, a.tip] as const), !!a.lies);
    const mats = [bodyMaterial(u, tier ? runeUniforms(tier, edge) : undefined), inkMaterial(u), ...(enchant ? [shimmerMaterial(u)] : [])];
    for (const [i, m] of mats.entries()) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = i === 0; mesh.renderOrder = i; group.add(mesh); }
    if (tier) for (const light of [halo(tier, edge, u), ...(tier >= 2 ? [embers(tier, edge, u)] : [])]) { group.add(light); mats.push(light.material); }
    materials.push(...mats); groups.push(group);
    return group;
  };
  const root = build(a.geometry), offhand = a.offhand ? build(a.offhand) : null;
  return {
    id, root, offhand, base: a.base, tip: a.tip,
    get blaze() { return u.uTintGlow.value - glow; },
    set blaze(v) { u.uTintGlow.value = glow + v; },
    dispose() { for (const m of materials) m.dispose(); for (const g of groups) g.removeFromParent(); },
  };
}

const icons = new Map<string, string>();
/** Icon of any weapon as a data URL, on a transparent background. All of them are drawn once, on first use. */
export function weaponIcon(id: ArmId): string {
  if (!icons.size) drawIcons();
  return icons.get(id) ?? '';
}
function drawIcons() {
  const S = 160, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(S, S, false);
  r.toneMapping = THREE.NeutralToneMapping;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const id of ARM_IDS) {
    const u = toonUniforms(null, 0xffe2e8), scene = new THREE.Scene(), w = makeWeapon(id, null, u), tilt = new THREE.Group();
    u.uLight.value.setScalar(1.25);
    tilt.add(w.root);
    if (w.offhand) { w.offhand.position.x = 0.03; w.offhand.rotation.set(0, Math.PI, 0); w.root.rotation.z = 0; const pair = new THREE.Group(); pair.add(w.offhand); pair.rotation.x = 1.15; pair.position.set(0.05, 0.16, -0.26); w.root.rotation.x = -0.1; tilt.add(pair); }
    // Side view, tip towards the upper left.
    tilt.rotation.set(-0.78, 0, 0);
    scene.add(tilt);
    scene.updateMatrixWorld(true);
    box.setFromObject(tilt, true).getCenter(mid); box.getSize(size);
    const half = Math.max(size.y, size.z) * 0.52;
    cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.updateProjectionMatrix();
    cam.position.set(mid.x - 5, mid.y, mid.z); cam.lookAt(mid);
    r.render(scene, cam);
    icons.set(id, r.domElement.toDataURL());
    w.dispose();
  }
  r.dispose(); r.forceContextLoss();
}
