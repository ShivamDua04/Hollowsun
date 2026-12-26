import { BONE as B, DIM as D } from './skeleton';
import { paint, type Paint, type Ring } from './sculpt';
import { shade } from './face';
import { V, type Tailor } from './parts';

/** Panel edges pulled back over the chest, showing the lining. */
export function lapels(t: Tailor, o: { open: number; to: number; width: number }) {
  const k = t.bulk;
  t.s.skin(t.torsoW, () => {
    for (const e of [1, -1]) {
      const rows = [[1.475, 0.05, -0.052, 0.02], [1.44, 0.066, -0.088, 0.075], [1.36, o.open, -0.118, o.width], [1.26, o.open * 0.94, -0.124, o.width * 0.72], [o.to, o.open * 0.72, -0.112, 0.012]].map(([y, x, z, w]) => {
        const a = V(x * k * e, y, (z - 0.004) * k), b = V((x + w) * k * e, y + w * 0.12, (z - 0.016 + w * 0.34) * k);
        return e > 0 ? [a, b] : [b, a];
      });
      t.s.sheet(rows, { out: t.trim, inn: t.main, thick: 0.01 });
    }
  });
}
export function collar(t: Tailor, o: { h: number; flare: number; open: number }) {
  t.s.skin(() => [[B.chest, 1]], () => t.s.wrap([
    { y: 1.475 + o.h, rx: 0.075 + o.flare, rz: 0.07 + o.flare, z: 0.016 }, { y: 1.475 + o.h * 0.45, rx: 0.074 + o.flare * 0.45, rz: 0.068 + o.flare * 0.4, z: 0.018 }, { y: 1.455, rx: 0.09, rz: 0.078, z: 0.014 },
  ], { a0: o.open, a1: 360 - o.open, nu: 17, out: t.main, inn: t.trim, thick: 0.012 }));
}
/** Upper half of a coat: open at the front from `open` degrees. */
export function jacket(t: Tailor, open: number, to = 1.03) {
  const k = t.bulk;
  const rows: Ring[] = [
    { y: 1.482, rx: 0.078, rz: 0.066, z: 0.014 }, { y: 1.462, rx: 0.135, rz: 0.088, z: 0.012, sq: 2.3 }, { y: 1.425, rx: 0.19, rz: 0.106, z: 0.008, sq: 2.6 }, { y: 1.35, rx: 0.19, rz: 0.12, z: 0.004, sq: 2.6 },
    { y: 1.24, rx: 0.164, rz: 0.118, sq: 2.5 }, { y: 1.13, rx: 0.137, rz: 0.102, sq: 2.4 }, { y: to, rx: 0.136, rz: 0.1, sq: 2.3 },
  ].map((r) => ({ ...r, rx: r.rx * k, rz: r.rz * k }));
  t.s.skin(t.torsoW, () => t.s.wrap(rows, { a0: open, a1: 360 - open, nu: 24, out: t.main, inn: t.trimDark, thick: 0.01 }));
}

const SKIRT_ANGLES = [48, 92, 138, 172];
export interface SkirtShape { top: number; hem: number; flare: number; rx?: number; rz?: number }
export const skirtRings = (t: Tailor, o: SkirtShape): Ring[] => [0, 0.33, 0.66, 1].map((v) => ({
  y: o.top + (o.hem - o.top) * v, rx: ((o.rx ?? 0.138) + o.flare * Math.pow(v, 0.8)) * t.bulk, rz: ((o.rz ?? 0.106) + o.flare * 1.05 * Math.pow(v, 0.8)) * t.bulk, sq: 2.2,
}));

