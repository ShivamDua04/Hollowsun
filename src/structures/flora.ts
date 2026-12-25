import * as B from '../blocks';
import { hash3 } from '../noise';
import type { WorldGen } from '../worldgen';
import type { Brush, Vec } from './brush';
import { BONES, CH, CRIMSON, CS, MEADOW, ORCHARD, SCAR, SCORCH, SEA, STORM, TUNDRA, WASTE } from './grid';
import { rngAt } from './layout';

/** One candidate per cell keeps trees apart and independent of chunk borders. */
const CELL = 9, REACH = 11;
type R = () => number;

/** Chance per cell, by kind. */
const FLORA: Partial<Record<number, [grow: (b: Brush, x: number, y: number, z: number, r: R) => void, chance: number][]>> = {
  [MEADOW]: [[deadTree, 0.05], [inkPine, 0.07], [greatMaple, 0.03], [boulder, 0.03]],
  [CRIMSON]: [[greatMaple, 0.4], [youngMaple, 0.26], [boulder, 0.04]],
  [ORCHARD]: [[blossom, 0.36], [boulder, 0.02]],
  [BONES]: [[boneThorn, 0.05], [deadTree, 0.015]],
  [TUNDRA]: [[iceSpire, 0.1], [inkPine, 0.07]],
  [STORM]: [[inkPine, 0.13], [stormCluster, 0.05], [boulder, 0.03]],
  [SCORCH]: [[obsidianFang, 0.1], [deadTree, 0.09]],
  [WASTE]: [[voidFang, 0.1], [deadTree, 0.03]],
  [SCAR]: [[bloodThorn, 0.045], [obsidianFang, 0.04]],
};

export function plantFlora(b: Brush, gen: WorldGen) {
  for (let gz = Math.floor((b.oz - REACH) / CELL); gz <= Math.floor((b.oz + CS + REACH) / CELL); gz++) {
    for (let gx = Math.floor((b.ox - REACH) / CELL); gx <= Math.floor((b.ox + CS + REACH) / CELL); gx++) {
      const x = gx * CELL + Math.floor(hash3(gx, 3, gz, gen.seed) * (CELL - 1)), z = gz * CELL + Math.floor(hash3(gx, 4, gz, gen.seed) * (CELL - 1));
      if (!b.near(x, z, REACH)) continue;
      const roll = hash3(gx, 5, gz, gen.seed);
      if (roll > 0.72) continue;
      const c = gen.column(x, z), list = FLORA[c.biome];
      if (!list || c.h <= SEA || c.pad > 0.12 || c.road < 6 || c.h > 104) continue;
      let sum = 0;
      for (const [grow, chance] of list) {
        sum += chance;
        if (roll >= sum) continue;
        grow(b, x, c.h + 1, z, rngAt(gen.seed, x, z, 6));
        break;
      }
    }
  }
}

/** Flat cloud of leaves, like a pruned pine: wide middle, smaller cap, ragged rim. */
function cloud(b: Brush, x: number, y: number, z: number, radius: number, leaf: number, layers = 3) {
  if (!b.near(x, z, radius + 1)) return;
  for (let j = 0; j < layers; j++) {
    const r = radius * (j === 0 ? 0.86 : j === layers - 1 ? 0.62 : 1), y1 = y + j;
    if (y1 >= CH) return;
    b.polar(x, z, r + 0.7, (px, pz, d) => { if (d < r - 0.6 + hash3(px, y1, pz) * 1.3) b.soft(px, y1, pz, leaf); });
  }
}

