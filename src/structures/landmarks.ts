import * as B from '../blocks';
import { hash3 } from '../noise';
import type { Brush } from './brush';
import { type Feature, MarkerList, type Pad, hauntOf, lookYaw } from './feature';
import { deadTree } from './flora';
import { BONES, CH, CRIMSON, MEADOW, ORCHARD, SCAR, SCORCH, STORM, TUNDRA, WASTE } from './grid';
import { rngAt } from './layout';
import { type Texture, arch, bell, clearAbove, gravestone, hand, lanternPost, ribcage, rubble, shard, skull, smallSword, stoneLantern, sword, torii, worn } from './parts';

export type LandmarkKind = 'sword' | 'gate' | 'tower' | 'skeleton' | 'bell' | 'camp' | 'cache' | 'outcrop' | 'arch' | 'hand' | 'graves' | 'shards' | 'blades' | 'shrine';

/** What stands in each biome, by relative weight. */
const WEIGHTS: Record<number, Partial<Record<LandmarkKind, number>>> = {
  [MEADOW]: { sword: 3, gate: 2, tower: 2, skeleton: 1, bell: 2, camp: 3, cache: 2, outcrop: 2, hand: 1.5, graves: 3, shrine: 2 },
  [CRIMSON]: { sword: 2, gate: 4, tower: 1.5, bell: 2, camp: 3, cache: 2, outcrop: 2, graves: 2, blades: 2, shrine: 2 },
  [ORCHARD]: { sword: 1, gate: 4, tower: 1.5, bell: 3, camp: 2, cache: 2, outcrop: 2, hand: 1.5, graves: 2, shrine: 2 },
  [BONES]: { sword: 1, skeleton: 7, arch: 3, camp: 3, cache: 2, outcrop: 2, hand: 1, shrine: 2 },
  [TUNDRA]: { sword: 2, tower: 3, skeleton: 2, bell: 2, camp: 2, cache: 2, outcrop: 2, hand: 2, arch: 2, shrine: 2 },
  [STORM]: { sword: 2, gate: 2, tower: 2, camp: 3, cache: 2, outcrop: 2, arch: 3, shards: 4, shrine: 2 },
  [SCORCH]: { sword: 3, tower: 3, skeleton: 2, camp: 3, cache: 2, outcrop: 3, arch: 3, hand: 2, shrine: 2 },
  [WASTE]: { hand: 4, gate: 2, shards: 7, camp: 3, cache: 2, outcrop: 2, sword: 1, shrine: 2 },
  [SCAR]: { sword: 4, shards: 5, hand: 2, camp: 3, blades: 3, shrine: 2 },
};
const NAMES: Partial<Record<LandmarkKind, string[]>> = {
  sword: ['The Unclaimed Blade', 'A Giant’s Last Word', 'Oathbreaker’s Mark', 'The Sword Nobody Lifted'],
  gate: ['The Gate to Nowhere', 'The Leaning Gate', 'The Door Without a House', 'Pilgrim’s Mistake'],
  tower: ['Watchtower of No One', 'The Hollow Stair', 'The Lamplighter’s Tower'],
  skeleton: ['The One That Fell First', 'Cradle of Ribs', 'What the Desert Kept'],
  bell: ['The Bell That Would Not Ring', 'Ninety-Nine Tolls', 'The Drowned Bell'],
  arch: ['The Broken Horizon', 'The Needle’s Eye'], hand: ['The Hand That Asked', 'Beggar of the Sky'],
  graves: ['The Quiet Rows', 'Unvisited Graves'], shards: ['The Torn Land', 'Where the Ground Gave Up'], blades: ['A Smaller War'],
  shrine: ['Wayside Shrine', 'Shrine of the Last Ember', 'Traveller’s Rest', 'Shrine of the Unnamed', 'Shrine of Quiet Feet'],
};
/** Lore markers in the wild are typed `echo-1` to `echo-<LORE>`. */
export const LORE = 24;

