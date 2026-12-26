import type { ItemId, Rarity, SovereignId } from '../core/contract';
import * as B from '../blocks';
import { CHARMS } from './charms';
import { blockItem } from './items';
import { ashScale, tierScale } from './economy';

export interface Drop { id: ItemId; count: number }
interface Entry { id: ItemId; chance: number; min?: number; max?: number; tier?: number }
interface Foe { xp: number; ash: number; drops: Entry[] }

const e = (id: ItemId, chance: number, min = 1, max = min, tier = 1): Entry => ({ id, chance, min, max, tier });

export const FOES: Record<string, Foe> = {
  husk: { xp: 10, ash: 6, drops: [e('bone-shard', 0.4), e('hollow-iron', 0.2), e('cinder', 0.15), e('ash-urn', 0.012)] },
  mawling: { xp: 6, ash: 3, drops: [e('bone-shard', 0.25), e('beast-sinew', 0.2), e('blood-amber', 0.05)] },
  wailer: { xp: 14, ash: 9, drops: [e('spirit-thread', 0.6, 1, 2), e('storm-glass', 0.14), e('frost-tear', 0.12, 1, 1, 3), e('dread-vial', 0.05)] },
  stalker: { xp: 18, ash: 12, drops: [e('void-silk', 0.14), e('beast-sinew', 0.35), e('blood-amber', 0.12), e('hollow-iron', 0.25), e('storm-tea', 0.05)] },
  paperwitch: { xp: 24, ash: 16, drops: [e('spirit-thread', 0.7, 1, 3), e('void-silk', 0.18), e('frost-tear', 0.12, 1, 1, 2), e('seers-ink', 0.08), e('dread-vial', 0.1)] },
  gravewarden: { xp: 55, ash: 40, drops: [e('hollow-iron', 1, 2, 4), e('ember-core', 0.45, 1, 2), e('gravesalt', 0.25), e('sun-splinter', 0.08, 1, 1, 2)] },
  boneknight: { xp: 65, ash: 45, drops: [e('bone-shard', 1, 2, 4), e('blood-amber', 0.5, 1, 2), e('hollow-iron', 0.7, 1, 3), e('storm-glass', 0.3), e('sun-splinter', 0.1, 1, 1, 2)] },
  dirgebearer: { xp: 280, ash: 220, drops: [e('spirit-thread', 1, 5, 8), e('frost-tear', 1, 2, 3), e('sun-splinter', 1, 1, 2)] },
  ironpilgrim: { xp: 320, ash: 260, drops: [e('hollow-iron', 1, 6, 9), e('ember-core', 1, 2, 4), e('sun-splinter', 1, 1, 2)] },
  manyhands: { xp: 360, ash: 300, drops: [e('bone-shard', 1, 6, 10), e('void-silk', 1, 2, 4), e('blood-amber', 1, 2, 3), e('sun-splinter', 1, 1, 2)] },
  'herald-ukon': { xp: 300, ash: 260, drops: [e('storm-glass', 1, 4, 6), e('spirit-thread', 1, 3, 5)] },
  'herald-tetsubin': { xp: 340, ash: 290, drops: [e('ember-core', 1, 4, 6), e('hollow-iron', 1, 5, 8)] },
  'herald-suzu': { xp: 380, ash: 320, drops: [e('frost-tear', 1, 4, 6), e('sun-splinter', 1, 1, 1)] },
  'herald-enso': { xp: 420, ash: 350, drops: [e('void-silk', 1, 4, 6), e('sun-splinter', 1, 1, 2)] },
  'herald-borrowed': { xp: 460, ash: 380, drops: [e('blood-amber', 1, 4, 6), e('sun-splinter', 1, 1, 2)] },
  ashdeer: { xp: 3, ash: 0, drops: [e('beast-sinew', 0.8, 1, 2)] },
  mournwolf: { xp: 12, ash: 5, drops: [e('beast-sinew', 0.5), e('bone-shard', 0.3), e('blood-amber', 0.05)] },
  gravecrow: { xp: 4, ash: 2, drops: [e('beast-sinew', 0.3), e('fox-coin', 0.01)] },
  emberfox: { xp: 6, ash: 0, drops: [e('ember-core', 0.9), e('cinder', 1, 1, 3)] },
};
export const DUNGEON_BOSSES = new Set(['dirgebearer', 'ironpilgrim', 'manyhands']);
/** One of each, on the road to each court. Not a source anybody should be sent to for materials. */
export const HERALD_KINDS = new Set(['herald-ukon', 'herald-tetsubin', 'herald-suzu', 'herald-enso', 'herald-borrowed']);
export const SOVEREIGN_DROPS: Record<SovereignId, Drop[]> = {
  kagerou: [{ id: 'blood-amber', count: 4 }, { id: 'spirit-thread', count: 6 }],
  raijuna: [{ id: 'storm-glass', count: 8 }, { id: 'spirit-thread', count: 4 }],
  goroth: [{ id: 'ember-core', count: 8 }, { id: 'hollow-iron', count: 10 }],
  shiora: [{ id: 'frost-tear', count: 8 }, { id: 'sun-splinter', count: 2 }],
  nihil: [{ id: 'void-silk', count: 8 }, { id: 'sun-splinter', count: 3 }],
  vey: [{ id: 'sun-splinter', count: 8 }],
};

