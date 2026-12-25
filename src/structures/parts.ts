import * as B from '../blocks';
import { clamp, hash3 } from '../noise';
import type { Brush, Paint, Turned, Vec } from './brush';

/** Reusable pieces that give the world its look: gates, roofs, colossal swords, bones, bells and hands. */

/** Block choice that varies by position. */
export type Texture = (x: number, y: number, z: number) => number;
export const worn: Texture = (x, y, z) => { const r = hash3(x, y, z, 11); return r < 0.2 ? B.CRACKED_BRICKS : r < 0.27 ? B.MOSS_BRICK : B.BLACKSTONE_BRICKS; };
export const rubble: Texture = (x, y, z) => { const r = hash3(x, y, z, 12); return r < 0.3 ? B.STONE : r < 0.45 ? B.CRACKED_BRICKS : B.BLACKSTONE; };
export const boneWorn: Texture = (x, y, z) => (hash3(x, y, z, 13) < 0.06 ? B.SANDSTONE : B.BONE);

export type SwordKind = 'katana' | 'greatsword' | 'cleaver';
export interface SwordShape { kind: SwordKind; length: number; yaw: number; lean?: number; roll?: number; steel?: number; edge?: number; wrap?: number; rune?: number }

/** A sword stuck point-down in the ground, up to building size. (x, y, z) is where the blade enters the earth. */
export function sword(b: Brush, x: number, y: number, z: number, s: SwordShape) {
  const L = s.length, steel = s.steel ?? B.STORM_SLATE, edge = s.edge ?? B.MARBLE, wrap = s.wrap ?? B.CURSED_CLOTH;
  const buried = Math.max(2, L * 0.12), blade = L * (s.kind === 'cleaver' ? 0.66 : 0.7), half = L * { katana: 0.055, greatsword: 0.085, cleaver: 0.13 }[s.kind], thick = Math.max(0.55, L * 0.022);
  const guard = s.kind === 'katana' ? half * 2.1 : half * 3.1, grip = Math.max(0.6, half * 0.42), reach = Math.max(guard, half * 2) + 1;
  b.oriented([x, y, z], { yaw: s.yaw, lean: s.lean, roll: s.roll }, [-reach, -buried, -Math.max(thick, grip) - 1, reach, L, Math.max(thick, grip) + 1], (u, v, w) => {
    if (v < blade) {
      const c = s.kind === 'katana' ? u - ((v / blade) ** 2) * L * 0.055 : u;
      const width = s.kind === 'cleaver' ? half * (0.78 + 0.22 * Math.min(1, v / (blade * 0.3))) : half;
      if (Math.abs(c) > width || Math.abs(w) > thick) return -1;
      const rim = s.kind === 'katana' ? c > width - Math.max(1, width * 0.55) : Math.abs(c) > width - Math.max(1, width * 0.3);
      if (rim) return Math.abs(w) < Math.max(0.55, thick * 0.6) ? edge : -1;
      return s.rune && Math.abs(c) < 0.8 && Math.floor(v) % 5 < 2 && v > 2 ? s.rune : steel;
    }
    if (v < blade + Math.max(1, L * 0.035)) {
      const flare = Math.abs(u) / guard;
      return Math.abs(u) <= guard && Math.abs(w) <= thick + (s.kind === 'katana' ? guard * 0.5 * (1 - flare) : 0.8) ? B.GILDED_BRICK : -1;
    }
    if (v > L - Math.max(1, L * 0.04)) return Math.abs(u) <= grip + 0.6 && Math.abs(w) <= grip + 0.6 ? B.GILDED_BRICK : -1;
    if (Math.abs(u) > grip || Math.abs(w) > grip) return -1;
    return (Math.floor(v + Math.abs(u)) & 3) < 1 ? B.BONE : wrap;
  });
}

/** Man-high blade marking a grave. */
export function smallSword(b: Brush, x: number, y: number, z: number, h: number, alongX: boolean) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, i === h - 1 ? B.CURSED_CLOTH : B.STORM_SLATE);
  const [dx, dz] = alongX ? [1, 0] : [0, 1];
  b.set(x + dx, y + h - 2, z + dz, B.IRON_GRATE); b.set(x - dx, y + h - 2, z - dz, B.IRON_GRATE);
}

