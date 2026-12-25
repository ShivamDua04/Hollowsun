import { clamp, rng } from '../noise';

/** Tile size in pixels. Tiles are filtered smoothly, so shapes read as brushwork rather than pixels. */
export const TS = 64;
export type RGB = readonly [number, number, number];
export type Pt = readonly [number, number];

const TAU = Math.PI * 2;
export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mul = (c: RGB, m: number): RGB => [clamp(c[0] * m, 0, 255), clamp(c[1] * m, 0, 255), clamp(c[2] * m, 0, 255)];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const grey = (v: number): RGB => [v, v, v];

function layer(): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = c.height = TS;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.lineCap = g.lineJoin = 'round';
  return g;
}

/**
 * Paints one tile. Everything drawn wraps around the edges, so tiles always repeat without seams.
 * Three layers: `color`, `glow` (light the tile gives off) and `bare` (places the biome tint must not touch).
 */
export class Brush {
  readonly color = layer();
  readonly glow = layer();
  readonly bare = layer();
  r: () => number = Math.random;
  /** Current drawing target. */
  g = this.color;

  begin(seed: number) {
    this.r = rng(seed * 7919 + 13);
    for (const l of [this.color, this.glow, this.bare]) l.clearRect(0, 0, TS, TS);
    this.g = this.color;
  }
  /** Draws the same thing on another layer. */
  on(target: 'color' | 'glow' | 'bare', fn: () => void) {
    const old = this.g;
    this.g = this[target];
    fn();
    this.g = old;
  }
  rand(a: number, b: number) { return a + this.r() * (b - a); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.r() * list.length)]; }

  fill(c: RGB, a = 1) { this.g.fillStyle = css(c, a); this.g.fillRect(0, 0, TS, TS); }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1) {
    this.g.fillStyle = css(c, a);
    this.wrap(x, y, x + w, y + h, () => this.g.fillRect(x, y, w, h));
  }

  /** Repeats a drawing at every offset where its bounds touch the tile. */
  private wrap(x0: number, y0: number, x1: number, y1: number, draw: () => void) {
    for (let oy = -TS; oy <= TS; oy += TS) {
      if (y1 + oy < 0 || y0 + oy > TS) continue;
      for (let ox = -TS; ox <= TS; ox += TS) {
        if (x1 + ox < 0 || x0 + ox > TS) continue;
        this.g.setTransform(1, 0, 0, 1, ox, oy);
        draw();
      }
    }
    this.g.setTransform(1, 0, 0, 1, 0, 0);
  }
  private bounded(pts: readonly Pt[], pad: number, draw: () => void) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    this.wrap(x0 - pad, y0 - pad, x1 + pad, y1 + pad, draw);
  }

  line(pts: readonly Pt[], width: number, c: RGB, a = 1) {
    const g = this.g;
    g.strokeStyle = css(c, a); g.lineWidth = width;
    this.bounded(pts, width, () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
  }
  poly(pts: readonly Pt[], c: RGB, a = 1) {
    const g = this.g;
    g.fillStyle = css(c, a);
    this.bounded(pts, 1, () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); });
  }
  dot(x: number, y: number, radius: number, c: RGB, a = 1, squash = 1, turn = 0) {
    const g = this.g;
    g.fillStyle = css(c, a);
    this.wrap(x - radius, y - radius, x + radius, y + radius, () => { g.beginPath(); g.ellipse(x, y, radius, radius * squash, turn, 0, TAU); g.fill(); });
  }
  ring(x: number, y: number, radius: number, width: number, c: RGB, a = 1, from = 0, to = TAU) {
    const g = this.g;
    g.strokeStyle = css(c, a); g.lineWidth = width;
    this.wrap(x - radius - width, y - radius - width, x + radius + width, y + radius + width, () => { g.beginPath(); g.arc(x, y, radius, from, to); g.stroke(); });
  }
  /** Soft round light. */
  halo(x: number, y: number, radius: number, c: RGB, a = 1) {
    const g = this.g;
    this.wrap(x - radius, y - radius, x + radius, y + radius, () => {
      const f = g.createRadialGradient(x, y, 0, x, y, radius);
      f.addColorStop(0, css(c, a)); f.addColorStop(1, css(c, 0));
      g.fillStyle = f; g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    });
  }

  /** A brush stroke along a path: `w` is the widest point, `fat` where along the stroke it sits. */
  stroke(pts: readonly Pt[], w: number, c: RGB, a = 1, fat = 0.35, tip = 0) {
    if (pts.length < 2) return;
    const left: Pt[] = [], right: Pt[] = [];
    pts.forEach(([x, y], i) => {
      const t = i / (pts.length - 1), n = pts[Math.min(i + 1, pts.length - 1)], p = pts[Math.max(i - 1, 0)];
      const dx = n[0] - p[0], dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1;
      const half = (w / 2) * Math.max(tip, t < fat ? Math.sqrt(t / fat) : Math.sqrt(Math.max(0, 1 - (t - fat) / (1 - fat))));
      left.push([x - (dy / l) * half, y + (dx / l) * half]);
      right.push([x + (dy / l) * half, y - (dx / l) * half]);
    });
    this.poly([...left, ...right.reverse()], c, a);
  }
  /** Curved path from a start point. `bend` is how far it curls, in radians. */
  curve(x: number, y: number, angle: number, length: number, bend = 0, wobble = 0, steps = 8): Pt[] {
    const out: Pt[] = [[x, y]], s = length / steps;
    for (let i = 0; i < steps; i++) {
      const a = angle + bend * ((i + 0.5) / steps) + (this.r() - 0.5) * wobble;
      x += Math.cos(a) * s; y += Math.sin(a) * s;
      out.push([x, y]);
    }
    return out;
  }
  /** Jagged branching crack. Returns every segment, trunk first. */
  crack(x: number, y: number, angle: number, length: number, forks = 2): Pt[][] {
    const main = this.curve(x, y, angle, length, 0, 1.7, Math.max(3, Math.round(length / 4))), all = [main];
    for (let k = 0; k < forks; k++) {
      const at = main[1 + Math.floor(this.r() * (main.length - 2))];
      all.push(this.curve(at[0], at[1], angle + (this.r() < 0.5 ? -1 : 1) * this.rand(0.6, 1.3), length * this.rand(0.25, 0.5), 0, 1.4, 4));
    }
    return all;
  }

  /** Runs over every pixel of the colour layer. Return a multiplier. */
  shade(fn: (x: number, y: number) => number) {
    const img = this.color.getImageData(0, 0, TS, TS), d = img.data;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const i = (y * TS + x) * 4;
      if (!d[i + 3]) continue;
      const m = fn(x, y);
      d[i] = clamp(d[i] * m, 0, 255); d[i + 1] = clamp(d[i + 1] * m, 0, 255); d[i + 2] = clamp(d[i + 2] * m, 0, 255);
    }
    this.color.putImageData(img, 0, 0);
  }
  /** Tileable cloudy value in 0..1. `nx` and `ny` are how many blobs fit across the tile. */
  noise(nx: number, ny = nx, octaves = 3): (x: number, y: number) => number {
    const layers = Array.from({ length: octaves }, (_, o) => {
      const w = nx << o, h = ny << o;
      return { w, h, v: Float32Array.from({ length: w * h }, () => this.r()) };
    });
    return (x, y) => {
      let sum = 0, amp = 1, norm = 0;
      for (const { w, h, v } of layers) {
        const fx = (x / TS) * w, fy = (y / TS) * h, ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const at = (i: number, j: number) => v[(((iy + j) % h) + h) % h * w + ((((ix + i) % w) + w) % w)];
        sum += amp * ((at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty);
        norm += amp; amp *= 0.5;
      }
      return sum / norm;
    };
  }
  /** Uneven pigment: broad washes plus paper grain. */
  wash(amount: number, nx = 3, ny = nx, grain = 0.05) {
    const n = this.noise(nx, ny, 3);
    this.shade((x, y) => 1 + (n(x, y) - 0.5) * 2 * amount + (this.r() - 0.5) * grain);
  }
  /** Tileable irregular cells: calls back with the cell id, distance to its border and the offset from its centre. */
  cells(nx: number, ny: number, paint: (id: number, edge: number, dx: number, dy: number) => RGB) {
    const pts: Pt[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) pts.push([((i + this.rand(0.15, 0.85) + (j % 2) * 0.5) * TS) / nx, ((j + this.rand(0.2, 0.8)) * TS) / ny]);
    const img = this.color.getImageData(0, 0, TS, TS), d = img.data, ky = ny / nx;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      let d1 = 1e9, d2 = 1e9, id = 0, bx = 0, by = 0;
      pts.forEach(([px, py], k) => {
        let dx = x + 0.5 - px, dy = y + 0.5 - py;
        dx -= Math.round(dx / TS) * TS; dy -= Math.round(dy / TS) * TS;
        const l = Math.hypot(dx, dy * ky);
        if (l < d1) { d2 = d1; d1 = l; id = k; bx = dx; by = dy; } else if (l < d2) d2 = l;
      });
      const c = paint(id, d2 - d1, bx, by), i = (y * TS + x) * 4;
      d[i] = clamp(c[0], 0, 255); d[i + 1] = clamp(c[1], 0, 255); d[i + 2] = clamp(c[2], 0, 255); d[i + 3] = 255;
    }
    this.color.putImageData(img, 0, 0);
  }

  /**
   * Writes the finished tile into the texture data. Alpha is the biome tint on 'tinted' tiles, nothing on 'solid' ones,
   * and visibility on 'cutout' ones, where colour is spread under the gaps so filtered edges stay clean.
   */
  save(out: Uint8Array, at: number, glowAt: number, kind: 'solid' | 'tinted' | 'cutout') {
    const c = this.color.getImageData(0, 0, TS, TS).data, e = this.glow.getImageData(0, 0, TS, TS).data, b = this.bare.getImageData(0, 0, TS, TS).data;
    let r = 0, g = 0, bl = 0, n = 0, er = 0, eg = 0, eb = 0, en = 0;
    for (let i = 0; i < c.length; i += 4) {
      const a = c[i + 3], ea = e[i + 3];
      r += c[i] * a; g += c[i + 1] * a; bl += c[i + 2] * a; n += a;
      er += e[i] * ea; eg += e[i + 1] * ea; eb += e[i + 2] * ea; en += ea;
    }
    const under = n ? [r / n, g / n, bl / n] : [0, 0, 0], light = en ? [er / en, eg / en, eb / en] : [0, 0, 0];
    for (let i = 0; i < c.length; i += 4) {
      const solid = c[i + 3] > 24, lit = e[i + 3] > 8;
      for (let k = 0; k < 3; k++) {
        out[at + i + k] = solid ? c[i + k] : under[k];
        out[glowAt + i + k] = lit ? e[i + k] : light[k];
      }
      out[at + i + 3] = kind === 'cutout' ? c[i + 3] : kind === 'tinted' ? 255 - b[i + 3] : 0;
      out[glowAt + i + 3] = e[i + 3];
    }
  }
}
