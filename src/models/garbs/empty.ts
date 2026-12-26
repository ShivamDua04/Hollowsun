import { jacket, skirtRings } from '../outfits';
import type { Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type V3 } from '../sculpt';
import { bared, lamp, mantleW } from './common';

const flesh = paint(0x43335e, { metal: 0.4 }), nail = paint(0xb7a8d6, { metal: 0.4 }), inside = paint(0x3d1a78, { glow: 0.35 }), iris = lamp(0xb070ff, 0.6), white = paint(0xd8cfe6), pit = paint(0x050308);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.main, [[1.488, 0.03], [1.474, 0.066], [1.42, 0.078], [1.32, 0.074], [1.22, 0.07]], { cap: 'top' });
  t.arm(e, flesh, [[1.24, 0.038], [1.145, 0.036], [1.08, 0.037], [0.97, 0.032], [0.87, 0.026], [0.85, 0.021]]);
  t.bell(e, t.main, inside, { from: 1.27, to: 0.9, drop: 0.42, r: 0.074 });
  t.hand(e, flesh, { claws: nail });
  const x = D.shoulderX * e;
  t.s.skin(t.armW(e), () => t.s.at([x + 0.08 * e, 1.12, 0.05], [0, 90 * e, 0], () => eye(t, 0.42)));
}

/** An eye lying in the XY plane, looking along +Z. */
function eye(t: Tailor, k: number) {
  const { s } = t;
  s.at([0, 0, 0], [0, 0, 0], () => {
    s.ink = 0.5;
    s.spike([-0.098, 0, -0.012], [0, 0.0, 0.004], [0.098, 0, -0.012], { w: 0.09, t: 0.012, p: white, seg: 8, side: [0, 1, 0], belly: 3.2 });
    s.ball([0, 0, 0.006], 0.036, 0.04, 0.008, iris, 14, 6);
    s.ball([0, 0, 0.013], 0.009, 0.034, 0.004, pit, 8, 5);
    for (const e of [1, -1]) s.spike([-0.112, -0.004 * e, 0], [0, 0.105 * e, 0.012], [0.112, -0.004 * e, 0], { w: 0.02, t: 0.018, p: t.trimDark, seg: 8, side: [0, 1, 0], belly: 1.6 });
    s.ink = 1;
  }, k);
}

/** Nobody is in it. The robe has not been told. */
function body(t: Tailor) {
  const { s } = t;
  bared(t, pit, 1);
  jacket(t, 28, 1.02);
  for (const e of [1, -1]) { t.foot(e, flesh, pit); sleeve(t, e); }
  // Skirts in long strips, black outside and starlit inside.
  const rings = [...skirtRings(t, { top: 1.03, hem: 0.2, flare: 0.21 }), { y: 0.02, rx: 0.39, rz: 0.37, sq: 2.1 }], base = [18, 52, 88, 124, 160], angles = [...base, ...base.map((a) => 360 - a).reverse()], st = t.strands(B.hips, angles, rings, { soft: 0.7, k: 70, drag: 0.9, skirt: true });
  s.skin(t.torsoW, () => { for (let i = 0; i < 8; i++) { const a0 = 22 + i * 39.8; s.wrap(rings, { a0, a1: a0 + 36.5, nu: 8, out: i % 3 === 1 ? t.second : t.main, inn: inside, thick: 0.01, hem: t.torn(8, 0.85), w: (a, v) => t.hang(st, a, v) }); } });
  t.belt(1.03, 0.03, t.trimDark, { r: 0.142 });
  // Heavy mantle, falling to points.
  s.skin(mantleW, () => s.wrap([{ y: 1.51, rx: 0.095, rz: 0.086, z: 0.014 }, { y: 1.472, rx: 0.17, rz: 0.11, z: 0.012, sq: 2.3 }, { y: 1.41, rx: 0.25, rz: 0.142, z: 0.012, sq: 2.3 }, { y: 1.22, rx: 0.285, rz: 0.18, z: 0.012, sq: 2.3 }], { a0: 34, a1: 326, nu: 31, out: t.second, inn: inside, trim: t.trimDark, thick: 0.012, hem: (u) => 1 - 0.6 * Math.abs(((u / 30) * 6) % 2 - 1) }));
  s.on(B.chest, () => { s.at([0, 0.03, 0.193], [-8, 0, 90], () => eye(t, 1.25)); for (const [x, y, k, r] of [[-0.13, 0.12, 0.38, 60], [0.14, 0.09, 0.44, 110], [-0.12, -0.03, 0.34, 100]]) s.at([x, y, 0.168 - Math.abs(x) * 0.2], [-8, x * 260, r], () => eye(t, k)); });
  for (const e of [1, -1]) claw(t, e);
}

/** A great hand that holds the robe up by the shoulder, since there is nobody to do it. */
function claw(t: Tailor, e: number) {
  const { s } = t;
  s.skin(mantleW, () => {
    s.ball([0.15 * e, 1.44, 0.125], 0.07, 0.055, 0.045, flesh, 10, 6);
    s.spike([0.14 * e, 1.44, 0.14], [0.1 * e, 1.32, 0.2], [0.05 * e, 1.2, 0.2], { w: 0.075, t: 0.06, p: flesh, seg: 5, blunt: 0.4, belly: 0 });
    const tips: [V3, V3, V3][] = [
      [[0.12 * e, 1.46, 0.13], [0.14 * e, 1.68, 0.1], [0.135 * e, 1.55, -0.085]],
      [[0.16 * e, 1.46, 0.13], [0.2 * e, 1.72, 0.09], [0.19 * e, 1.53, -0.12]],
      [[0.2 * e, 1.45, 0.125], [0.27 * e, 1.68, 0.08], [0.245 * e, 1.49, -0.125]],
      [[0.23 * e, 1.43, 0.11], [0.335 * e, 1.6, 0.06], [0.3 * e, 1.43, -0.1]],
    ];
    for (const [a, b, c] of tips) { s.spike(a, b, c, { w: 0.05, t: 0.045, p: flesh, seg: 7, belly: 0.2, blunt: 0.3 }); s.spike([c[0], c[1] + 0.03, c[2] + 0.02], [c[0], c[1] - 0.005, c[2] - 0.015], [c[0], c[1] - 0.055, c[2] - 0.02], { w: 0.026, t: 0.018, p: nail, seg: 3 }); }
  });
}

export const empty = { body, sleeve };