/** Shrine gate facing local z. `half` is the half-span between posts, `t` the post radius. */
export function torii(T: Turned, half: number, height: number, t: number, o: { post?: number; cap?: number; broken?: boolean; rope?: boolean } = {}) {
  const post = o.post ?? B.CRIMSON_LOG, cap = o.cap ?? B.ROOF_TILE, over = Math.round(half * 0.42) + 1, span = half + over, beam = Math.max(1, Math.round(t));
  for (const s of [-1, 1]) {
    const top = o.broken && s > 0 ? Math.round(height * 0.55) : height;
    T.fill(s * half - t, -3, -t, s * half + t, top - 1, t, (x, y, z) => {
      if (t >= 2 && Math.abs(x - s * half) === t && Math.abs(z) === t) return -1;
      if (o.broken && s > 0 && y > top - 4 && hash3(x, y, z, 5) < (y - top + 5) * 0.22) return -1;
      return y < 2 ? B.BLACKSTONE_BRICKS : post;
    });
    T.fill(s * half - t - 1, -3, -t - 1, s * half + t + 1, 0, t + 1, B.BLACKSTONE_BRICKS);
  }
  const cut = o.broken ? half * 0.25 : Infinity;
  T.fill(-span, height, -t - 1, span, height + beam + 5, t + 1, (x, y, z) => {
    if (x > cut + hash3(x, y, z, 6) * 3) return -1;
    const rise = Math.round(((Math.abs(x) / span) ** 2.2) * (1.5 + half * 0.12)), v = y - height - rise;
    if (v < 0 || v > beam) return -1;
    if (v === beam) return cap;
    return Math.abs(z) <= t ? post : -1;
  });
  const tie = Math.round(height * 0.74);
  T.fill(-half - Math.round(over * 0.5), tie, 0, half + Math.round(over * 0.5), tie + beam - 1, 0, (x) => (x > cut + 1 ? -1 : post));
  if (!o.broken) {
    T.fill(-beam, tie + beam, 0, beam, height - 1, 0, B.GILDED_BRICK);
    if (o.rope) T.fill(-half + t + 1, tie - 3, 0, half - t - 1, tie - 1, 0, (x, y) => {
      const sag = Math.round((1 - (x / half) ** 2) * 2), v = y - (tie - 1 - sag);
      return v === 0 ? B.OAK_PLANKS : v === -1 && (x & 3) === 0 ? B.PAPER_SCREEN : -1;
    });
  }
}

/** Gate at any angle, built from round timbers. `dir` is the direction you walk through it. */
export function freeTorii(b: Brush, x: number, y: number, z: number, dir: number, half: number, height: number, t: number, o: { post?: number; broken?: boolean } = {}) {
  const post = o.post ?? B.CRIMSON_LOG, sx = -Math.sin(dir), sz = Math.cos(dir), at = (s: number, h: number): Vec => [x + sx * s, y + h, z + sz * s];
  if (!b.near(x, z, half * 1.6 + t + 2)) return;
  for (const s of [-1, 1]) {
    b.tube(at(s * half * 1.06, -4), at(s * half, o.broken && s > 0 ? height * 0.6 : height), t, t * 0.85, (_x, py) => (py < y + 2 ? B.BLACKSTONE_BRICKS : post));
    b.tube(at(s * half * 1.06, -3), at(s * half * 1.06, 0.4), t + 1, t + 1, B.BLACKSTONE_BRICKS);
  }
  const from = -1.5, to = o.broken ? 0.3 : 1.5, line: Vec[] = [];
  for (let i = 0; i <= 8; i++) { const k = from + ((to - from) * i) / 8; line.push(at(k * half, height + Math.abs(k) ** 2.4 * half * 0.11)); }
  b.curve(line, t * 0.9, t * 0.9, post);
  b.curve(line.map(([px, py, pz]): Vec => [px, py + t * 1.1, pz]), t * 1.1, t * 1.1, B.ROOF_TILE);
  b.tube(at(-half * 1.2, height * 0.76), at((o.broken ? 0.1 : 1.2) * half, height * 0.76), t * 0.65, t * 0.65, post);
  if (!o.broken) b.tube(at(0, height * 0.78), at(0, height), t * 0.7, t * 0.7, B.GILDED_BRICK);
}

