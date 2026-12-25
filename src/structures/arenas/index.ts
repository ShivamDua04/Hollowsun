import type { SovereignId } from '../../core/contract';
import type { Brush } from '../brush';
import { type Feature, MarkerList, lookYaw } from '../feature';
import type { Anchor } from '../layout';
import { cathedral } from './cathedral';
import { foundry } from './foundry';
import { meridian } from './meridian';
import { swords } from './swords';
import { throne } from './throne';
import { thunder } from './thunder';

/** Frame shared by every arena. `Y` is the feet level of the fighting floor. */
export interface Stage {
  a: Anchor; Y: number; seed: number;
  /** World position at a distance and an angle measured from the entrance (0) round to the far side (PI). */
  at(dist: number, angle: number): [x: number, z: number];
}
export interface ArenaPart { reach: number; /** Radius that cannot be damaged. */ guard: number; /** How far below the floor protection reaches. */ depth: number; draw(b: Brush): void }

const BUILD: Record<SovereignId, (s: Stage) => ArenaPart> = { kagerou: swords, raijuna: thunder, goroth: foundry, shiora: cathedral, nihil: throne, vey: meridian };

export function buildArena(a: Anchor, seed: number): Feature {
  const who = a.sovereign!, Y = a.y + 1, m = new MarkerList(a.id, a.tier);
  const at = (dist: number, angle: number): [number, number] => [a.x + Math.cos(a.facing + angle) * dist, a.z + Math.sin(a.facing + angle) * dist];
  const part = BUILD[who]({ a, Y, seed, at });
  const [bx, bz] = at(a.radius * 0.32, Math.PI).map(Math.round), [ex, ez] = at(a.radius - 3, 0.35).map(Math.round);
  m.add('bossSpawn', who, bx, Y, bz, lookYaw(bx, bz, ex, ez));
  m.add('lore', `regret-${who}`, ex, Y, ez, lookYaw(ex, ez, a.x, a.z));
  return {
    site: { id: a.id, kind: 'arena', name: a.name, x: a.x, y: Y, z: a.z, radius: a.radius, tier: a.tier, sovereign: who },
    x: a.x, z: a.z, reach: part.reach, pad: null, markers: m.items, draw: part.draw,
    guards: (x, y, z) => y >= Y - part.depth && (x - a.x) ** 2 + (z - a.z) ** 2 <= part.guard ** 2,
  };
}
/** Smallest difference between two angles. */
export const angleGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
