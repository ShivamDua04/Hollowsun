import { TS, grey, mix, mul, type Brush, type Pt, type RGB } from './brush';

/** Soil, stone, ores and masonry. */

const TAU = Math.PI * 2, UP = -Math.PI / 2;
const INK: RGB = [17, 14, 22];
const SOIL: RGB = [74, 60, 66];
const SLATE: RGB = [104, 99, 112];
const BLACK: RGB = [62, 57, 71];
export const BONE_COLOR: RGB = [208, 196, 174];

export function soil(b: Brush, base: RGB = SOIL) {
  b.fill(base);
  b.wash(0.34, 3, 4, 0.1);
  for (let k = 0; k < 16; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(-0.4, 0.4), b.rand(8, 20), 0, 0.5), b.rand(1.5, 3.5), mul(base, b.pick([0.68, 0.76, 1.22, 1.34])), 0.55);
  for (let k = 0; k < 6; k++) { const x = b.rand(0, TS), y = b.rand(0, TS), r = b.rand(1.2, 2.8); b.dot(x, y + 1, r, INK, 0.6, 0.7); b.dot(x, y, r, mul(base, 1.6), 0.8, 0.7); }
}

/** Chiselled rock: overlapping planes with a lit upper edge and inked cracks. */
export function rock(b: Brush, base: RGB, o: { planes?: number; cracks?: number; contrast?: number; slope?: number } = {}) {
  const { planes = 13, cracks = 3, contrast = 1, slope = 0.25 } = o;
  b.fill(base);
  for (let k = 0; k < planes; k++) {
    const x = b.rand(0, TS), y = b.rand(0, TS), w = b.rand(9, 24), h = b.rand(5, 13), lean = b.rand(-slope, slope) * w;
    const p: Pt[] = [[x - w, y + lean], [x - w * 0.4, y - h], [x + w * 0.6, y - h * b.rand(0.6, 1.1) - lean], [x + w, y - lean], [x + w * 0.3, y + h * 0.8]];
    b.poly(p, mul(base, 1 + b.rand(-0.24, 0.2) * contrast), 0.7);
    b.line([p[1], p[2]], 1.2, mul(base, 1 + 0.42 * contrast), 0.5);
    b.line([p[3], p[4], p[0]], 1.4, mul(base, 0.5), 0.45);
  }
  b.wash(0.16 * contrast, 3, 5, 0.07);
  for (let k = 0; k < cracks; k++) {
    for (const [i, s] of b.crack(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), b.rand(16, 34), 2).entries()) b.stroke(s, i ? 1.3 : 2.1, INK, 0.75, 0.3);
  }
}

/** Dressed blocks. Rows are [height, joints...] in pixels. */
function masonry(b: Brush, base: RGB, rows: [number, ...number[]][], o: { gap?: number; vary?: number; joint?: RGB; face?: (x: number, y: number, w: number, h: number, i: number) => void } = {}) {
  const { gap = 2.4, vary = 0.16, joint = INK } = o;
  b.fill(joint);
  let y = 0, i = 0;
  for (const [h, ...joints] of rows) {
    joints.forEach((x0, k) => {
      const x1 = k + 1 < joints.length ? joints[k + 1] : joints[0] + TS, x = x0 + gap / 2, w = x1 - x0 - gap, yy = y + gap / 2, hh = h - gap;
      const c = mul(base, 1 + b.rand(-vary, vary)), j = () => b.rand(-0.7, 0.7);
      b.poly([[x + j(), yy + j()], [x + w + j(), yy + j()], [x + w + j(), yy + hh + j()], [x + j(), yy + hh + j()]], c);
      for (let s = 0; s < (w * hh) / 70; s++) b.stroke(b.curve(b.rand(x + 1, x + w - 6), b.rand(yy + 2, yy + hh - 2), b.rand(-0.25, 0.25), Math.min(w * 0.5, b.rand(5, 14)), 0, 0.3, 4), b.rand(1, 3), mul(c, b.pick([0.8, 0.88, 1.12, 1.2])), 0.5);
      b.line([[x + 1, yy + 1], [x + w - 1, yy + 1]], 1.4, mul(c, 1.5), 0.7);
      b.line([[x + 1, yy + 1], [x + 1, yy + hh - 1]], 1, mul(c, 1.3), 0.5);
      b.line([[x + w - 0.7, yy + 2], [x + w - 0.7, yy + hh - 0.7], [x + 2, yy + hh - 0.7]], 1.8, mul(c, 0.55), 0.7);
      o.face?.(x, yy, w, hh, i);
      i++;
    });
    y += h;
  }
  b.wash(0.1, 4, 4, 0.07);
}
const ASHLAR: [number, ...number[]][] = [[32, 0, 40], [32, 22, 58]];
const LONG: [number, ...number[]][] = [[22, 0, 36], [20, 18, 50], [22, 6, 30]];

