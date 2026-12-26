import { collar, jacket, skirtRings } from '../outfits';
import { V, type Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type Ring } from '../sculpt';
import { bared, cuff, lamp, SLEEVE } from './common';

const gold = paint(0xd0a650, { metal: 1 }), navy = paint(0x232c52), navyDark = paint(0x141a33), silk = paint(0xd7dcf0), singed = paint(0x3b3a52), drum = lamp(0x9fd4ff, 0.35);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.main, SLEEVE, { cap: 'both' });
  for (const [y, r] of [[1.3, 0.064], [1.17, 0.056], [0.93, 0.048]]) cuff(t, e, y, 0.018, r, gold);
  t.arm(e, navy, [[0.92, 0.042], [0.87, 0.034], [0.85, 0.027]]);
  t.hand(e, navy, { knuckles: gold });
  // Ribbons that were meant to be tied to another wrist.
  const x = D.shoulderX * e;
  t.ribbon(e > 0 ? B.foreR : B.foreL, [x + 0.03 * e, 1.13, 0.05], [0.12 * e, -1, 0.35], 0.5, 0.055, silk, navy, { seg: 4, side: [0, 0.3, 1], soft: 0.85, taper: 0.5 });
}

/** She sewed it herself and never got to spoil it. The hem has been standing too close to the weather. */
function body(t: Tailor) {
  const { s } = t;
  bared(t, navy, 0.98);
  jacket(t, 30, 1.02);
  collar(t, { h: 0.1, flare: 0.03, open: 36 });
  // Crossed gold cords over the jacket.
  s.skin(t.torsoW, () => {
    for (const e of [1, -1]) for (const [y, w] of [[1.38, 0.135], [1.31, 0.13], [1.24, 0.12], [1.17, 0.105]]) s.spike([0.062 * e, y, -0.123], [w * 0.8 * e, y + 0.012, -0.112], [w * 1.2 * e, y + 0.035, -0.07], { w: 0.011, t: 0.011, p: gold, seg: 3, side: [0, 1, 0], belly: 0, blunt: 0.9 });
    s.loft([{ y: 1.09, rx: 0.141, rz: 0.108 }, { y: 1.08, rx: 0.146, rz: 0.113 }, { y: 1.0, rx: 0.15, rz: 0.117 }, { y: 0.99, rx: 0.145, rz: 0.112 }].map((r) => ({ ...r, sq: 2.3 })), { p: navy, n: 20 });
    s.loft([{ y: 1.05, rx: 0.153, rz: 0.12, sq: 2.3 }, { y: 1.032, rx: 0.153, rz: 0.12, sq: 2.3 }], { p: gold, n: 20, cap: 'none' });
  });
  for (const e of [1, -1]) {
    t.boot(e, navyDark, { top: 0.48, strap: gold, heel: 0.035 });
    sleeve(t, e);
    t.shoulder(e, (x) => { for (let i = 0; i < 3; i++) s.spike([x - 0.03 * e, 1.5 - i * 0.02, 0], [x + 0.06 * e, 1.53 - i * 0.03, 0], [x + (0.1 + i * 0.012) * e, 1.47 - i * 0.05, 0], { w: 0.14 - i * 0.012, t: 0.018, p: i % 2 ? silk : t.main, tip: gold, seg: 4, side: [0, 0, 1], belly: 0.2 }); });
  }
  // Two layers of skirt, open in front.
  const over = skirtRings(t, { top: 1.0, hem: 0.52, flare: 0.13, rx: 0.144, rz: 0.112 }), os = t.strands(B.hips, [44, 88, 132, 172, 188, 228, 272, 316], over, { soft: 0.6, k: 95, drag: 0.6, skirt: true });
  s.skin(t.torsoW, () => { for (const [a0, a1] of [[40, 178], [182, 320]]) s.wrap(over, { a0, a1, nu: 17, out: t.main, inn: navy, trim: gold, thick: 0.01, w: (a, v) => t.hang(os, a, v) }); });
  train(t); halo(t);
}