/** Heavy chain hanging between two points. */
export function chainLine(b: Brush, a: Vec, c: Vec, sag: number, paint: Paint = B.STORM_SLATE, thick = 0.55) {
  const n = 12, points: Vec[] = [];
  for (let i = 0; i <= n; i++) { const k = i / n; points.push([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (c[2] - a[2]) * k]); }
  b.curve(points, thick, thick, paint);
}

/** Sweeping hipped roof: shallow at the eaves, steep at the ridge, with corners that turn up. Local y is the eave. */
export function roof(T: Turned, hx: number, hz: number, y: number, o: { tile?: number; trim?: number; steep?: number; hole?: (x: number, z: number) => boolean } = {}) {
  const tile = o.tile ?? B.ROOF_TILE, trim = o.trim ?? B.CRIMSON_LOG, steep = o.steep ?? 1;
  const at = (d: number) => Math.round((d * 0.32 + d * d * 0.085) * steep);
  const top = Math.min(hx, hz);
  T.fill(-hx, y, -hz, hx, y + at(top) + 3, hz, (x, py, z) => {
    const ex = hx - Math.abs(x), ez = hz - Math.abs(z), d = Math.min(ex, ez);
    if (o.hole?.(x, z)) return -1;
    const lift = ex + ez <= 1 ? 2 : ex + ez <= 3 ? 1 : 0, v = py - y, h = at(d) + lift;
    if (v > h || v < Math.max(lift, at(d - 1))) return d === top && v === h + 1 ? B.GILDED_BRICK : -1;
    return d === 0 && v < h ? trim : tile;
  });
}

/** Stone lantern beside a path, four blocks tall. */
export function stoneLantern(b: Brush, x: number, y: number, z: number, light = B.SOUL_LANTERN) {
  b.set(x, y - 1, z, B.BLACKSTONE_BRICKS); b.set(x, y, z, B.BLACKSTONE_BRICKS); b.set(x, y + 1, z, B.STONE); b.set(x, y + 2, z, light); b.set(x, y + 3, z, B.ROOF_TILE);
}

/** Tall post with an arm that holds a lantern on a chain. */
export function lanternPost(T: Turned, h = 5, light = B.SOUL_LANTERN) {
  T.fill(0, -1, 0, 0, h, 0, B.DARK_PLANKS); T.fill(0, h, 1, 0, h, 2, B.DARK_PLANKS);
  T.set(0, h + 1, 0, B.ROOF_TILE); T.set(0, h - 1, 2, B.CHAIN); T.set(0, h - 2, 2, light);
}

export function hangLantern(b: Brush, x: number, y: number, z: number, drop: number, light = B.SOUL_LANTERN) {
  for (let i = 1; i < drop; i++) b.soft(x, y - i, z, B.CHAIN);
  b.soft(x, y - drop, z, light);
}

/** Leaning, chipped or crossed headstone. */
export function gravestone(b: Brush, x: number, y: number, z: number, roll: number) {
  const stone = roll < 0.3 ? B.STONE : roll < 0.6 ? B.BLACKSTONE_BRICKS : B.MOSS_BRICK;
  b.set(x, y - 1, z, B.GRAVE_SOIL); b.set(x, y, z, stone);
  if (roll % 0.1 < 0.07) b.set(x, y + 1, z, stone);
  if (roll > 0.82) { b.set(x, y + 2, z, stone); b.set(x - 1, y + 1, z, stone); b.set(x + 1, y + 1, z, stone); }
  b.soft(x, y, z + 1, roll % 0.13 < 0.05 ? B.SPIDER_LILY : B.AIR);
}

/** Hollow temple bell hanging from its crown at (x, y, z). */
export function bell(b: Brush, x: number, y: number, z: number, r: number, h: number, o: { roll?: number; yaw?: number } = {}) {
  b.oriented([x, y, z], { yaw: o.yaw ?? 0, roll: o.roll }, [-r - 1, -h, -r - 1, r + 1, 1, r + 1], (u, v, w) => {
    const d = Math.hypot(u, w), t = -v / h, wall = r * (t < 0.16 ? Math.sqrt(Math.max(0, t / 0.16)) * 0.78 : 0.78 + 0.08 * t + 0.22 * Math.max(0, t - 0.8) / 0.2);
    if (v > -0.5) return d < 1.2 ? B.GILDED_BRICK : -1;
    if (d > wall + 0.3 || (d < wall - 1.1 && t > 0.14)) return -1;
    const band = Math.abs(t - 0.3) < 0.6 / h || Math.abs(t - 0.72) < 0.6 / h || t > 1 - 1.2 / h;
    return band ? B.GILDED_BRICK : hash3(Math.round(u), Math.round(v), Math.round(w), 3) < 0.07 ? B.MOSS_BRICK : B.BLACKSTONE;
  });
}

