import { TS, grey, mix, mul, type Brush, type Pt, type RGB } from './brush';
import { BONE_COLOR } from './ground';

/** Trees, plants, woodwork, cloth and lights. */

const TAU = Math.PI * 2, UP = -Math.PI / 2, DOWN = Math.PI / 2;
const INK: RGB = [17, 14, 22];

/** Bark as long flowing strokes with inked furrows. */
function bark(b: Brush, base: RGB, o: { twist?: number; furrow?: RGB; lines?: number; knots?: number } = {}) {
  const { twist = 0.12, furrow = INK, lines = 15, knots = 1 } = o;
  b.fill(base);
  const path = (x: number, dx: number): Pt[] => Array.from({ length: 13 }, (_, i) => [x + dx + Math.sin((i / 12) * TAU + x * 0.2) * twist * 22, i * (TS / 12)]);
  for (let k = 0; k < lines; k++) {
    const x = (k * TS) / lines + b.rand(-1.5, 1.5);
    b.line(path(x, 0), b.rand(2, 5), mul(base, b.pick([0.7, 0.84, 1.16, 1.3])), 0.6);
  }
  for (let k = 0; k < lines * 0.7; k++) {
    const p = path((k * TS) / (lines * 0.7) + b.rand(-2, 2), 0), from = Math.floor(b.rand(0, 5)), part = p.slice(from, from + 5 + Math.floor(b.rand(0, 4)));
    b.stroke(part.map(([x, y]) => [x + 1.5, y]), 1.6, mul(base, 1.6), 0.55, 0.5);
    b.stroke(part, b.rand(2, 3.6), furrow, 0.9, 0.5);
  }
  for (let k = 0; k < knots; k++) { const x = b.rand(14, 50), y = b.rand(14, 50); for (const [r, c] of [[7, mul(base, 1.35)], [5.4, furrow], [3.4, mul(base, 0.8)], [1.6, furrow]] as [number, RGB][]) b.dot(x, y, r, c, 1, 1.6); }
  b.wash(0.1, 4, 2, 0.06);
}
/** Cut end: brushed growth rings, like an ink circle. */
function rings(b: Brush, wood: RGB, rim: RGB) {
  b.fill(rim);
  b.dot(32, 32, 30, wood);
  for (let r = 28; r > 2; r -= b.rand(2.4, 4.4)) b.ring(32 + b.rand(-0.8, 0.8), 32 + b.rand(-0.8, 0.8), r, b.rand(0.9, 2.2), mul(wood, b.pick([0.6, 0.74])), 0.75, b.rand(0, TAU), b.rand(0, TAU) + 5);
  for (let k = 0; k < 5; k++) b.stroke(b.curve(32, 32, b.rand(0, TAU), b.rand(16, 29), 0, 0.2), 1.7, INK, 0.7, 0.2);
  b.wash(0.1, 3, 3, 0.05);
}
/** Boards running across the block, with grain, staggered joints and forged nails. */
function boards(b: Brush, base: RGB, o: { rows?: number; gloss?: number } = {}) {
  const { rows = 3, gloss = 0 } = o, h = TS / rows;
  b.fill(mul(base, 0.2));
  for (let r = 0; r < rows; r++) {
    const y = r * h, c = mul(base, 0.9 + ((r * 5) % 3) * 0.1), joint = (r * 27 + 9) % TS;
    b.rect(0, y + 0.8, TS, h - 1.8, c);
    for (let k = 0; k < 7; k++) { const yy = y + 2.5 + (k * (h - 4)) / 7, ph = b.rand(0, TAU); b.line(Array.from({ length: 13 }, (_, i) => [i * 5.333, yy + Math.sin((i / 12) * TAU + ph) * 1.1]), b.rand(0.7, 1.7), mul(c, b.pick([0.68, 0.8, 1.2])), 0.6); }
    b.line([[0, y + 1.5], [TS, y + 1.5]], 1.3, mul(c, 1.5 + gloss), 0.75);
    if (gloss) b.line([[0, y + h * 0.36], [TS, y + h * 0.36]], 2.6, mix(c, [255, 190, 190], 0.4), 0.35);
    b.line([[joint, y + 1], [joint, y + h - 1]], 1.6, INK, 0.9);
    for (const x of [joint - 4, joint + 4]) for (const yy of [y + 5, y + h - 5]) { b.dot(x, yy + 0.5, 1.5, INK); b.dot(x - 0.3, yy, 0.8, grey(150)); }
  }
  b.wash(0.09, 4, 3, 0.05);
}

