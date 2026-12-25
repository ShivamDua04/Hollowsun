import * as THREE from 'three';
import { BONE as B, DIM as D, type Chain } from './skeleton';
import { paint, type Paint, type Ring, type V3, type Weights } from './sculpt';
import { faceUv, shade } from './face';
import { V, type Tailor } from './parts';

/** Skull outline in head space: height, half width, front and back. */
const SKULL: [number, number, number, number][] = [
  [0.226, 0.018, -0.016, 0.024], [0.214, 0.052, -0.05, 0.058], [0.188, 0.08, -0.08, 0.088], [0.15, 0.0945, -0.098, 0.106], [0.11, 0.0965, -0.102, 0.108],
  [0.07, 0.092, -0.102, 0.098], [0.03, 0.081, -0.102, 0.072], [0.0, 0.068, -0.1, 0.035], [-0.022, 0.05, -0.097, 0.0], [-0.04, 0.03, -0.092, -0.03], [-0.05, 0.012, -0.082, -0.05],
];
const skullRing = ([y, w, f, b]: [number, number, number, number], grow = 0): Ring => ({ y, rx: w + grow, rz: (b - f) / 2 + grow, z: (b + f) / 2, sq: 2.25 });

/** Point on the skull at an angle (degrees, 0 front, 90 right) and height. */
function scalp(deg: number, y: number): THREE.Vector3 {
  let i = 0;
  while (i < SKULL.length - 2 && SKULL[i + 1][0] > y) i++;
  const a = SKULL[i], c = SKULL[i + 1], t = Math.min(1, Math.max(0, (a[0] - y) / (a[0] - c[0])));
  const w = a[1] + (c[1] - a[1]) * t, f = a[2] + (c[2] - a[2]) * t, b = a[3] + (c[3] - a[3]) * t, r = (deg * Math.PI) / 180;
  return V(Math.sin(r) * w, y, (f + b) / 2 - (Math.cos(r) * (b - f)) / 2);
}

export function head(t: Tailor) {
  const { s, look } = t;
  t.neck();
  s.on(B.head, () => {
    s.withFace(faceUv, () => s.loft(SKULL.map((r) => skullRing(r)), { p: t.skin, n: 26 }));
    if (look.mask === 'fox' || look.mask === 'blank' || look.mask === 'oni') return;
    s.spike([0, 0.052, -0.098], [0, 0.034, -0.112], [0, 0.026, -0.103], { w: 0.017, t: 0.014, p: t.skin, seg: 3, blunt: 0.4 });
    if (look.hairStyle !== 'hood') for (const e of [1, -1]) s.at([0.093 * e, 0.062, 0.012], [0, -18 * e, 8 * e], () => {
      s.ball([0, 0, 0], 0.012, 0.031, 0.02, t.skin, 7, 5);
      s.ball([0.009 * e, 0.002, -0.002], 0.006, 0.02, 0.012, paint(shade(t.skin.c, 0.66)), 6, 4);
    });
  });
}

