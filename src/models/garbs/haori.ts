import { closedSkirt, lapels } from '../outfits';
import type { Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint } from '../sculpt';
import { bared, cuff, lamp } from './common';

const white = paint(0xefe6da), black = paint(0x19151b), steel = paint(0xb9b5c4, { metal: 0.95 }), cut = lamp(0xff3a46, 0.5);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.main, [[1.488, 0.03], [1.474, 0.064], [1.42, 0.074], [1.32, 0.068], [1.22, 0.064], [1.12, 0.058]], { cap: 'top' });
  t.arm(e, black, [[1.15, 0.036], [1.08, 0.039], [0.97, 0.035], [0.87, 0.029], [0.85, 0.023]]);
  for (const y of [1.0, 0.94, 0.89]) cuff(t, e, y, 0.012, 0.039, t.main, 10);
  t.bell(e, t.main, t.trimDark, { from: 1.24, to: 0.98, drop: 0.3, r: 0.066 });
  t.hand(e, e > 0 ? t.wrapping : black);
}

/** Cut from what he wore to his last duel. It was white when he put it on. */
function body(t: Tailor) {
  const { s } = t;
  bared(t, black);
  // Black pleated hakama and a bone-white sash.
  closedSkirt(t, { top: 1.0, hem: 0.16, flare: 0.13, pleats: true, soft: 0.5, out: black, inn: paint(0x0d0a0e) });
  t.belt(1.04, 0.09, white, { r: 0.14 }); t.belt(1.04, 0.02, t.main, { r: 0.146 });
  for (const e of [1, -1]) {
    t.foot(e, white, paint(0x2a1b18), { heel: 0.03 });
    t.tube([[0.2, 0.05, 0.055, 0.006], [0.1, 0.044, 0.052, 0.002]], D.hipX * e, white);
    sleeve(t, e);
  }
  // The haori hangs from the shoulders in one torn piece, open in front.
  const rows = [[1.49, 0.082, 0.07], [1.466, 0.142, 0.09], [1.43, 0.198, 0.112], [1.33, 0.206, 0.134], [1.16, 0.196, 0.15], [0.96, 0.22, 0.176], [0.74, 0.255, 0.215], [0.46, 0.3, 0.262]].map(([y, rx, rz]) => ({ y, rx, rz, z: 0.008, sq: 2.3 }));
  const low = rows.slice(4), st = t.strands(B.chest, [52, 92, 134, 172, 188, 226, 268, 308], low, { soft: 0.66, k: 85, drag: 0.9 });
  for (const c of st.chains) c.skirt = c.points[0].clone().setY(0).normalize();
  s.skin(t.torsoW, () => {
    s.wrap(rows.slice(0, 5), { a0: 32, a1: 328, nu: 29, out: t.main, inn: t.mainDark, thick: 0.012 });
    s.wrap(low, { a0: 32, a1: 328, nu: 41, out: t.main, inn: t.trimDark, thick: 0.012, hem: t.torn(41, 0.8), w: (a, v) => t.hang(st, a, v) });
  });
  lapels(t, { open: 0.07, to: 1.1, width: 0.045 });
  marks(t); blades(t); mask(t);
}

/** Five strokes and a flower: the last of a very long count. */
function marks(t: Tailor) {
  const { s } = t;
  s.on(B.chest, () => s.at([0, 0.035, 0.153], [-3, 0, 0], () => {
    s.ink = 0.3;
    for (let i = 0; i < 4; i++) { const x = -0.09 + i * 0.045; s.spike([x + 0.01, 0.13 - (i % 2) * 0.012, -Math.abs(x) * 0.1], [x - 0.004, 0.02, 0.004 - Math.abs(x) * 0.1], [x - 0.008, -0.115 + (i % 3) * 0.012, 0.004], { w: 0.02, t: 0.007, p: cut, seg: 5, belly: 0.7 }); }
    s.spike([-0.125, -0.06, -0.012], [0, 0.03, 0.009], [0.092, 0.095, -0.008], { w: 0.022, t: 0.007, p: cut, seg: 6, side: [0.5, -0.8, 0], belly: 0.7 });
    s.at([0.105, -0.075, -0.004], [0, 0, 0], () => { for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3, x = Math.sin(a), y = Math.cos(a); s.spike([0, 0, 0], [x * 0.03, y * 0.03, 0.006], [x * 0.052, y * 0.052, 0], { w: 0.034, t: 0.008, p: white, seg: 4, side: [y, -x, 0], belly: 1.2 }); } s.ball([0, 0, 0.006], 0.01, 0.01, 0.006, cut, 7, 4); });
    s.ink = 1;
  }));
}

/** Broken duelling blades pushed through the sash. */
function blades(t: Tailor) {
  const { s } = t;
  s.on(B.hips, () => {
    for (const [tilt, len, y, grip] of [[62, 0.52, 0.07, 1], [80, 0.44, 0.055, 1], [-70, 0.48, 0.075, -1]] as const) s.at([0, y, 0.235 + (tilt === 80 ? 0.022 : 0)], [0, 0, tilt], () => {
      s.blade([{ y: 0.02, z: 0, f: 0.026, b: 0.018, t: 0.006 }, { y: len - 0.05, z: 0, f: 0.025, b: 0.017, t: 0.0055 }, { y: len, z: 0, f: -0.012, b: 0.016, t: 0.003 }].map((q) => ({ ...q })), { edge: white, flat: steel, spine: steel });
      s.at([0, 0.01, 0], [90, 0, 0], () => s.torus(0.026, 0.006, paint(0xc59a4a, { metal: 1 }), { n: 10, m: 4 }));
      s.loft([{ y: 0, rx: 0.012, rz: 0.015 }, { y: -0.2, rx: 0.012, rz: 0.015 }], { p: grip > 0 ? black : t.main, n: 7 });
    });
  });
}

/** Half a cracked white mask, tied at the hip. */
function mask(t: Tailor) {
  const { s } = t;
  s.on(B.hips, () => s.at([-0.19, 0.0, -0.09], [0, 55, 8], () => {
    s.at([0, 0, 0], [90, 0, 0], () => s.loft([{ y: 0.012, rx: 0.05, rz: 0.075, sq: 2.4 }, { y: -0.012, rx: 0.062, rz: 0.088, sq: 2.4 }], { p: white, n: 14 }));
    for (const e of [1, -1]) s.at([0.024 * e, 0.018, -0.014], [0, 0, 14 * e], () => s.box(0.03, 0.009, 0.006, black, { bevel: 0.002 }));
    s.spike([0.02, 0.085, -0.014], [-0.004, 0.03, -0.016], [0.012, -0.03, -0.014], { w: 0.007, t: 0.005, p: cut, seg: 4 });
  }));
}

export const haori = { body, sleeve };