export function chooseKind(biome: number, roll: number): LandmarkKind | null {
  const list = Object.entries(WEIGHTS[biome] ?? {}) as [LandmarkKind, number][];
  let left = roll * list.reduce((a, [, v]) => a + v, 0);
  for (const [k, v] of list) if ((left -= v) < 0) return k;
  return null;
}
/** Space each kind needs around it, for keeping off roads and other places. */
export const FOOTPRINT: Record<LandmarkKind, number> = { sword: 6, gate: 14, tower: 12, skeleton: 22, bell: 11, camp: 14, cache: 9, outcrop: 6, arch: 14, hand: 7, graves: 12, shards: 6, blades: 12, shrine: 8 };

const STEELS: [steel: number, edge: number, wrap: number][] = [[B.STORM_SLATE, B.MARBLE, B.CURSED_CLOTH], [B.BLACKSTONE, B.STONE, B.CURSED_CLOTH], [B.STONE, B.BONE, B.DARK_PLANKS]];
function stoneOf(biome: number): Texture {
  switch (biome) {
    case BONES: return (x, y, z) => (hash3(x, y >> 2, z) < 0.2 ? B.BONE : B.SANDSTONE);
    case TUNDRA: return (x, y, z) => (hash3(x, y, z) < 0.3 ? B.ICE : B.STONE);
    case STORM: return (x, y, z) => (hash3(x, y >> 1, z) < 0.25 ? B.BLACKSTONE : B.STORM_SLATE);
    case WASTE: case SCAR: return (x, y, z) => (hash3(x, y, z) < 0.12 ? B.OBSIDIAN : B.VOID_STONE);
    default: return rubble;
  }
}

