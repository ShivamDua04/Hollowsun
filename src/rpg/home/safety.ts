import * as B from '../../blocks';
import type { Ctx, Safety } from '../../core/contract';
import { BIOMES } from '../../worldgen';

/** Blocks the dead can claw through. Stone, brick and anything harder holds. */
export const WEAK = new Uint8Array(256);
for (const id of [
  B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SNOW, B.SNOWY, B.ICE, B.GRAVE_SOIL, B.ASH, B.CACTUS,
  B.OAK_LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.CRIMSON_LOG, B.PALE_LOG, B.OAK_PLANKS, B.OAK_PLANKS + 1, B.OAK_PLANKS + 2, B.DARK_PLANKS, B.BOOKSHELF,
  B.OAK_LEAVES, B.BIRCH_LEAVES, B.SPRUCE_LEAVES, B.CRIMSON_LEAVES, B.PALE_LEAVES,
  B.blockId('glass'), B.PAPER_SCREEN, B.CURSED_CLOTH, B.LAMP,
]) WEAK[id] = 1;
for (let id = B.WOOL_WHITE; id <= B.WOOL_BLACK; id++) WEAK[id] = 1;

/** How much worse the land itself is, by biome. */
const LAND: Record<(typeof BIOMES)[number], number> = {
  'Ink Sea': 0, 'Black Shore': 3, 'Ashen Meadow': 0, 'Crimson Wood': 4, 'Pale Orchard': 2, 'Bone Desert': 7,
  'Glass Tundra': 6, 'Storm Plateau': 8, 'Scorched Reach': 9, 'Nameless Waste': 11, 'Meridian Scar': 14,
};
const BASE = 40, WALLS = 26, ROOF = 12, LIGHT = 10, RISE = 6, MOAT = 6;
const RAYS = 16, WALL_REACH = 8;

/** The word for a score. */
export const safetyWord = (score: number): Safety['word'] => (score >= 72 ? 'Hidden' : score >= 52 ? 'Quiet' : score >= 30 ? 'Exposed' : 'Hunted');

/**
 * Judges a hearth the way the dead would: how easy it is to find, and how hard to get into.
 * Everything it counts can be seen and changed by the player. A few thousand block reads, so call it now and then.
 */
export function assess(ctx: Ctx, x: number, y: number, z: number): Safety {
  const { world } = ctx, gen = world.gen, fixes: [number, string][] = [];
  let score = BASE;

  // --- Where it is ---
  const home = gen.structures.spawn, far = Math.hypot(x - home.x, z - home.z), wild = Math.min(5, Math.floor(far / 170)) * 5;
  score -= wild;
  if (wild >= 10) fixes.push([wild * 0.6, 'a spot nearer the Last Lantern']);
  const col = gen.column(x, z), road = col.road < 6 ? 14 : col.road < 16 ? 7 : 0;
  score -= road;
  if (road) fixes.push([road, 'more distance from the road']);
  const land = LAND[BIOMES[col.biome]] ?? 0;
  score -= land;
  if (land >= 6) fixes.push([land * 0.7, `calmer land than the ${BIOMES[col.biome]}`]);
  for (const s of ctx.sites(x, z, 50)) {
    if (s.kind === 'sanctuary' || s.kind === 'shrine') continue;
    const edge = Math.hypot(s.x - x, s.z - z) - s.radius, cost = s.kind === 'landmark' ? (edge < 30 ? 6 : 0) : 12;
    if (!cost) continue;
    score -= cost;
    fixes.push([cost, `more distance from ${s.name}`]);
    break;
  }
  // High ground and water both slow them down.
  let ground = 0, wet = 0, seen = 0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, sx = Math.floor(x + 0.5 + Math.cos(a) * 9), sz = Math.floor(z + 0.5 + Math.sin(a) * 9);
    if (!world.isReady(sx, sz)) continue;
    const top = world.topSolid(sx, sz);
    seen++; ground += top;
    if (B.waterLevel(world.get(sx, top + 1, sz)) > 0) wet++;
  }
  if (seen) {
    const rise = y - 1 - ground / seen;
    score += rise >= 4 ? RISE : rise >= 2 ? RISE / 2 : 0;
    if (wet / seen >= 0.4) score += MOAT;
  }

  // --- How it is built ---
  let held = 0, weak = 0;
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    for (let h = 0; h < 2; h++) for (let r = 1; r <= WALL_REACH; r++) {
      const id = world.get(Math.floor(x + 0.5 + dx * r), y + h, Math.floor(z + 0.5 + dz * r));
      if (id <= 0 || !B.SOLID[id]) continue;
      if (WEAK[id]) weak++; else held++;
      break;
    }
  }
  const rays = RAYS * 2, closed = (held + weak) / rays;
  score += ((held + weak * 0.5) / rays) * WALLS;
  if (closed < 0.85) fixes.push([(1 - closed) * WALLS, 'walls all around it']);
  if (weak) fixes.push([(weak / rays) * WALLS * 0.5, 'stone walls instead of dirt or wood']);

  let roofed = 0;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    for (let up = 2; up <= 8; up++) if (world.isSolid(x + dx, y + up, z + dz)) { roofed++; break; }
  }
  score += (roofed / 25) * ROOF;
  if (roofed < 20) fixes.push([(1 - roofed / 25) * ROOF, 'a roof']);

  let lamps = 0;
  for (let dy = -2; dy <= 5 && lamps < 4; dy++) for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) {
    const id = world.get(x + dx, y + dy, z + dz);
    if (id > 0 && B.EMIT[id] && !B.isFurniture(id)) lamps++;
  }
  score += Math.min(4, lamps) * (LIGHT / 4);
  if (lamps < 4) fixes.push([(4 - Math.min(4, lamps)) * (LIGHT / 4), lamps ? 'more lanterns or torches' : 'lanterns or torches nearby']);

  score = Math.round(Math.max(0, Math.min(100, score)));
  fixes.sort((a, b) => b[0] - a[0]);
  return { score, word: safetyWord(score), fixes: fixes.filter((f) => f[0] >= 2).slice(0, 2).map((f) => f[1]) };
}
