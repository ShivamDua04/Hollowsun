import type { Ctx, ItemId, RpgApi } from '../core/contract';

/** Workshop features the items system adds to the shared contract. */
interface Workshop {
  enchantNeeds(slot: number, enchantId: string): { id: ItemId; count: number }[];
  enchantSlots(slot: number): number;
  weaponDamage(slot: number, level?: number): number;
  salvageValue(slot: number): number;
  salvage(slot: number): boolean;
  sort(): void;
}
export type Rpg = RpgApi & Partial<Workshop>;
export const rpgOf = (ctx: Ctx) => ctx.rpg as Rpg;
