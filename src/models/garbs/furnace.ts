import { closedSkirt } from '../outfits';
import type { Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type V3 } from '../sculpt';
import { bared, lamp } from './common';

const iron = paint(0x37303a, { metal: 0.6 }), dark = paint(0x1c181d, { metal: 0.45 }), brass = paint(0x9a6a34, { metal: 0.9 }), bead = paint(0x5c2417, { metal: 0.4 }), fire = lamp(0xff7a24, 0.75), seam = lamp(0xff5a14, 0.6);

/** A crack with light behind it. */
const crack = (t: Tailor, a: V3, b: V3, c: V3, w: number, side: V3) => t.s.spike(a, b, c, { w, t: 0.007, p: seam, seg: 4, side, belly: 0.5 });

function sleeve(t: Tailor, e: number) {
  const x = D.shoulderX * e, { s } = t;
  t.arm(e, t.second, [[1.488, 0.03], [1.474, 0.062], [1.42, 0.072], [1.32, 0.066], [1.2, 0.06], [1.1, 0.054]], { cap: 'top' });
  s.skin(t.armW(e), () => {
    t.tube([[1.115, 0.06], [1.1, 0.074], [1.02, 0.07], [0.93, 0.075], [0.885, 0.07], [0.872, 0.058]], x, iron, { n: 12 });
    for (const y of [1.095, 0.895]) t.tube([[y + 0.012, 0.076], [y, 0.08], [y - 0.012, 0.076]], x, brass, { n: 12 });
    // Molten joins between the plates.
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.4, c = Math.sin(a), z = -Math.cos(a); crack(t, [x + c * 0.072, 1.075, z * 0.076], [x + c * 0.075 + z * 0.018, 1.0, z * 0.079 - c * 0.018], [x + c * 0.077, 0.92, z * 0.081], 0.016, [-z, 0, c]); }
  });
  t.hand(e, dark, { knuckles: seam });
}

/** The habit of an order of one. He kept the fire in it so nobody else would have to. */
function body(t: Tailor) {
  const { s } = t, scorched = paint(0x241612);
  bared(t, paint(0x1d1718), 1.06);
  s.skin(t.torsoW, () => {
    for (const [a0, a1] of [[31, 179], [181, 329]]) s.wrap([{ y: 1.475, rx: 0.125, rz: 0.09, z: 0.012 }, { y: 1.44, rx: 0.195, rz: 0.126, z: 0.008 }, { y: 1.35, rx: 0.21, rz: 0.15 }, { y: 1.24, rx: 0.192, rz: 0.148 }, { y: 1.12, rx: 0.16, rz: 0.124 }].map((r) => ({ ...r, sq: 2.3 })), { a0, a1, nu: 15, out: iron, inn: dark, trim: brass, thick: 0.022 });
    s.wrap([{ y: 1.56, rx: 0.135, rz: 0.128, z: 0.02 }, { y: 1.5, rx: 0.118, rz: 0.11, z: 0.018 }, { y: 1.455, rx: 0.15, rz: 0.112, z: 0.014 }], { a0: 46, a1: 314, nu: 15, out: dark, inn: seam, trim: brass, thick: 0.018 });
  });
  s.on(B.chest, () => { for (const e of [1, -1]) {
    crack(t, [0.085 * e, 0.17, -0.139], [0.12 * e, 0.09, -0.144], [0.1 * e, 0.0, -0.147], 0.016, [1, 0, 0]); crack(t, [0.115 * e, 0.09, -0.145], [0.15 * e, 0.07, -0.128], [0.19 * e, 0.09, -0.085], 0.012, [0, 1, 0]); crack(t, [0.102 * e, 0.02, -0.148], [0.14 * e, -0.03, -0.128], [0.165 * e, -0.05, -0.09], 0.012, [0, 1, 0]);
  } });
  closedSkirt(t, { top: 1.02, hem: 0.12, flare: 0.17, rx: 0.15, rz: 0.118, a0: 16, torn: 0.55, soft: 0.5, out: t.second, inn: scorched, singe: paint(0x8a2a0c, { glow: 0.25, tint: 0.25 }) });
  // An iron apron over the habit, front and back.
  t.belt(1.03, 0.07, dark, { r: 0.156, buckle: brass });
  for (const e of [1, -1]) {
    t.boot(e, dark, { top: 0.44, strap: brass });
    sleeve(t, e);
    t.shoulder(e, (x) => {
      // Kettle domes with fire showing at the rim.
      s.at([x + 0.03 * e, 1.44, 0], [0, 0, -24 * e], () => {
        s.loft([{ y: 0.115, rx: 0.03, rz: 0.034 }, { y: 0.1, rx: 0.078, rz: 0.09 }, { y: 0.06, rx: 0.116, rz: 0.132 }, { y: 0.0, rx: 0.132, rz: 0.15 }, { y: -0.03, rx: 0.13, rz: 0.148 }], { p: iron, n: 16 });
        s.loft([{ y: -0.012, rx: 0.137, rz: 0.155 }, { y: -0.034, rx: 0.137, rz: 0.155 }], { p: brass, n: 16 });
        s.loft([{ y: -0.036, rx: 0.118, rz: 0.136 }, { y: -0.048, rx: 0.112, rz: 0.13 }], { p: fire, n: 16 });
        for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.7, c = Math.cos(a), q = Math.sin(a); crack(t, [c * 0.06, 0.107, q * 0.068], [c * 0.105 - q * 0.02, 0.08, q * 0.12 + c * 0.02], [c * 0.13, 0.015, q * 0.148], 0.014, [-q, 0, c]); }
      });
    });
  }
  rosary(t, bead); boiler(t);
}