/** Mineral running through rock along inked fissures, never as loose spots. */
function vein(b: Brush, c: RGB, hi: RGB, glow = 0, width = 5) {
  rock(b, mul(SLATE, 0.82), { cracks: 1 });
  const seams = [...b.crack(b.rand(4, 14), b.rand(6, 20), b.rand(0.3, 0.8), 62, 4), ...b.crack(b.rand(40, 60), b.rand(4, 14), b.rand(1.6, 2.2), 40, 2)];
  for (const s of seams) b.stroke(s, width + 3.5, INK, 0.9, 0.4, 0.2);
  for (const s of seams) { b.stroke(s, width, c, 1, 0.4, 0.15); b.stroke(s, width * 0.4, hi, 0.95, 0.4); }
  if (glow) b.on('glow', () => { for (const s of seams) { b.stroke(s, width * 1.9, c, glow * 0.25, 0.4, 0.2); b.stroke(s, width * 0.8, hi, glow, 0.4); } });
}

/** Clustered crystal shards growing from the lower edge. */
function shards(b: Brush, dark: RGB, mid: RGB, hi: RGB, glow: number) {
  b.fill(mul(dark, 0.7));
  for (let k = 0; k < 17; k++) {
    const x = (k * 23.7) % TS, y = b.rand(0, TS), a = UP + b.rand(-0.65, 0.65), l = b.rand(18, 36), w = b.rand(5, 10);
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, nx = -Math.sin(a) * w * 0.5, ny = Math.cos(a) * w * 0.5;
    const sx = x + Math.cos(a) * l * 0.72, sy = y + Math.sin(a) * l * 0.72, t = b.r();
    b.poly([[x - nx, y - ny], [sx - nx, sy - ny], [ex, ey], [x, y]], mix(mid, hi, t * 0.5));
    b.poly([[x, y], [ex, ey], [sx + nx, sy + ny], [x + nx, y + ny]], mix(dark, mid, t * 0.7));
    b.line([[x, y], [ex, ey]], 1.1, hi, 0.9);
    b.line([[x - nx, y - ny], [sx - nx, sy - ny], [ex, ey], [sx + nx, sy + ny], [x + nx, y + ny]], 1.1, INK, 0.75);
    b.on('glow', () => { b.poly([[x - nx, y - ny], [sx - nx, sy - ny], [ex, ey], [sx + nx, sy + ny], [x + nx, y + ny]], mix(mid, hi, 0.2), glow * (0.2 + t * 0.3)); b.line([[x, y], [ex, ey]], 1.6, hi, glow); });
  }
}

/** Angular signs in a ring, made of strokes like carved seal script. */
function sigil(x: number, y: number, r: number, paint: (pts: Pt[], w: number) => void) {
  const circle = (rad: number, from = 0, to = TAU): Pt[] => Array.from({ length: 25 }, (_, i) => { const a = from + ((to - from) * i) / 24; return [x + Math.cos(a) * rad, y + Math.sin(a) * rad]; });
  paint(circle(r, 0.35, TAU - 0.2), 2);
  paint(circle(r * 0.72, 2.4, TAU + 1.9), 1.2);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2, c = Math.cos(a), s = Math.sin(a), q = r * 0.86;
    paint([[x + c * (q - 3), y + s * (q - 3)], [x + c * (q + 3), y + s * (q + 3)]], 1.5);
    if (k % 2) paint([[x + c * q - s * 3, y + s * q + c * 3], [x + c * q + s * 2, y + s * q - c * 2]], 1.4);
  }
  // The eaten sun: a crescent mouth with three strokes falling out of it.
  paint(circle(r * 0.4, 0.5, 4.6), 3);
  paint([[x - r * 0.05, y - r * 0.2], [x + r * 0.1, y + r * 0.5]], 2);
  paint([[x + r * 0.2, y - r * 0.12], [x + r * 0.32, y + r * 0.36]], 1.6);
  paint([[x - r * 0.25, y], [x - r * 0.12, y + r * 0.48]], 1.6);
}