/** Skull whose jaw rests at y, looking along `yaw` (0 = +z). `s` is about half its width. */
export function skull(b: Brush, x: number, y: number, z: number, yaw: number, s: number, o: { glow?: number; lean?: number; bone?: Paint; open?: boolean } = {}) {
  const bone = o.bone ?? boneWorn, gape = o.open ? 0.45 : 0.12;
  b.oriented([x, y, z], { yaw, lean: o.lean }, [-s * 1.05, 0, -s * 1.5, s * 1.05, s * 2.35, s * 1.45], (u, v, w) => {
    const a = Math.abs(u) / s, c = v / s, d = w / s;
    const cranium = (a / 1) ** 2 + ((c - 1.45) / 0.86) ** 2 + ((d + 0.3) / 1.12) ** 2;
    const face = a < 0.74 - Math.max(0, 0.9 - c) * 0.25 && c > 0.5 + gape && c < 1.5 && d > -0.2 && d < 1.0 - Math.abs(c - 0.95) * 0.12;
    const jaw = c < 0.42 && a < 0.66 && d > -0.35 && d < 0.95 && (a > 0.4 || d > 0.62);
    const hinge = c < 1.1 && a > 0.5 && a < 0.72 && d > -0.4 && d < -0.05;
    if (cranium > 1 && !face && !jaw && !hinge) return -1;
    const eye = ((a - 0.4) / 0.26) ** 2 + ((c - 1.24) / 0.27) ** 2;
    if (eye < 1 && d > 0.25) return d < 0.46 && o.glow ? o.glow : B.AIR;
    if (a < 0.13 && c > 0.78 && c < 1.06 && d > 0.55) return B.AIR;
    // Gaps between teeth.
    if (d > 0.62 && ((c > 0.5 + gape && c < 0.68 + gape) || (c > 0.26 && c < 0.42)) && Math.round(Math.abs(u)) % 2 === 1) return B.AIR;
    if (cranium < 0.5 && !face && d < 0.2) return B.AIR;
    return typeof bone === 'number' ? bone : bone(Math.round(x + u), Math.round(y + v), Math.round(z + w));
  });
}

/** Spine with ribs that arch down into the ground. `dir` is the direction of the head. */
export function ribcage(b: Brush, x: number, y: number, z: number, dir: number, o: { ribs: number; gap: number; width: number; height: number; thick: number; broken?: number; bone?: Paint }) {
  const c = Math.cos(dir), s = Math.sin(dir), bone = o.bone ?? boneWorn, n = o.ribs, len = (n - 1) * o.gap;
  const at = (along: number, side: number, up: number): Vec => [x + c * along - s * side, y + up, z + s * along + c * side];
  if (!b.near(x, z, len / 2 + o.width + 14)) return;
  for (let i = 0; i < n; i++) {
    const along = i * o.gap - len / 2, k = 1 - ((i - (n - 1) * 0.55) / n) ** 2 * 1.5, w = o.width * k, h = o.height * k;
    for (const side of [-1, 1]) {
      const cut = hash3(i, side, Math.round(x), 3) < (o.broken ?? 0.2) ? 3 : 6, points: Vec[] = [];
      for (let j = 0; j <= cut; j++) { const a = (j / 6) * Math.PI * 0.98, out = Math.sin(a * 0.83) * w * 1.06; points.push(at(along - j * 0.5, side * out, h * (0.5 + 0.5 * Math.cos(a)) - (j === 6 ? 2 : 0))); }
      b.curve(points, o.thick, o.thick * 0.55, bone);
    }
    b.ellipsoid(...at(along, 0, h), o.thick * 1.5, o.thick * 1.4, o.thick * 1.5, bone);
    b.tube(at(along, 0, h), at(along - 0.6, 0, h + o.thick * 2.4), o.thick * 0.6, 0.45, bone);
    if (i) { const p = i - 1, kp = 1 - ((p - (n - 1) * 0.55) / n) ** 2 * 1.5; b.tube(at(p * o.gap - len / 2, 0, o.height * kp), at(along, 0, h), o.thick * 0.9, o.thick * 0.9, bone); }
  }
}