/** One coat sleeve with the arm in it. The hero's sword arm is torn off at the elbow and bandaged. */
export function coatSleeve(t: Tailor, e: number) {
  const { s } = t, k = t.bulk;
  const bare = !!t.look.chosen && e === 1;
  t.arm(e, t.main, bare
    ? [[1.488, 0.03], [1.474, 0.062], [1.42, 0.071], [1.32, 0.064], [1.21, 0.062], [1.165, 0.07]]
    : [[1.488, 0.03], [1.474, 0.062], [1.42, 0.071], [1.32, 0.06], [1.2, 0.052], [1.145, 0.053], [1.05, 0.056], [0.96, 0.066]], { cap: 'both' });
  if (bare) {
    t.arm(e, t.skin, [[1.19, 0.044], [1.145, 0.042], [1.08, 0.043], [0.97, 0.036], [0.87, 0.028], [0.85, 0.022]]);
    t.bandage(e, 1.16, 0.85, 0.046, 0.031);
    t.hand(e, t.wrapping);
    t.ribbon(B.foreR, [D.shoulderX, 1.06, 0.045], [0, -0.2, 1], 0.34, 0.026, t.wrapping, paint(0x8f8272), { side: [0, 1, 0], soft: 0.9, drag: 0.9, seg: 3 });
  } else {
    s.skin(t.armW(e), () => {
      const x = D.shoulderX * e + (k - 1) * 0.05 * e;
      // Turned-back cuff.
      t.tube([[0.985, 0.066 * k], [0.98, 0.073 * k], [0.93, 0.078 * k], [0.925, 0.068 * k]], x, t.trim);
      t.tube([[1.2, 0.058 * k], [1.185, 0.059 * k]], x, t.leather, { n: 12 });
    });
    t.arm(e, t.leather, [[0.95, 0.034], [0.87, 0.03], [0.85, 0.026]]);
    t.hand(e, t.leather, { knuckles: t.iron });
  }
}

export function coat(t: Tailor) {
  const { s, look } = t, hero = !!look.chosen;
  const trousers = paint(shade(look.secondary, 0.8));
  t.torso(hero ? t.skin : t.second, trousers);
  if (hero) ribcage(t);
  t.legs(trousers, 1.06);
  for (const e of [1, -1]) { t.boot(e, t.leather, { strap: paint(0x3d2b2a) }); }
  const open = hero ? 27 : 20;
  jacket(t, open);
  lapels(t, { open: hero ? 0.066 : 0.05, to: 1.08, width: 0.062 });
  collar(t, { h: 0.115, flare: 0.052, open: 44 });
  t.belt(1.035, 0.05, t.leather, { buckle: t.iron });
  t.belt(0.985, 0.034, paint(0x3a2a28), { r: 0.146, tilt: 14, buckle: t.iron, grow: 0.006 });

  // Tails: split behind, open in front, torn at the hem, crimson inside.
  const rings = skirtRings(t, { top: 1.02, hem: 0.24, flare: 0.13 }), angles = [...SKIRT_ANGLES, ...SKIRT_ANGLES.map((a) => 360 - a).reverse()];
  const st = t.strands(B.hips, angles, rings, { soft: 0.62, k: 95, drag: 0.85, skirt: true });
  s.skin(t.torsoW, () => {
    for (const [a0, a1] of [[40, 178.5], [181.5, 320]]) s.wrap(rings, { a0, a1, nu: 19, out: t.main, inn: t.trim, thick: 0.01, hem: t.torn(19, hero ? 0.62 : 0.3), w: (a, v) => t.hang(st, a, v) });
  });

  for (const e of [1, -1]) {
    coatSleeve(t, e);
    t.shoulder(e, (x) => {
      if (hero && e === -1) for (let i = 0; i < 3; i++) s.at([x - 0.016 - i * 0.012, 1.478 - i * 0.042, 0], [0, 0, 24 + i * 15], () => s.box(0.118 - i * 0.008, 0.016, 0.15 - i * 0.012, i ? t.iron : t.trimDark, { bevel: 0.007 }));
      else s.at([x + 0.004 * e, 1.488, 0], [0, 0, -14 * e], () => s.box(0.09, 0.014, 0.05, t.trim, { bevel: 0.005 }));
    });
  }
  if (hero) {
    // The eaten sun, burnt into the back: the first thing you see in third person.
    s.ink = 0.35;
    s.on(B.chest, () => s.at([0, 0.085, 0.1285], [0, 0, 0], () => {
      const mark = paint(0xd11226, { glow: 0.55 });
      s.torus(0.082, 0.0075, mark, { from: 118, to: 430, n: 26, m: 4, flatten: 0.6 });
      for (const [a, l, w] of [[20, 0.05, 0.016], [48, 0.03, 0.012], [75, 0.066, 0.018], [150, 0.04, 0.014], [182, 0.06, 0.017], [212, 0.034, 0.012], [246, 0.075, 0.019], [276, 0.036, 0.013], [312, 0.055, 0.016], [344, 0.03, 0.012]]) {
        const r = (a * Math.PI) / 180, x = Math.cos(r), y = Math.sin(r);
        s.spike([x * 0.084, y * 0.084, 0], [x * (0.084 + l * 0.5), y * (0.084 + l * 0.5), 0.002], [x * (0.084 + l), y * (0.084 + l), -Math.abs(x) * 0.012], { w, t: 0.006, p: mark, seg: 3, side: [y, -x, 0], belly: 0 });
      }
    }));
    s.ink = 1;
  }
}

