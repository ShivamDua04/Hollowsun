import { collar, jacket, lapels } from '../outfits';
import type { Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type Ring, type V3 } from '../sculpt';
import { bared, cuff, lamp, SLEEVE } from './common';

const china = paint(0xf0eef0, { metal: 0.25 }), silver = paint(0xb9c6d4, { metal: 1 }), ink = paint(0x0d0c12), note = lamp(0xa8f0ff, 0.45);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.main, [...SLEEVE.slice(0, 7), [0.965, 0.047], [0.95, 0.044]], { cap: 'both' });
  cuff(t, e, 0.945, 0.05, 0.05, china); cuff(t, e, 0.985, 0.012, 0.0525, silver);
  t.arm(e, china, [[0.93, 0.038], [0.87, 0.029], [0.85, 0.023]]);
  const x = D.shoulderX * e;
  t.s.skin(t.armW(e), () => { for (let i = 0; i < 3; i++) t.s.ball([x + 0.052 * e, 1.02 + i * 0.03, 0.012], 0.007, 0.007, 0.007, silver, 6, 4); });
  t.hand(e, china);
}

/** Pressed, starched and silent. The tails are ruled for music nobody is allowed to play. */
function body(t: Tailor) {
  const { s } = t;
  bared(t, ink, 0.95);
  jacket(t, 26, 1.0);
  lapels(t, { open: 0.062, to: 1.05, width: 0.07 });
  collar(t, { h: 0.15, flare: 0.045, open: 40 });
  // Ruffles either side of the wound.
  s.skin(t.torsoW, () => { for (const e of [1, -1]) for (let i = 0; i < 5; i++) s.spike([0.03 * e, 1.468 - i * 0.022, -0.06 - i * 0.012], [0.068 * e, 1.465 - i * 0.026, -0.1 - i * 0.009], [0.082 * e, 1.425 - i * 0.027, -0.098 - i * 0.009], { w: 0.042, t: 0.016, p: i % 2 ? china : t.second, seg: 3, side: [0, 0.4, 1], belly: 0.6 }); });
  t.belt(1.02, 0.05, china, { r: 0.139 });
  for (const e of [1, -1]) {
    t.boot(e, ink, { top: 0.5, strap: silver, heel: 0.05 });
    // Silver stripe down the leg and buttons down the front.
    s.skin(t.legW(e), () => s.spike([(D.hipX + 0.068) * e, 0.92, 0], [(D.hipX + 0.07) * e, 0.7, 0], [(D.hipX + 0.052) * e, 0.5, 0], { w: 0.01, t: 0.006, p: silver, seg: 5, side: [0, 0, 1], belly: 0, blunt: 0.9 }));
    s.skin(t.torsoW, () => { for (let i = 0; i < 4; i++) s.ball([(0.105 - i * 0.006) * e, 1.24 - i * 0.055, -0.106 + i * 0.006], 0.011, 0.011, 0.007, silver, 7, 4); });
    sleeve(t, e);
    t.shoulder(e, (x) => { s.at([x + 0.03 * e, 1.475, -0.03], [-52, -24 * e, -34 * e], () => face(t, 1.12, e > 0)); });
  }
  tails(t); staves(t);
  // The third sings at the back, where the tails part.
  s.on(B.hips, () => s.at([0, 0.07, 0.125], [84, 180, 0], () => face(t, 0.95, true)));
}

/** A choir mask: a blank oval with shut eyes and an open mouth. Faces up and outward from where it is drawn. */
function face(t: Tailor, k: number, sings: boolean) {
  const { s } = t;
  s.at([0, 0, 0], [0, 0, 0], () => {
    s.loft([{ y: 0.034, rx: 0.03, rz: 0.044 }, { y: 0.024, rx: 0.052, rz: 0.075 }, { y: 0.0, rx: 0.066, rz: 0.092 }, { y: -0.018, rx: 0.068, rz: 0.094 }], { p: china, n: 16 });
    for (const e of [1, -1]) s.spike([0.008 * e, 0.037, -0.014], [0.03 * e, 0.038, -0.03], [0.054 * e, 0.024, -0.016], { w: 0.022, t: 0.012, p: ink, seg: 3, side: [0, 0, 1], belly: 0.6 });
    s.ball([0, 0.034, 0.04], sings ? 0.019 : 0.024, 0.008, sings ? 0.025 : 0.009, note, 10, 4);
    s.spike([0.03, 0.032, -0.01], [0.034, 0.028, 0.03], [0.044, 0.01, 0.062], { w: 0.005, t: 0.005, p: silver, seg: 3 });
  }, k);
}

