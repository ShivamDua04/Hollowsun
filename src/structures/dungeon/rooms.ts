import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Brush, Turned } from '../brush';
import { type MarkerList, lookYaw } from '../feature';
import { bell, hand, rubble, skull } from '../parts';
import { DIRS, type Room } from './plan';
import type { Theme } from './theme';

type R = () => number;

/** Puts enemies, chests, shrines and lore into a room. */
export function populate(room: Room, t: Theme, m: MarkerList, r: R) {
  const { x, y, z } = room, [fx, fz] = DIRS[room.from];
  const face = (px: number, pz: number) => lookYaw(px, pz, x + fx * room.half, z + fz * room.half);
  const enemy = (kind: string, lx: number, lz: number, up = 0) => m.add('enemy', kind, x + lx, y + up, z + lz, face(x + lx, z + lz));
  const any = () => t.pack[Math.floor(r() * t.pack.length)];
  /** Local spot on the far side of the room, `side` blocks across and `far` blocks deep. */
  const deep = (far: number, side: number): [number, number] => [-fx * far + fz * side, -fz * far + fx * side];
  const lore = (lx: number, lz: number) => m.add('lore', `${t.id}-${1 + Math.floor(r() * 4)}`, x + lx, y, z + lz, face(x + lx, z + lz));
  switch (room.kind) {
    case 'well': lore(...deep(6, 5)); return;
    case 'combat': for (const [d, s] of [[2, -3], [2, 3], [6, 0], [-2, 0]]) enemy(any(), ...deep(d, s)); if (m.tier > 2) enemy(t.ranged, ...deep(7, 5)); return;
    case 'trap': for (const [d, s] of [[6, -6], [-6, 6]]) enemy('mawling', ...deep(d, s), -6); enemy(t.ranged, ...deep(0, 0)); return;
    case 'screens': enemy('stalker', -7, -7); enemy('stalker', 7, 7); enemy(any(), 7, -7); m.add('chest', 'cursed', x, y + 1, z, face(x, z)); return;
    case 'shrine': m.add('shrine', undefined, x, y + 1, z, face(x, z)); lore(...deep(4, 4)); return;
    case 'gallery':
      enemy(any(), ...deep(1, -2)); enemy(any(), ...deep(1, 2)); enemy(t.ranged, 7, 7, 6); enemy(t.ranged, -7, -7, 6);
      m.add('elite', t.elite, x, y, z, face(x, z)); m.add('chest', 'common', x - 7, y + 6, z + 7, lookYaw(-7, 7, 0, 0)); return;
    case 'treasure': m.add('chest', room.cursed ? 'cursed' : 'rare', x - fx * 3, y + 1, z - fz * 3, Math.atan2(-fx, -fz)); if (room.cursed) m.add('elite', t.elite, x, y, z, face(x, z)); return;
    case 'boss': {
      const [bx, bz] = deep(5, 0), [cx, cz] = deep(11, 0);
      m.add('dungeonBoss', t.boss, x + bx, y, z + bz, face(x + bx, z + bz)); m.add('chest', 'rare', x + cx, y + 2, z + cz, face(x + cx, z + cz)); return;
    }
  }
}

/** Dressing for a room whose shell and doors are already in place. Local +z points at the door the player came through. */
export function furnish(b: Brush, room: Room, t: Theme) {
  const T = b.turned(room.x, room.y, room.z, room.from);
  switch (room.kind) {
    case 'combat': return combat(T, room, t);
    case 'trap': return chasm(b, T, room, t);
    case 'screens': return screens(T, t);
    case 'shrine': return sanctum(T, room, t);
    case 'gallery': return gallery(T, room, t);
    case 'treasure': return vault(T, room, t);
    case 'boss': return bossHall(b, T, room, t);
  }
}