/** What each depth of the world pays out, on top of what came before. */
const TIER_MATERIALS: ItemId[][] = [
  ['bone-shard', 'hollow-iron', 'spirit-thread', 'cinder', 'beast-sinew'],
  ['storm-glass', 'blood-amber', 'hollow-iron'], ['ember-core'], ['frost-tear'], ['void-silk'], ['sun-splinter'],
];
const CHEST_SUPPLIES: ItemId[] = ['dread-vial', 'crimson-tonic', 'gravesalt', 'storm-tea', 'cinder-pot', 'homeward-candle', 'seers-ink', 'frost-bell', 'ash-urn'];
const CHEST_WEAPONS: ItemId[] = ['twinfangs', 'widowpike', 'mournweight', 'lastharvest'];
const CHEST_GARBS: ItemId[] = ['crow-mantle', 'penitent-plate'];

export type ChestType = 'common' | 'rare' | 'cursed';
const CHESTS: Record<ChestType, { ash: number; materials: number; supplies: number; charm: number; weapon: number; garb: number; rarities: Rarity[] }> = {
  common: { ash: 30, materials: 2, supplies: 0.7, charm: 0.16, weapon: 0.05, garb: 0.04, rarities: ['common'] },
  rare: { ash: 70, materials: 4, supplies: 1, charm: 0.4, weapon: 0.25, garb: 0.25, rarities: ['common', 'rare'] },
  cursed: { ash: 130, materials: 5, supplies: 1, charm: 0.8, weapon: 0.35, garb: 0.5, rarities: ['rare', 'cursed'] },
};

/**
 * Every roll goes through here. Misses raise the odds of the next try, and a run of about
 * two and a half times the expected length always pays, so bad luck cannot stall anyone.
 */
export class Luck {
  /** Consecutive misses per table entry. Saved with the game. */
  misses: Record<string, number> = {};
  constructor(private random: () => number = Math.random) {}

  hit(key: string, chance: number): boolean {
    if (chance >= 1) return true;
    const missed = this.misses[key] ?? 0;
    if (missed + 1 >= 2.5 / chance || this.random() < chance * (1 + missed * chance * 0.6)) { delete this.misses[key]; return true; }
    this.misses[key] = missed + 1;
    return false;
  }
  between(min: number, max: number) { return min + Math.floor(this.random() * (max - min + 1)); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]; }
}

export const foeXp = (kind: string, tier: number) => Math.round((FOES[kind]?.xp ?? 0) * tierScale(tier));
export const foeAsh = (kind: string, tier: number) => Math.round((FOES[kind]?.ash ?? 0) * ashScale(tier));