/** Two tails to the ankle, ruled with five silver lines each. */
function tails(t: Tailor) {
  const rings: Ring[] = [[1.02, 0.142, 0.11], [0.8, 0.168, 0.15], [0.56, 0.186, 0.182], [0.32, 0.196, 0.21], [0.08, 0.2, 0.235]].map(([y, rx, rz]) => ({ y, rx, rz, sq: 2.2 }));
  const st = t.strands(B.hips, [108, 130, 154, 176, 184, 206, 230, 252], rings, { soft: 0.6, k: 95, drag: 0.8, skirt: true });
  const w = (a: number, v: number) => t.hang(st, a, v);
  t.s.skin(t.torsoW, () => {
    for (const [a0, a1, m] of [[104, 178, 1], [182, 256, -1]]) {
      // Cut on a curve: short at the hip, long at the middle.
      const nu = 15, hem = (u: number) => { const k = m > 0 ? u / (nu - 1) : 1 - u / (nu - 1); return 0.35 + 0.65 * Math.sin(Math.min(1, k * 1.25) * 1.5708); };
      const cut = (a: number) => { const k = m > 0 ? (a - a0) / 74 : (a1 - a) / 74; return Math.min(1, 0.42 + k * 0.95); };
      const shaped = (list: Ring[]) => list;
      t.s.wrap(shaped(rings), { a0, a1, nu, out: t.main, inn: t.trim, thick: 0.01, hem, w });
      for (let i = 0; i < 5; i++) { const a = m > 0 ? 134 + i * 9.4 : 226 - i * 9.4, n = cut(a) > 0.9 ? 5 : 4; t.s.wrap(rings.slice(0, n).map((r) => ({ ...r, rx: r.rx + 0.004, rz: r.rz + 0.004 })), { a0: a - 0.9, a1: a + 0.9, nu: 2, out: silver, inn: silver, thick: 0.003, w }); }
    }
  });
}

/** The last bar she wrote, in silver across the shoulders. Every note in it is a rest except three. */
function staves(t: Tailor) {
  const { s } = t;
  s.on(B.chest, () => s.at([0, 0.06, 0.126], [2, 0, 0], () => {
    s.ink = 0.2;
    const bow = (x: number) => -x * x * 1.1, y = (i: number, x: number) => 0.055 - i * 0.028 + Math.sin(x * 14) * 0.012;
    for (let i = 0; i < 5; i++) { const pts = Array.from({ length: 9 }, (_, k): V3 => { const x = -0.145 + k * 0.03625; return [x, y(i, x), bow(x)]; }); for (let k = 0; k < 8; k++) s.rod(pts[k], pts[k + 1], 0.0032, 0.0032, silver, 4); }
    for (const [x, i, up] of [[-0.09, 3, 1], [0.0, 1.5, 1], [0.088, 2.5, 1]]) { const h = y(i, x); s.at([x, h, bow(x) + 0.004], [0, 0, 20], () => s.ball([0, 0, 0], 0.018, 0.013, 0.007, note, 8, 5)); s.rod([x + 0.015, h, bow(x) + 0.004], [x + 0.015, h + 0.075 * up, bow(x) + 0.004], 0.0036, 0.0036, note, 4); s.spike([x + 0.015, h + 0.075, bow(x) + 0.004], [x + 0.034, h + 0.056, bow(x)], [x + 0.038, h + 0.028, bow(x)], { w: 0.012, t: 0.005, p: note, seg: 3 }); }
    s.ink = 1;
  }));
}

export const tailcoat = { body, sleeve };
