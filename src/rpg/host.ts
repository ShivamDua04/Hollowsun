import type * as THREE from 'three';
import type { Ctx, RpgApi } from '../core/contract';
import type { PartialMods } from './mods';

/** What the parts of the item system need from each other beyond the public contract. */
export interface RpgHost extends RpgApi {
  /** Where the player last rested. */
  readonly home: THREE.Vector3 | null;
  /** Multiplier on what a flask heals. */
  readonly flaskPower: number;
  readonly flaskMax: number;
  /** Sovereigns defeated. */
  readonly slain: number;
  /** Timed bonus. Applying the same id again refreshes it and, up to `maxStacks`, stacks it. */
  buff(id: string, mods: PartialMods, seconds: number, maxStacks?: number): void;
  dropBuff(id: string): void;
  wears(charm: string): boolean;
  /** Level of an enchantment on the held weapon, 0 if absent. */
  heldEnchant(id: string): number;
}
export const host = (ctx: Ctx) => ctx.rpg as RpgHost;
