import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Brush, Turned } from '../brush';
import { type Feature, MarkerList } from '../feature';
import { SCORCH, STORM, TUNDRA, WASTE, BONES, SCAR } from '../grid';
import { rngAt } from '../layout';
import { stoneLantern } from '../parts';
import { drawEntrance } from './entrance';
import { type Hall, type Plan, type Room, SPACING, WALL, planDungeon } from './plan';
import { populate, furnish } from './rooms';
import { THEMES, type Theme, type ThemeId } from './theme';

export function pickTheme(biome: number, roll: number): ThemeId {
  const favourite: Partial<Record<number, ThemeId>> = { [SCORCH]: 'foundry', [SCAR]: 'foundry', [TUNDRA]: 'choir', [STORM]: 'choir', [WASTE]: 'palms', [BONES]: 'ossuary' };
  const f = favourite[biome];
  if (f && roll < 0.7) return f;
  return (['ossuary', 'palms', 'foundry'] as const)[Math.floor((roll * 7.3) % 1 * 3)];
}

/** Builds a whole dungeon as one feature, or returns null if it does not fit here. */
export function makeDungeon(seed: number, x: number, z: number, themeId: ThemeId, tier: number, ground: (x: number, z: number) => number): Feature | null {
  const plan = planDungeon(seed, x, z, tier, ground);
  if (!plan) return null;
  const theme = THEMES[themeId], r = rngAt(seed, x, z, 80), id = `dungeon-${x}_${z}`, m = new MarkerList(id, tier);
  const name = theme.names[Math.floor(r() * theme.names.length)];
  for (const room of plan.rooms) populate(room, theme, m, r);
  const boxes = [...plan.rooms.map(roomBox), ...plan.halls.map(hallBox)];
  const well = boxes[0];
  well[4] = plan.surface;
  return {
    site: { id, kind: 'dungeon', name, x, y: plan.surface, z, radius: 17, tier },
    x, z, reach: SPACING * 2 + 18, pad: { x, z, y: plan.surface - 1, flat: 19, end: 34 }, markers: m.items,
    guards(px, py, pz) {
      if (py >= plan.surface - 4 && py < plan.surface + 34 && (px - x) ** 2 + (pz - z) ** 2 <= 324) return true;
      return boxes.some((b) => px >= b[0] && px <= b[3] && py >= b[1] && py <= b[4] && pz >= b[2] && pz <= b[5]);
    },
    draw(b) {
      const live = boxes.map((q) => b.touches(q[0], q[2], q[3], q[5])), n = plan.rooms.length;
      plan.rooms.forEach((room, i) => { if (live[i]) shell(b, room, theme, i ? room.height : plan.surface - room.y); });
      plan.halls.forEach((h, i) => { if (live[n + i]) hall(b, h, theme); });
      plan.rooms.forEach((room, i) => { if (live[i] && i) furnish(b, room, theme); });
      if (b.near(x, z, 34)) { stairwell(b, plan, theme); drawEntrance(b, plan, theme, x, z); }
    },
  };
}

type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
const roomBox = (r: Room): Box => { const w = r.half + WALL; return [r.x - w, r.y - 8, r.z - w, r.x + w, r.y + r.height + WALL, r.z + w]; };
function hallBox(h: Hall): Box {
  const { a, b } = h, along = h.rot % 2 === 0, w = 4;
  return along ? [a.x - w, b.y - 3, Math.min(a.z, b.z), a.x + w, a.y + 8, Math.max(a.z, b.z)] : [Math.min(a.x, b.x), b.y - 3, a.z - w, Math.max(a.x, b.x), a.y + 8, a.z + w];
}

function shell(b: Brush, r: Room, t: Theme, height: number) {
  const w = r.half + WALL;
  b.fill(r.x - w, r.y - WALL, r.z - w, r.x + w, r.y - 1, r.z + w, t.floor);
  b.fill(r.x - w, r.y, r.z - w, r.x + w, r.y + height + (r.kind === 'well' ? -1 : WALL - 1), r.z + w, t.wall);
  b.fill(r.x - r.half, r.y, r.z - r.half, r.x + r.half, r.y + height - 1, r.z + r.half, B.AIR);
}