/** Hair is built from curved locks over a fitted cap. Long locks swing on shared strands. */
export function hair(t: Tailor) {
  const { s, look, rig } = t, style = look.hairStyle;
  if (style === 'bald') { headband(t); return; }
  const strand = (deg: number, y: number, dir: V3, len: number, seg: number, soft: number, k = 160): Chain => {
    const p = scalp(deg, y).add(V(0, D.head, 0)), d = V(...dir).normalize();
    return rig.chain({ parent: B.head, points: Array.from({ length: seg + 1 }, (_, i) => p.clone().addScaledVector(d, (len * i) / seg)), soft, k, drag: 0.35 });
  };
  const along = (c: Chain, start = 0.25) => (k: number): Weights => {
    if (k <= start) return [[B.head, 1 - (k / start) * 0.35], [c.first, (k / start) * 0.35]];
    const f = ((k - start) / (1 - start)) * c.count, i = Math.min(c.count - 1, Math.floor(f)), r = f - i;
    return i === 0 ? [[B.head, 0.65 * (1 - r)], [c.first, 1 - 0.65 * (1 - r)]] : [[c.first + i - 1, 1 - r], [c.first + i, r]];
  };
  /** A lock growing from the scalp: `lift` is how far it stands off, `fall` where it ends up, in head space. */
  const lock = (deg: number, y: number, bend: V3, tip: V3, w: number, o: { p?: Paint; tip?: Paint; c?: Chain; t?: number; seg?: number; start?: number; belly?: number } = {}) => {
    const root = scalp(deg, y).multiplyScalar(0.93), r = (deg * Math.PI) / 180;
    root.y = y;
    const p = o.p ?? (t.rand() < 0.35 ? t.hairLit : t.hair);
    s.spike([root.x, root.y, root.z], [root.x + bend[0], root.y + bend[1], root.z + bend[2]], [root.x + tip[0], root.y + tip[1], root.z + tip[2]],
      { w, t: o.t ?? w * 0.5, p, tip: o.tip, side: [Math.cos(r), 0, Math.sin(r)], seg: o.seg ?? 4, belly: o.belly, bones: o.c ? along(o.c, o.start) : undefined });
  };
  /** Same, but aimed straight out from the head by angle: out, up and length. */
  const burst = (deg: number, y: number, up: number, len: number, w: number, o: Parameters<typeof lock>[5] & { curl?: number; turn?: number } = {}) => {
    const r = ((deg + (o.turn ?? 0)) * Math.PI) / 180, x = Math.sin(r), z = -Math.cos(r), e = (up * Math.PI) / 180, c = o.curl ?? -0.25;
    const d = V(x * Math.cos(e), Math.sin(e), z * Math.cos(e)).multiplyScalar(len);
    lock(deg, y, [d.x * 0.55, d.y * 0.55 - c * len * 0.22, d.z * 0.55], [d.x, d.y + c * len, d.z], w, o);
  };
  /** A lock over the forehead, given by where it passes the brow and ends, in face coordinates. */
  const fringe = (deg: number, x0: number, x1: number, y1: number, w: number, p?: Paint) => {
    const r = scalp(deg, 0.206).multiplyScalar(0.93), side = 1 - 0.32 * (x1 / 0.09) ** 2;
    lock(deg, 0.206, [x0 - r.x, 0.03, -0.142 * side - r.z], [x1 - r.x, y1 - 0.206, -0.118 * side - r.z], w, { t: 0.014, seg: 6, belly: 0.5, p });
  };
  /** Fills the head with jittered rows of locks, swept back, so no two points agree. Rows are height, count, first angle, lift, length, width and strand. */
  const rows = (list: [number, number, number, number, number, number, Chain][], tone: (y: number, a: number) => Paint | undefined = () => undefined, sweep = 46) => {
    const j = (k: number) => (t.rand() - 0.5) * k;
    for (const [y, n, from, up, len, w, c] of list) for (let i = 0; i < n; i++) {
      const a = from + ((i + 0.5) / n) * (360 - from * 2) + j(16), away = a > 180 ? 1 : -1, back = 0.5 - 0.5 * Math.cos((a * Math.PI) / 180);
      burst(a, y + j(0.008), up + j(20) - back * 6, len * (0.8 + back * 0.4 + j(0.36)), w, { c, turn: -away * (1 - back) * sweep + j(30), curl: up < -40 ? 0.1 : -0.3 + j(0.24), seg: 5, belly: 0.55, t: w * 0.6, p: tone(y, a) });
    }
  };
  const cap = (nape: number, open = 64) => {
    s.loft([...SKULL.filter((r) => r[0] > 0.18), [0.176, 0.085, -0.086, 0.094] as [number, number, number, number]].map((r) => skullRing(r, 0.01)), { p: t.hair, n: 18, cap: 'top' });
    const rings = SKULL.filter((r) => r[0] <= 0.15 && r[0] > nape).map((r) => skullRing(r, 0.011));
    rings.push({ ...rings[rings.length - 1], y: nape, rx: rings[rings.length - 1].rx * 0.86, rz: rings[rings.length - 1].rz * 0.9 });
    s.wrap(rings, { a0: open, a1: 360 - open, nu: 16, out: t.hair, inn: t.hair, thick: 0.02 });
  };

  s.on(B.head, () => {
    if (style === 'spiky') {
      cap(-0.01);
      const back = strand(180, 0.07, [0, -0.5, 1], 0.17, 2, 0.4), top = strand(170, 0.21, [0, 0.8, 0.6], 0.18, 2, 0.12, 260), left = strand(-60, 0.17, [-0.7, -0.7, -0.2], 0.17, 2, 0.35), right = strand(60, 0.17, [0.7, -0.7, -0.2], 0.17, 2, 0.35);
      const white = paint(0xe9e4ea), streak = !!look.chosen;
      // Fringe: uneven points between and beside the eyes, thrown from a parting on the left.
      for (const [a, x0, x1, y1, w] of [[-46, -0.082, -0.078, 0.07, 0.034], [-32, -0.062, -0.05, 0.098, 0.036], [-18, -0.042, -0.02, 0.062, 0.036], [-6, -0.012, 0.008, 0.1, 0.03], [8, 0.02, 0.034, 0.118, 0.032], [22, 0.05, 0.058, 0.078, 0.036], [36, 0.074, 0.076, 0.1, 0.034], [48, 0.09, 0.088, 0.05, 0.034]])
        fringe(a, x0, x1, y1, w, streak && (a === -18 || a === -32) ? white : undefined);
      for (const e of [1, -1]) for (const [a, y, l, o] of [[60, 0.176, -0.175, 0.03], [72, 0.16, -0.14, 0.036], [84, 0.15, -0.18, 0.022]]) lock(a * e, y, [o * 1.3 * e, 0.01, -0.03], [o * 0.7 * e, l, -0.026], 0.038, { c: e > 0 ? right : left, t: 0.022, seg: 5 });
      rows([[0.222, 5, 0, 62, 0.12, 0.062, top], [0.206, 9, 0, 36, 0.15, 0.064, top], [0.182, 10, 56, 14, 0.155, 0.064, top], [0.146, 10, 70, -6, 0.15, 0.062, back], [0.1, 9, 84, -30, 0.15, 0.06, back], [0.05, 8, 96, -52, 0.15, 0.056, back]],
        (y, a) => (streak && y > 0.2 && a > 318 && a < 352 ? white : undefined));
    } else if (style === 'wild') {
      cap(-0.02);
      const crest = strand(180, 0.2, [0, 0.35, 1], 0.36, 3, 0.35, 120), l = strand(-110, 0.1, [-0.7, -0.35, 0.6], 0.32, 3, 0.45, 100), r = strand(110, 0.1, [0.7, -0.35, 0.6], 0.32, 3, 0.45, 100), mane = strand(180, 0.05, [0, -0.8, 0.6], 0.42, 3, 0.55, 90);
      for (const [a, x0, x1, y1, w] of [[-44, -0.08, -0.07, 0.06, 0.042], [-26, -0.05, -0.022, 0.08, 0.044], [-6, -0.004, 0.006, 0.05, 0.04], [16, 0.036, 0.034, 0.09, 0.044], [38, 0.072, 0.074, 0.056, 0.042]]) fringe(a, x0, x1, y1, w);
      for (const e of [1, -1]) { lock(64 * e, 0.17, [0.05 * e, 0, -0.03], [0.045 * e, -0.21, -0.02], 0.055, { t: 0.026, c: e > 0 ? r : l }); lock(84 * e, 0.14, [0.06 * e, -0.02, 0], [0.06 * e, -0.25, 0.01], 0.06, { t: 0.028, c: e > 0 ? r : l }); }
      rows([[0.222, 6, 0, 58, 0.19, 0.076, crest], [0.206, 10, 0, 34, 0.24, 0.08, crest], [0.18, 11, 54, 14, 0.27, 0.08, crest]]);
      for (const e of [1, -1]) for (const [a, y, u, len] of [[84, 0.15, -10, 0.24], [100, 0.12, -24, 0.27], [116, 0.15, -4, 0.33], [104, 0.07, -46, 0.27], [126, 0.1, -20, 0.36], [138, 0.15, 4, 0.36]]) burst((a + e * 4) * e, y, u, len + e * 0.03, 0.08, { c: e > 0 ? r : l, curl: -0.22, seg: 6, belly: 0.45 });
      for (const [a, y, len, u] of [[180, 0.14, 0.48, -30], [156, 0.11, 0.46, -36], [-158, 0.11, 0.42, -34], [172, 0.05, 0.52, -52], [-168, 0.06, 0.45, -50], [142, 0.05, 0.42, -52], [-140, 0.04, 0.44, -54], [122, 0.03, 0.34, -58], [-122, 0.03, 0.36, -58], [186, 0.02, 0.4, -62]]) burst(a, y, u, len, 0.088, { c: mane, curl: -0.1, seg: 6, belly: 0.45 });
    } else if (style === 'long') {
      cap(-0.03);
      const L = strand(-140, 0.05, [-0.12, -1, 0.08], 0.62, 4, 0.8, 80), M = strand(180, 0.05, [0, -1, 0.1], 0.66, 4, 0.8, 80), R = strand(140, 0.05, [0.12, -1, 0.08], 0.62, 4, 0.8, 80);
      const sl = strand(-72, 0.13, [-0.06, -1, -0.02], 0.4, 3, 0.7, 100), sr = strand(72, 0.13, [0.06, -1, -0.02], 0.4, 3, 0.7, 100);
      for (let i = 0; i < 8; i++) { const x = -0.077 + i * 0.022; fringe(x * 520, x, x * 1.02, 0.108 - (i % 2) * 0.012, 0.036); }
      for (const e of [1, -1]) { lock(62 * e, 0.17, [0.03 * e, -0.08, -0.04], [0.034 * e, -0.46, -0.03], 0.056, { c: e > 0 ? sr : sl, t: 0.026, seg: 7, start: 0.12, belly: 0.1 }); lock(80 * e, 0.16, [0.04 * e, -0.1, 0], [0.05 * e, -0.5, 0.01], 0.06, { c: e > 0 ? sr : sl, t: 0.03, seg: 7, start: 0.12, belly: 0.1 }); }
      for (const [a, len, c] of [[104, 0.66, R], [124, 0.74, R], [146, 0.78, R], [168, 0.82, M], [-168, 0.8, M], [-146, 0.78, L], [-124, 0.74, L], [-104, 0.67, L]] as [number, number, Chain][]) { const x = Math.sin(a * Math.PI / 180); lock(a, 0.15, [x * 0.05, -0.1, 0.05], [x * 0.075, -len, 0.06], 0.092, { c, t: 0.05, seg: 9, start: 0.16, belly: 0.05 }); }
    } else if (style === 'ponytail') {
      cap(-0.03);
      const tail = strand(180, 0.19, [0, -0.35, 1], 0.6, 5, 0.75, 90);
      for (const [a, x0, x1, y1] of [[-40, -0.074, -0.084, 0.07], [-22, -0.046, -0.058, 0.1], [-8, -0.022, -0.034, 0.12], [12, 0.034, 0.05, 0.106], [30, 0.066, 0.076, 0.084], [44, 0.084, 0.09, 0.056]]) fringe(a, x0, x1, y1, 0.04);
      for (const e of [1, -1]) lock(66 * e, 0.17, [0.032 * e, -0.02, -0.04], [0.022 * e, -0.21, -0.035], 0.044, { t: 0.02 });
      s.at([0, 0.2, 0.1], [-62, 0, 0], () => s.torus(0.026, 0.011, t.trim, { n: 10 }));
      for (const [x, up, len, w] of [[0, 0.09, 0.62, 0.09], [0.04, 0.07, 0.54, 0.075], [-0.04, 0.075, 0.56, 0.075], [0.02, 0.12, 0.46, 0.07], [-0.022, 0.03, 0.5, 0.07]]) lock(180, 0.195, [x, up, 0.13], [x * 2.2, -0.12 - len * 0.35, len * 0.86], w, { c: tail, t: w * 0.6, seg: 8, start: 0.08, belly: 0.5 });
      for (const [a, u] of [[166, 8], [-160, 4], [140, -6]]) burst(a, 0.19, u, 0.1, 0.045, {});
    } else if (style === 'bob') {
      cap(-0.045);
      const l = strand(-90, 0.1, [-0.2, -1, 0], 0.16, 2, 0.5), r = strand(90, 0.1, [0.2, -1, 0], 0.16, 2, 0.5), b = strand(180, 0.08, [0, -1, 0.15], 0.16, 2, 0.5);
      for (let i = 0; i < 8; i++) { const x = -0.077 + i * 0.022; fringe(x * 520, x, x * 1.02, 0.112 - (i % 3 === 1 ? 0.008 : 0), 0.038); }
      for (let i = 0; i < 13; i++) { const a = 60 + i * 20, c = a < 130 ? r : a > 230 ? l : b, x = Math.sin(a * Math.PI / 180), z = -Math.cos(a * Math.PI / 180); lock(a, 0.16, [x * 0.055, -0.06, z * 0.055], [x * 0.012, -0.235 + (a < 75 || a > 285 ? -0.03 : 0), z * 0.012 - 0.006], 0.07, { c, t: 0.035, seg: 6, belly: 0.75 }); }
    } else if (style === 'hood') {
      for (const [a, x0, x1, y1] of [[-34, -0.06, -0.06, 0.08], [-12, -0.026, -0.012, 0.1], [14, 0.03, 0.042, 0.07], [36, 0.07, 0.076, 0.1]]) fringe(a, x0, x1, y1, 0.04);
    }
  });
  if (style === 'hood') hood(t);
}

