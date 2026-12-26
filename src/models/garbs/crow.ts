import { collar, jacket, skirtRings } from '../outfits';
import { V, type Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, Sculpt, type Ring } from '../sculpt';
import { bared, cuff, lamp, mantleW, SLEEVE, tufts } from './common';

const quills = [paint(0x1c1e2c, { metal: 0.6 }), paint(0x2a324c, { metal: 0.75 }), paint(0x12121b, { metal: 0.5 }), paint(0x3d4c78, { metal: 0.85 })], bone = paint(0xd9cdb6);

function sleeve(t: Tailor, e: number) {
  t.arm(e, t.main, SLEEVE, { cap: 'both' });
  for (const y of [1.0, 0.955, 0.91]) cuff(t, e, y, 0.016, 0.049, t.leather);
  const x = D.shoulderX * e;
  // Feathers lying back along the forearm.
  t.s.skin(t.armW(e), () => { for (let i = 0; i < 4; i++) for (const k of [-1, 0, 1]) t.s.spike([x + (0.03 + Math.abs(k) * -0.004) * e, 0.94 + i * 0.05, k * 0.03], [x + 0.085 * e, 1.0 + i * 0.05, k * 0.045], [x + 0.09 * e, 1.1 + i * 0.055, k * 0.055 + 0.01], { w: 0.04, t: 0.008, p: quills[(i + k + 4) % 4], seg: 3, side: [0, 0, 1] }); });
  t.hand(e, t.leather, { claws: paint(0x0c0a10) });
}