/** Corridor five wide and five high that steps down from one room to the next. */
function hall(b: Brush, h: Hall, t: Theme) {
  const T = b.turned(h.a.x, 0, h.a.z, h.rot), z0 = h.a.half + 1, z1 = SPACING - h.b.half - 1, drop = h.a.y - h.b.y;
  const start = Math.floor((z0 + z1 - drop) / 2);
  for (let z = z0; z <= z1; z++) {
    const f = h.a.y - Math.max(0, Math.min(drop, z - start)), edge = z < z0 + WALL || z > z1 - WALL;
    // The shell never spills into the rooms it joins.
    if (!edge) { T.fill(-4, f - 2, z, 4, f + 6, z, t.wall); }
    T.fill(-2, f - 2, z, 2, f - 1, z, t.floor);
    T.fill(-2, f, z, 2, f + 4, z, B.AIR);
    if (z === z0 || z === z1) { frame(T, f, z, t); continue; }
    if ((z - z0) % 5 === 3 && !edge) for (const s of [-3, 3]) { T.set(s, f + 2, z, t.light); T.set(s, f + 1, z, t.trim); T.set(s, f + 3, z, t.trim); }
    if ((z - z0) % 10 === 5 && !edge) T.set(0, f + 3, z, t.lamp);
    if ((z - z0) % 5 === 0 && !edge) { T.fill(-2, f + 4, z, 2, f + 4, z, t.trim); for (const s of [-2, 2]) T.set(s, f + 3, z, t.trim); }
  }
}
function frame(T: Turned, f: number, z: number, t: Theme) {
  for (const s of [-3, 3]) T.fill(s, f, z, s, f + 4, z, t.trim);
  T.fill(-3, f + 5, z, 3, f + 5, z, t.trim);
  for (const s of [-2, 2]) T.set(s, f + 4, z, t.trim);
}

/** Stairs three wide wind down the walls of an open shaft, with a pool to break a fall. */
function stairwell(b: Brush, plan: Plan, t: Theme) {
  const well = plan.rooms[0], T = b.turned(well.x, 0, well.z, plan.wellRot), top = plan.surface, bottom = well.y, deep = top - bottom;
  const step = (x: number, z: number): number => {
    // Local sides in walking order: -z, +x, +z, -x, starting from the (-, -) corner.
    if (z <= -5) return x < -4 ? 0 : x > 4 ? 9 : x + 5;
    if (x >= 5) return z > 4 ? 18 : z + 14;
    if (z >= 5) return x < -4 ? 27 : 23 - x;
    return x <= -5 ? 32 - z : -1;
  };
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    const n = step(x, z);
    if (n < 0 || n >= deep) continue;
    const y = top - n, inner = Math.max(Math.abs(x), Math.abs(z)) === 5;
    T.fill(x, y - 2, z, x, y - 1, z, inner ? t.trim : t.floor);
  }
  // Lamps in the walls follow the stairs down.
  for (let y = top - 6; y > bottom + 2; y -= 7) for (let s = 0; s < 4; s++) {
    const W = b.turned(well.x, 0, well.z, s);
    for (const x of [-4, 4]) { W.set(x, y, 8, t.light); W.set(x, y + 1, 8, t.trim); W.set(x, y - 1, 8, t.trim); }
  }
  const pool = t.id === 'foundry' ? B.IRON_GRATE : B.WATER;
  T.fill(-3, bottom - 3, -3, 3, bottom - 3, 3, t.pit);
  T.fill(-3, bottom - 2, -3, 3, bottom - 1, 3, (x, y, z) => (Math.abs(x) + Math.abs(z) > 4 ? t.trim : y === bottom - 2 && t.id === 'foundry' ? B.EMBER_ROCK : pool));
  T.fill(-4, bottom - 4, -4, 4, bottom - 4, 4, t.floor);
  for (let i = 0; i < 4; i++) { const [lx, , lz] = T.at(i & 1 ? 4 : -4, 0, i & 2 ? 4 : -4); if (hash3(lx, 1, lz) < 2) stoneLantern(b, lx, bottom, lz, t.lamp); }
  // A great chain of lamps down the middle draws the eye into the dark.
  for (let y = top + 6; y > bottom + 9; y--) T.set(0, y, 0, (top - y) % 6 === 3 ? t.lamp : B.CHAIN);
}