function hood(t: Tailor) {
  const cloth: Paint = t.main, dark: Paint = { ...t.mainDark, ao: 0.35 };
  t.s.on(B.head, () => {
    const rings: Ring[] = [
      { y: 0.272, rx: 0.012, rz: 0.03, z: 0.07, tilt: 14 }, { y: 0.262, rx: 0.062, rz: 0.112, z: 0.01, tilt: 10 }, { y: 0.222, rx: 0.105, rz: 0.15, z: -0.006, tilt: 6 }, { y: 0.17, rx: 0.125, rz: 0.158, z: -0.004, tilt: 3 },
      { y: 0.1, rx: 0.132, rz: 0.15, z: 0.012 }, { y: 0.0, rx: 0.125, rz: 0.135, z: 0.02 }, { y: -0.07, rx: 0.115, rz: 0.11, z: 0.016 }, { y: -0.12, rx: 0.15, rz: 0.12, z: 0.012 },
    ];
    t.s.wrap(rings, { a0: 33, a1: 327, nu: 22, out: cloth, inn: dark, thick: 0.014, trim: t.trim, w: (_a, v) => (v > 5 ? [[B.head, 0.35], [B.chest, 0.65]] : v > 4 ? [[B.head, 0.8], [B.chest, 0.2]] : [[B.head, 1]]) });
  });
}
function headband(t: Tailor) {
  // Eyes without a glow are blind and bound.
  const y = t.look.eyeGlow ? 0.17 : 0.112;
  t.s.on(B.head, () => t.s.wrap([{ ...skullRing(SKULL[4], y > 0.15 ? 0 : 0.006), y }, { ...skullRing(SKULL[4], 0.006), y: y - 0.042 }], { a0: 0, a1: 360, nu: 25, out: paint(shade(t.look.accent, 0.8)), inn: t.trimDark }));
}

