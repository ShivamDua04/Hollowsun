import * as B from '../blocks';
import { hash3 } from '../noise';
import type { Brush, Turned, Vec } from './brush';
import { type Feature, MarkerList, lookYaw } from './feature';
import { type Anchor, GRAVE } from './layout';
import { chainLine, clearAbove, freeTorii, gravestone, hangLantern, lanternPost, roof, smallSword, stoneLantern, torii, worn } from './parts';

const WALL_IN = 33, WALL_OUT = 35;

/**
 * The Last Lantern: a walled shrine village around a tree hung with lamps, the only warm light
 * left in the world. Four gates, four homes, and one open grave outside.
 */
export function makeSanctuary(a: Anchor): Feature {
  const Y = a.y + 1, m = new MarkerList(a.id, 1);
  m.add('forge', undefined, -15, Y, 18, lookYaw(-15, 18, -19, 18));
  m.add('npc', 'maren', -13, Y, 15, lookYaw(-13, 15, -4, 8));
  m.add('altar', undefined, -17, Y + 2, -14, 0);
  m.add('npc', 'brother-ash', -12, Y, -12, lookYaw(-12, -12, -4, -6));
  m.add('shrine', undefined, 17, Y + 1, -15, 0);
  m.add('npc', 'iori', 12, Y, -10, lookYaw(12, -10, 0, 0));
  m.add('npc', 'tomo', 16, Y, 19, lookYaw(16, 19, 4, 12));
  m.add('lore', 'own-grave', GRAVE.x - 2, Y, GRAVE.z, Math.PI / 2);
  m.add('lore', 'lantern-tree', 0, Y, 9, 0);
  m.add('lore', 'the-ninety-nine', 9, Y, 54, Math.PI / 2);
  m.add('chest', 'common', -27, Y + 1, -9, Math.PI);
  return {
    site: { id: a.id, kind: 'sanctuary', name: a.name, x: a.x, y: Y, z: a.z, radius: a.radius, tier: 1 },
    x: a.x, z: a.z, reach: 66, pad: null, markers: m.items,
    guards: (x, y, z) => y >= Y - 8 && (x * x + z * z <= 41 * 41 || (x - GRAVE.x) ** 2 + (z - GRAVE.z) ** 2 <= 14 * 14),
    draw(b) {
      if (b.near(0, 0, 44)) {
        ground(b, Y); wall(b, Y); gates(b, Y);
        forge(b.turned(-18, Y, 18, 3)); altar(b.turned(-17, Y, -18, 0)); shrineHall(b.turned(17, Y, -18, 0)); stall(b.turned(19, Y, 19, 1));
        for (const [x, z, rot] of [[-26, -9, 0], [-26, 9, 2], [26, -7, 0], [26, 9, 2]]) house(b.turned(x, Y, z, rot));
        for (const [x, z] of [[-6, 14], [6, 14], [-6, -14], [6, -14], [-14, 5], [14, 5], [-14, -5], [14, -5], [-6, 26], [6, 26], [-5, -27], [5, -27]]) stoneLantern(b, x, Y, z);
        lanternTree(b, 0, Y, 0);
      }
      if (b.near(GRAVE.x, GRAVE.z, 20)) graveyard(b, Y);
    },
  };
}

function ground(b: Brush, Y: number) {
  clearAbove(b, 0, Y, 0, 37, 50);
  b.polar(0, 0, 36, (x, z, d) => {
    const r = hash3(x, 5, z), path = (Math.abs(x) <= 2 || Math.abs(z) <= 2) && d > 6;
    const court = d < 11 || path;
    b.set(x, Y - 1, z, court ? (d > 9.6 && d < 11 ? B.GILDED_BRICK : worn(x, Y, z)) : r < 0.08 ? B.MOSS_BRICK : r < 0.3 ? B.GRAVE_SOIL : B.GRASS);
    if (!court && r > 0.93) b.set(x, Y, z, r > 0.965 ? B.SPIDER_LILY : B.TALL_GRASS);
  });
}