/** The hero's chest: split open, black inside, ringed with cracks. The flame itself is drawn separately. */
export function ribcage(t: Tailor) {
  const { s } = t, black = paint(0x070406), ember = paint(0xb81226, { glow: 0.75 });
  s.on(B.chest, () => {
    const z = -0.108;
    s.at([0, 0.09, z + 0.004], [0, 0, 0], () => s.ball([0, 0, 0], 0.036, 0.052, 0.012, black, 10, 6));
    // Broken edges and cracks running out from the wound.
    s.ink = 0;
    for (let i = 0; i < 11; i++) { const r = i * 0.5712 + 0.3, l = [0.03, 0.016, 0.024][i % 3]; s.spike([Math.sin(r) * 0.026, 0.09 + Math.cos(r) * 0.04, z - 0.004], [Math.sin(r) * 0.036, 0.09 + Math.cos(r) * 0.056, z - 0.003], [Math.sin(r) * (0.036 + l * 0.6), 0.09 + Math.cos(r) * (0.052 + l), z + 0.002], { w: 0.022, t: 0.006, p: black, seg: 3, side: [Math.cos(r), -Math.sin(r), 0], belly: 0 }); }
    for (const [a, l] of [[12, 0.085], [58, 0.05], [104, 0.075], [150, 0.045], [196, 0.09], [236, 0.055], [283, 0.07], [322, 0.05]]) {
      const r = (a * Math.PI) / 180, x = Math.sin(r), y = Math.cos(r), bend = ((a % 5) - 2) * 0.009, curve = (d: number) => z + 0.0005 + d * d * 2.2;
      s.spike([x * 0.03, 0.09 + y * 0.046, curve(0.03 * x) - 0.003], [x * (0.03 + l * 0.5) + bend, 0.09 + y * (0.046 + l * 0.5), curve((0.03 + l * 0.5) * x) - 0.003], [x * (0.03 + l), 0.09 + y * (0.046 + l), curve((0.03 + l) * x) - 0.001], { w: 0.0065, t: 0.004, p: ember, seg: 3, side: [y, -x, 0] });
    }
    s.ink = 1;
  });
  t.s.skin(t.torsoW, () => { for (let i = 0; i < 6; i++) t.s.loft([{ y: 1.165 - i * 0.022, rx: 0.121 - i * 0.0015, rz: 0.089 - i * 0.001, tilt: (i % 3 - 1) * 5, sq: 2.4 }, { y: 1.139 - i * 0.022, rx: 0.123 - i * 0.0015, rz: 0.091 - i * 0.001, tilt: (i % 3 - 1) * 5, sq: 2.4 }], { p: i % 3 === 1 ? paint(0x968a7a) : t.wrapping, n: 16 }); });
}

