import type { GarbId, ItemStack, PlayerStats, WeaponId } from '../core/contract';
import { CHARM_BY_ID, type Condition } from './charms';
import { ENCHANT_BY_ID } from './enchants';
import { GARB_BY_ID } from './garbs';
import { WEAPONS } from './items';
import { addMods, clearMods, noMods, type Mods, type PartialMods } from './mods';
import { SKILLS } from './skills';

export interface Buff { mods: PartialMods; left: number; stacks: number }
export interface StatSource {
  level: number;
  slain: number;
  held: ItemStack | null;
  charms: readonly (ItemStack | null)[];
  garb: GarbId;
  buffs: ReadonlyMap<string, Buff>;
  rank(skill: string): number;
  is(c: Condition): boolean;
}

export const newStats = (): PlayerStats => ({ maxHp: 100, maxDread: 100, maxStamina: 100, attack: 1, rite: 1, defense: 1, speed: 1, critChance: 0.05, critDamage: 1.5, dreadGain: 1, lifesteal: 0 });

const scratch = noMods();

/** Totals everything into `mods` and `out`. Runs several times a second, so it allocates nothing. */
export function computeStats(s: StatSource, out: PlayerStats, mods: Mods = scratch) {
  clearMods(mods);
  for (const k of SKILLS) { const r = k.mods ? s.rank(k.id) : 0; if (r) addMods(mods, k.mods!, r); }
  for (const c of s.charms) {
    const d = c && CHARM_BY_ID.get(c.id);
    if (!d) continue;
    if (d.mods) addMods(mods, d.mods);
    if (d.when && s.is(d.when.is)) addMods(mods, d.when.mods);
  }
  const garb = GARB_BY_ID.get(s.garb);
  if (garb?.mods) addMods(mods, garb.mods);
  for (const b of s.buffs.values()) addMods(mods, b.mods, b.stacks);
  const weapon = s.held && WEAPONS[s.held.id as WeaponId];
  let bond = 1;
  if (weapon) {
    if (weapon.mods) addMods(mods, weapon.mods);
    if (s.held!.enchants) for (const e of s.held!.enchants) { const d = ENCHANT_BY_ID.get(e.id); if (d?.mods) addMods(mods, d.mods, e.level); }
    // Forge levels are left out on purpose: the combat system reads those from the stack itself.
    if (s.held!.id === 'gravebrand') bond = 1 + s.slain * 0.07;
  }
  const grown = s.level - 1;
  out.maxHp = Math.max(1, Math.round((100 + grown * 5 + mods.maxHp) * Math.max(0.2, 1 + mods.maxHpPct)));
  out.maxDread = Math.round(100 + mods.maxDread);
  out.maxStamina = Math.round(100 + Math.min(40, grown) + mods.maxStamina);
  out.attack = (1 + grown * 0.015 + mods.attack) * bond;
  out.rite = 1 + grown * 0.035 + mods.rite;
  out.defense = Math.max(0.3, 1 + grown * 0.012 + mods.defense);
  out.speed = Math.min(1.6, 1 + mods.speed);
  out.critChance = Math.min(0.8, 0.05 + mods.critChance);
  out.critDamage = 1.5 + mods.critDamage;
  out.dreadGain = 1 + mods.dreadGain;
  out.lifesteal = Math.min(0.2, mods.lifesteal);
}