type Leaf = (x: number, y: number, a: number, s: number, c: RGB) => void;
/** Layers of leaves from dark and deep to light and near, with gaps to see through. */
function foliage(b: Brush, count: number, size: number, tones: RGB[], leaf: Leaf) {
  for (let k = 0; k < count; k++) {
    const t = k / count, c = tones[Math.min(tones.length - 1, Math.floor(t * tones.length + b.rand(-0.4, 0.4)) | 0)] ?? tones[0];
    leaf(((k * 0.7549) % 1) * TS + b.rand(-4, 4), ((k * 0.5698) % 1) * TS + b.rand(-4, 4), b.rand(0, TAU), size * b.rand(0.75, 1.2), c);
  }
}
const blade = (b: Brush, width: number): Leaf => (x, y, a, s, c) => {
  const p = b.curve(x, y, a, s, b.pick([-0.5, 0.5]));
  b.stroke(p.map(([u, v]) => [u + 0.7, v + 1]), width + 1.4, mul(c, 0.35), 1, 0.4); b.stroke(p, width, c, 1, 0.4); b.line(p.slice(1, 6), 0.7, mul(c, 1.3), 0.7);
};
const maple = (b: Brush): Leaf => (x, y, a, s, c) => {
  const star = (r: number): Pt[] => Array.from({ length: 14 }, (_, i) => { const lobe = i % 2 === 0, q = a + ((i - 6) / 14) * TAU, l = r * (lobe ? 1 - Math.abs(i - 6) * 0.055 : 0.36); return [x + Math.cos(q) * l, y + Math.sin(q) * l]; });
  b.poly(star(s + 1.3).map(([u, v]) => [u + 0.6, v + 1]), mul(c, 0.3)); b.poly(star(s), c);
  for (const d of [-0.9, 0, 0.9]) b.line([[x, y], [x + Math.cos(a + d) * s * 0.75, y + Math.sin(a + d) * s * 0.75]], 0.7, mul(c, 0.55), 0.8);
};
const blossom = (b: Brush): Leaf => (x, y, a, s, c) => {
  for (let i = 0; i < 5; i++) { const q = a + (i / 5) * TAU, px = x + Math.cos(q) * s * 0.55, py = y + Math.sin(q) * s * 0.55; b.dot(px + 0.6, py + 0.9, s * 0.5, mul(c, 0.42), 1, 0.74, q); b.dot(px, py, s * 0.46, mul(c, 0.94 + (i % 2) * 0.1), 1, 0.62, q); b.line([[x, y], [px, py]], 0.8, mul(c, 0.6), 0.8); }
  b.dot(x, y, s * 0.17, [138, 24, 56]);
};