/** Lacquered wall with a tiled cap, tall enough that nothing climbs it. */
function wall(b: Brush, Y: number) {
  b.polar(0, 0, WALL_OUT + 2, (x, z, d, a) => {
    if (d < WALL_IN - 1 || Math.min(Math.abs(x), Math.abs(z)) <= 4) return;
    const post = Math.abs(((a / (Math.PI / 20)) % 1 + 1) % 1 - 0.5) > 0.42;
    if (d >= WALL_IN && d <= WALL_OUT) b.fill(x, Y - 3, z, x, Y + 6, z, (_x, y) => (y < Y + 2 ? worn(x, y, z) : post ? B.CRIMSON_LOG : y === Y + 4 ? B.CRIMSON_LOG : B.DARK_PLANKS));
    if (d >= WALL_IN - 1 && d <= WALL_OUT + 1) b.set(x, Y + 7, z, B.ROOF_TILE);
    if (d >= WALL_IN && d <= WALL_OUT) b.set(x, Y + 8, z, B.ROOF_TILE);
    if (Math.abs(d - 34) < 0.6) b.set(x, Y + 9, z, post ? B.GILDED_BRICK : B.ROOF_TILE);
    if (post && d < WALL_IN && d >= WALL_IN - 1) b.set(x, Y + 5, z, B.SOUL_LANTERN);
  });
}

function gates(b: Brush, Y: number) {
  for (let rot = 0; rot < 4; rot++) {
    const T = b.turned(0, Y, 0, rot), main = rot === 0;
    for (const s of [-1, 1]) {
      // Gatehouse towers.
      T.fill(s * 5, -2, 32, s * 8, 9, 36, (x, y, z) => { const e = (Math.abs(x) === 5 || Math.abs(x) === 8) && (z === 32 || z === 36); return e ? B.CRIMSON_LOG : y < 3 ? B.BLACKSTONE_BRICKS : y === 6 ? B.PAPER_SCREEN : B.DARK_PLANKS; });
    }
    // The main gate stays open to the sky, so the tree is the first thing seen from the grave.
    if (main) for (const s of [-1, 1]) roof(b.turned(...T.at(s * 7, 0, 34), 0), 3, 4, 10);
    else {
      T.fill(-4, 8, 33, 4, 9, 35, B.CRIMSON_LOG); T.fill(-1, 7, 34, 1, 7, 34, B.GILDED_BRICK);
      roof(b.turned(...T.at(0, 0, 34), rot), 11, 5, 10);
      for (const s of [-3, 3]) hangLantern(b, ...T.at(s, 8, 34), 2);
    }
    torii(b.turned(...T.at(0, 0, 42), rot), main ? 7 : 5, main ? 14 : 10, main ? 1 : 0, { rope: true });
    for (const s of [-6, 6]) stoneLantern(b, ...T.at(s, 0, 38));
  }
}

/** The heart of the village: a white tree so old that its lower boughs carry walkways of light. */
function lanternTree(b: Brush, x: number, y: number, z: number) {
  b.polar(x, z, 6.4, (px, pz, d) => { b.set(px, y, pz, d > 5.3 ? B.GILDED_BRICK : B.GRAVE_SOIL); if (d <= 5.3 && hash3(px, 3, pz) < 0.5) b.set(px, y + 1, pz, B.SPIDER_LILY); });
  const pads: [number, number, number, number][] = [[1, 33, 0, 7.5]];
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.35, out = 10.5 + (i % 2) * 2.5; pads.push([Math.cos(a) * out, 19 + (i % 3) * 3, Math.sin(a) * out, 6 + (i % 2)]); }
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.9; pads.push([Math.cos(a) * 6.5, 28 + (i & 1), Math.sin(a) * 6.5, 5.5]); }
  for (const [px, py, pz, pr] of pads) {
    const cx = Math.round(x + px), cy = y + py, cz = Math.round(z + pz);
    if (!b.near(cx, cz, pr + 1)) continue;
    b.polar(cx, cz, pr + 1, (wx, wz, d) => {
      const r = hash3(wx, 5, wz), edge = pr + r * 1.2 - 0.6;
      if (d > edge) return;
      const up = Math.round(Math.sqrt(Math.max(0, 1 - (d / (pr + 1)) ** 2)) * 3.4);
      for (let k = d > pr - 1.5 ? 0 : -1; k <= up; k++) b.soft(wx, cy + k, wz, B.PALE_LEAVES);
      if (d > pr * 0.55 && r < 0.2) for (let k = 1; k <= 1 + r * 20; k++) b.soft(wx, cy - k, wz, B.PALE_LEAVES);
      else if (d < pr - 0.5 && r > 0.95) hangLantern(b, wx, cy - 1, wz, 3 + Math.floor((r - 0.95) * 120));
    });
  }
  const trunk: Vec[] = [[x, y - 3, z], [x + 0.8, y + 6, z], [x - 0.6, y + 13, z + 0.7], [x + 0.6, y + 21, z], [x + 1, y + 32, z]];
  for (const [px, py, pz] of pads.slice(1)) {
    const base = py > 26 ? trunk[3] : trunk[2];
    b.curve([base, [x + px * 0.55, y + py - 4.5, z + pz * 0.55], [x + px, y + py, z + pz]], 1.5, 0.7, B.PALE_LOG);
  }
  b.curve(trunk, 3.1, 1.2, B.PALE_LOG);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; b.curve([[x + Math.cos(a) * 1.5, y + 3.4, z + Math.sin(a) * 1.5], [x + Math.cos(a) * 3.6, y + 1, z + Math.sin(a) * 3.6], [x + Math.cos(a) * 5.6, y - 1, z + Math.sin(a) * 5.6]], 1.4, 0.7, B.PALE_LOG); }
  // Prayer rope around the trunk.
  b.polar(x, z, 4.4, (px, pz, d) => { if (d > 2.7 && d < 4) { b.soft(px, y + 6, pz, B.OAK_PLANKS); if ((px + pz) % 2 === 0) b.soft(px, y + 5, pz, B.CHARM); } });
}