function rosary(t: Tailor, p: typeof bead) {
  t.s.skin(t.torsoW, () => { for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, x = Math.sin(a), z = -Math.cos(a), k = i % 6 === 0; t.s.ball([x * 0.176, 0.985 + x * 0.045, z * 0.142], k ? 0.027 : 0.021, k ? 0.027 : 0.021, k ? 0.027 : 0.021, k ? brass : p, 8, 5); } });
}

/** The furnace itself: a door with a grate, and two chimneys past the ears. */
function boiler(t: Tailor) {
  const { s } = t;
  s.on(B.chest, () => s.at([0, 0.02, 0.2], [4, 0, 0], () => {
    s.box(0.29, 0.34, 0.12, iron, { bevel: 0.03, taper: 0.92, taperZ: 0.9 });
    s.at([0, 0.185, 0], [0, 0, 0], () => s.box(0.24, 0.05, 0.1, dark, { bevel: 0.018 }));
    s.at([0, -0.01, 0.06], [0, 0, 0], () => {
      s.at([0, 0, 0], [90, 0, 0], () => { s.loft([{ y: 0.012, rx: 0.112, rz: 0.112 }, { y: -0.01, rx: 0.118, rz: 0.118 }], { p: brass, n: 18 }); s.loft([{ y: 0.016, rx: 0.092, rz: 0.092 }, { y: 0.0, rx: 0.092, rz: 0.092 }], { p: fire, n: 18 }); });
      for (let i = -2; i <= 2; i++) s.at([i * 0.035, 0, 0.021], [0, 0, 0], () => s.box(0.012, 2 * Math.sqrt(Math.max(0, 0.0094 - (i * 0.035) ** 2)), 0.012, dark, { bevel: 0.003 }));
      s.at([0, 0, 0.024], [0, 0, 0], () => s.box(0.19, 0.014, 0.012, dark, { bevel: 0.003 }));
    });
    for (const e of [1, -1]) {
      s.at([0.125 * e, 0.13, 0.0], [0, 0, -13 * e], () => {
        s.loft([{ y: 0.34, rx: 0.048, rz: 0.048 }, { y: 0.31, rx: 0.052, rz: 0.052 }, { y: 0.3, rx: 0.038, rz: 0.038 }, { y: 0, rx: 0.036, rz: 0.036 }], { p: iron, n: 10, flat: true });
        s.loft([{ y: 0.343, rx: 0.036, rz: 0.036 }, { y: 0.333, rx: 0.036, rz: 0.036 }], { p: fire, n: 10 });
        for (const y of [0.1, 0.21]) s.loft([{ y: y + 0.01, rx: 0.041, rz: 0.041 }, { y: y - 0.01, rx: 0.041, rz: 0.041 }], { p: brass, n: 10 });
      });
      for (const y of [0.12, -0.13]) s.ball([0.118 * e, y, 0.06], 0.012, 0.012, 0.008, brass, 6, 4);
    }
  }));
}

export const furnace = { body, sleeve };