/** Square pillar with a flared foot and head. */
function pillar(T: Turned, x: number, z: number, h: number, t: Theme, fat = 0) {
  T.fill(x - fat, 0, z - fat, x + fat, h, z + fat, (px, py, pz) => t.pillar(px, py, pz));
  for (const y of [0, h - 1]) T.fill(x - fat - 1, y, z - fat - 1, x + fat + 1, y, z + fat + 1, (px, _y, pz) => (Math.abs(px - x) > fat && Math.abs(pz - z) > fat ? -1 : t.trim));
}
function lamp(T: Turned, x: number, z: number, ceiling: number, drop: number, id: number) {
  for (let i = 1; i < drop; i++) T.set(x, ceiling - i, z, B.CHAIN);
  T.set(x, ceiling - drop, z, id);
}
/** Lights set into the walls beside each corner. */
function sconces(T: Turned, half: number, y: number, at: number[], t: Theme) {
  for (let s = 0; s < 4; s++) { const W = T.brush.turned(T.x, T.y, T.z, s); for (const x of at) { W.set(x, y, half + 1, t.light); W.set(x, y + 1, half + 1, t.trim); W.set(x, y - 1, half + 1, t.trim); } }
}

function combat(T: Turned, room: Room, t: Theme) {
  const H = room.height;
  T.fill(-4, -1, -4, 4, -1, 4, (x, _y, z) => { const d = Math.abs(x) + Math.abs(z); return d === 5 || d === 0 ? t.trim : d === 4 ? t.light : -1; });
  for (const x of [-6, 6]) for (const z of [-6, 6]) pillar(T, x, z, H - 1, t);
  for (let i = -9; i <= 9; i++) for (const s of [-6, 6]) { T.set(i, H - 1, s, t.trim); T.set(s, H - 1, i, t.trim); }
  lamp(T, 0, 0, H, 3, t.lamp); lamp(T, 6, 0, H - 1, 2, t.lamp); lamp(T, -6, 0, H - 1, 2, t.lamp);
  sconces(T, 9, 3, [-7, 7], t);
  if (t.id === 'ossuary') for (const x of [-8, 8]) for (const z of [-3, 3]) { T.fill(x, 0, z, x, 1, z, B.BONE); T.set(x, 2, z, B.CANDLES); }
  if (t.id === 'palms') for (const z of [-6, 6]) for (let x = -4; x <= 4; x += 2) T.set(x, H - 2, z, B.CHARM);
}

/** Bridges over a pit. Falling costs time, not the run: a stair leads back up. */
function chasm(b: Brush, T: Turned, room: Room, t: Theme) {
  const D = 6;
  T.fill(-10, -D - 2, -10, 10, -1, 10, (x, y, z) => t.wall(x + T.x, y + T.y, z + T.z));
  T.fill(-9, -D, -9, 9, -1, 9, B.AIR);
  T.fill(-9, -D - 1, -9, 9, -D - 1, 9, t.pit);
  const deck = (W: Turned, x0: number, z0: number, x1: number, z1: number) => { W.fill(x0, -1, z0, x1, -1, z1, (x, _y, z) => (x === x0 || x === x1 ? t.trim : t.floor(x, 0, z))); W.fill(x0, -2, z0, x1, -2, z1, (x, _y, z) => ((x + z) % 3 === 0 ? t.trim : -1)); };
  deck(T, -3, -3, 3, 3);
  for (const x of [-3, 3]) for (const z of [-3, 3]) T.fill(x, -D, z, x, 1, z, t.pillar);
  for (const s of room.doors) {
    const W = b.turned(T.x, T.y, T.z, s);
    deck(W, -3, 7, 3, 9);
    // The walk jogs sideways, so it cannot be sprinted blind.
    deck(W, -3, 4, -1, 7);
  }
  // Way out of the pit, up one corner that has no door in front of it.
  const free = [0, 1, 2, 3].find((s) => !room.doors.includes(s)) ?? 0, W = b.turned(T.x, T.y, T.z, free);
  for (let i = 0; i < D; i++) W.fill(-5 + i, -D, 8, -5 + i, -D + i, 9, t.floor);
  W.fill(1, -1, 4, 3, -1, 9, t.floor);
  for (const [x, z] of [[-6, -6], [6, 6], [6, -6], [-6, 6]]) { lamp(T, x, z, room.height, 4, t.lamp); T.ellipsoid(x, -D, z, 1.6, 1.3, 1.6, t.light); }
  lamp(T, 0, 0, room.height, 3, t.lamp);
  sconces(T, 9, 3, [-7, 7], t);
}