/** Overlapping collar edges of robes and kimono. */
export function crossed(t: Tailor, p = t.trim, under = paint(0xd9d0c6)) {
  const k = t.bulk, bust = t.soft ? 0.018 : 0;
  t.s.skin(t.torsoW, () => {
    for (const [e, q, off] of [[1, under, 0.0], [-1, under, 0.002], [1, p, 0.006], [-1, p, 0.011]] as const) {
      const shift = q === under ? 0.014 : 0, w = 0.032;
      const rows = [[1.488, 0.056, 0.03], [1.468, 0.06, -0.042], [1.42, 0.054, -0.086], [1.34, 0.028, -0.108 - bust], [1.24, -0.018, -0.112 - bust], [1.12, -0.062, -0.09]].slice(0, e > 0 ? 4 : 6).map(([y, x, z]) => {
        const a = V((x - shift - w * 0.4) * k * e, y, (z - off - 0.004) * k), b = V((x - shift + w * 0.7) * k * e, y - 0.004, (z - off + 0.002) * k);
        return e > 0 ? [a, b] : [b, a];
      });
      t.s.sheet(rows, { out: q, inn: q, thick: 0.01 });
    }
  });
}
export function wideSleeves(t: Tailor, o: { drop: number; hands?: 'skin' | 'wrap' }) {
  for (const e of [1, -1]) {
    t.arm(e, t.main, [[1.488, 0.03], [1.472, 0.062], [1.42, 0.07], [1.32, 0.062], [1.2, 0.056], [1.1, 0.05]], { cap: 'top' });
    t.arm(e, t.skin, [[1.15, 0.034], [1.08, 0.036], [0.97, 0.032], [0.87, 0.026], [0.85, 0.02]]);
    t.bell(e, t.main, t.trimDark, { from: 1.22, drop: o.drop });
    if (o.hands === 'wrap') t.bandage(e, 1.02, 0.85, 0.036, 0.029);
    t.hand(e, o.hands === 'wrap' ? t.wrapping : t.skin);
  }
}
export function closedSkirt(t: Tailor, o: SkirtShape & { pleats?: boolean; torn?: number; a0?: number; soft?: number; under?: Paint; out?: Paint; inn?: Paint; /** Colour the cloth fades to at the hem. */ singe?: Paint }) {
  const out = o.out ?? t.main, inn = o.inn ?? t.trimDark, fold = o.out ? inn : t.mainDark;
  const rings = skirtRings(t, o), a0 = o.a0 ?? 0, base = [24, 68, 112, 156], angles = [...base, ...base.map((a) => 360 - a).reverse()], nu = 33;
  const st = t.strands(B.hips, angles, rings, { soft: o.soft ?? 0.55, k: 90, drag: 0.6, skirt: true }), n = angles.length;
  const hang = (a: number, v: number) => {
    // Close the circle between the last and the first strand.
    if (a >= angles[0] && a <= angles[n - 1]) return t.hang(st, a, v);
    const f = a > 180 ? (a - angles[n - 1]) / (360 - angles[n - 1] + angles[0]) : (a + 360 - angles[n - 1]) / (360 - angles[n - 1] + angles[0]);
    return t.hang({ angles: [0, 1], chains: [st.chains[n - 1], st.chains[0]] }, Math.min(0.999, f), v);
  };
  t.s.skin(t.torsoW, () => t.s.wrap(o.singe ? rings.map((r, i) => (i === rings.length - 1 ? { ...r, p: o.singe } : r)) : rings, { a0, a1: 360 - a0, nu, out, inn, trim: o.torn || o.out ? undefined : t.trim, thick: 0.01, hem: o.torn ? t.torn(nu, o.torn) : undefined, w: hang }));
  if (o.under) t.s.skin(t.torsoW, () => t.s.wrap(rings.map((r, i) => ({ ...r, y: r.y - i * 0.022, rx: r.rx - 0.012 - i * 0.004, rz: r.rz - 0.012 - i * 0.004 })), { a0: 0, a1: 360, nu, out: o.under!, inn: t.trimDark, trim: paint(0xe6e0e4), thick: 0.006, w: hang }));
  if (o.pleats) t.s.skin(t.torsoW, () => { for (let a = 12; a < 360; a += 24) t.s.wrap(rings.map((r) => ({ ...r, rx: r.rx + 0.004, rz: r.rz + 0.004 })), { a0: a - 2.4, a1: a + 2.4, nu: 2, out: fold, inn: fold, thick: 0.004, w: hang }); });
}

export function robe(t: Tailor) {
  const { s } = t;
  t.torso(t.main); t.legs(t.secondDark, 1, 0.6);
  for (const e of [1, -1]) t.foot(e, t.leather, paint(0x140e10));
  crossed(t, t.trim);
  wideSleeves(t, { drop: 0.3 });
  closedSkirt(t, { top: 1.03, hem: 0.07, flare: 0.13 });
  // Mantle over the shoulders, rope belt and a string of heavy beads.
  s.skin((x, y) => (y > 1.4 ? [[B.chest, 0.8], [x > 0 ? B.clavR : B.clavL, 0.2]] : [[B.chest, 1]]), () => s.wrap([{ y: 1.52, rx: 0.078, rz: 0.072, z: 0.014 }, { y: 1.488, rx: 0.13, rz: 0.1, z: 0.012 }, { y: 1.44, rx: 0.232, rz: 0.134, z: 0.01, sq: 2.3 }, { y: 1.33, rx: 0.262, rz: 0.156, z: 0.008, sq: 2.3 }], { a0: 16, a1: 344, nu: 26, out: t.second, inn: t.secondDark, trim: t.trim, thick: 0.012 }));
  t.belt(1.04, 0.05, t.trim); t.belt(1.0, 0.03, paint(0xa8946e), { r: 0.14 });
  t.ribbon(B.hips, [0.07, 1.0, -0.118], [0, -1, 0], 0.42, 0.024, paint(0xa8946e), paint(0x7c6a4c), { seg: 3, soft: 0.8 });
  const bead = paint(0x2b1a16, { metal: 0.5 });
  s.skin(() => [[B.chest, 1]], () => { for (let i = 0; i < 19; i++) { const a = -1.25 + (i / 18) * 2.5, big = i === 9; s.ball([Math.sin(a) * 0.115, 1.46 - Math.cos(a) * 0.19 + 0.02, -0.128 - Math.cos(a) * 0.035 + Math.abs(a) * 0.028], big ? 0.026 : 0.0155, big ? 0.026 : 0.0155, big ? 0.026 : 0.0155, big ? t.trim : bead, 7, 5); } });
}

