import { skirtRings } from '../outfits';
import type { Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint } from '../sculpt';
import { bared, lamp, links } from './common';

const iron = paint(0x6b6670, { metal: 0.7 }), dark = paint(0x37343d, { metal: 0.5 }), rust = paint(0x7d3f28, { metal: 0.35 }), nail = paint(0xa39a94, { metal: 0.9 }), sack = paint(0x6a5b4b), sackDark = paint(0x40362f), paper = paint(0xd8cbb0);

function sleeve(t: Tailor, e: number) {
  const x = D.shoulderX * e, { s } = t;
  t.arm(e, sackDark, [[1.488, 0.03], [1.474, 0.06], [1.42, 0.068], [1.32, 0.058], [1.2, 0.05], [1.1, 0.047]], { cap: 'top' });
  s.skin(t.armW(e), () => {
    // One long shackle for a gauntlet, held shut with nails.
    t.tube([[1.11, 0.054], [1.095, 0.066], [1.0, 0.06], [0.9, 0.064], [0.885, 0.056]], x, iron, { n: 8, flat: true });
    for (const y of [1.085, 0.91]) t.tube([[y + 0.013, 0.067], [y, 0.071], [y - 0.013, 0.067]], x, rust, { n: 8, flat: true });
    for (const y of [1.04, 0.96]) for (const z of [-0.03, 0.03]) s.ball([x + 0.062 * e, y, z], 0.009, 0.009, 0.009, nail, 5, 4);
    s.at([x + 0.012 * e, 1.15, 0.046], [0, 0, 0], () => s.box(0.08, 0.09, 0.05, iron, { bevel: 0.02 }));
  });
  t.hand(e, dark, { knuckles: iron });
}

/** Iron worn as a punishment, with the wearer's own gravestone chained across the back. */
function body(t: Tailor) {
  const { s } = t;
  bared(t, paint(0x2b2728), 1.04);
  // Breastplate in two halves that no longer meet over the heart.
  s.skin(t.torsoW, () => {
    for (const [a0, a1] of [[33, 178], [182, 327]]) s.wrap([{ y: 1.47, rx: 0.12, rz: 0.088, z: 0.012 }, { y: 1.44, rx: 0.186, rz: 0.118, z: 0.008 }, { y: 1.35, rx: 0.196, rz: 0.138 }, { y: 1.25, rx: 0.176, rz: 0.134 }, { y: 1.15, rx: 0.148, rz: 0.114 }].map((r) => ({ ...r, sq: 2.4 })), { a0, a1, nu: 13, out: iron, inn: dark, trim: rust, thick: 0.02 });
    for (let i = 0; i < 3; i++) s.loft([{ y: 1.155 - i * 0.04, rx: 0.139 + i * 0.003, rz: 0.107 }, { y: 1.118 - i * 0.04, rx: 0.147 + i * 0.003, rz: 0.114 }], { p: i % 2 ? iron : dark, n: 12, flat: true });
    s.wrap([{ y: 1.585, rx: 0.115, rz: 0.115, z: 0.012 }, { y: 1.51, rx: 0.098, rz: 0.094, z: 0.014 }, { y: 1.455, rx: 0.135, rz: 0.104, z: 0.012 }], { a0: 40, a1: 320, nu: 13, out: iron, inn: dark, trim: rust, thick: 0.014 });
  });
  s.on(B.chest, () => { for (const e of [1, -1]) { links(t, [[0.15 * e, 0.19, -0.1], [0.105 * e, 0.12, -0.147], [0.085 * e, 0.02, -0.146], [0.12 * e, -0.09, -0.112]], nail, 0.0145); for (const y of [0.16, 0.05, -0.05]) s.ball([0.112 * e, y, -0.136 + (y < 0 ? 0.012 : 0)], 0.011, 0.011, 0.008, nail, 6, 4); } });
  t.belt(1.02, 0.055, t.leather, { r: 0.15, buckle: nail });

  // Iron aprons at the hips, sackcloth behind.
  const rings = skirtRings(t, { top: 1.0, hem: 0.3, flare: 0.11, rx: 0.144, rz: 0.112 }), base = [30, 78, 128, 172], angles = [...base, ...base.map((a) => 360 - a).reverse()], st = t.strands(B.hips, angles, rings, { soft: 0.5, k: 120, drag: 0.4, skirt: true });
  const plates = skirtRings(t, { top: 1.02, hem: 0.66, flare: 0.075, rx: 0.156, rz: 0.124 }), ps = t.strands(B.hips, [44, 84, 276, 316], plates, { soft: 0.25, k: 220, drag: 0.15, skirt: true });
  s.skin(t.torsoW, () => {
    for (const [a0, a1] of [[62, 178], [182, 298]]) s.wrap(rings, { a0, a1, nu: 15, out: sack, inn: sackDark, thick: 0.012, hem: t.torn(15, 0.55), w: (a, v) => t.hang(st, a, v) });
    for (const a of [44, 84, 276, 316]) s.wrap(plates, { a0: a - 19, a1: a + 19, nu: 5, out: a % 5 ? iron : dark, inn: dark, trim: rust, thick: 0.018, w: (_a, v) => t.hang(ps, a, v) });
  });
  for (const e of [1, -1]) {
    t.boot(e, dark, { top: 0.44, strap: rust });
    s.skin(t.legW(e), () => { const x = D.hipX * e; s.at([x, 0.3, -0.054], [4, 0, 0], () => s.box(0.08, 0.25, 0.045, iron, { bevel: 0.014, taper: 1.14 })); s.at([x, 0.5, -0.068], [0, 0, 0], () => s.box(0.09, 0.1, 0.05, iron, { bevel: 0.024 })); });
    sleeve(t, e);
    // Coffin-lid shoulders with nails driven through them.
    t.shoulder(e, (x) => {
      for (let i = 0; i < 3; i++) s.at([x + (0.02 + i * 0.026) * e, 1.508 - i * 0.056, 0], [0, 0, (-12 - i * 20) * e], () => { s.box(0.2 - i * 0.022, 0.036, 0.25 - i * 0.026, i % 2 ? dark : iron, { bevel: 0.012 }); s.at([0, -0.017, 0], [0, 0, 0], () => s.box(0.206 - i * 0.022, 0.011, 0.256 - i * 0.026, rust, { bevel: 0.004 })); });
      for (const z of [-0.07, 0.07]) s.spike([x + 0.05 * e, 1.5, z], [x + 0.07 * e, 1.56, z], [x + 0.085 * e, 1.62, z * 1.15], { w: 0.02, t: 0.02, p: nail, seg: 2, belly: 0, blunt: 0.35 });
    });
  }
  stone(t);
}

