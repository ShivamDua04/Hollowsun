import { CH } from '../grid';
import { rngAt } from '../layout';

export type RoomKind = 'well' | 'combat' | 'trap' | 'screens' | 'shrine' | 'gallery' | 'treasure' | 'boss';
export interface Room {
  kind: RoomKind;
  x: number; z: number;
  /** Feet level: the floor block is at y - 1. */
  y: number;
  /** Interior half-size and height. */
  half: number; height: number;
  /** Sides with a door: 0..3 for +z, -x, -z, +x, matching the quarter turns of the brush. */
  doors: number[];
  /** Side the player normally arrives from. */
  from: number;
  /** Cursed treasure is guarded. */
  cursed?: boolean;
}
export interface Hall { a: Room; b: Room; /** Direction from a to b. */ rot: number }
export interface Plan { rooms: Room[]; halls: Hall[]; surface: number; /** Turn of the stairwell. */ wellRot: number }

/** Distance between neighbouring room centres. */
export const SPACING = 32;
/** Thickness of every shell. */
export const WALL = 2;
export const DIRS: [number, number][] = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const SIZE: Record<RoomKind, [half: number, height: number]> = { well: [7, 8], combat: [9, 9], trap: [9, 9], screens: [9, 7], shrine: [6, 7], gallery: [9, 13], treasure: [5, 6], boss: [13, 16] };

/**
 * Lays out a dungeon: a stairwell, a winding path of rooms that keeps descending, and two side
 * vaults. Returns null if the land above is too low to cover it.
 */
export function planDungeon(seed: number, x: number, z: number, tier: number, ground: (x: number, z: number) => number): Plan | null {
  const surface = Math.floor(ground(x, z)) + 1;
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = rngAt(seed, x, z, 60 + attempt);
    const trapFirst = r() < 0.5, path: RoomKind[] = ['combat', trapFirst ? 'trap' : 'screens', 'shrine', 'gallery', 'boss'];
    if (tier >= 3) path.splice(4, 0, trapFirst ? 'screens' : 'trap');
    const cells = walk(r, path.length);
    if (!cells) continue;
    const used = new Set(['0,0', ...cells.map(String)]);
    const rooms: Room[] = [], halls: Hall[] = [], drops: number[] = [];
    const add = (kind: RoomKind, i: number, j: number, drop: number, prev: Room | null) => {
      const [half, height] = SIZE[kind], room: Room = { kind, x: x + i * SPACING, z: z + j * SPACING, y: 0, half, height, doors: [], from: 0 };
      if (prev) {
        const rot = DIRS.findIndex(([dx, dz]) => dx === Math.sign(room.x - prev.x) && dz === Math.sign(room.z - prev.z));
        prev.doors.push(rot); room.doors.push((rot + 2) % 4); room.from = (rot + 2) % 4;
        halls.push({ a: prev, b: room, rot });
      }
      rooms.push(room); drops.push(drop);
      return room;
    };
    let prev = add('well', 0, 0, 0, null), depth = 0;
    path.forEach((kind, k) => { depth += 3 + Math.floor(r() * 3); prev = add(kind, cells[k][0], cells[k][1], depth, prev); });
    // Side vaults hang off the first fight and the gallery.
    for (const [host, cursed] of [[1, false], [path.indexOf('gallery') + 1, true]] as [number, boolean][]) {
      const h = rooms[host], i = (h.x - x) / SPACING, j = (h.z - z) / SPACING;
      const free = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter((c) => !used.has(String(c)) && Math.max(Math.abs(c[0]), Math.abs(c[1])) <= 2);
      if (!free.length) continue;
      const [ci, cj] = free[Math.floor(r() * free.length)];
      used.add(`${ci},${cj}`);
      add('treasure', ci, cj, drops[host] + Math.floor(r() * 3), h).cursed = cursed;
    }
    // Every roof must stay buried, even under valleys.
    let top = surface - 15;
    rooms.forEach((room, k) => {
      if (k === 0) return;
      let low = CH;
      for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) low = Math.min(low, ground(room.x + u * (room.half + 3), room.z + v * (room.half + 3)));
      top = Math.min(top, low - room.height - 5 + drops[k]);
    });
    top = Math.floor(top);
    const deepest = Math.max(...drops);
    if (top - deepest < 7 || top < surface - 36) continue;
    rooms.forEach((room, k) => { room.y = top - drops[k]; });
    // The stairs end on the wall opposite the way out.
    const last = Math.floor((surface - top - 1) / 9);
    const wellRot = (rooms[0].doors[0] + 2 - [2, 3, 0, 1][last] + 8) % 4;
    return { rooms, halls, surface, wellRot };
  }
  return null;
}

/** Self-avoiding walk on the room grid that stays near the entrance. */
function walk(r: () => number, n: number): [number, number][] | null {
  for (let t = 0; t < 12; t++) {
    const out: [number, number][] = [], seen = new Set(['0,0']);
    let i = 0, j = 0;
    while (out.length < n) {
      const next = DIRS.map(([dx, dz]): [number, number] => [i + dx, j + dz]).filter((c) => !seen.has(String(c)) && Math.max(Math.abs(c[0]), Math.abs(c[1])) <= 2);
      if (!next.length) break;
      [i, j] = next[Math.floor(r() * next.length)];
      seen.add(`${i},${j}`); out.push([i, j]);
    }
    if (out.length === n) return out;
  }
  return null;
}