/** Veil and train in one: from the shoulders to well behind the heels, in two tails. */
function train(t: Tailor) {
  const rings: Ring[] = [[1.465, 0.15, 0.105, 0.012], [1.2, 0.17, 0.155, 0.02], [0.88, 0.2, 0.215, 0.04], [0.54, 0.25, 0.3, 0.07], [0.2, 0.31, 0.42, 0.1], [0.03, 0.36, 0.6, 0.13]].map(([y, rx, rz, z]) => ({ y, rx, rz, z }));
  const st = t.strands(B.chest, [112, 134, 156, 177, 183, 204, 226, 248], rings, { soft: 0.75, k: 62, drag: 0.95 });
  for (const c of st.chains) c.skirt = V(0, 0, 1);
  t.s.skin(t.torsoW, () => {
    for (const [a0, a1] of [[110, 178.5], [181.5, 250]]) {
      const w = (a: number, v: number) => (v === 0 ? [[B.chest, 1] as const] : t.hang(st, a, v));
      t.s.wrap(rings.map((r, i) => ({ ...r, p: i >= 5 ? singed : i >= 4 ? paint(0x9da3c4) : silk })), { a0, a1, nu: 15, out: silk, inn: navy, thick: 0.01, hem: t.torn(15, 0.9), w });
      // Gold thread down the middle of each tail, forked like what killed the day.
      for (const [d, from] of [[0.5, 0], [0.26, 2], [0.78, 2]]) { const a = a0 + (a1 - a0) * d; t.s.wrap(rings.slice(from, 5).map((r) => ({ ...r, rx: r.rx + 0.004, rz: r.rz + 0.004 })), { a0: a - 1.5, a1: a + 1.5, nu: 2, out: gold, inn: gold, thick: 0.003, w: (q, v) => w(q, v + from) }); }
    }
  });
}

/** A ring of drums that only she was meant to hear. */
function halo(t: Tailor) {
  const { s } = t, R = 0.27;
  s.on(B.chest, () => s.at([0, 0.2, 0.2], [-6, 0, 0], () => {
    s.torus(R, 0.0095, gold, { n: 34, m: 5 });
    s.torus(R - 0.045, 0.005, gold, { n: 30, m: 4 });
    for (const e of [1, -1]) s.rod([0.05 * e, -0.16, -0.08], [0.1 * e, -0.235, 0], 0.01, 0.01, gold, 6);
    for (let i = 0; i < 7; i++) {
      const a = ((90 + (i - 3) * 42) * Math.PI) / 180, big = 1 - Math.abs(i - 3) * 0.09;
      s.at([Math.cos(a) * R, Math.sin(a) * R, 0], [90, 0, 0], () => {
        s.loft([{ y: 0.034, rx: 0.044 * big, rz: 0.044 * big }, { y: 0.026, rx: 0.052 * big, rz: 0.052 * big }, { y: -0.026, rx: 0.052 * big, rz: 0.052 * big }, { y: -0.034, rx: 0.044 * big, rz: 0.044 * big }], { p: navy, n: 12 });
        s.loft([{ y: 0.037, rx: 0.035 * big, rz: 0.035 * big }, { y: -0.037, rx: 0.035 * big, rz: 0.035 * big }], { p: drum, n: 12 });
      });
    }
    for (let i = 0; i < 6; i++) { const a = ((111 + (i - 3) * 42) * Math.PI) / 180, c = Math.cos(a), q = Math.sin(a); s.spike([c * R, q * R, 0], [c * (R + 0.03), q * (R + 0.03), 0], [c * (R + 0.085), q * (R + 0.085), 0], { w: 0.022, t: 0.012, p: gold, seg: 3, side: [-q, c, 0] }); }
  }));
}

export const bridal = { body, sleeve };