/** A walled vault in the middle with a passage around it, broken up by screens that hide what waits. */
function screens(T: Turned, t: Theme) {
  T.fill(-4, 0, -4, 4, 5, 4, (x, y, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) < 4) return -1;
    const post = Math.abs(x) === 4 && Math.abs(z) === 4, door = z === -4 && Math.abs(x) <= 1 && y < 4;
    return post || y === 5 ? t.trim : door ? -1 : y === 0 ? t.trim : t.screen;
  });
  for (let s = 0; s < 4; s++) { const W = T.brush.turned(T.x, T.y, T.z, s); W.fill(5, 0, 5, 5, 4, 7, t.screen); W.fill(5, 5, 5, 5, 5, 9, t.trim); lamp(W, 7, 7, 7, 2, t.lamp); }
  T.fill(-1, 0, -1, 1, 0, 1, t.trim); lamp(T, 0, 0, 7, 2, t.light);
  for (const x of [-2, 2]) for (const z of [-2, 2]) T.set(x, 0, z, B.CANDLES);
  sconces(T, 9, 3, [-4, 4], t);
}

/** A quiet room with water and warm light. */
function sanctum(T: Turned, room: Room, t: Theme) {
  T.fill(-4, -3, -4, 4, -3, 4, t.floor);
  T.fill(-4, -2, -4, 4, -1, 4, (x, y, z) => { const d = Math.max(Math.abs(x), Math.abs(z)); return d < 2 || Math.abs(x) <= 1 || Math.abs(z) <= 1 ? t.trim : y === -2 ? t.light : B.WATER; });
  T.fill(-1, 0, -1, 1, 0, 1, B.BLACKSTONE_BRICKS);
  for (const x of [-5, 5]) for (const z of [-5, 5]) { T.fill(x, 0, z, x, 3, z, t.pillar); T.set(x, 4, z, B.SOUL_LANTERN); T.fill(x, 5, z, x, 6, z, t.pillar); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) T.set(x, 1, z, B.CANDLES);
  for (let i = -4; i <= 4; i += 2) for (const s of [-5, 5]) T.set(i, room.height - 1, s, B.CHARM);
  lamp(T, 0, 0, room.height, 2, B.SOUL_LANTERN);
}

/** Tall hall with a balcony all around and one stair up to it. */
function gallery(T: Turned, room: Room, t: Theme) {
  const H = room.height;
  T.fill(-9, 5, -9, 9, 5, 9, (x, _y, z) => { const d = Math.max(Math.abs(x), Math.abs(z)); return d < 6 ? -1 : d === 6 ? t.trim : t.floor(x, 5, z); });
  for (const x of [-6, 6]) for (const z of [-6, 6]) pillar(T, x, z, H - 1, t);
  for (let i = -5; i <= 5; i++) for (const [x, z] of [[i, 6], [i, -6], [6, i], [-6, i]]) if ((i & 1) === 0 && !(x === -6 && i >= -1 && i <= 3)) T.set(x, 6, z, t.id === 'foundry' ? B.IRON_GRATE : t.trim);
  for (let i = 0; i < 6; i++) T.fill(-5, Math.max(0, i - 1), -4 + i, -4, i, -4 + i, t.floor);
  T.fill(-5, 4, 2, -4, 5, 3, t.floor);
  T.fill(-2, -1, -2, 2, -1, 2, (x, _y, z) => (Math.abs(x) === 2 && Math.abs(z) === 2 ? t.light : Math.abs(x) + Math.abs(z) < 2 ? t.light : t.trim));
  for (const [x, z] of [[-3, -3], [3, 3], [3, -3], [-3, 3]]) lamp(T, x, z, H, 5, t.lamp);
  sconces(T, 9, 3, [-7, 7], t); sconces(T, 9, 8, [-3, 3], t);
}

