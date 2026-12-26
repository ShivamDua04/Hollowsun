import * as B from '../../../blocks';
import type { Ctx } from '../../../core/contract';
import type { Homestead } from '../homestead';
import type { Need } from './roster';

/** What a hearth has to offer the living, read from the blocks around it. Cheap enough to run every few seconds. */
export interface Base { beds: number; workbench: boolean; roof: boolean; light: boolean; walls: boolean; quiet: boolean; strongbox: boolean }
export const EMPTY: Base = { beds: 0, workbench: false, roof: false, light: false, walls: false, quiet: false, strongbox: false };

const RAYS = 16, REACH = 8;

export function survey(ctx: Ctx, out: Base): Base {
  const home = ctx.rpg.homestead as Homestead, h = home.hearth, w = ctx.world;
  if (!h) return Object.assign(out, EMPTY);
  out.beds = home.near('bedroll').length;
  out.workbench = home.near('workbench').length > 0;
  out.strongbox = home.near('strongbox').length > 0;
  out.quiet = (home.safety?.score ?? 0) >= 52;
  let roofed = 0;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) for (let up = 2; up <= 8; up++) if (w.isSolid(h.x + dx, h.y + up, h.z + dz)) { roofed++; break; }
  out.roof = roofed >= 18;
  let lamps = 0;
  for (let dy = -2; dy <= 5 && lamps < 3; dy++) for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) { const id = w.get(h.x + dx, h.y + dy, h.z + dz); if (id > 0 && B.EMIT[id] && !B.isFurniture(id)) lamps++; }
  out.light = lamps >= 3;
  let closed = 0;
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    for (let r = 1; r <= REACH; r++) if (w.isSolid(Math.floor(h.x + 0.5 + dx * r), h.y + 1, Math.floor(h.z + 0.5 + dz * r))) { closed++; break; }
  }
  out.walls = closed >= RAYS * 0.85;
  return out;
}

/** What is missing for one more person, in a few plain words each. */
export function missing(b: Base, needs: readonly Need[], beds: number): string[] {
  const out: string[] = [];
  if (b.beds < beds) out.push(beds > 1 ? `a bedroll of their own (${b.beds} of ${beds})` : 'a bedroll');
  for (const n of needs) if (!b[n]) out.push(WORDS[n]);
  return out;
}
const WORDS: Record<Need, string> = {
  workbench: 'a workbench near the fire', roof: 'a roof over the fire', light: 'three lamps or torches near the fire', walls: 'walls on every side',
  quiet: 'a hearth that is at least Quiet', strongbox: 'a strongbox near the fire',
};