/** Builds the description of one landmark. `ground` is the height of the terrain at its centre. */
export function makeLandmark(kind: LandmarkKind, seed: number, x: number, z: number, biome: number, tier: number, ground: number): Feature {
  const r = rngAt(seed, x, z, 40), h = Math.floor(ground), y = h + 1, dir = r() * Math.PI * 2, haunt = hauntOf(biome), id = `${kind}-${x}_${z}`;
  const m = new MarkerList(id, tier), names = NAMES[kind], name = names ? names[Math.floor(r() * names.length)] : null;
  const pad = (flat: number, end: number): Pad => ({ x, z, y: h, flat, end });
  const make: Make = (reach, radius, p, draw) => ({ site: name ? { id, kind: 'landmark', name, x, y, z, radius, tier } : null, x, z, reach, pad: p, markers: m.items, draw });
  const lore = (lx: number, lz: number, chance = 0.4) => { if (r() < chance) m.add('lore', `echo-${1 + Math.floor(r() * LORE)}`, lx, y, lz, lookYaw(lx, lz, x, z)); };
  /** Enemies in a loose ring, facing outwards. */
  const pack = (n: number, dist: number, elite: number) => {
    for (let i = 0; i < n; i++) { const a = dir + ((i + r() * 0.5) / n) * 6.28, px = x + Math.round(Math.cos(a) * dist), pz = z + Math.round(Math.sin(a) * dist); m.add('enemy', haunt.pack[Math.floor(r() * haunt.pack.length)], px, y, pz, lookYaw(x, z, px, pz)); }
    if (r() < elite) m.add('elite', haunt.elite, x + Math.round(Math.cos(dir) * 4), y, z + Math.round(Math.sin(dir) * 4), lookYaw(0, 0, Math.cos(dir), Math.sin(dir)));
  };

  switch (kind) {
    case 'sword': {
      const length = Math.min(30 + r() * 16, CH - y - 3), [steel, edge, wrap] = STEELS[Math.floor(r() * STEELS.length)], style = (['katana', 'greatsword', 'cleaver'] as const)[Math.floor(r() * 3)];
      const lean = 0.12 + r() * 0.3, rune = r() < 0.4 ? B.RUNE_STONE : undefined, roll = (r() - 0.5) * 0.2, fx = x + Math.round(Math.sin(dir + 1.57) * 7), fz = z + Math.round(Math.cos(dir + 1.57) * 7);
      if (r() < 0.45) m.add('chest', r() < 0.3 ? 'rare' : 'common', fx, y, fz, lookYaw(fx, fz, x, z)); else lore(fx, fz, 0.5);
      return make(length * 0.7 + 4, 9, pad(8, 15), (b) => {
        // The impact threw up a lip of broken rock.
        b.polar(x, z, 5, (px, pz, d) => { const v = hash3(px, 8, pz); if (d > 1.5 && v < 0.5) b.fill(px, h, pz, px, h + (v < 0.14 ? 1 : 0), pz, rubble); });
        sword(b, x, y, z, { kind: style, length, yaw: dir, lean, roll, steel, edge, wrap, rune });
      });
    }
    case 'gate': {
      const half = 7 + Math.floor(r() * 4), tall = half * 2 + 2, rot = Math.floor(r() * 4), broken = r() < 0.65;
      lore(x + 2, z + 2, 0.5);
      return make(half + 9, half + 3, pad(half + 3, half + 10), (b) => {
        clearAbove(b, x, y, z, half + 5, tall + 8);
        const T = b.turned(x, y, z, rot);
        torii(T, half, tall, half > 8 ? 2 : 1, { broken, rope: !broken });
        for (const s of [-1, 1]) for (const d of [5, 10]) { const [lx, , lz] = T.at(s * (half - 2), 0, d); stoneLantern(b, lx, y, lz, hash3(lx, 0, lz) < 0.5 ? B.SOUL_LANTERN : B.STONE); }
      });
    }
    case 'tower': return tower(x, y, z, r, dir, tier, haunt.elite, m, make, pad(9, 17));
    case 'skeleton': {
      const n = 6 + Math.floor(r() * 3), gap = 4.2, width = 8 + r() * 3, height = 12 + r() * 6, half = (n * gap) / 2, c = Math.cos(dir), s = Math.sin(dir);
      const hx = x + c * (half + 6), hz = z + s * (half + 6), glow = r() < 0.4 ? B.BLOOD_CRYSTAL : 0;
      m.add('chest', r() < 0.35 ? 'rare' : 'common', x, y, z, Math.atan2(-c, -s));
      if (r() < 0.6) pack(3, 5, 0.3);
      return make(half + 24, half + 4, pad(half + 4, half + 16), (b) => {
        ribcage(b, x, y, z, dir, { ribs: n, gap, width, height, thick: 1.15, broken: 0.25 });
        skull(b, Math.round(hx), y - 1, Math.round(hz), Math.PI / 2 - dir, 5.2, { glow, open: true });
        b.tube([x + c * half, y + height * 0.72, z + s * half], [hx - c * 4, y + 7, hz - s * 4], 1.6, 1.5, B.BONE);
        for (let i = 1; i < 7; i++) b.ellipsoid(x - c * (half + i * 2.6), y + Math.max(0, height * 0.5 - i * 1.9), z - s * (half + i * 2.6), 1.5 - i * 0.12, 1.4 - i * 0.12, 1.5 - i * 0.12, B.BONE);
      });
    }
    case 'bell': {
      const rot = Math.floor(r() * 4), fallen = r() < 0.4, size = 4 + Math.floor(r() * 2);
      lore(x + 5, z + 6, 0.5);
      return make(16, 9, pad(9, 17), (b) => {
        clearAbove(b, x, y, z, 8, 20);
        const T = b.turned(x, y, z, rot);
        for (const s of [-1, 1]) { T.tube([s * 8, -2, 0], [s * 7, 14, 0], 1, 0.8, B.DARK_PLANKS); T.tube([s * 9, -2, 3 * s], [s * 7, 9, 0], 0.6, 0.6, B.DARK_PLANKS); }
        T.fill(-10, 14, 0, 10, 15, 0, B.CRIMSON_LOG); T.fill(-11, 16, -1, 11, 16, 1, B.ROOF_TILE);
        if (fallen) bell(b, x + 1, y + size + 1, z, size, size + 4, { roll: 0.7, yaw: dir });
        else { T.fill(0, 11, 0, 0, 13, 0, B.CHAIN); bell(b, x, y + 11, z, size, 8); }
        for (const s of [-1, 1]) { const [lx, , lz] = T.at(s * 5, 0, 6); stoneLantern(b, lx, y, lz); }
      });
    }
    case 'camp': {
      pack(3 + Math.floor(r() * 3), 6, tier > 1 ? 0.55 : 0.25);
      const cx = x + Math.round(Math.cos(dir + 1.05) * 8), cz = z + Math.round(Math.sin(dir + 1.05) * 8);
      m.add('chest', r() < 0.2 ? 'rare' : 'common', cx, y, cz, lookYaw(cx, cz, x, z));
      return make(16, 13, pad(13, 21), (b) => {
        clearAbove(b, x, y, z, 13, 14);
        b.polar(x, z, 3, (px, pz, d) => b.set(px, h, pz, d < 1.2 ? B.EMBER_ROCK : d < 2.4 ? B.ASH : B.BLACKSTONE));
        b.set(x, y, z, B.EMBER_ROCK);
        for (let i = 0; i < 3; i++) tent(b, x + Math.round(Math.cos(dir + i * 2.1) * 9), y, z + Math.round(Math.sin(dir + i * 2.1) * 9), i & 1);
        // Trophies on stakes around the edge.
        for (let i = 0; i < 9; i++) {
          const a = dir + 0.5 + i * 0.7, px = x + Math.round(Math.cos(a) * 12), pz = z + Math.round(Math.sin(a) * 12);
          if (i % 3 === 0) { b.fill(px, y, pz, px, y + 2, pz, B.DARK_PLANKS); b.set(px, y + 3, pz, B.BONE); b.set(px, y + 4, pz, B.CANDLES); } else b.tube([px, y - 1, pz], [px + Math.cos(a) * 2, y + 3, pz + Math.sin(a) * 2], 0.55, 0.45, B.DARK_PLANKS);
        }
      });
    }
    case 'cache': {
      const rot = Math.floor(r() * 4);
      m.add('chest', r() < 0.3 ? 'rare' : r() < 0.3 ? 'cursed' : 'common', x, y, z, [Math.PI, Math.PI / 2, 0, -Math.PI / 2][rot]);
      if (r() < 0.6) pack(2, 3, 0);
      return make(9, 6, pad(6, 12), (b) => {
        const T = b.turned(x, y, z, rot);
        T.fill(-5, -1, -5, 5, -1, 5, (px, py, pz) => (hash3(px, py, pz, 4) < 0.7 ? worn(px, py, pz) : -1));
        T.fill(-5, 0, -5, 5, 7, 5, (px, py, pz) => {
          const wall = Math.abs(px) === 5 || pz === -5, tall = 7 - (pz + 5) * 0.5 - hash3(px, 1, pz, x) * 3.4;
          const window = Math.abs(px) === 5 && Math.abs(pz) < 2 && py > 1 && py < 4;
          return !wall || py > tall || window ? B.AIR : worn(px, py, pz);
        });
        for (const s of [-3, 3]) T.set(s, 0, -4, B.CANDLES);
        T.set(0, 0, -4, B.BLACKSTONE_BRICKS); T.set(0, 1, -4, B.CANDLES);
      });
    }
    case 'outcrop': {
      const s = 3 + r() * 2.5, ore = r() < 0.75 ? B.HOLLOW_ORE : B.BLOOD_CRYSTAL, rock = stoneOf(biome);
      return make(s * 2 + 2, 0, null, (b) => {
        for (let i = 0; i < 4; i++) {
          const a = dir + i * 1.7, t = s * (i ? 0.45 : 0.8), px = x + (i ? Math.cos(a) * s * 0.7 : 0), pz = z + (i ? Math.sin(a) * s * 0.7 : 0);
          b.tube([px, y - 4, pz], [px + Math.cos(a) * s * 0.7, y + s * (i ? 0.8 : 1.9), pz + Math.sin(a) * s * 0.7], t, 0.6, (qx, qy, qz) => (hash3(qx, qy, qz, 7) < 0.2 ? ore : rock(qx, qy, qz)));
        }
      });
    }
    case 'arch': {
      const span = 26 + r() * 16, tall = Math.min(17 + r() * 13, 120 - y), thick = 2.6 + r() * 1.6, rock = stoneOf(biome);
      return make(span / 2 + 8, 12, null, (b) => arch(b, x, y, z, dir, span, tall, thick, rock));
    }
    case 'hand': {
      const s = Math.min(12 + r() * 9, (124 - y) / 1.95), curl = 0.25 + r() * 0.75, rock = stoneOf(biome);
      lore(x + Math.round(Math.cos(dir) * 7), z + Math.round(Math.sin(dir) * 7), 0.6);
      return make(s * 1.7, 9, pad(8, 15), (b) => hand(b, x, y - 1, z, dir, s, curl, rock));
    }
    case 'graves': {
      const rot = r() < 0.5;
      if (r() < 0.75) pack(3, 7, 0.2);
      lore(x + 1, z - 2, 0.6);
      return make(16, 11, pad(11, 19), (b) => {
        for (let i = -3; i <= 3; i++) for (let k = -2; k <= 2; k++) {
          const v = hash3(x + i, k, z), px = x + (rot ? k * 5 : i * 3), pz = z + (rot ? i * 3 : k * 5);
          if (v < 0.78 && (i || k)) gravestone(b, px, y, pz, v / 0.78); else if (v > 0.93) smallSword(b, px, y, pz, 4, v > 0.96);
        }
        deadTree(b, x, y, z, rngAt(seed, x, z, 41));
      });
    }
    case 'shards': {
      const n = 3 + Math.floor(r() * 4), rock = stoneOf(biome), top = biome === SCAR ? B.ASH : B.GRASS, gem = biome === STORM ? B.STORM_CRYSTAL : biome === SCAR ? B.BLOOD_CRYSTAL : B.VOID_GLASS;
      const list = Array.from({ length: n }, (_, i) => { const a = dir + i * 2.4, d = i ? 10 + r() * 16 : 0; return { x: x + Math.round(Math.cos(a) * d), z: z + Math.round(Math.sin(a) * d), y: Math.min(112, y + 14 + Math.floor(r() * 20)), r: i ? 3 + r() * 4 : 7 + r() * 4 }; });
      return make(40, 14, null, (b) => list.forEach((s, i) => {
        shard(b, s.x, s.y, s.z, s.r, top, rock);
        if (!b.near(s.x, s.z, 14)) return;
        if (i === 0) deadTree(b, s.x, s.y + 1, s.z, rngAt(seed, s.x, s.z, 42));
        for (let k = 0; k < 3; k++) {
          const px = s.x + Math.round((hash3(s.x, k, s.z) - 0.5) * s.r), pz = s.z + Math.round((hash3(s.x, k + 9, s.z) - 0.5) * s.r), l = 3 + Math.floor(hash3(px, 3, pz) * 9);
          for (let q = 0; q < l; q++) b.soft(px, s.y - Math.round(s.r * 1.1) - q, pz, B.CHAIN);
        }
        b.ellipsoid(s.x, s.y - s.r * 0.75, s.z, 1.3, 1.6, 1.3, gem);
      }));
    }
    case 'blades': {
      const n = 16 + Math.floor(r() * 14);
      if (r() < 0.6) pack(2, 6, 0.8);
      return make(18, 12, pad(13, 21), (b) => {
        for (let i = 0; i < n; i++) {
          const a = hash3(i, 1, x) * 6.28, d = 3 + Math.sqrt(hash3(i, 2, z)) * 11, px = x + Math.round(Math.cos(a) * d), pz = z + Math.round(Math.sin(a) * d);
          if (i < 5) sword(b, px, y, pz, { kind: i % 2 ? 'katana' : 'greatsword', length: 9 + hash3(i, 3, x) * 8, yaw: a * 3, lean: (hash3(i, 4, x) - 0.5) * 0.7, roll: (hash3(i, 5, x) - 0.5) * 0.5 });
          else smallSword(b, px, y, pz, 4 + (i & 1), (i & 2) === 0);
        }
      });
    }
    case 'shrine': return makeShrine(id, x, y, z, Math.floor(r() * 4), tier, name ?? 'Wayside Shrine');
  }
}