export function kimono(t: Tailor) {
  const { s } = t;
  t.torso(t.main); t.legs(t.second, 1, 0.6);
  crossed(t);
  wideSleeves(t, { drop: 0.36, hands: 'wrap' });
  for (const e of [1, -1]) {
    t.foot(e, paint(0xe3dcd2), paint(0x2a1b18), { heel: 0.03 });
    t.tube([[0.2, 0.05, 0.055, 0.006], [0.1, 0.044, 0.052, 0.002]], D.hipX * e, paint(0xe3dcd2));
  }
  closedSkirt(t, { top: 1.0, hem: 0.13, flare: 0.17, pleats: true, soft: 0.6 });
  // Wide obi with a cord and a knot behind.
  const k = t.bulk;
  s.skin(t.torsoW, () => {
    s.loft([[1.17, 0.13, 0.1], [1.16, 0.136, 0.106], [1.02, 0.142, 0.11], [1.005, 0.138, 0.106]].map(([y, rx, rz]) => ({ y, rx: rx * k, rz: rz * k, sq: 2.3 })), { p: t.trim, n: 20 });
    s.loft([{ y: 1.095, rx: 0.144 * k, rz: 0.112 * k, sq: 2.3 }, { y: 1.075, rx: 0.144 * k, rz: 0.112 * k, sq: 2.3 }], { p: paint(0xe8dfd2), n: 20, cap: 'none' });
    for (const e of [1, -1]) s.at([0.07 * e, 1.1, 0.135], [0, 0, 24 * e], () => s.box(0.13, 0.1, 0.05, t.trim, { bevel: 0.016 }));
    s.at([0, 1.09, 0.15], [0, 0, 0], () => s.box(0.05, 0.075, 0.06, t.trimDark, { bevel: 0.014 }));
  });
  for (const e of [1, -1]) t.ribbon(B.hips, [0.045 * e, 1.05, 0.15], [0.1 * e, -1, 0.12], 0.5, 0.07, t.trim, t.trimDark, { seg: 4, torn: true });
}

export function rags(t: Tailor) {
  const { s } = t, cloth = t.main;
  t.torso(t.skin); t.legs(t.second, 0.98);
  const bone = paint(shade(t.skin.c, 0.62));
  s.skin(t.torsoW, () => { for (let i = 0; i < 4; i++) for (const e of [1, -1]) s.spike([0.02 * e, 1.31 - i * 0.034, -0.1 + i * 0.003], [0.08 * e, 1.322 - i * 0.036, -0.112 + i * 0.006], [0.128 * e, 1.295 - i * 0.036, -0.055], { w: 0.011, t: 0.012, p: bone, seg: 3, side: [0, 1, 0], belly: 0 }); });
  for (const e of [1, -1]) {
    // Bare clawed feet and wrapped shins.
    t.foot(e, t.skin, bone, { heel: 0.012 });
    s.skin(t.legW(e), () => { for (let i = 0; i < 8; i++) t.tube([[0.33 - i * 0.026, 0.052 - i * 0.001, 0.058 - i * 0.001, 0.008], [0.302 - i * 0.026, 0.054 - i * 0.001, 0.06 - i * 0.001, 0.008]], D.hipX * e, i % 3 === 1 ? paint(shade(t.wrapping.c, 0.55)) : paint(shade(t.wrapping.c, 0.75))); });
    t.arm(e, t.skin);
    t.bandage(e, e > 0 ? 1.1 : 1.0, 0.86, 0.041, 0.03, paint(shade(t.wrapping.c, 0.72)));
    t.hand(e, t.skin, { claws: paint(0x1a1214) });
  }
  // One-shouldered torn tunic.
  s.skin(t.torsoW, () => {
    s.wrap([{ y: 1.4, rx: 0.176, rz: 0.114, sq: 2.6 }, { y: 1.28, rx: 0.164, rz: 0.118, sq: 2.5 }, { y: 1.12, rx: 0.136, rz: 0.1, sq: 2.4 }, { y: 1.0, rx: 0.142, rz: 0.106, sq: 2.3 }], { a0: 44, a1: 330, nu: 22, out: cloth, inn: t.mainDark, thick: 0.01 });
    s.sheet([[1.3, -0.15, -0.09, 0.02], [1.42, -0.12, -0.112, 0.02], [1.492, -0.09, -0.02, 0.05], [1.44, -0.13, 0.1, 0.06], [1.3, -0.1, 0.122, 0.1]].map(([y, x, z, w]) => [V(x - w, y, z), V(x + 0.05, y + 0.006, z), V(x + 0.1, y, z)]).reverse(), { out: cloth, inn: t.mainDark, thick: 0.012 });
  });
  t.belt(1.01, 0.034, paint(0x6d5a40), { r: 0.146 }); t.belt(0.985, 0.026, paint(0x57472f), { r: 0.15, tilt: -10 });
  const rings = skirtRings(t, { top: 1.0, hem: 0.42, flare: 0.09 }), base = [20, 70, 120, 165], angles = [...base, ...base.map((a) => 360 - a).reverse()], st = t.strands(B.hips, angles, rings, { soft: 0.6, k: 110, drag: 0.8, skirt: true });
  s.skin(t.torsoW, () => { for (const [a0, a1] of [[8, 60], [66, 112], [118, 176], [184, 238], [246, 290], [298, 350]]) s.wrap(rings, { a0, a1, nu: 7, out: a0 % 4 ? cloth : t.mainDark, inn: t.mainDark, hem: t.torn(7, 0.95), w: (a, v) => t.hang(st, a, v) }); });
  // Frayed shawl round the neck.
  s.skin(() => [[B.chest, 1]], () => s.wrap([{ y: 1.54, rx: 0.075, rz: 0.075, z: 0.01 }, { y: 1.5, rx: 0.11, rz: 0.1, z: 0.008 }, { y: 1.455, rx: 0.17, rz: 0.12, z: 0.006 }, { y: 1.38, rx: 0.2, rz: 0.135, z: 0.004 }], { a0: 0, a1: 360, nu: 25, out: t.trimDark, inn: t.mainDark, hem: t.torn(25, 0.8), thick: 0.012 }));
}

