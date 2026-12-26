import { ribcage } from '../outfits';
import { V, type Tailor } from '../parts';
import { BONE as B, DIM as D } from '../skeleton';
import { paint, type Paint, type V3, type Weights } from '../sculpt';

/** Lights up in the garb's own colour as its effect fills, see `HeroApi.setGarbGlow`. */
export const lamp = (c: number, glow = 0.3): Paint => paint(c, { glow, tint: 1 });

/** The hero under everything: bare torn chest and trousers. No garb covers the wound. */
export function bared(t: Tailor, trousers: Paint, wide = 1.02) { t.torso(t.skin, trousers); ribcage(t); t.legs(trousers, wide); }

/** A sleeve that follows the arm, given as [height, radius] from the shoulder down. */
export const SLEEVE: [number, number][] = [[1.488, 0.03], [1.474, 0.062], [1.42, 0.071], [1.32, 0.061], [1.2, 0.053], [1.145, 0.051], [1.05, 0.049], [0.95, 0.044], [0.89, 0.04]];

/** Band around the arm between two heights. */
export function cuff(t: Tailor, e: number, y: number, h: number, r: number, p: Paint, n = 12) {
  t.s.skin(t.armW(e), () => t.tube([[y + h / 2, r - 0.004], [y + h / 2 - 0.005, r], [y - h / 2 + 0.005, r + 0.002], [y - h / 2, r - 0.004]], D.shoulderX * e, p, { n }));
}

export interface TuftRow { y: number; rx: number; rz: number; z?: number; n: number; from?: number; to?: number; len: number; w: number; t?: number; out: number; down: number }
/** Rows of pointed locks lying over each other like tiles: fur, feathers, straw. Angles in degrees, 0 is the front. */
export function tufts(t: Tailor, rows: TuftRow[], paints: Paint[], o: { bones?: (a: number, y: number) => Weights; jitter?: number } = {}) {
  const j = o.jitter ?? 0.3, r = () => (t.rand() - 0.5) * 2 * j;
  let i = 0;
  for (const q of rows) for (let k = 0; k < q.n; k++) {
    const a0 = q.from ?? 0, a1 = q.to ?? 360, deg = a0 + ((k + 0.5) / q.n) * (a1 - a0) + r() * 6, a = (deg * Math.PI) / 180;
    const x = Math.sin(a), z = -Math.cos(a), len = q.len * (1 + r()), p: V3 = [x * q.rx, q.y, z * q.rz + (q.z ?? 0)];
    const w = o.bones ? () => o.bones!(((deg % 360) + 360) % 360, q.y) : undefined;
    t.s.spike(p, [p[0] + x * q.out * len * 0.7, p[1] - q.down * len * 0.35, p[2] + z * q.out * len * 0.7], [p[0] + x * q.out * len, p[1] - q.down * len, p[2] + z * q.out * len],
      { w: q.w * (1 + r() * 0.5), t: q.t ?? q.w * 0.4, p: paints[(i++ * 7 + k) % paints.length], seg: 3, side: [Math.cos(a), 0, Math.sin(a)], belly: 0.5, bones: w });
  }
}
/** Cloth, fur or iron lying on the shoulders: mostly the chest, a little of the collar bones, so arms can rise under it. */
export const mantleW = (x: number, y: number): Weights => (Math.abs(x) > 0.11 && y > 1.34 ? [[B.chest, 0.55], [x > 0 ? B.clavR : B.clavL, 0.45]] : [[B.chest, 1]]);

/** Links of a chain between points, given in the space of whatever is being drawn. */
export function links(t: Tailor, points: V3[], p: Paint, r = 0.014) {
  let turn = 0;
  for (let i = 1; i < points.length; i++) {
    const a = V(...points[i - 1]), b = V(...points[i]), n = Math.max(1, Math.round(a.distanceTo(b) / (r * 1.9)));
    for (let k = 0; k < n; k++) { const c = a.clone().lerp(b, (k + 0.5) / n); t.s.at([c.x, c.y, c.z], [0, turn++ % 2 ? 90 : 0, 40], () => t.s.torus(r, r * 0.34, p, { n: 7, m: 4 })); }
  }
}