function blades(b: Brush, count: number, from: (k: number) => Pt, angle: () => number, length: () => number, tone: () => number, width = 3) {
  for (let k = 0; k < count; k++) {
    const [x, y] = from(k), p = b.curve(x, y, angle(), length(), b.rand(-0.7, 0.7), 0.1), v = tone();
    b.stroke(p, width + 1.2, grey(v * 0.45), 0.5, 0.3);
    b.stroke(p, width, grey(v), 1, 0.3);
  }
}
const CRIMSON_TIP: RGB = [118, 22, 34];

export const ground: Record<string, (b: Brush) => void> = {
  dirt: (b) => soil(b),
  grave_soil: (b) => {
    soil(b, [48, 39, 48]);
    for (let k = 0; k < 4; k++) { const p = b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), b.rand(7, 13), 0.5); b.stroke(p, 4.4, INK, 0.7, 0.5, 0.5); b.stroke(p, 3, mul(BONE_COLOR, 0.72), 1, 0.5, 0.55); }
    for (let k = 0; k < 4; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), 26, 1.6, 0.5), 1.4, [128, 24, 36], 0.75);
  },
  ash: (b) => {
    b.fill([116, 110, 120]);
    b.wash(0.18, 3, 5, 0.09);
    for (let k = 0; k < 9; k++) b.stroke(b.curve(b.rand(0, TS), (k * TS) / 9 + b.rand(-2, 2), b.rand(-0.15, 0.15), b.rand(26, 44), b.rand(-0.3, 0.3)), 4, grey(b.pick([88, 146])), 0.35);
    for (let k = 0; k < 14; k++) b.dot(b.rand(0, TS), b.rand(0, TS), b.rand(0.6, 1.5), b.pick([INK, grey(168)]), 0.7);
  },
  grass_top: (b) => {
    b.fill(grey(104));
    b.wash(0.26, 3, 3, 0.05);
    blades(b, 84, () => [b.rand(0, TS), b.rand(0, TS)], () => b.rand(0, TAU), () => b.rand(9, 19), () => b.pick([112, 132, 152, 172, 196]), 3);
    for (let k = 0; k < 4; k++) {
      const p = b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), b.rand(7, 11), b.rand(-0.6, 0.6));
      b.stroke(p, 2.6, CRIMSON_TIP);
      b.on('bare', () => b.stroke(p, 2.6, [0, 0, 0]));
    }
  },
  grass_side: (b) => {
    soil(b, [58, 48, 56]);
    b.on('bare', () => b.fill([0, 0, 0]));
    // Long strands hang almost to the ground, darkening as they fall.
    const strands = Array.from({ length: 62 }, (_, k) => ({ p: b.curve((k * 37.3) % TS, -5, -UP + b.rand(-0.2, 0.2), k < 30 ? b.rand(38, 68) : b.rand(18, 44), b.rand(-0.35, 0.35), 0.06), v: k < 30 ? b.rand(74, 112) : b.rand(112, 184), w: b.rand(3, 5) }));
    const erase = b.bare;
    for (const { p, v, w } of strands) {
      b.stroke(p, w + 1.3, grey(v * 0.4), 0.55, 0.2, 0);
      b.stroke(p, w, grey(v), 1, 0.2, 0);
      erase.globalCompositeOperation = 'destination-out';
      b.on('bare', () => b.stroke(p, w + 1.3, [0, 0, 0], 1, 0.2, 0));
      erase.globalCompositeOperation = 'source-over';
    }
    for (let k = 0; k < 7; k++) {
      const { p } = strands[(k * 5 + 3) % strands.length], tip = p.slice(-4);
      b.stroke(tip, 3, CRIMSON_TIP, 0.9, 0.3);
      b.on('bare', () => b.stroke(tip, 3, [0, 0, 0], 1, 0.3));
    }
  },
  stone: (b) => rock(b, SLATE),
  blackstone: (b) => rock(b, BLACK, { planes: 10, contrast: 1.15, cracks: 4 }),
  bedrock: (b) => {
    rock(b, [40, 34, 48], { cracks: 2, contrast: 1.3 });
    for (let k = 0; k < 4; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), 40, 3), 2.2, [84, 46, 96], 0.6);
  },
  cobble: (b) => {
    // Dry-stacked field stones, wide and flat.
    b.cells(3, 6, (id, edge, dx, dy) => {
      const t = 0.8 + ((id * 37) % 11) / 26, m = Math.min(1, edge / 5);
      return edge < 1.6 ? INK : mul(SLATE, t * (0.72 + 0.3 * m) * (1 - dy * 0.035 - dx * 0.008));
    });
    b.wash(0.14, 4, 6, 0.08);
  },
  gravel: (b) => {
    soil(b, [66, 58, 68]);
    for (let k = 0; k < 38; k++) {
      const x = b.rand(0, TS), y = b.rand(0, TS), r = b.rand(2.5, 5.5), c: RGB = k % 7 === 0 ? mul(BONE_COLOR, 0.72) : grey(b.rand(84, 140)), n = 5, turn = b.rand(0, TAU);
      const p: Pt[] = Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU, q = r * (0.7 + ((i * 7 + k) % 5) * 0.11); return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.75]; });
      b.poly(p.map(([a, c2]) => [a + 0.6, c2 + 1.5]), INK, 0.8);
      b.poly(p, mix(c, [104, 92, 118], 0.3));
      b.line([p[2], p[3], p[4]], 1, mul(c, 1.4), 0.7);
    }
  },
  sand: (b) => {
    const base: RGB = [158, 142, 140];
    b.fill(base);
    b.wash(0.1, 3, 3, 0.07);
    for (let k = 0; k < 9; k++) {
      const y = (k * TS) / 9, ph = b.rand(0, TAU), wave = (dy: number): Pt[] => Array.from({ length: 17 }, (_, i) => [i * 4, y + dy + Math.sin((i / 16) * TAU + ph) * 2.6]);
      b.line(wave(0), 2.6, mul(base, 0.8), 0.5); b.line(wave(-2), 1.6, mul(base, 1.18), 0.55);
    }
  },
  sandstone: (b) => {
    const base: RGB = [140, 120, 116];
    masonry(b, base, [[20, 0], [24, 20], [20, 40]], { gap: 1.6, vary: 0.08, joint: mul(base, 0.4) });
    for (let i = 0; i < 4; i++) { const x = i * 16 + 8; b.ring(x, 38, 6.4, 1.6, mul(base, 0.55), 0.9, Math.PI, TAU); b.ring(x, 38, 3, 1.4, mul(base, 0.55), 0.9, Math.PI, TAU); b.ring(x, 39.2, 6.4, 0.9, mul(base, 1.35), 0.6, Math.PI, TAU); }
  },
  sandstone_top: (b) => masonry(b, [146, 126, 121], [[64, 0]], { gap: 1.6, vary: 0.02, joint: [60, 50, 52] }),
  snow: (b) => {
    b.fill([196, 200, 220]);
    b.wash(0.08, 3, 3, 0.03);
    for (let k = 0; k < 12; k++) b.stroke(b.curve(b.rand(0, TS), b.rand(0, TS), b.rand(-0.3, 0.3), b.rand(14, 30), 0.4), b.rand(3, 7), b.pick([[168, 174, 206], [222, 226, 238]] as RGB[]), 0.4);
  },
  snow_side: (b) => {
    soil(b, [58, 48, 56]);
    const c: RGB = [198, 202, 222];
    b.rect(0, 0, TS, 16, c);
    for (let k = 0; k < 13; k++) { const x = k * 5 + b.rand(0, 3), p = b.curve(x, 10, -UP, b.rand(14, 36), 0, 0.05); b.stroke(p, 8, [128, 132, 172], 1, 0.12, 0); b.stroke(p.map(([a, d]) => [a - 0.8, d - 1.4]), 6.4, c, 1, 0.12, 0); }
  },
  ice: (b) => {
    b.fill([58, 72, 112]);
    b.wash(0.22, 3, 3, 0.02);
    for (let k = 0; k < 4; k++) for (const s of b.crack(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), 44, 2)) { b.stroke(s, 4.5, [78, 98, 144], 0.35); b.stroke(s, 1.2, [150, 172, 212], 0.55); }
  },
  coal_ore: (b) => vein(b, [22, 18, 26], [70, 62, 84], 0, 8),
  iron_ore: (b) => vein(b, [128, 74, 62], [214, 160, 134]),
  gold_ore: (b) => vein(b, [192, 132, 40], [255, 226, 138], 0, 4),
  diamond_ore: (b) => { vein(b, [44, 118, 142], [172, 240, 246], 0, 7); },
  hollow_ore: (b) => {
    vein(b, [118, 34, 128], [236, 130, 255], 0.75, 4);
    b.dot(34, 32, 12, INK, 0.95, 0.62, 0.3); b.dot(34, 32, 9, [96, 22, 104], 1, 0.6, 0.3); b.dot(34, 32, 3.2, [255, 196, 255], 1, 1.9, 0.3);
    b.on('glow', () => { b.dot(34, 32, 9, [150, 40, 170], 0.5, 0.6, 0.3); b.dot(34, 32, 3.2, [255, 170, 255], 1, 1.9, 0.3); });
  },
  sunshard_ore: (b) => {
    // A splinter of the sun, driven into the rock hard enough to crack it.
    rock(b, BLACK, { cracks: 0 });
    const cracks = Array.from({ length: 7 }, (_, k) => b.crack(33, 32, (k / 7) * TAU + b.rand(-0.3, 0.3), b.rand(20, 34), 1)).flat();
    for (const c of cracks) b.stroke(c, 4.6, INK, 0.95, 0.1, 0.1);
    for (const c of cracks) b.stroke(c, 2, [236, 120, 36], 1, 0.1);
    const shard: Pt[] = [[37, 7], [45, 25], [38, 56], [27, 44], [24, 24]];
    b.poly(shard.map(([x, y]) => [x + (x - 34) * 0.18, y + (y - 32) * 0.12]), INK);
    b.poly(shard, [240, 142, 44]); b.poly([shard[0], shard[1], [35, 33], shard[4]], [255, 214, 120]); b.poly([shard[1], shard[2], [35, 33]], [214, 96, 30]);
    b.line([shard[0], [35, 33], shard[2]], 1.3, [255, 246, 206]); b.line([shard[4], [35, 33], shard[1]], 1, [255, 246, 206], 0.8);
    b.on('glow', () => { b.halo(34, 32, 28, [255, 90, 24], 0.4); for (const c of cracks) b.stroke(c, 2.2, [255, 120, 36], 0.9, 0.1); b.poly(shard, [255, 148, 50], 0.8); b.poly([shard[0], shard[1], [35, 33], shard[4]], [255, 214, 130]); });
  },
  bricks: (b) => masonry(b, [118, 46, 50], [[13, 0, 32], [13, 16, 48], [12, 6, 38], [13, 22, 54], [13, 12, 44]], { gap: 2, vary: 0.24, joint: [30, 22, 28] }),
  stone_bricks: (b) => masonry(b, SLATE, LONG, { vary: 0.14 }),
  blackstone_bricks: (b) => masonry(b, [68, 62, 78], ASHLAR, {
    face: (x, y, w, h) => { b.line([[x + 5, y + h - 6], [x + 5, y + 6], [x + w - 5, y + 6], [x + w - 5, y + h - 6], [x + 10, y + h - 6]], 1.5, INK, 0.75); b.line([[x + 6, y + 7.3], [x + w - 6, y + 7.3]], 0.9, [130, 118, 146], 0.6); },
  }),
  cracked_bricks: (b) => {
    ground.blackstone_bricks(b);
    for (let k = 0; k < 3; k++) for (const [i, s] of b.crack(b.rand(0, TS), b.rand(0, TS), b.rand(0, TAU), 40, 3).entries()) { b.stroke(s.map(([x, y]) => [x + 1, y + 1.2]), 1.4, [128, 116, 144], 0.7); b.stroke(s, i ? 2.2 : 3.6, INK, 1, 0.3); }
  },
  moss_brick: (b) => {
    ground.stone_bricks(b);
    for (let k = 0; k < 18; k++) { const x = b.rand(0, TS), y = b.pick([0, 22, 42]) + b.rand(-3, 2); b.stroke(b.curve(x, y, -UP + b.rand(-0.4, 0.4), b.rand(8, 22), 0.4), b.rand(4, 8), b.pick([[52, 58, 56], [66, 74, 66], [44, 44, 52]] as RGB[]), 0.9, 0.2); }
    for (let k = 0; k < 7; k++) { const p = b.curve(b.rand(0, TS), b.rand(-4, 10), -UP, b.rand(22, 44), 0.8, 0.6); b.stroke(p, 1.8, [36, 22, 30]); for (const [x, y] of p.slice(1)) if (b.r() < 0.6) { const q = b.rand(0, 6); b.dot(x + Math.cos(q) * 2.6, y + Math.sin(q) * 2.6, b.rand(1.4, 2.8), b.pick([[120, 26, 40], [84, 20, 34]] as RGB[]), 1, 0.55, q); } }
  },
  gilded_brick: (b) => {
    ground.blackstone_bricks(b);
    const g: RGB = [206, 152, 66], hi: RGB = [255, 226, 150];
    for (const [x, y, w] of [[1.5, 1.5, 37], [41.5, 1.5, 21], [23.5, 33.5, 33], [59.5, 33.5, 25]]) {
      const p: Pt[] = [[x + 4, y + 25], [x + 4, y + 5], [x + w - 5, y + 5], [x + w - 5, y + 25], [x + 4, y + 25]];
      b.line(p, 2.6, mul(g, 0.45)); b.line(p, 1.6, g); b.line(p.slice(1, 3), 0.9, hi);
      const cx = x + w / 2, cy = y + 15;
      b.poly([[cx, cy - 7], [cx + 5, cy], [cx, cy + 7], [cx - 5, cy]], mul(g, 0.8)); b.poly([[cx, cy - 7], [cx + 5, cy], [cx, cy]], hi, 0.9); b.dot(cx, cy, 1.6, [150, 20, 34]);
    }
  },
  frost_brick: (b) => {
    masonry(b, [112, 130, 172], ASHLAR, { joint: [40, 48, 84], vary: 0.1 });
    for (let k = 0; k < 9; k++) {
      const x = b.rand(0, TS), y = b.rand(0, TS), a = b.rand(0, TAU);
      for (let i = 0; i < 3; i++) { const p = b.curve(x, y, a + i * 0.7, b.rand(8, 15), 0.3); b.stroke(p, 1.7, [226, 238, 252], 0.85, 0.1); for (const [px, py] of p.slice(2, 6)) b.line([[px, py], [px + 2.2, py - 2]], 0.8, [226, 238, 252], 0.7); }
    }
  },
  marble: (b) => {
    b.fill([206, 200, 200]);
    b.wash(0.07, 2, 3, 0.02);
    for (let k = 0; k < 3; k++) for (const [i, s] of b.crack(b.rand(0, TS), b.rand(0, TS), b.rand(0.5, 1.2), 56, 3).entries()) { b.stroke(s, i ? 2.5 : 5, [156, 148, 162], 0.35); b.stroke(s, i ? 0.8 : 1.6, [74, 62, 84], 0.8); }
  },
  bone: (b) => {
    b.fill(mul(BONE_COLOR, 0.5));
    for (const x of [0, 16, 32, 48]) {
      for (let y = 0; y < TS; y += 16) { const o = (x / 16) % 2 ? 8 : 0; b.poly([[x + 3, y + o], [x + 13, y + o], [x + 11, y + o + 8], [x + 14, y + o + 15], [x + 2, y + o + 15], [x + 5, y + o + 8]], BONE_COLOR); b.line([[x + 5, y + o + 2], [x + 7, y + o + 8], [x + 5, y + o + 13]], 1.6, mul(BONE_COLOR, 1.18), 0.8); b.line([[x + 11, y + o + 2], [x + 10, y + o + 8], [x + 12, y + o + 14]], 1.6, mul(BONE_COLOR, 0.68), 0.8); }
    }
    b.wash(0.16, 3, 3, 0.06);
  },
  bone_top: (b) => {
    b.fill(mul(BONE_COLOR, 0.42));
    for (let k = 0; k < 16; k++) { const x = (k % 4) * 16 + 8 + b.rand(-1, 1), y = (k >> 2) * 16 + 8 + b.rand(-1, 1); b.dot(x, y, 7.4, BONE_COLOR, 1, 0.9); b.dot(x, y, 4, mul(BONE_COLOR, 0.62)); b.dot(x + 0.4, y + 0.6, 2.3, INK); }
    b.wash(0.14, 3, 3, 0.06);
  },
  rune_stone: (b) => {
    rock(b, [54, 47, 63], { cracks: 1, contrast: 0.7 });
    sigil(32, 32, 25, (p, w) => b.line(p, w + 3.4, INK, 0.85));
    sigil(32, 32, 25, (p, w) => b.line(p, w + 0.6, [255, 96, 92]));
    b.on('glow', () => { sigil(32, 32, 25, (p, w) => b.line(p, w + 4, [220, 20, 44], 0.28)); sigil(32, 32, 25, (p, w) => b.line(p, w + 0.4, [255, 74, 70])); });
  },
  ember_rock: (b) => {
    b.cells(4, 4, (id, edge, dx, dy) => (edge < 2.4 ? [255, 122, 34] : mul([58, 42, 46], (0.8 + ((id * 29) % 7) / 14) * (1 - dy * 0.03 - dx * 0.01) * (edge < 5 ? 0.62 : 1))));
    b.wash(0.14, 4, 4, 0.08);
    const c = b.color.getImageData(0, 0, TS, TS), e = b.glow.createImageData(TS, TS), heat = b.noise(2, 2, 2);
    for (let i = 0; i < c.data.length; i += 4) {
      const lava = Math.max(0, Math.min(1, (c.data[i] - 120) / 90)), h = heat((i / 4) % TS, Math.floor(i / 4 / TS));
      e.data[i] = 255; e.data[i + 1] = 60 + 130 * h; e.data[i + 2] = 14 + 50 * h * h; e.data[i + 3] = 255 * lava * (0.35 + 0.85 * h);
    }
    b.glow.putImageData(e, 0, 0);
  },
  obsidian: (b) => {
    b.fill([30, 25, 40]);
    for (let k = 0; k < 11; k++) { const x = b.rand(0, TS), y = b.rand(0, TS), p: Pt[] = [[x, y], [x + b.rand(12, 28), y - b.rand(4, 18)], [x + b.rand(6, 26), y + b.rand(6, 20)]]; b.poly(p, b.pick([[20, 16, 28], [46, 37, 62], [62, 48, 84]] as RGB[]), 0.75); b.line([p[0], p[1]], 1.1, [176, 156, 214], 0.7); }
    b.stroke(b.curve(6, 58, UP + 0.7, 60, 0.2), 2.6, [150, 40, 70], 0.35);
  },
  storm_slate: (b) => {
    const base: RGB = [72, 82, 108];
    b.fill(base);
    for (let k = 0; k < 15; k++) { const y = (k * TS) / 15 + b.rand(-1, 1), p: Pt[] = [[0, y + 6], [18, y + b.rand(0, 4)], [40, y - b.rand(1, 4)], [64, y + 6]]; b.line(p, b.rand(1.4, 4.5), mul(base, b.pick([0.6, 0.78, 1.18])), 0.6); b.line(p.map(([x, q]) => [x, q - 2]), 0.8, mul(base, 1.6), 0.5); }
    b.wash(0.14, 3, 6, 0.08);
    for (const s of b.crack(8, 6, 0.9, 52, 3)) b.stroke(s, 1.6, [168, 204, 255], 0.55, 0.3);
  },
  storm_crystal: (b) => shards(b, [26, 46, 104], [70, 138, 236], [214, 238, 255], 0.95),
  blood_crystal: (b) => shards(b, [64, 6, 20], [190, 18, 46], [255, 150, 140], 0.9),
  void_stone: (b) => {
    rock(b, [44, 33, 62], { cracks: 0, contrast: 1.1 });
    for (let k = 0; k < 3; k++) { const x = 12 + k * 21, y = b.rand(8, 56); for (let i = 0; i < 4; i++) b.ring(x, y, 4 + i * 3.6, 1.3, i % 2 ? [122, 78, 176] : INK, 0.75, i + k, i + k + 4.2); b.dot(x, y, 2.2, INK); }
  },
};