/** Lacquered house on a stone step. Local +z is the front. */
function house(T: Turned) {
  const hx = 4, hz = 3;
  T.fill(-hx - 1, 0, -hz - 1, hx + 1, 0, hz + 1, (x, _y, z) => (Math.abs(x) > hx && Math.abs(z) > hz ? -1 : B.BLACKSTONE_BRICKS));
  T.fill(-hx, 1, -hz, hx, 4, hz, (x, y, z) => {
    const ex = Math.abs(x) === hx, ez = Math.abs(z) === hz;
    if (!ex && !ez) return B.AIR;
    if ((ex && ez) || (ez && Math.abs(x) === 2) || y === 4) return B.CRIMSON_LOG;
    if (z === hz && Math.abs(x) <= 1) return B.AIR;
    return y === 1 ? B.DARK_PLANKS : B.PAPER_SCREEN;
  });
  T.fill(-1, 4, hz, 1, 4, hz, B.CRIMSON_LOG);
  T.set(0, 1, -2, B.BOOKSHELF); T.set(-3, 1, -2, B.DARK_PLANKS); T.set(-3, 2, -2, B.CANDLES); T.fill(2, 1, -2, 3, 1, 0, B.CURSED_CLOTH);
  roof(T, hx + 2, hz + 2, 5);
  for (const s of [-3, 3]) hangLantern(T.brush, ...T.at(s, 5, hz + 1), 1);
}

/** Open smithy under a heavy roof, with a furnace that never goes out. Local +z is the front. */
function forge(T: Turned) {
  T.fill(-6, -1, -5, 6, -1, 4, worn);
  for (const x of [-6, 0, 6]) for (const z of [-5, 4]) { if (x === 0 && z === 4) continue; T.fill(x, 0, z, x, 4, z, B.CRIMSON_LOG); }
  T.fill(-6, 0, -5, 6, 4, -5, (x, y) => (x % 6 === 0 ? B.CRIMSON_LOG : y === 4 ? B.CRIMSON_LOG : B.BLACKSTONE_BRICKS));
  T.fill(-6, 5, -5, 6, 5, 4, (x, _y, z) => (Math.abs(x) === 6 || z === -5 || z === 4 ? B.CRIMSON_LOG : -1));
  roof(T, 8, 7, 6, { hole: (x, z) => Math.abs(x) <= 1 && z <= -3 && z >= -5 });
  // Furnace, chimney and quench trough.
  T.fill(-3, 0, -5, 3, 4, -3, (x, y, z) => (Math.abs(x) <= 1 && y >= 1 && y <= 2 + (x === 0 ? 1 : 0) && z === -3 ? B.EMBER_ROCK : y === 4 ? B.GILDED_BRICK : B.OBSIDIAN));
  T.fill(-1, 5, -5, 1, 17, -3, (x, y, z) => (Math.abs(x) === 1 || z !== -4 ? (y > 15 ? B.CRACKED_BRICKS : B.BLACKSTONE_BRICKS) : y < 14 ? B.EMBER_ROCK : B.AIR));
  T.fill(-1, 0, 0, 1, 0, 0, B.OBSIDIAN); T.set(0, 1, 0, B.IRON_GRATE); T.set(0, 0, 0, B.STORM_SLATE);
  T.fill(4, 0, -1, 5, 0, 2, B.DARK_PLANKS); T.set(4, 0, 0, B.WATER); T.set(4, 0, 1, B.WATER);
  for (let i = -5; i <= -3; i++) { T.set(i, 0, -2, B.DARK_PLANKS); if (i !== -4) { T.set(i, 1, -2, B.STORM_SLATE); T.set(i, 2, -2, B.STORM_SLATE); } }
  hangLantern(T.brush, ...T.at(4, 5, 2), 2); hangLantern(T.brush, ...T.at(-4, 5, 2), 2);
}