export function rollFoe(kind: string, tier: number, bonus: number, luck: Luck): Drop[] {
  const out: Drop[] = [];
  for (const d of FOES[kind]?.drops ?? []) {
    if (tier < (d.tier ?? 1)) continue;
    if (luck.hit(`${kind}/${d.id}`, d.chance * (1 + bonus))) out.push({ id: d.id, count: luck.between(d.min ?? 1, d.max ?? 1) });
  }
  return out;
}

const materialsFor = (tier: number) => TIER_MATERIALS.slice(0, Math.max(1, tier)).flat();

/** A charm the player lacks from the given rarities, preferring the rarest, or null when they have them all. */
export function newCharm(rarities: readonly Rarity[], owns: (id: ItemId) => boolean, luck: Luck): ItemId | null {
  const pool = CHARMS.filter((c) => rarities.includes(c.rarity) && !c.herald && !owns(c.id));
  const best = pool.filter((c) => c.rarity === rarities[rarities.length - 1]);
  return pool.length ? luck.pick(best.length && luck.hit('charm/best', 0.65) ? best : pool).id : null;
}

export function rollChest(type: ChestType, tier: number, bonus: number, owns: (id: ItemId) => boolean, luck: Luck): { ash: number; drops: Drop[]; duplicate: Rarity | null } {
  // Past the second Sovereign even plain chests can hold rare charms, once the common ones run out.
  const c = CHESTS[type], rarities: Rarity[] = type === 'common' && tier >= 3 ? ['common', 'rare'] : c.rarities, drops: Drop[] = [], materials = materialsFor(tier);
  for (let i = 0; i < c.materials; i++) {
    // The first pick is always from the newest tier, so deeper chests feel deeper.
    const id = i === 0 ? luck.pick(TIER_MATERIALS[Math.min(tier, TIER_MATERIALS.length) - 1]) : luck.pick(materials);
    const n = luck.between(2, 3 + Math.floor(tier / 2)), same = drops.find((d) => d.id === id);
    if (same) same.count += n; else drops.push({ id, count: id === 'sun-splinter' ? 1 : n });
  }
  if (luck.hit(`chest/${type}/supply`, c.supplies)) drops.push({ id: luck.pick(CHEST_SUPPLIES), count: luck.between(1, 2) });
  let duplicate: Rarity | null = null;
  // Weapon and charm luck is shared by all chests, so opening small ones still builds towards something.
  if (luck.hit('chest/weapon', c.weapon * (1 + bonus))) {
    const left = CHEST_WEAPONS.filter((w) => !owns(w) && (w !== 'lastharvest' || type === 'cursed'));
    if (left.length) drops.push({ id: luck.pick(left), count: 1 }); else duplicate = 'rare';
  }
  const garbs = CHEST_GARBS.filter((g) => !owns(g));
  if (garbs.length && luck.hit('chest/garb', c.garb * (1 + bonus))) drops.push({ id: garbs[0], count: 1 });
  if (luck.hit('chest/charm', c.charm * (1 + bonus))) {
    const id = newCharm(rarities, owns, luck);
    if (id) drops.push({ id, count: 1 }); else duplicate = rarities[rarities.length - 1];
  }
  return { ash: Math.round(c.ash * ashScale(tier) * (0.85 + luck.between(0, 30) / 100)), drops, duplicate };
}

// --- Blocks -----------------------------------------------------------------