function cloth(b: Brush, c: RGB, weave = 1) {
  b.fill(c);
  for (let i = -TS; i < TS; i += 4) b.line([[i, 0], [i + TS, TS]], 1.6, mul(c, 0.8), 0.3 * weave);
  for (let k = 0; k < 5; k++) { const x = k * 13 + b.rand(0, 5), p: Pt[] = Array.from({ length: 9 }, (_, i) => [x + Math.sin((i / 8) * TAU + k) * 2.4, i * 8]); b.line(p, 5, mul(c, 0.72), 0.4); b.line(p.map(([u, v]) => [u - 3.4, v]), 2, mul(c, 1.3), 0.4); }
  b.wash(0.07, 3, 3, 0.06);
}
/** Vertical column of brushed script. */
function script(b: Brush, x: number, y0: number, y1: number, s: number, c: RGB) {
  for (let y = y0; y < y1; y += s * 1.75) {
    const n = 3 + Math.floor(b.r() * 3);
    for (let k = 0; k < n; k++) { const a = b.pick([0, 0.1, DOWN, DOWN + 0.35, 0.8]); b.stroke(b.curve(x + b.rand(-s, s * 0.2), y + b.rand(-s, s) * 0.6, a, s * b.rand(0.9, 1.7), b.rand(-0.3, 0.3), 0, 4), s * 0.36, c, 1, 0.2, 0.3); }
  }
}
function stem(b: Brush, x: number, height: number, lean: number, w: number, c: RGB): Pt[] {
  const p = b.curve(x, TS + 1, UP, height, lean, 0.04);
  b.stroke(p, w + 1.4, INK, 1, 0.1, 0.5); b.stroke(p, w, c, 1, 0.1, 0.5);
  return p;
}