function vault(T: Turned, room: Room, t: Theme) {
  T.fill(-2, 0, -5, 2, 0, -2, t.trim);
  for (const x of [-2, 2]) T.set(x, 1, -4, B.CANDLES);
  for (const x of [-4, 4]) for (const z of [-4, 4]) { T.fill(x, 0, z, x, room.height - 1, z, t.pillar); }
  for (const [x, z, h] of [[-4, -2, 1], [-5, -1, 0], [4, -3, 1], [5, -1, 0], [4, 1, 0]]) T.fill(x, 0, z, x, h, z, room.cursed ? B.CURSED_CLOTH : B.GILDED_BRICK);
  T.fill(-1, 2, -6, 1, 4, -6, room.cursed ? B.BLOOD_CRYSTAL : t.light);
  lamp(T, 0, 0, room.height, 2, room.cursed ? B.BLOOD_CRYSTAL : t.lamp);
}

/** Arena for the dungeon boss. The floor stays clear: all drama is on the walls and above. */
function bossHall(b: Brush, T: Turned, room: Room, t: Theme) {
  const H = room.height, h = room.half;
  T.fill(-h, -1, -h, h, -1, h, (x, _y, z) => { const d = Math.hypot(x, z); return Math.abs(d - 10) < 0.6 ? t.trim : Math.abs(d - 7.5) < 0.5 && (Math.round(Math.atan2(z, x) * 8) & 1) === 0 ? t.light : d < 1.5 ? t.light : -1; });
  for (const s of [-1, 1]) for (const z of [-11, -4, 4, 11]) {
    pillar(T, s * 12, z, H - 1, t);
    T.set(s * 11, 5, z, t.trim); lamp(T, s * 11, z, 5, 1, t.lamp);
  }
  // Ribs of the vault.
  for (const z of [-11, -4, 4, 11]) T.curve([[-12, H - 5, z], [-8, H - 1.6, z], [0, H - 0.5, z], [8, H - 1.6, z], [12, H - 5, z]], 0.8, 0.8, t.pillar);
  T.fill(-3, 0, -h, 3, 0, -h + 3, t.trim); T.fill(-2, 1, -h, 2, 1, -h + 2, t.trim);
  for (const x of [-3, 3]) T.set(x, 1, -h + 1, B.CANDLES);
  for (const [x, z] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) lamp(T, x, z, H, 6, t.lamp);
  sconces(T, h, 3, [-8, 8], t); sconces(T, h, 9, [-8, 0, 8], t);
  const [px, py, pz] = T.at(0, 0, -h);
  const away = Math.atan2(T.wx(0, 1) - T.x, T.wz(0, 1) - T.z);
  switch (t.id) {
    case 'ossuary': skull(b, px, py + 4, pz, away, 5, { glow: B.RUNE_STONE, open: true }); break;
    case 'choir': bell(b, T.x, py + H - 1, T.z, 3.2, 5); for (let i = -6; i <= 6; i++) T.fill(i * 1, 4, -h, i * 1, 13 - Math.abs(i), -h, i & 1 ? B.MARBLE : B.STORM_CRYSTAL); break;
    case 'palms': for (const s of [-1, 0, 1]) { const [qx, , qz] = T.at(s * 7, 0, -h + 0.5); hand(b, qx, py + (s ? 1 : 4), qz, Math.PI / 2 - away, s ? 6 : 7, 0.5, rubble, B.CURSED_CLOTH); } break;
    case 'foundry': for (const s of [-8, 8]) { T.fill(s - 1, 0, -h, s + 1, H - 1, -h, (x, y, z) => (hash3(x, y, z) < 0.85 ? B.EMBER_ROCK : B.OBSIDIAN)); T.fill(s - 2, 0, -h + 1, s + 2, 0, -h + 1, B.OBSIDIAN); } T.fill(-2, 5, -h, 2, 12, -h, (x, y) => (Math.abs(x) + Math.abs(y - 8.5) < 4.5 ? B.GILDED_BRICK : -1)); break;
  }
}