export function armor(t: Tailor) {
  const { s, look } = t, k = t.bulk, plate = t.main, dark = paint(shade(look.primary, 0.38), { metal: 0.3 }), gold = paint(look.accent, { metal: 0.9 }), under = t.second;
  t.torso(under); t.legs(under, 1.04);
  s.skin(t.torsoW, () => {
    // Faceted breastplate with a keel, then waist lames.
    s.loft([{ y: 1.475, rx: 0.1, rz: 0.078 }, { y: 1.44, rx: 0.168, rz: 0.116 }, { y: 1.36, rx: 0.184, rz: 0.138 }, { y: 1.27, rx: 0.17, rz: 0.14 }, { y: 1.18, rx: 0.14, rz: 0.115 }].map((r) => ({ ...r, rx: r.rx * k, rz: r.rz * k, sq: 2.3 })), { p: plate, n: 18 });
    s.spike([0, 1.45, -0.118 * k], [0, 1.32, -0.18 * k], [0, 1.17, -0.118 * k], { w: 0.045, t: 0.05, p: gold, seg: 5, blunt: 0.3, belly: 0 });
    for (let i = 0; i < 3; i++) s.loft([{ y: 1.18 - i * 0.045, rx: 0.136 - i * -0.004, rz: 0.108 }, { y: 1.135 - i * 0.045, rx: 0.146 + i * 0.004, rz: 0.116 }].map((r) => ({ ...r, rx: r.rx * k, rz: r.rz * k })), { p: i % 2 ? plate : t.mainDark, n: 12, flat: true });
    s.wrap([{ y: 1.565, rx: 0.098, rz: 0.098, z: 0.01 }, { y: 1.5, rx: 0.084, rz: 0.08, z: 0.012 }, { y: 1.46, rx: 0.12, rz: 0.1, z: 0.01 }], { a0: 22, a1: 338, nu: 13, out: plate, inn: dark, trim: gold, thick: 0.012 });
  });
  t.belt(1.03, 0.05, t.leather, { r: 0.142, buckle: gold });
  // Hinged tassets.
  const rings = skirtRings(t, { top: 1.02, hem: 0.56, flare: 0.085, rx: 0.146, rz: 0.114 }), base = [28, 78, 128, 172], angles = [...base, ...base.map((a) => 360 - a).reverse()], st = t.strands(B.hips, angles, rings, { soft: 0.35, k: 190, drag: 0.2, skirt: true });
  s.skin(t.torsoW, () => { angles.forEach((a) => s.wrap(rings, { a0: a - 21, a1: a + 21, nu: 5, out: plate, inn: dark, trim: gold, thick: 0.016, w: (_a, v) => t.hang(st, a, v) })); });
  for (const e of [1, -1]) {
    t.boot(e, t.mainDark, { top: 0.4, strap: gold });
    s.skin(t.legW(e), () => {
      const x = D.hipX * e;
      s.at([x, 0.29, -0.052], [4, 0, 0], () => s.box(0.075, 0.24, 0.045, plate, { bevel: 0.014, taper: 1.12 }));
      s.at([x, 0.5, -0.066], [0, 0, 0], () => s.box(0.086, 0.09, 0.05, plate, { bevel: 0.022 }));
      s.spike([x, 0.5, -0.08], [x, 0.53, -0.12], [x + 0.01 * e, 0.585, -0.115], { w: 0.04, t: 0.03, p: gold, seg: 3 });
      s.at([x + 0.03 * e, 0.72, -0.03], [0, 0, 0], () => s.box(0.09, 0.2, 0.13, t.mainDark, { bevel: 0.02 }));
    });
    t.arm(e, under);
    s.skin(t.armW(e), () => {
      const x = D.shoulderX * e + (k - 1) * 0.05 * e;
      t.tube([[1.09, 0.054], [1.075, 0.06], [0.95, 0.05], [0.9, 0.056], [0.885, 0.05]].map(([y, r]) => [y, r * k]), x, plate, { n: 8, flat: true });
      t.tube([[1.092, 0.062 * k], [1.078, 0.063 * k]], x, gold, { n: 8, flat: true });
      s.at([x + 0.01 * e, 1.145, 0.045], [0, 0, 0], () => s.box(0.075, 0.085, 0.05, plate, { bevel: 0.02 }));
    });
    t.hand(e, dark, { knuckles: plate });
    // Stacked pauldrons with a horn.
    t.shoulder(e, (x) => {
      for (let i = 0; i < 4; i++) s.at([x + (0.012 + i * 0.022) * e, 1.492 - i * 0.048, 0], [0, 0, (-16 - i * 17) * e], () => { s.box(0.17 - i * 0.018, 0.03, 0.21 - i * 0.018, i % 2 ? t.mainDark : plate, { bevel: 0.012 }); if (!i) s.at([0, -0.014, 0], [0, 0, 0], () => s.box(0.178, 0.01, 0.218, gold, { bevel: 0.004 })); });
      s.spike([x + 0.05 * e, 1.49, 0], [x + 0.13 * e, 1.53, 0], [x + 0.14 * e, 1.64, 0.02], { w: 0.05, t: 0.05, p: gold, seg: 4 });
    });
  }
}

