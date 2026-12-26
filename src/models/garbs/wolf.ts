import { jacket, skirtRings } from '../outfits';
import { V, type Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type V3 } from '../sculpt';
import { bared, cuff, lamp, mantleW, tufts } from './common';

const fur = [0x9a9ba3, 0x777780, 0xb9b8bc, 0x5d5c66].map((c) => paint(c)), bone = paint(0xe3d6bd), hide = paint(0x5b4031), dark = paint(0x2b201c);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.skin);
  // Bound claws and a cuff of fur on each forearm.
  t.arm(e, hide, [[1.07, 0.046], [1.05, 0.05], [0.95, 0.045], [0.88, 0.037], [0.865, 0.03]]);
  for (const y of [1.0, 0.94]) cuff(t, e, y, 0.014, 0.051, dark);
  const x = D.shoulderX * e;
  t.s.skin(t.armW(e), () => {
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, c = Math.sin(a), s = -Math.cos(a); t.s.spike([x + c * 0.036, 1.05, s * 0.036], [x + c * 0.075, 1.06, s * 0.075], [x + c * 0.074, 1.13, s * 0.074], { w: 0.036, t: 0.014, p: fur[i % 4], seg: 3, side: [-s, 0, c] }); }
  });
  t.bandage(e, 1.24, 1.15, 0.05, 0.046);
  t.hand(e, hide, { claws: bone, knuckles: dark });
}

/** A wolf that lost an argument. Its head still lies between the shoulders, watching what comes from behind. */
function body(t: Tailor) {
  const { s } = t, trousers = paint(0x2d2726);
  bared(t, trousers, 1.0);
  jacket(t, 40, 1.05);
  for (const e of [1, -1]) {
    t.boot(e, dark, { top: 0.4, strap: hide });
    s.skin(t.legW(e), () => { const x = D.hipX * e; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, c = Math.sin(a), z = -Math.cos(a); s.spike([x + c * 0.05, 0.42, z * 0.058], [x + c * 0.1, 0.42, z * 0.11], [x + c * 0.094, 0.32, z * 0.1], { w: 0.042, t: 0.016, p: fur[(i * 3) % 4], seg: 3, side: [-z, 0, c] }); } });
    sleeve(t, e);
  }
  t.belt(1.02, 0.05, hide, { r: 0.14, buckle: bone });
  // Hide kilt in ragged panels.
  const rings = skirtRings(t, { top: 1.02, hem: 0.6, flare: 0.09, rx: 0.144, rz: 0.112 }), base = [34, 80, 126, 170], angles = [...base, ...base.map((a) => 360 - a).reverse()], st = t.strands(B.hips, angles, rings, { soft: 0.5, k: 120, drag: 0.6, skirt: true });
  s.skin(t.torsoW, () => { for (const [a0, a1] of [[30, 86], [92, 150], [210, 268], [274, 330]]) s.wrap(rings, { a0, a1, nu: 8, out: a0 % 4 ? hide : t.main, inn: dark, thick: 0.012, hem: t.torn(8, 0.7), w: (a, v) => t.hang(st, a, v) }); });

  // The mantle: four rows of fur, thickest on the shoulders.
  s.skin(mantleW, () => {
    s.wrap([{ y: 1.5, rx: 0.09, rz: 0.08, z: 0.014 }, { y: 1.46, rx: 0.2, rz: 0.115, z: 0.012, sq: 2.3 }, { y: 1.37, rx: 0.232, rz: 0.142, z: 0.01, sq: 2.3 }], { a0: 38, a1: 322, nu: 22, out: fur[3], inn: dark, thick: 0.012 });
    tufts(t, [
      { y: 1.36, rx: 0.225, rz: 0.135, z: 0.01, n: 24, from: 36, to: 324, len: 0.16, w: 0.075, out: 0.35, down: 0.95 },
      { y: 1.41, rx: 0.215, rz: 0.128, z: 0.01, n: 23, from: 36, to: 324, len: 0.15, w: 0.072, out: 0.55, down: 0.75 },
      { y: 1.455, rx: 0.175, rz: 0.108, z: 0.012, n: 20, from: 38, to: 322, len: 0.135, w: 0.068, out: 0.8, down: 0.45 },
      { y: 1.5, rx: 0.09, rz: 0.08, z: 0.02, n: 16, from: 44, to: 316, len: 0.12, w: 0.06, out: 0.85, down: -0.35 },
    ], fur);
  });
  head(t);
  tail(t);
}

