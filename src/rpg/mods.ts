/** Everything a skill, charm, enchantment, weapon or tonic can change. All values add up. */
export interface Mods {
  maxHp: number; maxHpPct: number; maxDread: number; maxStamina: number;
  attack: number; rite: number; defense: number; speed: number;
  critChance: number; critDamage: number; dreadGain: number; lifesteal: number;
  /** Extra ash and xp from kills, and better odds on drops. */
  ash: number; xp: number; luck: number;
  /** Blocks added to the pickup range. */
  magnet: number;
  flasks: number; flaskHeal: number; airJumps: number;
}
export type ModKey = keyof Mods;
export type PartialMods = Readonly<Partial<Mods>>;

export const noMods = (): Mods => ({
  maxHp: 0, maxHpPct: 0, maxDread: 0, maxStamina: 0, attack: 0, rite: 0, defense: 0, speed: 0,
  critChance: 0, critDamage: 0, dreadGain: 0, lifesteal: 0, ash: 0, xp: 0, luck: 0, magnet: 0, flasks: 0, flaskHeal: 0, airJumps: 0,
});
const KEYS = Object.keys(noMods()) as ModKey[];

export function clearMods(m: Mods) { for (const k of KEYS) m[k] = 0; }
export function addMods(total: Mods, m: PartialMods, times = 1) {
  for (const k of KEYS) { const v = m[k]; if (v !== undefined) total[k] += v * times; }
}