type Make = (reach: number, radius: number, pad: Pad | null, draw: (b: Brush) => void) => Feature;

/** Round tower with a stair around the inside and a bitten-off top. */
function tower(x: number, y: number, z: number, r: () => number, dir: number, tier: number, elite: string, m: MarkerList, make: Make, pad: Pad): Feature {
  const R = 7, tall = 20 + Math.floor(r() * 12), floorY = 13, door = Math.round(dir / (Math.PI / 2)) * (Math.PI / 2);
  m.add('chest', 'rare', x, y + floorY, z, dir);
  m.add(tier > 1 ? 'elite' : 'enemy', tier > 1 ? elite : 'husk', x, y, z, dir);
  return make(R + 9, R + 1, pad, (b) => {
    b.polar(x, z, R + 0.5, (px, pz, d, a) => {
      const bite = tall - 9 + 9 * Math.cos(a - dir) - hash3(px, 6, pz) * 3, off = Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) * d;
      b.fill(px, y - 4, pz, px, y - 1, pz, worn);
      if (d > R - 1) {
        b.fill(px, y, pz, px, y + bite, pz, (qx, qy, qz) => {
          const v = qy - y;
          if (off < 1.6 && v < 4) return B.AIR;
          if (v % 7 === 5 && Math.abs(Math.sin(a * 2 + v)) > 0.93) return B.IRON_GRATE;
          return v % 9 === 8 ? B.GILDED_BRICK : worn(qx, qy, qz);
        });
        return;
      }
      b.fill(px, y, pz, px, y + tall, pz, B.AIR);
      // One turn of stairs climbs to the upper floor.
      const t = (((a - door - 0.6) / 6.2832) % 1 + 1) % 1, step = Math.floor(t * 17);
      if (d > 3.2 && step < floorY) return b.fill(px, y + Math.max(0, step - 1), pz, px, y + step, pz, B.BLACKSTONE_BRICKS);
      b.set(px, y + floorY - 1, pz, B.DARK_PLANKS);
    });
    for (let i = 2; i < 5; i++) b.set(x, y + floorY - i, z, i < 4 ? B.CHAIN : B.SOUL_LANTERN);
    for (const s of [-1, 1]) b.set(x + s * 2, y + floorY, z, B.CANDLES);
  });
}