/** Stepped dais where enchantments are bled into steel. Local +z is the front. */
function altar(T: Turned) {
  for (const [h, r] of [[0, 6], [1, 4]]) T.fill(-r, h, -r, r, h, r, (x, y, z) => (Math.abs(x) + Math.abs(z) > r * 1.6 ? -1 : Math.max(Math.abs(x), Math.abs(z)) === r ? B.OBSIDIAN : worn(x, y, z)));
  T.fill(-1, 2, -1, 1, 2, 0, B.OBSIDIAN); T.fill(0, 2, -1, 0, 3, -1, B.BLOOD_CRYSTAL); T.set(0, 3, 0, B.RUNE_STONE);
  for (const s of [-1, 1]) {
    T.curve([[s * 4, 0, -3], [s * 5.4, 6, -3.4], [s * 4, 11, -3], [s * 1.6, 13.4, -2.5]], 1, 0.5, B.OBSIDIAN);
    T.set(s * 2, 2, 1, B.CANDLES); T.set(s * 3, 2, 0, B.CANDLES); T.set(s * 3, 1, 5, B.CANDLES);
    T.fill(s * 5, 1, 0, s * 5, 3, 0, B.BLACKSTONE_BRICKS); T.set(s * 5, 4, 0, B.BLOOD_CRYSTAL);
  }
  chainLine(T.brush, T.at(-4, 10, -3), T.at(4, 10, -3), 3, B.STORM_SLATE); T.set(0, 6, -3, B.BLOOD_CRYSTAL); T.set(0, 7, -3, B.BLOOD_CRYSTAL);
}

/** Main shrine: two stacked roofs over a rune flame. Local +z is the front. */
function shrineHall(T: Turned) {
  T.fill(-6, 0, -5, 6, 0, 5, (x, y, z) => (Math.abs(x) === 6 || Math.abs(z) === 5 ? B.GILDED_BRICK : worn(x, y, z)));
  for (const x of [-5, -2, 2, 5]) for (const z of [-4, 4]) T.fill(x, 1, z, x, 5, z, B.CRIMSON_LOG);
  T.fill(-5, 1, -4, 5, 5, -4, (x, y) => ([5, 2].includes(Math.abs(x)) || y === 5 ? B.CRIMSON_LOG : y === 1 ? B.DARK_PLANKS : B.PAPER_SCREEN));
  for (const s of [-5, 5]) T.fill(s, 1, -3, s, 5, 1, (_x, y) => (y === 1 || y === 5 ? B.DARK_PLANKS : B.PAPER_SCREEN));
  T.fill(-5, 5, 4, 5, 5, 4, B.CRIMSON_LOG);
  roof(T, 8, 7, 6, { steep: 0.8 });
  T.fill(-3, 9, -2, 3, 11, 2, (x, _y, z) => (Math.abs(x) === 3 && Math.abs(z) === 2 ? B.CRIMSON_LOG : B.PAPER_SCREEN));
  roof(T, 5, 4, 12);
  T.fill(-1, 1, -3, 1, 1, -2, B.BLACKSTONE_BRICKS); T.set(0, 2, -3, B.RUNE_STONE); T.set(0, 3, -3, B.SOUL_LANTERN); T.set(-1, 2, -2, B.CANDLES); T.set(1, 2, -2, B.CANDLES);
  for (const s of [-3, 0, 3]) hangLantern(T.brush, ...T.at(s, 5, 4), 1);
  for (const s of [-4, 4]) T.set(s, 4, 4, B.CHARM);
}

