/**
 * The lettering of HOLLOWSUN. Every display word in the game is painted here, stroke by stroke,
 * with a simulated ink brush: bristles that start wet, run dry and leave torn edges.
 */

/**
 * Pressure followed by x, y pairs. Letters sit in a box 100 units tall.
 * Positive pressure is a cut: it lands like a chisel and leaves as a needle. Negative is a crescent, sharp at both ends.
 */
type Stroke = number[];
const STEM: Stroke = [1.1, 17, -8, 15, 40, 10, 114];
const LEFT: Stroke = [-1.25, 54, -8, 8, 22, 6, 74, 50, 108];
const O: Stroke[] = [LEFT, [-1.2, 30, -4, 76, 24, 74, 72, 26, 106]];
const BOWL: Stroke = [-1.05, 2, 2, 64, 8, 62, 40, 10, 60];

const GLYPHS: Record<string, [width: number, ...Stroke[]]> = {
  A: [74, [0.6, 44, -14, 26, 50, -8, 112], [1.25, 36, -10, 52, 46, 74, 114], [0.62, 4, 74, 70, 62]],
  B: [66, STEM, [-1, 2, 2, 58, 8, 54, 34, 12, 50], [-1.15, 12, 46, 70, 56, 66, 92, 0, 104]],
  C: [66, LEFT, [0.95, 30, 2, 52, -4, 72, 20], [0.7, 26, 103, 50, 104, 74, 82]],
  D: [74, STEM, [-1.25, 0, 0, 74, 14, 74, 78, -2, 106]],
  E: [62, STEM, [0.85, 2, 5, 70, -8], [0.7, 8, 53, 58, 42], [0.95, 0, 104, 72, 88]],
  F: [58, STEM, [0.9, 0, 5, 74, -9], [0.7, 8, 53, 58, 41]],
  G: [72, LEFT, [0.95, 30, 2, 52, -4, 74, 18], [0.7, 26, 103, 48, 104, 70, 84], [0.6, 40, 62, 86, 52], [0.95, 68, 54, 64, 112]],
  H: [76, STEM, [1.2, 64, -16, 62, 44, 58, 116], [0.72, -8, 60, 92, 40]],
  I: [30, [1.15, 18, -10, 15, 40, 12, 114]],
  J: [50, [1.15, 42, -10, 42, 60, 34, 92], [-0.8, 46, 76, 28, 108, -10, 92]],
  K: [70, STEM, [0.7, 74, -14, 50, 22, 10, 62], [1.2, 24, 46, 48, 76, 82, 116]],
  L: [58, [1.15, 17, -10, 15, 40, 12, 106], [1.05, -2, 105, 34, 102, 76, 84]],
  M: [92, [0.7, 16, -4, 12, 60, 2, 114], [1.1, 14, -10, 30, 34, 48, 82], [0.6, 82, -14, 64, 34, 44, 84], [1.25, 78, -8, 80, 44, 82, 116]],
  N: [78, [0.75, 16, -2, 14, 50, 4, 114], [1.25, 8, -12, 38, 46, 68, 112], [0.75, 76, -20, 70, 40, 66, 112]],
  O: [78, ...O],
  P: [64, STEM, BOWL],
  Q: [80, ...O, [1.05, 44, 66, 64, 90, 98, 118]],
  R: [70, STEM, BOWL, [1.15, 24, 54, 46, 80, 82, 116]],
  S: [64, [0.85, 32, 2, 48, -5, 70, 16], [-1, 50, -6, 6, 6, 8, 34, 40, 54], [-1.25, 18, 38, 64, 54, 68, 90, 18, 107], [0.7, 34, 104, 14, 104, -8, 84]],
  T: [66, [0.95, -12, 8, 30, 3, 84, -12], [1.25, 38, -4, 36, 44, 32, 116]],
  U: [74, [1.1, 15, -10, 12, 36, 14, 78], [-1, 10, 56, 24, 106, 48, 106, 66, 66], [1.05, 68, -16, 65, 44, 62, 114]],
  V: [70, [1.3, 2, -10, 18, 44, 36, 114], [0.6, 80, -18, 58, 44, 34, 112]],
  W: [104, [1.2, 2, -10, 14, 44, 30, 114], [0.55, 60, 2, 44, 52, 28, 112], [1.15, 50, -4, 62, 48, 74, 114], [0.6, 118, -22, 92, 44, 72, 112]],
  X: [72, [1.3, 0, -10, 34, 46, 74, 116], [0.65, 78, -16, 40, 46, -8, 112]],
  Y: [68, [1.05, -2, -10, 14, 24, 36, 58], [0.65, 80, -18, 56, 24, 34, 60], [1.1, 37, 46, 35, 80, 32, 116]],
  Z: [66, [0.9, -4, 8, 30, 3, 76, -8], [0.8, 74, -6, 40, 48, -4, 104], [1.05, -4, 104, 30, 102, 80, 86]],
  0: [84, [-1.2, 46, -8, 6, 24, 6, 76, 42, 108], [-1.15, 24, -4, 66, 26, 64, 74, 20, 106]],
  1: [48, [0.6, 0, 28, 16, 12, 30, -10], [1.2, 28, -10, 26, 44, 22, 114]],
  2: [78, [0.8, 2, 24, 14, 4, 34, -4], [-1.1, 22, -4, 66, 0, 58, 42, 2, 102], [1.05, -4, 104, 28, 102, 74, 86]],
  3: [78, [0.85, 0, 8, 30, 2, 64, -8], [0.55, 62, -6, 44, 22, 22, 42], [-1.25, 14, 38, 66, 46, 68, 88, -6, 106]],
  4: [82, [0.65, 44, -12, 24, 38, -8, 74], [0.8, -8, 76, 34, 72, 82, 58], [1.15, 52, 22, 50, 66, 46, 116]],
  5: [80, [0.9, 8, 6, 34, 2, 72, -10], [0.8, 14, 0, 12, 24, 6, 50], [-1.25, 4, 44, 66, 40, 68, 88, -4, 106]],
  6: [82, [-1.2, 58, -12, 14, 18, 0, 78, 40, 108], [-0.95, 6, 62, 48, 36, 74, 74, 26, 106]],
  7: [74, [0.95, -6, 8, 30, 2, 74, -10], [1.15, 70, -8, 44, 44, 20, 116]],
  8: [84, [-1.1, 50, -8, 2, 10, 14, 40, 52, 52], [-1, 24, -4, 70, 6, 50, 40, 14, 52], [-1.1, 40, 44, -4, 62, 4, 98, 40, 108], [-1.1, 20, 44, 72, 60, 68, 98, 22, 108]],
  9: [82, [-1.05, 54, -8, 2, 4, 2, 48, 48, 56], [-1.25, 34, -8, 76, 10, 60, 74, 14, 114]],
  '-': [44, [0.9, -2, 60, 48, 48]], '.': [22, [1.1, 6, 88, 18, 108]], ',': [22, [1, 12, 88, 2, 124]], "'": [20, [0.9, 14, -12, 6, 24]], ':': [22, [1.1, 6, 34, 18, 54], [1.1, 6, 84, 18, 104]],
  '!': [28, [1.25, 18, -14, 12, 76], [1.1, 6, 90, 18, 110]], '?': [58, [-1.15, 0, 14, 50, -14, 64, 30, 24, 72], [1.1, 18, 90, 30, 110]], '+': [54, [0.9, -2, 58, 54, 46], [0.9, 30, 20, 24, 88]],
  ' ': [46],
};