function tent(b: Brush, x: number, y: number, z: number, turn: number) {
  const T = b.turned(x, y, z, turn);
  for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) T.fill(s * (3 - i), i, -3, s * (3 - i), i, 3, (px, _y, pz) => (hash3(px, i, pz, x) < 0.12 ? -1 : B.CURSED_CLOTH));
  T.fill(0, 0, -3, 0, 4, -3, B.DARK_PLANKS);
}

/** Wayside shrine: a small gate, a stone house for a lamp, and a place to rest. */
export function makeShrine(id: string, x: number, y: number, z: number, rot: number, tier: number, name: string): Feature {
  const m = new MarkerList(id, tier), dx = [0, -1, 0, 1][rot], dz = [1, 0, -1, 0][rot];
  m.add('shrine', undefined, x + dx, y, z + dz, Math.atan2(-dx, -dz));
  return {
    site: { id, kind: 'shrine', name, x, y, z, radius: 7, tier }, x, z, reach: 11, pad: { x, z, y: y - 1, flat: 8, end: 15 }, markers: m.items,
    guards: (px, py, pz) => py >= y - 3 && py < y + 14 && (px - x) ** 2 + (pz - z) ** 2 <= 49,
    draw(b) {
      clearAbove(b, x, y, z, 7.5, 12);
      const T = b.turned(x, y, z, rot);
      b.polar(x, z, 5.5, (px, pz, d) => { if (d < 4.4 || hash3(px, 2, pz) < 0.5) b.fill(px, y - 2, pz, px, y - 1, pz, worn); });
      T.fill(-2, 0, -4, 2, 0, -1, B.BLACKSTONE_BRICKS); T.fill(-1, 1, -3, 1, 2, -2, B.DARK_PLANKS);
      T.set(0, 1, -2, B.RUNE_STONE); T.set(0, 2, -2, B.SOUL_LANTERN);
      T.fill(-3, 3, -5, 3, 3, 0, (px, _y, pz) => (Math.abs(px) === 3 && (pz === -5 || pz === 0) ? -1 : B.ROOF_TILE)); T.fill(-1, 4, -4, 1, 4, -1, B.ROOF_TILE); T.fill(0, 5, -4, 0, 5, -1, B.GILDED_BRICK);
      for (const s of [-3, 3]) for (const q of [-5, 0]) T.set(s, 4, q, B.ROOF_TILE);
      for (const s of [-2, 2]) { T.set(s, 1, -1, B.CANDLES); T.set(s, 2, 0, B.CHARM); }
      torii(b.turned(...T.at(0, 0, 4), rot), 3, 5, 0);
      for (const s of [-4, 4]) { const [lx, , lz] = T.at(s, 0, 1); stoneLantern(b, lx, y, lz); }
      lanternPost(b.turned(...T.at(5, 0, 4), rot), 5);
    },
  };
}