export function dress(t: Tailor) {
  const { s, look } = t, k = t.bulk, lace = paint(0xe6e0e4), gold = paint(look.accent, { metal: 0.7 });
  t.torso(t.main); t.legs(paint(0x1d1820), 0.98, 0.75);
  for (const e of [1, -1]) { t.boot(e, paint(0x17121a), { top: 0.5, heel: 0.06, strap: gold }); }
  // Tight bodice, lace front, high collar.
  s.skin(t.torsoW, () => {
    s.wrap([{ y: 1.44, rx: 0.156, rz: 0.1, z: -0.004, sq: 2.4 }, { y: 1.36, rx: 0.168, rz: 0.128, z: -0.008, sq: 2.4 }, { y: 1.26, rx: 0.145, rz: 0.124, z: -0.006, sq: 2.3 }, { y: 1.12, rx: 0.114, rz: 0.094, sq: 2.2 }, { y: 1.0, rx: 0.136, rz: 0.108, sq: 2.2 }].map((r) => ({ ...r, rx: r.rx * k, rz: r.rz * k })), { a0: 18, a1: 342, nu: 22, out: t.main, inn: t.trimDark, trim: gold, thick: 0.01 });
    for (let i = 0; i < 6; i++) { const y = 1.36 - i * 0.05, z = -(0.118 - Math.abs(i - 0.6) * 0.0055) * k - 0.002; s.at([0, y, z], [0, 0, i % 2 ? 24 : -24], () => s.box(0.06, 0.008, 0.008, lace, { bevel: 0.002 })); }
    s.loft([{ y: 1.555, rx: 0.052, rz: 0.053, z: 0.012 }, { y: 1.5, rx: 0.052, rz: 0.054, z: 0.013 }, { y: 1.474, rx: 0.074, rz: 0.062, z: 0.012 }], { p: t.main, n: 14 });
    s.at([0, 1.505, -0.046], [0, 0, 0], () => { s.box(0.036, 0.036, 0.014, gold, { bevel: 0.008 }); });
    for (const e of [1, -1]) s.at([0.045 * e, 1.47, -0.078], [20, 0, 24 * e], () => s.box(0.05, 0.075, 0.012, lace, { bevel: 0.01, taper: 0.5 }));
  });
  for (const e of [1, -1]) {
    t.arm(e, t.main, [[1.5, 0.03], [1.486, 0.066], [1.43, 0.086], [1.36, 0.08], [1.31, 0.05], [1.22, 0.044]]);
    t.arm(e, paint(0x17121a), [[1.25, 0.041], [1.145, 0.04], [1.08, 0.041], [0.97, 0.034], [0.87, 0.026], [0.85, 0.02]]);
    s.skin(t.armW(e), () => t.tube([[1.255, 0.05], [1.235, 0.05]], D.shoulderX * e - 0.006 * e, gold, { n: 12 }));
    t.hand(e, paint(0x17121a));
  }
  t.belt(1.03, 0.028, gold, { r: 0.126 });
  closedSkirt(t, { top: 1.02, hem: 0.16, flare: 0.3, rx: 0.142, rz: 0.115, a0: 26, soft: 0.5, under: t.second });
  // Swallow tails behind.
  for (const e of [1, -1]) t.ribbon(B.hips, [0.075 * e, 1.0, 0.125], [0.12 * e, -1, 0.42], 0.95, 0.14, t.main, t.trim, { seg: 5, taper: -0.5, soft: 0.6 });
}