function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s ^ (s >>> 15), s | 1); s ^= s + Math.imul(s ^ (s >>> 7), s | 61); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; };
}

/** Points along a smooth curve through the given ones. */
function curve(pts: number[], steps: number): [number, number][] {
  const n = pts.length / 2, out: [number, number][] = [];
  const at = (i: number, k: number) => pts[Math.max(0, Math.min(n - 1, i)) * 2 + k];
  for (let s = 0; s <= steps; s++) {
    const f = (s / steps) * (n - 1), i = Math.min(n - 2, Math.floor(f)), t = f - i;
    const q = (k: number) => 0.5 * (2 * at(i, k) + (at(i + 1, k) - at(i - 1, k)) * t + (2 * at(i - 1, k) - 5 * at(i, k) + 4 * at(i + 1, k) - at(i + 2, k)) * t * t + (3 * at(i, k) - at(i - 1, k) - 3 * at(i + 1, k) + at(i + 2, k)) * t * t * t);
    out.push([q(0), q(1)]);
  }
  return out;
}

export interface Ink { color: string; seed?: number; /** 0 is soaked, 1 is nearly dry. */ dry?: number; weight?: number }

/** Paints one stroke. `width` is in the same units as the points. */
export function paintStroke(x: CanvasRenderingContext2D, pts: number[], width: number, ink: Ink) {
  const rnd = random((ink.seed ?? 7) * 7919 + Math.round(pts[0] * 13 + pts[1] * 31)), dry = ink.dry ?? 0.35;
  let len = 0;
  for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  const steps = Math.max(10, Math.min(90, Math.round(len / 4))), path = curve(pts, steps);
  const normal = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(steps, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const crescent = width < 0;
  width = Math.abs(width);
  // A broad nib: strokes that run down the page are heavy, strokes that run across it are thin.
  const nib = normal.map(([nx]) => 0.5 + 0.5 * Math.abs(nx));
  const press = (t: number) => nib[Math.min(steps, Math.round(t * steps))] * (crescent
    ? Math.pow(Math.sin(Math.min(1, t * 0.98 + 0.01) * Math.PI), 0.8) * 1.12
    : Math.min(1, 0.55 + t * 5) * (1 - 0.42 * t) * Math.pow(Math.min(1, (1 - t) * 2.6), 0.75));
  x.fillStyle = x.strokeStyle = ink.color;
  x.lineCap = 'butt';
  // Wet body with a ragged edge.
  const edge = (side: number) => path.map(([px, py], i) => {
    const t = i / steps, w = width * 0.5 * press(t) * (0.9 - dry * 0.25 * t) + (rnd() - 0.5) * width * 0.035 * (1 + t);
    return [px + normal[i][0] * w * side, py + normal[i][1] * w * side];
  });
  const wet = Math.max(3, Math.round(steps * (1 - dry * 0.75))), a = edge(1).slice(0, wet + 1), b = edge(-1).slice(0, wet + 1).reverse();
  x.beginPath();
  for (const [px, py] of a) x.lineTo(px, py);
  for (let k = 1; k < 6; k++) { // torn end where the ink gives out
    const [ex, ey] = path[wet], [nx, ny] = normal[wet], s = (1 - k / 3) * width * 0.4 * press(wet / steps), reach = (k % 2 ? 0.55 : 0.12) * width * (0.4 + rnd());
    x.lineTo(ex + nx * s - ny * -reach * -1, ey + ny * s + nx * -reach * -1);
  }
  for (const [px, py] of b) x.lineTo(px, py);
  x.fill();
  // Bristles carry on past the wet part and fray the sides.
  const hairs = Math.round(16 + width * 1.1);
  for (let h = 0; h < hairs; h++) {
    const off = (h / (hairs - 1) - 0.5) * 1.06, from = Math.floor(rnd() * steps * 0.06), to = Math.floor(steps * (1 - rnd() * rnd() * dry * 0.8));
    const skip = rnd() < dry ? (0.2 + rnd() * 0.8) * steps : -1, gap = steps * (0.06 + rnd() * 0.3 * dry);
    x.lineWidth = Math.max(0.35, (width / hairs) * (0.6 + rnd() * 1.1));
    x.beginPath();
    for (let i = from, pen = false; i <= to; i++) {
      if (skip > 0 && i > skip && i < skip + gap) { pen = false; continue; }
      const w = off * width * press(i / steps), px = path[i][0] + normal[i][0] * w, py = path[i][1] + normal[i][1] * w;
      if (pen) x.lineTo(px, py); else { x.moveTo(px, py); pen = true; }
    }
    x.stroke();
  }
}

/** Flicks of ink around a point. */
export function splatter(x: CanvasRenderingContext2D, cx: number, cy: number, reach: number, count: number, ink: Ink) {
  const rnd = random((ink.seed ?? 3) * 104729);
  x.fillStyle = ink.color;
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.283, d = reach * Math.pow(rnd(), 0.6), r = Math.max(0.4, reach * 0.035 * Math.pow(rnd(), 3));
    x.beginPath();
    x.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, r * (1 + rnd() * 1.6), r, a, 0, 6.283);
    x.fill();
  }
}