/** Crimson maple with broad stacked canopies on leaning limbs. */
export function greatMaple(b: Brush, x: number, y: number, z: number, r: R) {
  const tall = 8 + Math.floor(r() * 6), lean = r() * 6.28, lx = Math.cos(lean) * 2.4, lz = Math.sin(lean) * 2.4;
  const fork: Vec = [x + lx * 0.5, y + tall * 0.55, z + lz * 0.5], top: Vec = [x + lx, y + tall, z + lz];
  const pads: [number, number, number, number][] = [[top[0], top[1], top[2], 4.6 + r() * 1.4]];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = lean + ((i + 0.3 + r() * 0.5) / n) * 6.28, out = 4 + r() * 2.2, up = tall * (0.5 + (i % 3) * 0.16 + r() * 0.08);
    pads.push([fork[0] + Math.cos(a) * out, y + up, fork[2] + Math.sin(a) * out, 3 + r() * 1.3]);
  }
  for (const [px, py, pz, pr] of pads) cloud(b, Math.round(px), Math.round(py), Math.round(pz), pr, B.CRIMSON_LEAVES);
  for (const [px, py, pz] of pads) b.tube(fork, [px, py, pz], 0.8, 0.45, B.CRIMSON_LOG);
  b.tube([x, y - 2, z], fork, 1.35, 0.95, B.CRIMSON_LOG);
  for (let i = 0; i < 4; i++) { const a = lean + i * 1.57 + 0.6; b.tube([x, y + 1, z], [x + Math.cos(a) * 2.6, y - 1, z + Math.sin(a) * 2.6], 0.7, 0.5, B.CRIMSON_LOG); }
}

function youngMaple(b: Brush, x: number, y: number, z: number, r: R) {
  const tall = 5 + Math.floor(r() * 3), a = r() * 6.28, tx = x + Math.round(Math.cos(a)), tz = z + Math.round(Math.sin(a));
  cloud(b, tx, y + tall, tz, 2.6 + r(), B.CRIMSON_LEAVES);
  cloud(b, x - Math.round(Math.cos(a) * 1.6), y + tall - 3, z - Math.round(Math.sin(a) * 1.6), 2 + r() * 0.6, B.CRIMSON_LEAVES, 2);
  b.tube([x, y - 1, z], [tx, y + tall, tz], 0.55, 0.5, B.CRIMSON_LOG);
}

/** White blossom tree: forked trunk, umbrella crown, hanging strands. */
export function blossom(b: Brush, x: number, y: number, z: number, r: R) {
  const tall = 7 + Math.floor(r() * 4), a = r() * 6.28, forks = 2 + Math.floor(r() * 2);
  const crotch: Vec = [x, y + tall * 0.4, z];
  for (let i = 0; i < forks; i++) {
    const q = a + (i / forks) * 6.28, out = 2.6 + r() * 1.8, px = Math.round(x + Math.cos(q) * out), pz = Math.round(z + Math.sin(q) * out), py = y + tall - Math.floor(r() * 3), pr = 3.4 + r() * 1.3;
    cloud(b, px, py, pz, pr, B.PALE_LEAVES);
    b.polar(px, pz, pr, (wx, wz, d) => {
      const h = hash3(wx, 9, wz);
      if (d > pr - 1.5 && h < 0.4) for (let k = 1; k <= 1 + h * 9; k++) b.soft(wx, py - k, wz, B.PALE_LEAVES);
    });
    b.tube(crotch, [px, py, pz], 0.75, 0.5, B.PALE_LOG);
  }
  b.tube([x, y - 2, z], crotch, 1.1, 0.8, B.PALE_LOG);
}

/** Dark pine with a crooked trunk and flat shelves, as in an ink painting. */
function inkPine(b: Brush, x: number, y: number, z: number, r: R) {
  const tall = 8 + Math.floor(r() * 6), a = r() * 6.28, points: Vec[] = [];
  for (let i = 0; i <= 4; i++) { const t = i / 4, s = Math.sin(t * 3.6) * 2.2; points.push([x + Math.cos(a) * s, y - 1 + tall * t, z + Math.sin(a) * s]); }
  for (let i = 1; i <= 4; i++) {
    const p = points[i], side = a + (i % 2 ? 1.3 : -1.7), out = i === 4 ? 0 : 2.6 - i * 0.3;
    const q: Vec = [p[0] + Math.cos(side) * out, p[1] + 0.6, p[2] + Math.sin(side) * out];
    cloud(b, Math.round(q[0]), Math.round(q[1]), Math.round(q[2]), 3.4 - i * 0.45 + r() * 0.5, B.SPRUCE_LEAVES, 2);
    if (out) b.tube(p, q, 0.5, 0.5, B.SPRUCE_LOG);
  }
  b.curve(points, 0.85, 0.5, B.SPRUCE_LOG);
}