export const crafted: Record<string, (b: Brush) => void> = {
  oak_log: (b) => bark(b, [72, 56, 58]),
  spruce_log: (b) => { bark(b, [46, 38, 48], { twist: 0.03, lines: 18, knots: 0 }); for (let k = 0; k < 3; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, 30), DOWN, b.rand(12, 26), 0, 0.1), 2.4, [150, 32, 40], 0.9, 0.8); },
  birch_log: (b) => {
    // Paper bark peeling in curls, with raw red wood showing through.
    b.fill([172, 162, 160]);
    b.wash(0.12, 5, 2, 0.05);
    for (let k = 0; k < 7; k++) { const x = b.rand(0, TS), y = b.rand(0, TS), h = b.rand(18, 34), w = b.rand(2.5, 5); b.poly([[x, y], [x + w, y + h * 0.3], [x + w * 0.7, y + h], [x - w * 0.4, y + h * 0.6]], [92, 62, 66]); b.line([[x, y], [x + w, y + h * 0.3], [x + w * 0.7, y + h]], 1.8, [226, 216, 208], 0.95); b.line([[x + w + 1.4, y + h * 0.3], [x + w * 0.7 + 1.6, y + h]], 1.3, INK, 0.6); }
    for (let k = 0; k < 6; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), DOWN, b.rand(18, 40), 0, 0.15), 1.4, [92, 80, 92], 0.7);
  },
  crimson_log: (b) => bark(b, [70, 32, 40], { furrow: [18, 8, 14], twist: 0.16 }),
  pale_log: (b) => { bark(b, [164, 154, 158], { furrow: [70, 60, 78], lines: 11, twist: 0.2, knots: 2 }); },
  oak_top: (b) => rings(b, [130, 102, 86], [58, 45, 48]),
  birch_top: (b) => rings(b, [160, 128, 112], [164, 154, 152]),
  spruce_top: (b) => rings(b, [98, 72, 68], [40, 33, 42]),
  crimson_top: (b) => rings(b, [138, 52, 52], [52, 24, 32]),
  pale_top: (b) => rings(b, [196, 180, 170], [146, 136, 142]),
  oak_leaves: (b) => foliage(b, 34, 18, [grey(84), grey(120), grey(156), grey(196)], blade(b, 6.5)),
  birch_leaves: (b) => foliage(b, 48, 10, [grey(90), grey(130), grey(166), grey(206)], (x, y, a, s, c) => { b.dot(x + 0.7, y + 1, s * 0.62, mul(c, 0.36), 1, 0.66, a); b.dot(x, y, s * 0.55, c, 1, 0.62, a); b.line([[x - Math.cos(a) * s * 0.4, y - Math.sin(a) * s * 0.4], [x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4]], 0.7, mul(c, 0.6)); }),
  spruce_leaves: (b) => {
    for (let k = 0; k < 17; k++) {
      const v = 70 + (k / 17) * 110, p = b.curve((k * 41) % TS, (k * 27) % TS, DOWN + b.rand(-0.9, 0.9), 26, 0.3);
      for (const [i, [x, y]] of p.entries()) for (const s of [-1, 1]) for (const e of [0, 2]) { const a = DOWN + s * 0.95, l = 11 - i * 0.8; b.stroke([[x + e, y + e], [x + e + Math.cos(a) * l * 0.5, y + e + Math.sin(a) * l * 0.5], [x + e + Math.cos(a + s * 0.2) * l, y + e + Math.sin(a) * l]], 2.8, grey(e ? v : v * 0.5), 1, 0.4); }
      b.line(p, 1.4, INK);
    }
  },
  crimson_leaves: (b) => foliage(b, 27, 12, [[52, 8, 18], [92, 12, 24], [138, 20, 30], [178, 34, 34], [206, 66, 42]], maple(b)),
  pale_leaves: (b) => {
    for (let k = 0; k < 5; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), 40, 0.8, 0.5), 2.4, [46, 34, 46]);
    foliage(b, 30, 8.6, [[84, 54, 86], [130, 90, 116], [168, 124, 144], [206, 168, 178]], blossom(b));
  },
  oak_planks: (b) => boards(b, [112, 82, 72]),
  birch_planks: (b) => boards(b, [158, 138, 130]),
  spruce_planks: (b) => boards(b, [74, 57, 60], { rows: 4 }),
  dark_planks: (b) => boards(b, [66, 24, 32], { rows: 2, gloss: 0.7 }),
  bookshelf: (b) => {
    boards(b, [60, 42, 46]);
    for (const y of [3, 35]) {
      b.rect(3, y, 58, 26, [16, 12, 18]);
      let x = 4;
      while (x < 58) {
        const w = b.rand(4, 8), h = b.rand(17, 24), c = b.pick([[112, 26, 38], [52, 44, 72], [134, 112, 84], [44, 58, 72], [84, 40, 78], [176, 164, 146]] as RGB[]), ww = Math.min(w, 60 - x);
        b.rect(x, y + 26 - h, ww - 0.8, h, c); b.rect(x + 0.5, y + 26 - h, 1.2, h, mul(c, 1.5), 0.6); b.rect(x + 0.5, y + 29 - h, ww - 1.8, 1.4, [206, 158, 84]); b.rect(x + 0.5, y + 21, ww - 1.8, 1, [206, 158, 84], 0.8);
        x += ww;
      }
      const tx = b.rand(12, 44); b.rect(tx, y + 14, 5, 13, [214, 200, 168]); b.stroke([[tx + 2.5, y + 16], [tx + 2, y + 20], [tx + 3, y + 25]], 1.8, [150, 20, 34], 1, 0.4, 0.5);
    }
  },
  roof_tile: (b) => {
    const c: RGB = [56, 56, 76];
    b.fill(INK);
    for (let row = 4; row >= -1; row--) for (let k = -1; k < 5; k++) {
      const x = k * 16 + (row % 2 ? 8 : 0), y = row * 16, m = 0.85 + (((k * 7 + row * 5) % 5) + 5) % 5 * 0.07;
      b.dot(x + 8, y + 9, 9, INK); b.dot(x + 8, y + 7.6, 8, mul(c, m)); b.ring(x + 8, y + 7.6, 6.6, 1.3, mul(c, 1.65), 0.65, 0.35, Math.PI - 0.35);
      b.stroke([[x + 4, y - 1], [x + 4.6, y + 6], [x + 6, y + 11]], 2, mul(c, 1.8), 0.45);
    }
    b.wash(0.12, 3, 3, 0.05);
  },
  paper_screen: (b) => {
    const paper: RGB = [226, 206, 176];
    b.fill(paper);
    b.wash(0.07, 3, 3, 0.04);
    b.stroke(b.curve(-2, 58, -0.6, 70, -0.5, 0.2), 4, [86, 58, 66], 0.55, 0.1);
    for (const [x, y, a] of [[18, 44, -1.4], [30, 34, 0.3], [42, 25, -1.6], [50, 22, 0.2]]) b.stroke(b.curve(x, y, a, 13, 0.4), 4, [86, 58, 66], 0.5);
    b.on('glow', () => { b.fill([255, 168, 92], 0.34); b.halo(32, 36, 34, [255, 196, 120], 0.35); });
    const bar = (x: number, y: number, w: number, h: number) => { b.rect(x, y, w, h, [40, 24, 30]); b.rect(x, y, w > h ? w : 1, w > h ? 1 : h, [104, 60, 62]); b.glow.clearRect(x, y, w, h); };
    bar(0, 0, 4, TS); bar(60, 0, 4, TS); bar(0, 0, TS, 4); bar(0, 60, TS, 4); bar(31, 0, 2.5, TS); bar(0, 21, TS, 2.5); bar(0, 41, TS, 2.5);
  },
  soul_lantern: (b) => {
    b.fill([255, 190, 110]);
    b.on('glow', () => { b.fill([255, 128, 48], 0.75); b.halo(32, 34, 34, [255, 214, 150], 0.9); });
    for (let y = 9; y < 58; y += 8) b.line([[2, y], [32, y + 1.5], [62, y]], 1.4, [150, 66, 40], 0.8);
    const mark = (c: RGB, w: number) => { b.ring(32, 31, 12, w, c, 1, 0.7, 5.6); b.stroke([[32, 20], [31, 32], [33, 46]], w * 1.5, c, 1, 0.3, 0.3); b.stroke([[24, 34], [32, 32], [41, 35]], w * 1.2, c, 1, 0.3, 0.3); };
    mark([128, 12, 26], 4);
    b.glow.globalCompositeOperation = 'destination-out'; b.on('glow', () => mark([0, 0, 0], 3.4)); b.glow.globalCompositeOperation = 'source-over';
    const bar = (x: number, y: number, w: number, h: number) => { b.rect(x, y, w, h, [30, 21, 28]); b.rect(x + 0.6, y + 0.6, Math.max(1, w - 4), 1, [126, 88, 74]); b.glow.clearRect(x, y, w, h); };
    bar(0, 0, TS, 6); bar(0, 58, TS, 6); bar(0, 0, 5, TS); bar(59, 0, 5, TS);
    for (const [x, y] of [[5, 6], [59, 6], [5, 58], [59, 58]]) { const sx = x < 32 ? 1 : -1, sy = y < 32 ? 1 : -1, p: Pt[] = [[x, y], [x + 9 * sx, y], [x, y + 9 * sy]]; b.poly(p, [30, 21, 28]); b.on('glow', () => { b.glow.globalCompositeOperation = 'destination-out'; b.poly(p, [0, 0, 0]); b.glow.globalCompositeOperation = 'source-over'; }); }
  },
  lamp: (b) => {
    // Woven brass cage around a white flame.
    b.fill([255, 214, 150]);
    b.on('glow', () => { b.fill([255, 176, 92], 0.8); b.halo(32, 32, 36, [255, 236, 196], 1); });
    for (const o of ['color', 'glow'] as const) b.on(o, () => {
      if (o === 'glow') b.glow.globalCompositeOperation = 'destination-out';
      for (let k = -TS; k <= TS; k += 16) { b.line([[k, 0], [k + TS, TS]], 3.6, [64, 38, 34]); b.line([[k + TS, 0], [k, TS]], 3.6, [64, 38, 34]); }
      b.glow.globalCompositeOperation = 'source-over';
    });
    for (let k = -TS; k <= TS; k += 16) b.line([[k - 0.7, -0.7], [k + TS - 0.7, TS - 0.7]], 1, [206, 146, 82]);
  },
  torch: (b) => {
    // Only the middle column is visible: x 28-36, flame bowl at y 24-32, haft below.
    b.fill([58, 40, 42]);
    b.rect(26, 22, 12, 11, [255, 210, 120]); b.halo(32, 27, 7, [255, 246, 214], 1);
    b.on('glow', () => { b.rect(26, 20, 12, 13, [255, 118, 34]); b.halo(32, 27, 7, [255, 220, 140], 1); });
    b.rect(26, 33, 12, 3, [24, 17, 22]);
    for (let y = 36; y < 48; y += 4) b.line([[27, y], [37, y + 3]], 2, [140, 28, 40]);
    b.rect(28, 36, 1.6, 28, [120, 86, 78], 0.7); b.rect(34, 36, 2, 28, [22, 15, 20], 0.6);
  },
  tall_grass: (b) => {
    for (let k = 0; k < 26; k++) {
      const v = b.rand(70, 190), p = b.curve(b.rand(5, 59), TS + 1, UP + b.rand(-0.22, 0.22), b.rand(26, 60), b.rand(-0.8, 0.8));
      b.stroke(p, 4.6, grey(v * 0.35), 1, 0.12, 0.05); b.stroke(p, 3.3, grey(v), 1, 0.12, 0.05);
      if (k % 3 === 0) b.stroke(p.slice(-4), 3, [176, 30, 42], 1, 0.3);
    }
  },
  spider_lily: (b) => {
    const p = stem(b, 32, 36, b.rand(-0.1, 0.1), 2.6, [64, 58, 50]), [cx, cy] = p[p.length - 1];
    for (const side of [-1, 1]) b.stroke(b.curve(32, 63, UP + side * 0.7, 22, side * 0.9), 3.4, [40, 46, 48], 1, 0.4);
    const petals = Array.from({ length: 11 }, (_, k) => { const t = (k / 10) * 2 - 1; return { p: b.curve(cx, cy, UP + t * 1.75, 19 - Math.abs(t) * 2, (t < 0 ? -1 : 1) * (1.9 + 0.5 * (k % 2))), w: 4.6 }; });
    const hairs = Array.from({ length: 13 }, (_, k) => { const t = (k / 12) * 2 - 1; return b.curve(cx, cy, UP + t * 1.3, 27 - Math.abs(t) * 5, (t < 0 ? -1 : 1) * -0.9 + t * 1.2); });
    for (const { p: q, w } of petals) b.stroke(q, w + 1.6, [66, 4, 16], 1, 0.4);
    for (const h of hairs) b.line(h, 1.3, [214, 40, 44]);
    petals.forEach(({ p: q, w }, k) => { b.stroke(q, w, k % 2 ? [206, 18, 36] : [240, 42, 48], 1, 0.4); b.line(q.slice(0, 5), 0.8, [255, 142, 120], 0.9); });
    for (const h of hairs) { const [x, y] = h[h.length - 1]; b.dot(x, y, 1.6, [255, 210, 150]); }
    b.on('glow', () => { petals.forEach(({ p: q, w }) => b.stroke(q, w, [255, 24, 40], 0.3, 0.4)); for (const h of hairs) { const [x, y] = h[h.length - 1]; b.dot(x, y, 1.8, [255, 150, 90], 0.8); } });
  },
  pale_reed: (b) => {
    for (let k = 0; k < 9; k++) {
      const p = b.curve(8 + k * 6 + b.rand(-2, 2), TS + 1, UP + b.rand(-0.1, 0.1), b.rand(34, 56), b.rand(-0.5, 0.5));
      b.stroke(p, 3.4, [70, 62, 80], 1, 0.1, 0.3); b.stroke(p, 2, [176, 166, 172], 1, 0.1, 0.3);
      const top = p.slice(-4);
      for (const [x, y] of top) for (const s of [-1, 1]) b.stroke(b.curve(x, y, UP + s * 0.6, 7, s * 0.9, 0, 4), 2.4, [226, 214, 210], 1, 0.4);
    }
  },
  poppy: (b) => {
    // Mourning bells: heads bowed, each holding a coal.
    for (const [x, h, lean] of [[20, 36, 0.75], [38, 50, -0.6], [44, 30, 0.8]]) {
      const p = stem(b, x, h, lean, 1.8, [58, 52, 52]), [cx, cy] = p[p.length - 1], s = Math.sign(lean);
      b.poly([[cx - 2, cy - 2], [cx + 2, cy - 2], [cx + 6.5, cy + 8], [cx + 3, cy + 6.4], [cx, cy + 10], [cx - 3, cy + 6.4], [cx - 6.5, cy + 8]], [70, 6, 20]);
      b.poly([[cx - 1, cy - 1], [cx + 1.6, cy - 1], [cx + 5, cy + 6.4], [cx + 2.6, cy + 5], [cx, cy + 8], [cx - 2.8, cy + 5], [cx - 5, cy + 6.4]], [196, 28, 40]); b.dot(cx + s * 0.4, cy + 7, 1.6, [255, 190, 110]);
      b.on('glow', () => b.dot(cx + s * 0.4, cy + 7, 2, [255, 120, 50]));
    }
  },
  dandelion: (b) => {
    // Ghost clocks: seed heads that glow faintly like bone.
    for (const [x, h] of [[20, 40], [34, 52], [47, 34]]) {
      const p = stem(b, x, h, b.rand(-0.3, 0.3), 1.6, [84, 76, 82]), [cx, cy] = p[p.length - 1];
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, l = i % 2 ? 8 : 6.4, ex = cx + Math.cos(a) * l, ey = cy + Math.sin(a) * l; b.line([[cx, cy], [ex, ey]], 0.9, [190, 178, 182]); b.dot(ex, ey, 1.7, [238, 228, 218]); }
      b.dot(cx, cy, 2, [110, 84, 90]);
    }
  },
  cornflower: (b) => {
    // Night irises.
    for (const [x, h, t] of [[24, 46, 0.2], [42, 34, -0.3]]) {
      const p = stem(b, x, h, t, 2, [52, 54, 64]), [cx, cy] = p[p.length - 1];
      b.stroke(b.curve(x, 63, UP + (x < 32 ? -0.6 : 0.6), 24, x < 32 ? -0.6 : 0.6), 3.4, [48, 52, 64], 1, 0.4);
      for (const a of [-2.7, -2.1, -1.57, -1, -0.45]) { const q = b.curve(cx, cy, a, 12, a < -1.6 ? -1 : a > -1.5 ? 1 : 0); b.stroke(q, 6.4, [28, 20, 60], 1, 0.55); b.stroke(q, 5, a === -1.57 ? [140, 118, 232] : [92, 72, 190], 1, 0.55); }
      b.dot(cx, cy - 1, 1.9, [255, 214, 140]);
    }
  },
  dead_bush: (b) => {
    for (let k = 0; k < 7; k++) {
      const p = b.curve(32, TS, UP + (k - 3) * 0.32, b.rand(34, 54), b.rand(-0.6, 0.6), 0.5);
      b.stroke(p, 3.8, [40, 30, 40], 1, 0.05); b.line(p.slice(0, 6), 0.9, [116, 96, 108], 0.8);
      for (const [x, y] of p.slice(2, 7)) b.stroke(b.curve(x, y, UP + b.pick([-1, 1]) * b.rand(0.7, 1.2), b.rand(5, 12), 0, 0.4, 3), 2, [40, 30, 40], 1, 0.05);
    }
  },
  cactus_side: (b) => {
    const c: RGB = [62, 74, 74];
    b.fill(mul(c, 0.45));
    for (let k = 0; k < 4; k++) { const x = k * 16 + 8; b.line([[x, 0], [x, TS]], 11, c); b.line([[x - 3, 0], [x - 3, TS]], 2.6, mul(c, 1.5), 0.7); b.line([[x + 4, 0], [x + 4, TS]], 3, mul(c, 0.7), 0.7); for (let y = 6 + (k % 2) * 8; y < TS; y += 16) { b.dot(x, y, 2.2, [120, 26, 40]); for (const a of [-2.6, -0.5, 1]) b.stroke(b.curve(x, y, a, 8, 0, 0, 3), 1.7, BONE_COLOR, 1, 0.05); } }
    b.wash(0.1, 4, 3, 0.05);
  },
  cactus_top: (b) => {
    const c: RGB = [68, 80, 80];
    b.fill(mul(c, 0.45));
    for (let k = 0; k < 12; k++) b.stroke(b.curve(32, 32, (k / 12) * TAU, 30, 0), 11, k % 2 ? c : mul(c, 1.25), 1, 0.8);
    b.dot(32, 32, 8, [152, 30, 46]); b.dot(32, 32, 4, [255, 176, 112]);
  },
  water: (b) => b.fill([14, 12, 24]),
  glass: (b) => {
    const lead: RGB = [54, 48, 62];
    for (const [w, c] of [[4, INK], [2.4, lead]] as [number, RGB][]) { b.line([[0, 0], [TS, 0]], w + 1, c); b.line([[0, 0], [0, TS]], w + 1, c); b.line([[32, 0], [0, 32], [32, 64], [64, 32], [32, 0]], w, c); }
    for (const [x, y, l] of [[26, 38, 14], [31, 40, 9], [8, 16, 7]]) b.line([[x, y], [x + l, y - l]], 1.6, [206, 214, 236]);
  },
  void_glass: (b) => {
    const c: RGB = [120, 60, 200];
    b.on('glow', () => { b.line([[2, 2], [62, 2], [62, 62], [2, 62], [2, 2]], 4, c, 0.8); });
    b.line([[0, 0], [TS, 0]], 7, [36, 22, 60]); b.line([[0, 0], [0, TS]], 7, [36, 22, 60]);
    for (let k = 0; k < 5; k++) { const s = b.curve(b.rand(4, 60), b.rand(4, 60), b.rand(0, TAU), 26, 2.2); b.stroke(s, 3.6, [92, 48, 150]); b.on('glow', () => b.stroke(s, 3, [190, 120, 255])); }
  },
  iron_grate: (b) => {
    const iron: RGB = [70, 64, 76];
    for (const x of [8, 24, 40, 56]) { b.line([[x, 0], [x, TS]], 6.4, INK); b.line([[x, 0], [x, TS]], 4.2, iron); b.line([[x - 1, 0], [x - 1, TS]], 1.1, mul(iron, 1.9)); b.poly([[x, 24], [x + 6, 32], [x, 40], [x - 6, 32]], INK); b.poly([[x, 26.5], [x + 4, 32], [x, 37.5], [x - 4, 32]], mul(iron, 1.3)); }
    for (const y of [10, 54]) { b.line([[0, y], [TS, y]], 7, INK); b.line([[0, y], [TS, y]], 4.8, iron); b.line([[0, y - 1.3], [TS, y - 1.3]], 1.1, mul(iron, 1.9)); for (const x of [8, 24, 40, 56]) b.dot(x, y, 2, [132, 66, 56]); }
  },
  cursed_cloth: (b) => { cloth(b, [40, 28, 46]); script(b, 18, 5, 62, 5, [186, 24, 40]); script(b, 48, 5, 62, 5, [186, 24, 40]); b.line([[32, 0], [32, TS]], 1.4, [120, 88, 60], 0.8); },
  wool_white: (b) => cloth(b, [198, 190, 182]),
  wool_red: (b) => cloth(b, [140, 26, 38]),
  wool_orange: (b) => cloth(b, [184, 88, 40]),
  wool_yellow: (b) => cloth(b, [196, 150, 66]),
  wool_green: (b) => cloth(b, [66, 88, 76]),
  wool_blue: (b) => cloth(b, [50, 62, 118]),
  wool_purple: (b) => cloth(b, [88, 46, 112]),
  wool_black: (b) => cloth(b, [34, 29, 40]),
};
