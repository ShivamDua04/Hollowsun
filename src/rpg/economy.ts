import type { ItemId, Rarity, SovereignId } from '../core/contract';

/**
 * Every number that sets the pace of the game. `rpg.test.mjs` plays three simulated hours
 * against these and checks that something new arrives at least every ten minutes.
 */
export const MAX_LEVEL = 60;
/** Highest + on a first walk. Each New Game+ walk lets the forge go one further, up to FORGE_CAP. */
export const MAX_WEAPON_LEVEL = 10;
export const FORGE_CAP = 12;
export const forgeCap = (cycle: number) => Math.min(FORGE_CAP, MAX_WEAPON_LEVEL + cycle);

const round5 = (n: number) => Math.round(n / 5) * 5;

export const xpForLevel = (level: number) => round5(70 + 52 * (level - 1) + 4.6 * (level - 1) ** 2);

/** Damage multiplier from forging. The combat system applies it from the stack's level; here it is only for previews and tests. */
export const weaponPower = (level: number) => 1 + level * 0.15;

export const UPGRADE_DISCOUNT = 0.5;
export const upgradeAsh = (level: number) => round5(72 * (level + 1) ** 1.62);
export function upgradeNeeds(level: number): { id: ItemId; count: number }[] {
  const needs = [{ id: 'hollow-iron', count: 1 + Math.ceil(level * 0.8) }];
  if (level >= 3) needs.push({ id: 'bone-shard', count: level });
  if (level >= 5) needs.push({ id: 'blood-amber', count: level - 3 });
  if (level >= 7) needs.push({ id: 'sun-splinter', count: level - 6 });
  if (level >= MAX_WEAPON_LEVEL - 1) needs.push({ id: 'sun-shard', count: level - MAX_WEAPON_LEVEL + 2 });
  return needs;
}

/** `others` is how many different enchantments the weapon already holds. */
export const enchantAsh = (nextLevel: number, others: number, base: number) => round5(base * nextLevel ** 1.8 * (1 + others * 0.5));
export const enchantReagents = (nextLevel: number) => nextLevel * 2;

const ENCHANT_SLOTS: Record<Rarity, number> = { common: 1, rare: 2, cursed: 3, sovereign: 3 };
/** Half-way up the forge ladder a weapon opens one more slot. */
export const enchantSlots = (rarity: Rarity, weaponLevel: number) => ENCHANT_SLOTS[rarity] + (weaponLevel >= 5 ? 1 : 0);

export const tierScale = (tier: number) => 1 + (tier - 1) * 0.4;
/** Ash grows more slowly than experience, or the last third of the game has nothing left to buy. */
export const ashScale = (tier: number) => 1 + (tier - 1) * 0.16;

export const SOVEREIGN_REWARD: Record<SovereignId, { xp: number; ash: number }> = {
  kagerou: { xp: 450, ash: 350 }, raijuna: { xp: 850, ash: 500 }, goroth: { xp: 1400, ash: 700 },
  shiora: { xp: 2100, ash: 900 }, nihil: { xp: 3000, ash: 1200 }, vey: { xp: 5000, ash: 2500 },
};

export const RARITY_COLOR: Record<Rarity, number> = { common: 0xcfc4b0, rare: 0x6fa8ff, cursed: 0xb44dff, sovereign: 0xffa53a };
/** Ash returned when a chest rolls something the player already owns. */
export const DUPLICATE_ASH: Record<Rarity, number> = { common: 60, rare: 140, cursed: 260, sovereign: 500 };

/** Ash for breaking down what you no longer need. Forged levels return a third of their price. */
export const SALVAGE: Record<Rarity, number> = { common: 15, rare: 60, cursed: 120, sovereign: 200 };
export function salvageAsh(kind: string, rarity: Rarity, count: number, weaponLevel: number) {
  if (kind === 'block' || kind === 'furniture') return 0;
  if (kind === 'material' || kind === 'consumable') return count * (rarity === 'common' ? 1 : 6);
  let forged = 0;
  for (let l = 0; l < weaponLevel; l++) forged += upgradeAsh(l) / 3;
  return Math.round(SALVAGE[rarity] + forged);
}