/** Tomo's stall: cloth awning, too many boxes. Local +z is the front. */
function stall(T: Turned) {
  T.fill(-4, -1, -3, 4, -1, 3, B.DARK_PLANKS);
  for (const x of [-4, 4]) { T.fill(x, 0, -3, x, 4, -3, B.CRIMSON_LOG); T.fill(x, 0, 2, x, 3, 2, B.CRIMSON_LOG); }
  T.fill(-5, 3, 2, 5, 3, 4, (x) => (x & 1 ? B.CURSED_CLOTH : B.WOOL_WHITE)); T.fill(-5, 4, -1, 5, 4, 1, (x) => (x & 1 ? B.CURSED_CLOTH : B.WOOL_WHITE)); T.fill(-5, 5, -4, 5, 5, -2, (x) => (x & 1 ? B.CURSED_CLOTH : B.WOOL_WHITE));
  T.fill(-4, 0, -3, 4, 3, -3, (x, y) => (Math.abs(x) === 4 ? -1 : (x + y) % 3 === 0 ? B.BOOKSHELF : B.DARK_PLANKS));
  T.fill(-3, 0, 1, 1, 0, 1, B.DARK_PLANKS); T.set(-3, 1, 1, B.CANDLES); T.set(-1, 1, 1, B.GILDED_BRICK); T.set(1, 1, 1, B.BONE);
  T.fill(5, 0, -2, 6, 0, -1, B.DARK_PLANKS); T.set(5, 1, -2, B.CURSED_CLOTH); T.set(-5, 0, 0, B.GILDED_BRICK);
  hangLantern(T.brush, ...T.at(-3, 3, 3), 1); hangLantern(T.brush, ...T.at(3, 3, 3), 1);
}

/** The slope of graves outside the main gate, and the one that is open. */
function graveyard(b: Brush, Y: number) {
  const { x: gx, z: gz } = GRAVE;
  b.polar(gx, gz, 17, (x, z, d) => {
    b.fill(x, Y, z, x, Y + 9, z, B.AIR);
    if (z < 47 && Math.abs(x) < 9) return;
    const r = hash3(x, 7, z);
    b.set(x, Y - 1, z, r < 0.5 || d < 6 ? B.GRAVE_SOIL : B.GRASS);
    if (d > 5 && r < 0.42) b.set(x, Y, z, r < 0.34 ? B.SPIDER_LILY : B.TALL_GRASS);
  });
  // Steps from the gate path to the grave.
  b.fill(-1, Y - 1, 44, 1, Y - 1, 49, worn);
  for (let i = -3; i <= 3; i++) for (let k = 0; k < 4; k++) {
    const x = gx + i * 4 + (k & 1), z = 48 + k * 5, v = hash3(i, 2, k);
    if (Math.abs(x) < 5 || (x - gx) ** 2 + (z - gz) ** 2 > 225) continue;
    if (v < 0.75) gravestone(b, x, Y, z, v / 0.75); else if (v > 0.86) smallSword(b, x, Y, z, 4, v > 0.93);
  }
  // Two deep, with a step at the north end so the first thing you do is walk out.
  b.fill(gx - 1, Y - 3, gz - 3, gx + 1, Y - 3, gz + 2, (x, _y, z) => (x === gx && z > gz - 2 ? B.DARK_PLANKS : B.GRAVE_SOIL));
  b.fill(gx - 1, Y - 2, gz - 2, gx + 1, Y - 1, gz + 2, B.AIR);
  b.fill(gx - 1, Y - 2, gz - 3, gx + 1, Y - 2, gz - 3, B.GRAVE_SOIL); b.fill(gx - 1, Y - 1, gz - 3, gx + 1, Y - 1, gz - 3, B.AIR);
  b.fill(gx - 1, Y, gz - 4, gx + 1, Y + 1, gz + 2, B.AIR);
  b.ellipsoid(gx + 4, Y - 0.6, gz, 2, 2.2, 3.4, B.GRAVE_SOIL);
  // The headstone with your name on it.
  b.fill(gx - 3, Y, gz - 1, gx - 3, Y + 2, gz + 1, B.BLACKSTONE); b.fill(gx - 3, Y + 3, gz, gx - 3, Y + 3, gz, B.BLACKSTONE); b.set(gx - 3, Y + 2, gz, B.RUNE_STONE);
  b.set(gx - 2, Y, gz - 1, B.CANDLES); b.set(gx - 2, Y, gz + 1, B.CANDLES);
  lanternPost(b.turned(gx - 5, Y, gz - 4, 3), 5);
  freeTorii(b, gx + 11, Y, gz + 9, 0.6, 3, 6, 0.6, { broken: true });
}