export function deadTree(b: Brush, x: number, y: number, z: number, r: R) {
  const tall = 6 + Math.floor(r() * 6), a = r() * 6.28, mid: Vec = [x + Math.cos(a), y + tall * 0.6, z + Math.sin(a)];
  b.tube([x, y - 2, z], mid, 1, 0.7, B.SPRUCE_LOG);
  for (let i = 0; i < 4; i++) {
    const q = a + i * 1.7 + r(), out = 2 + r() * 2.4, up = tall * (0.7 + r() * 0.4);
    const elbow: Vec = [mid[0] + Math.cos(q) * out * 0.7, y + up * 0.85, mid[2] + Math.sin(q) * out * 0.7];
    b.tube(mid, elbow, 0.6, 0.5, B.SPRUCE_LOG);
    b.tube(elbow, [elbow[0] + Math.cos(q + 0.5) * out * 0.5, y + up + 2, elbow[2] + Math.sin(q + 0.5) * out * 0.5], 0.5, 0.45, B.SPRUCE_LOG);
  }
}

/** Leaning spike with a jagged surface. */
export function fang(b: Brush, x: number, y: number, z: number, height: number, thick: number, lean: number, dir: number, paint: (x: number, y: number, z: number) => number) {
  b.tube([x, y - 3, z], [x + Math.cos(dir) * lean, y + height, z + Math.sin(dir) * lean], thick, 0.45, paint);
}
/** Several fangs bursting from one point. */
function burst(b: Brush, x: number, y: number, z: number, r: R, n: number, height: number, thick: number, paint: (x: number, y: number, z: number) => number) {
  const a = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const main = i === 0, h = height * (main ? 1 : 0.35 + r() * 0.35), dir = a + i * 2.1;
    fang(b, x + (main ? 0 : Math.cos(dir) * thick * 1.1), y, z + (main ? 0 : Math.sin(dir) * thick * 1.1), h, main ? thick : thick * 0.7, h * (main ? 0.18 : 0.5), dir, paint);
  }
}
function iceSpire(b: Brush, x: number, y: number, z: number, r: R) { burst(b, x, y, z, r, 3, 7 + r() * 12, 1.4 + r(), () => B.ICE); }
function boneThorn(b: Brush, x: number, y: number, z: number, r: R) {
  const a = r() * 6.28, h = 5 + r() * 8;
  b.curve([[x, y - 2, z], [x + Math.cos(a) * h * 0.15, y + h * 0.6, z + Math.sin(a) * h * 0.15], [x + Math.cos(a) * h * 0.6, y + h, z + Math.sin(a) * h * 0.6]], 1.2, 0.5, B.BONE);
}
function stormCluster(b: Brush, x: number, y: number, z: number, r: R) { burst(b, x, y, z, r, 4, 4 + r() * 4, 1.1, (px, py, pz) => (hash3(px, py, pz) < 0.75 ? B.STORM_CRYSTAL : B.STORM_SLATE)); }
function obsidianFang(b: Brush, x: number, y: number, z: number, r: R) { burst(b, x, y, z, r, 3, 6 + r() * 11, 1.5 + r(), (_x, py) => (py < y + 1 ? B.EMBER_ROCK : B.OBSIDIAN)); }
function voidFang(b: Brush, x: number, y: number, z: number, r: R) { const glow = y + 6 + r() * 5; burst(b, x, y, z, r, 3, 8 + r() * 12, 1.5 + r(), (_x, py) => (py > glow ? B.VOID_GLASS : B.VOID_STONE)); }
function bloodThorn(b: Brush, x: number, y: number, z: number, r: R) { burst(b, x, y, z, r, 4, 4 + r() * 7, 1.1, (px, py, pz) => (hash3(px, py, pz) < 0.6 ? B.BLOOD_CRYSTAL : B.OBSIDIAN)); }
function boulder(b: Brush, x: number, y: number, z: number, r: R) {
  const s = 1.4 + r() * 1.8;
  b.ellipsoid(x, y, z, s * 1.2, s, s, (px, py, pz) => (hash3(px, py, pz) < 0.25 ? B.STONE : B.BLACKSTONE));
}