export function cape(t: Tailor) {
  const rings: Ring[] = [[1.47, 0.17, 0.115], [1.2, 0.215, 0.165], [0.9, 0.25, 0.21], [0.58, 0.29, 0.26], [0.22, 0.33, 0.31]].map(([y, rx, rz]) => ({ y, rx: rx * t.bulk, rz: rz * t.bulk + (t.look.outfit === 'armor' ? 0.035 : 0), z: 0.01 }));
  const st = t.strands(B.chest, [108, 144, 180, 216, 252], rings, { soft: 0.72, k: 70, drag: 0.8 });
  for (const c of st.chains) c.skirt = V(0, 0, 1);
  t.s.skin(t.torsoW, () => t.s.wrap(rings, { a0: 100, a1: 260, nu: 23, out: { ...t.main, metal: 0 }, inn: t.trim, hem: t.torn(23, 0.45), thick: 0.012, w: (a, v) => (v === 0 ? [[B.chest, 1]] : t.hang(st, a, v)) }));
  for (const e of [1, -1]) t.s.on(B.chest, () => t.s.at([0.135 * e, 0.228, -0.07], [0, 0, 0], () => { t.s.ball([0, 0, 0], 0.024, 0.024, 0.016, { ...t.trim, metal: 0.8 }, 8, 5); }));
}
export function scarf(t: Tailor) {
  const p = t.trim, dark = t.trimDark;
  t.s.skin((_x, y) => [[B.chest, y > 1.54 ? 0.6 : 0.85], [B.head, y > 1.54 ? 0.4 : 0.15]], () => {
    t.s.loft([{ y: 1.575, rx: 0.07, rz: 0.072 }, { y: 1.566, rx: 0.096, rz: 0.096 }, { y: 1.53, rx: 0.106, rz: 0.106 }, { y: 1.5, rx: 0.092, rz: 0.09 }].map((r) => ({ ...r, z: 0.006, tilt: 9 })), { p, n: 16 });
    t.s.loft([{ y: 1.518, rx: 0.086, rz: 0.088 }, { y: 1.506, rx: 0.112, rz: 0.108 }, { y: 1.472, rx: 0.12, rz: 0.112 }, { y: 1.448, rx: 0.1, rz: 0.092 }].map((r) => ({ ...r, z: 0.004, tilt: -7 })), { p: { ...p, ao: 0.85 }, n: 16 });
    t.s.at([-0.05, 1.5, 0.1], [0, 0, 20], () => t.s.box(0.06, 0.06, 0.04, dark, { bevel: 0.014 }));
  });
  t.ribbon(B.chest, [-0.06, 1.5, 0.115], [-0.25, -0.6, 0.8], 0.85, 0.11, p, dark, { seg: 5, soft: 0.85, k: 55, drag: 1.1, taper: 0.4 });
  t.ribbon(B.chest, [-0.035, 1.49, 0.118], [0.1, -0.75, 0.7], 0.6, 0.095, p, dark, { seg: 4, soft: 0.85, k: 60, drag: 1.0, taper: 0.3 });
}