function stone(t: Tailor) {
  const { s } = t, slab = paint(0x57535c), edge = paint(0x3c3942), rune = lamp(0xffd08a, 0.35);
  s.on(B.chest, () => s.at([0, -0.02, 0.215], [6, 0, 3], () => {
    s.box(0.34, 0.5, 0.075, slab, { bevel: 0.016, taper: 1.06, taperZ: 1 });
    // Rounded head of the stone.
    s.at([0, 0.25, 0], [90, 0, 0], () => s.loft([{ y: 0.037, rx: 0.172, rz: 0.115, sq: 2.2 }, { y: -0.037, rx: 0.172, rz: 0.115, sq: 2.2 }], { p: slab, n: 18, flat: false }));
    s.at([0, 0.25, 0.034], [0, 0, 0], () => s.torus(0.082, 0.009, rune, { n: 20, m: 4, flatten: 0.6 }));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; s.at([Math.cos(a) * 0.05, 0.25 + Math.sin(a) * 0.05, 0.037], [0, 0, (a * 180) / Math.PI], () => s.box(0.036, 0.008, 0.006, rune, { bevel: 0.001 })); }
    // The name has been cut away, line by line.
    for (let i = 0; i < 5; i++) for (const [x, w] of [[[-0.05, 0.13], [0.07, 0.07]], [[-0.075, 0.07], [0.045, 0.13]], [[0, 0.2]], [[-0.06, 0.1], [0.065, 0.09]], [[0.0, 0.1]]][i]) s.at([x, 0.09 - i * 0.062, 0.0375], [0, 0, (i % 2 ? 1 : -1) * 1.5], () => s.box(w, 0.013, 0.006, i === 2 ? rune : edge, { bevel: 0.001 }));
    s.spike([0.17, -0.02, 0.03], [0.1, 0.03, 0.04], [0.06, 0.13, 0.038], { w: 0.014, t: 0.008, p: edge, seg: 4, side: [0, 1, 0] });
    links(t, [[-0.19, 0.17, 0.02], [-0.1, 0.13, 0.048], [0.08, -0.12, 0.048], [0.185, -0.2, 0.02]], nail, 0.017);
    links(t, [[0.19, 0.17, 0.02], [0.1, 0.13, 0.05], [-0.08, -0.12, 0.05], [-0.185, -0.2, 0.02]], nail, 0.017);
  }));
  for (const [x, l] of [[-0.13, 0.34], [-0.075, 0.24], [0.14, 0.3]]) t.ribbon(B.chest, [x, 1.0, 0.262], [0, -1, 0.05], l, 0.045, paper, paint(0xa3977e), { seg: 3, soft: 0.8 });
}

export const penitent = { body, sleeve };