/** Huge hand reaching out of the ground. `dir` is where the palm faces; `curl` 0..1 closes the fingers. */
export function hand(b: Brush, x: number, y: number, z: number, dir: number, s: number, curl: number, paint: Paint, nail: number = B.BONE) {
  const fx = Math.cos(dir), fz = Math.sin(dir), rx = -fz, rz = fx;
  const at = (r: number, u: number, f: number): Vec => [x + (rx * r + fx * f) * s, y + u * s, z + (rz * r + fz * f) * s];
  if (!b.near(x, z, s * 1.7)) return;
  b.tube(at(0, -0.4, -0.12), at(0, 0.62, 0), 0.24 * s, 0.27 * s, paint);
  for (const r of [-0.24, -0.08, 0.08, 0.24]) b.tube(at(r * 0.8, 0.6, 0), at(r * 1.25, 1.12, -0.02), 0.17 * s, 0.13 * s, paint);
  const finger = (len: number, base: Vec, spread: number) => {
    let p = base, up = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const l = len * [0.44, 0.33, 0.27][i], q: Vec = [p[0] + (rx * spread + fx * Math.cos(up)) * l * s, p[1] + Math.sin(up) * l * s, p[2] + (rz * spread + fz * Math.cos(up)) * l * s];
      b.tube(p, q, (0.105 - i * 0.018) * s, (0.09 - i * 0.02) * s, i === 2 ? (px, py, pz) => (hash3(px, py, pz) < 0.35 ? nail : typeof paint === 'number' ? paint : paint(px, py, pz)) : paint);
      p = q; up -= curl * (0.6 + i * 0.3); spread *= 0.8;
    }
  };
  finger(0.62, at(-0.3, 1.12, 0), -0.16); finger(0.76, at(-0.1, 1.17, 0), -0.05); finger(0.7, at(0.1, 1.15, 0), 0.06); finger(0.52, at(0.29, 1.06, 0), 0.18);
  const t0 = at(0.26, 0.68, 0.05), t1 = at(0.58, 0.95, 0.18 + curl * 0.1), t2 = at(0.66, 1.22, 0.3 + curl * 0.25);
  b.tube(t0, t1, 0.13 * s, 0.1 * s, paint); b.tube(t1, t2, 0.1 * s, 0.07 * s, paint);
}

/** Floating island: a torn-off piece of land that tapers to a point. Returns nothing; dress it by drawing above y. */
export function shard(b: Brush, x: number, y: number, z: number, r: number, top: Paint, rock: Paint) {
  b.polar(x, z, r + 1, (px, pz, d) => {
    const n = hash3(px >> 1, 4, pz >> 1), edge = r * (0.82 + 0.2 * Math.sin(Math.atan2(pz - z, px - x) * 3 + x));
    if (d > edge) return;
    const depth = Math.round((1 - (d / edge) ** 1.4) * r * 1.5 + n * r * 0.35);
    b.fill(px, y - depth, pz, px, y - 1, pz, rock);
    b.fill(px, y, pz, px, y, pz, top);
  });
}

/** Natural bridge of rock between two feet. */
export function arch(b: Brush, x: number, y: number, z: number, dir: number, span: number, height: number, thick: number, paint: Paint) {
  const c = Math.cos(dir), s = Math.sin(dir), points: Vec[] = [];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI, out = -Math.cos(a) * span * 0.5; points.push([x + c * out, y - 5 + Math.sin(a) * (height + 5), z + s * out + Math.sin(a * 2) * 2]); }
  for (let i = 0; i < 10; i++) { const k = (j: number) => thick * (0.75 + 0.7 * Math.abs(Math.cos((j / 10) * Math.PI))); b.tube(points[i], points[i + 1], k(i), k(i + 1), paint); }
}

/** Ground clear of plants and leaves up to `h` blocks above y, in a circle. */
export function clearAbove(b: Brush, x: number, y: number, z: number, r: number, h: number) {
  b.polar(x, z, r, (px, pz) => b.fill(px, y, pz, px, clamp(y + h, 0, 127), pz, B.AIR));
}