/** Seen from behind the wolf looks straight at you, muzzle down the spine. */
function head(t: Tailor) {
  const { s } = t, coat = fur[1], pale = fur[2], black = paint(0x120d10);
  s.on(B.chest, () => s.at([0, 0.155, 0.185], [-14, 0, 0], () => {
    s.ball([0, 0.03, 0], 0.1, 0.095, 0.07, coat, 12, 8);
    s.spike([0, 0.02, 0.03], [0, -0.09, 0.085], [0, -0.215, 0.05], { w: 0.125, t: 0.105, p: pale, seg: 6, blunt: 0.4, belly: 0.05 });
    s.ball([0, -0.205, 0.066], 0.024, 0.018, 0.018, black, 8, 5);
    for (const e of [1, -1]) {
      s.spike([0.055 * e, 0.09, 0], [0.09 * e, 0.17, 0.01], [0.115 * e, 0.265, -0.02], { w: 0.085, t: 0.03, p: coat, seg: 4, belly: 0.1 });
      s.spike([0.06 * e, 0.105, 0.016], [0.088 * e, 0.165, 0.026], [0.108 * e, 0.235, 0.002], { w: 0.045, t: 0.014, p: paint(0x3a2a2c), seg: 3, belly: 0.1 });
      // Brow, eye, cheek ruff and teeth.
      s.spike([0.018 * e, 0.012, 0.079], [0.046 * e, 0.03, 0.076], [0.086 * e, 0.056, 0.05], { w: 0.018, t: 0.012, p: lamp(0xffa23c, 0.55), seg: 3, side: [0, 1, 0], belly: 0.7 });
      s.spike([0.01 * e, 0.036, 0.074], [0.05 * e, 0.062, 0.075], [0.094 * e, 0.075, 0.045], { w: 0.026, t: 0.02, p: fur[3], seg: 3, side: [0, 1, 0] });
      for (let i = 0; i < 4; i++) s.spike([0.075 * e, 0.03 - i * 0.026, 0.01], [0.125 * e, 0.0 - i * 0.03, 0.01], [0.145 * e, -0.05 - i * 0.034, 0.0], { w: 0.05, t: 0.02, p: fur[(i * 3 + 2) % 4], seg: 3 });
      for (let i = 0; i < 4; i++) s.spike([(0.05 - i * 0.009) * e, -0.08 - i * 0.034, 0.055], [(0.054 - i * 0.009) * e, -0.1 - i * 0.034, 0.05], [(0.047 - i * 0.009) * e, -0.128 - i * 0.032, 0.046], { w: 0.017, t: 0.014, p: bone, seg: 2 });
    }
  }));
}

function tail(t: Tailor) {
  const pts: V3[] = [[0, 1.0, 0.125], [0.02, 0.88, 0.19], [0.04, 0.74, 0.225], [0.05, 0.6, 0.235], [0.05, 0.46, 0.23]], c = t.rig.chain({ parent: B.hips, points: pts.map((p) => V(...p)), soft: 0.55, k: 90, drag: 0.8 });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + i, f = i + (k % 3) / 3, j = Math.min(3, Math.floor(f)), u = f - j, r = [0.02, 0.035, 0.045, 0.03][i], x = Math.cos(a), z = Math.sin(a);
    const at = (v: number, q: number): V3 => { const g = Math.min(3.999, v), n = Math.floor(g), m = g - n; return [0, 1, 2].map((d) => pts[n][d] + (pts[n + 1][d] - pts[n][d]) * m + (d === 0 ? x * q : d === 2 ? z * q : 0)) as unknown as V3; };
    const tip = at(f + 1.2, r * 0.7);
    t.s.skin(() => [[c.first + j, 1 - u], [c.first + Math.min(3, j + 1), u]], () => t.s.spike(at(f, r * 0.3), at(f + 0.55, r * 2.4), [tip[0], tip[1] - (i === 3 ? 0.06 : 0), tip[2]], { w: 0.06, t: 0.03, p: fur[(i + k * 3) % 4], seg: 4, side: [-z, 0, x] }));
  }
}

export const wolf = { body, sleeve };