const GAP = 15;
/** Width of a word in units, where capitals are 100 tall. */
export function measure(text: string, tracking = GAP) {
  let w = 0;
  for (const c of text.toUpperCase()) w += (GLYPHS[c]?.[0] ?? 40) + tracking;
  return Math.max(1, w - tracking);
}

/** Paints a word with its top left corner at the current origin. */
export function paintWord(x: CanvasRenderingContext2D, text: string, ink: Ink, tracking = GAP) {
  let at = 0, n = ink.seed ?? 1;
  for (const c of text.toUpperCase()) {
    const [w, ...strokes] = GLYPHS[c] ?? [40];
    x.save();
    x.translate(at, 0);
    for (const s of strokes) paintStroke(x, s.slice(1), 23 * s[0] * (ink.weight ?? 1), { ...ink, seed: n++ });
    x.restore();
    at += w + tracking;
  }
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * A painted word as an element. `size` is the capital height in CSS pixels.
 * The element keeps its own width in rem so it follows the interface scale.
 */
export function brushWord(text: string, size: number, ink: Ink = { color: '#efe6d3' }): HTMLCanvasElement {
  const k = (size / 100) * Math.min(2.5, (devicePixelRatio || 1) * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16)), padX = 26, padY = 22;
  const key = `${text}|${k}|${ink.color}|${ink.dry}|${ink.weight}`, hit = cache.get(key);
  const w = measure(text) + padX * 2, h = 100 + padY * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const x = c.getContext('2d')!;
  if (hit) x.drawImage(hit, 0, 0);
  else {
    x.scale(k, k);
    x.translate(padX, padY);
    paintWord(x, text, ink);
    if (cache.size > 60) cache.clear();
    const keep = document.createElement('canvas');
    keep.width = c.width; keep.height = c.height;
    keep.getContext('2d')!.drawImage(c, 0, 0);
    cache.set(key, keep);
  }
  c.className = 'brush';
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  c.style.aspectRatio = `${w} / ${h}`;
  c.style.height = `${(size * (h / 100)) / 16}rem`;
  return c;
}