/** Ores turn into materials instead of themselves. */
const ORES: Record<number, Entry[]> = {
  [B.COAL_ORE]: [e('cinder', 1, 1, 3)],
  [B.IRON_ORE]: [e('hollow-iron', 1)],
  [B.GOLD_ORE]: [e('blood-amber', 1)],
  [B.DIAMOND_ORE]: [e('frost-tear', 1), e('storm-glass', 0.4)],
  [B.HOLLOW_ORE]: [e('hollow-iron', 1, 1, 2)],
  [B.SUNSHARD_ORE]: [e('sun-splinter', 1)],
  [B.STORM_CRYSTAL]: [e('storm-glass', 1)],
  [B.BLOOD_CRYSTAL]: [e('blood-amber', 1)],
};
/** Sometimes found inside natural blocks. Never in blocks the player placed. */
const FINDS: Record<number, Entry[]> = {
  [B.EMBER_ROCK]: [e('ember-core', 0.12), e('cinder', 0.3)],
  [B.BONE]: [e('bone-shard', 0.3)],
  [B.STORM_SLATE]: [e('storm-glass', 0.05)],
  [B.ICE]: [e('frost-tear', 0.07)],
  [B.FROST_BRICK]: [e('frost-tear', 0.05)],
  [B.VOID_STONE]: [e('void-silk', 0.05)],
  [B.PALE_LEAVES]: [e('spirit-thread', 0.06)],
  [B.CRIMSON_LEAVES]: [e('cinder', 0.04)],
  [B.GRAVE_SOIL]: [e('bone-shard', 0.05)],
  [B.ASH]: [e('cinder', 0.06)],
  [B.BLACKSTONE]: [e('cinder', 0.04), e('hollow-iron', 0.02)],
  [B.STONE]: [e('cinder', 0.04), e('hollow-iron', 0.02)],
};
const BECOMES: Record<number, number> = { [B.GRASS]: B.DIRT, [B.SNOWY]: B.DIRT };
const NOTHING = new Set([B.TALL_GRASS, B.DEAD_BUSH]);

/** True for blocks that hold more when natural, so placed ones must be remembered. */
export const hasFinds = (id: number) => id in FINDS;

export function rollBlock(id: number, placed: boolean, bonus: number, luck: Luck): Drop[] {
  const block = B.BLOCKS[id];
  if (!block?.category || block.shape === 'liquid' || NOTHING.has(id)) return [];
  const out: Drop[] = [], table = ORES[id] ?? (placed ? [] : FINDS[id] ?? []);
  if (!ORES[id]) out.push({ id: blockItem(BECOMES[id] ?? id), count: 1 });
  for (const d of table) if (luck.hit(`block${id}/${d.id}`, d.chance * (1 + bonus))) out.push({ id: d.id, count: luck.between(d.min ?? 1, d.max ?? 1) });
  return out;
}

/** Names of the blocks that hold an item, surest first. */
export const blockSources = (id: ItemId): string[] => [ORES, FINDS].flatMap((t) => Object.entries(t).flatMap(([b, l]) => l.filter((d) => d.id === id).map((d) => ({ name: B.BLOCKS[+b].name, chance: d.chance })))).sort((a, b) => b.chance - a.chance).map((x) => x.name);
export const inChests = (id: ItemId) => CHEST_SUPPLIES.includes(id) || CHEST_WEAPONS.includes(id) || CHEST_GARBS.includes(id) || TIER_MATERIALS.some((t) => t.includes(id));

/** Items the world hands out directly, for checking that every recipe can be made. */
export function worldSources(): Set<ItemId> {
  const out = new Set<ItemId>([...CHEST_SUPPLIES, ...CHEST_WEAPONS, ...CHEST_GARBS, ...TIER_MATERIALS.flat(), 'sun-shard']);
  for (const f of Object.values(FOES)) for (const d of f.drops) out.add(d.id);
  for (const list of Object.values(SOVEREIGN_DROPS)) for (const d of list) out.add(d.id);
  for (const c of CHARMS) if (c.rarity !== 'sovereign') out.add(c.id);
  for (const b of B.BLOCKS) if (b?.category === 'Nature' && !ORES[b.id]) out.add(blockItem(BECOMES[b.id] ?? b.id));
  // Filed under building or decoration, but found growing or lying in the wild.
  for (const id of [B.BLACKSTONE, B.SPIDER_LILY, B.PALE_REED]) out.add(blockItem(id));
  return out;
}