/** Moulted, not given. Two long wings folded down the back, heavier on the left. */
function body(t: Tailor) {
  const { s } = t, slate = paint(0x20202b);
  bared(t, slate, 1.0);
  jacket(t, 34, 1.03);
  collar(t, { h: 0.1, flare: 0.035, open: 52 });
  for (const e of [1, -1]) { t.boot(e, t.leather, { top: 0.46, strap: paint(0x3a3d52) }); sleeve(t, e); }
  t.belt(1.03, 0.07, t.leather, { r: 0.138, buckle: bone });

  // Wings: rows of feathers on hanging strands, longest at the outside.
  const rings: Ring[] = [[1.46, 0.17, 0.115], [1.24, 0.225, 0.165], [0.98, 0.262, 0.205], [0.7, 0.29, 0.24], [0.4, 0.315, 0.27]].map(([y, rx, rz]) => ({ y, rx, rz, z: 0.012 }));
  const st = t.strands(B.chest, [98, 126, 154, 176, 184, 206, 234, 262], rings, { soft: 0.6, k: 85, drag: 0.75 });
  for (const c of st.chains) c.skirt = V(0, 0, 1);
  const at = (a: number, v: number, off = 0) => {
    const i = Math.min(3, Math.floor(v)), f = v - i, r = (a * Math.PI) / 180, p = Sculpt.ringPoint(rings[i], r).lerp(Sculpt.ringPoint(rings[i + 1], r), f);
    return V(p.x + Math.sin(r) * off, p.y, p.z - Math.cos(r) * off);
  };
  const reach = (a: number) => { const b = a > 180 ? 360 - a : a, edge = Math.max(0, 1 - Math.abs(b - 128) / 56); return (3.0 + 1.0 * edge) * (a > 180 ? 1.0 : 0.9); };
  let n = 0;
  for (let row = 7; row >= 0; row--) for (let k = 0; k < 14; k++) {
    const a = 98 + ((k + (row % 2 ? 0.5 : 0)) / 14) * 164, full = reach(a), v = 0.05 + (row / 8) * full * 0.8, len = 0.34 * full + 0.16;
    if (a > 262 || Math.abs(a - 180) < 3) continue;
    const p0 = at(a, v), p1 = at(a, Math.min(3.99, v + len * 0.5), 0.032), p2 = at(a + (a > 180 ? 3 : -3), Math.min(3.999, v + len), 0.012), paintOf = quills[(n++ * 3 + row) % 4], r = (a * Math.PI) / 180;
    const bones = (q: number) => blend(t, st, a, Math.min(3.95, v + len * q));
    s.skin(() => [[B.chest, 1]], () => {
      s.spike([p0.x, p0.y, p0.z], [p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z], { w: 0.1, t: 0.01, p: paintOf, seg: 5, side: [Math.cos(r), 0, Math.sin(r)], belly: 0.55, bones });
      if (row >= 5 && k % 2) { const q0 = at(a, v + len * 0.4, 0.034), q1 = at(a, Math.min(3.95, v + len * 0.7), 0.034), q2 = at(a, Math.min(3.98, v + len * 0.92), 0.022); s.spike([q0.x, q0.y, q0.z], [q1.x, q1.y, q1.z], [q2.x, q2.y, q2.z], { w: 0.011, t: 0.006, p: lamp(0x7f93ff, 0.45), seg: 3, side: [Math.cos(r), 0, Math.sin(r)], bones: (q) => blend(t, st, a, Math.min(3.95, v + len * (0.4 + 0.52 * q))) }); }
    });
  }
  // Ruff and shoulders.
  s.skin(mantleW, () => {
    s.wrap([{ y: 1.5, rx: 0.085, rz: 0.078, z: 0.014 }, { y: 1.462, rx: 0.2, rz: 0.112, z: 0.012, sq: 2.3 }, { y: 1.38, rx: 0.228, rz: 0.138, z: 0.01, sq: 2.3 }], { a0: 46, a1: 314, nu: 20, out: quills[2], inn: t.mainDark, thick: 0.01 });
    tufts(t, [
      { y: 1.4, rx: 0.215, rz: 0.13, z: 0.01, n: 22, from: 46, to: 314, len: 0.2, w: 0.07, t: 0.012, out: 0.42, down: 0.9 },
      { y: 1.455, rx: 0.18, rz: 0.108, z: 0.012, n: 20, from: 46, to: 314, len: 0.17, w: 0.066, t: 0.012, out: 0.8, down: 0.55 },
      { y: 1.49, rx: 0.095, rz: 0.08, z: 0.016, n: 15, from: 52, to: 308, len: 0.2, w: 0.062, t: 0.012, out: 0.55, down: -0.85 },
    ], quills, { jitter: 0.2 });
  });
  skull(t);
  // Short split tails in front.
  const front = skirtRings(t, { top: 1.0, hem: 0.62, flare: 0.07, rx: 0.142, rz: 0.11 }), fs = t.strands(B.hips, [36, 80, 280, 324], front, { soft: 0.5, k: 110, drag: 0.6, skirt: true });
  s.skin(t.torsoW, () => { for (const [a0, a1] of [[34, 92], [268, 326]]) s.wrap(front, { a0, a1, nu: 8, out: t.main, inn: slate, hem: t.torn(8, 0.6), thick: 0.01, w: (a, v) => t.hang(fs, a, v) }); });
}

/** Weights at a height between two rings, for things that lie along the strands. */
function blend(t: Tailor, st: ReturnType<Tailor['strands']>, a: number, v: number) {
  const i = Math.floor(v), f = v - i, sum = new Map<number, number>();
  for (const [ring, k] of [[i, 1 - f], [i + 1, f]]) for (const [b, w] of t.hang(st, a, ring)) sum.set(b, (sum.get(b) ?? 0) + w * k);
  return [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
}

/** The one who gave the most feathers keeps watch on the left shoulder. */
function skull(t: Tailor) {
  t.shoulder(-1, (x) => t.s.at([x - 0.045, 1.52, -0.02], [0, 24, 12], () => {
    const { s } = t;
    s.ball([0, 0, 0.01], 0.052, 0.05, 0.062, bone, 10, 7);
    s.spike([0, -0.006, -0.03], [0, 0.018, -0.13], [0, -0.05, -0.215], { w: 0.054, t: 0.05, p: bone, tip: paint(0x4a4038), seg: 5, belly: 0.1 });
    for (const e of [1, -1]) s.ball([0.04 * e, 0.01, -0.022], 0.017, 0.019, 0.018, lamp(0x7f93ff, 0.6), 7, 5);
  }));
}

export const crow = { body, sleeve };