export function mask(t: Tailor) {
  const { s, look } = t, kind = look.mask ?? 'none';
  if (kind === 'none' || kind === 'half') return;
  const white = kind === 'oni' ? paint(shade(look.accent, 0.8), { metal: 0.25 }) : paint(0xe9e2da, { metal: 0.12 });
  s.on(B.head, () => {
    if (kind !== 'veil') s.withFace((x, y) => faceUv(x, y, -1), () => {
      const grow = 0.012, rings = SKULL.filter((r) => r[0] < 0.2).map((r) => skullRing(r, grow));
      s.wrap(rings, { a0: -66, a1: 66, nu: 17, out: white, inn: t.mainDark, thick: 0.007 });
    });
    if (kind === 'fox') {
      for (const e of [1, -1]) {
        s.spike([0.062 * e, 0.17, -0.09], [0.074 * e, 0.25, -0.09], [0.09 * e, 0.315, -0.055], { w: 0.062, t: 0.022, p: white, seg: 4, belly: 0.05 });
        s.spike([0.063 * e, 0.185, -0.1], [0.074 * e, 0.245, -0.101], [0.087 * e, 0.292, -0.072], { w: 0.03, t: 0.012, p: t.trim, seg: 3, belly: 0.05 });
      }
      s.spike([0, 0.03, -0.1], [0, 0.026, -0.15], [0, 0.006, -0.165], { w: 0.05, t: 0.04, p: white, seg: 4, blunt: 0.25 });
      s.ball([0, 0.01, -0.166], 0.009, 0.007, 0.007, paint(0x181014), 6, 4);
      for (const e of [1, -1]) s.at([0.1 * e, 0.09, -0.03], [0, 0, 0], () => { s.ball([0, 0, 0], 0.013, 0.013, 0.013, t.trim, 7, 5); });
    }
    if (kind === 'oni') {
      const bone = paint(0xd9c7a6), tip = paint(0x5a2020);
      for (const e of [1, -1]) {
        s.spike([0.05 * e, 0.16, -0.1], [0.088 * e, 0.23, -0.165], [0.082 * e, 0.36, -0.115], { w: 0.045, t: 0.045, p: bone, tip, seg: 6, belly: 0 });
        s.spike([0.032 * e, 0.0, -0.106], [0.036 * e, 0.02, -0.135], [0.038 * e, 0.052, -0.13], { w: 0.014, t: 0.014, p: bone, seg: 3 });
      }
      s.spike([0, 0.034, -0.108], [0, 0.02, -0.142], [0, 0.0, -0.122], { w: 0.045, t: 0.034, p: white, seg: 3, blunt: 0.4 });
    }
  });
  if (kind === 'veil') {
    const st = t.strands(B.head, [-50, 0, 50], [0.165, 0.03, -0.1, -0.24].map((y) => ({ y: D.head + y, rx: 0.118, rz: 0.125, z: 0 })), { soft: 0.5, k: 120, drag: 0.5 });
    const cloth = paint(shade(look.primary, 1.05)), inn = t.mainDark;
    s.skin(() => [[B.head, 1]], () => {
      s.withFace((x, y) => faceUv(x, y - D.head, -1), () => s.wrap([0.165, 0.03, -0.1, -0.24].map((y, i) => ({ y: D.head + y, rx: 0.112 + i * 0.006, rz: 0.12 + i * 0.006, z: 0.0 })), { a0: -70, a1: 70, nu: 17, out: cloth, inn, trim: t.trim, thick: 0.005, w: (a, v) => t.hang(st, a, v) }));
      s.at([0, D.head + 0.168, 0], [0, 0, 0], () => s.loft([{ y: 0.012, rx: 0.106, rz: 0.114 }, { y: -0.012, rx: 0.11, rz: 0.12 }], { p: { ...t.trim, metal: 0.8 }, n: 18, cap: 'none' }));
      for (const e of [-1, 0, 1]) s.spike([0.045 * e, D.head + 0.17, -0.105 + Math.abs(e) * 0.012], [0.05 * e, D.head + 0.22, -0.12], [0.056 * e, D.head + (e ? 0.255 : 0.3), -0.108], { w: 0.024, t: 0.01, p: { ...t.trim, metal: 0.8 }, seg: 3 });
    });
  }
}
