import type { ItemId, ItemStack } from '../../core/contract';
import { limit, plain } from '../inventory';

export type Slot = ItemStack | null;
export const BOX_SLOTS = 54;

/** Moves a stack, forge level and enchantments included. Returns false if any of it had to stay. New slots are sought from `start`. */
export function pour(from: Slot[], i: number, into: Slot[], start = 0): boolean {
  const s = from[i], max = s ? limit(s.id) : 0;
  if (!s) return true;
  if (max > 1 && plain(s)) for (const t of into) {
    if (t?.id !== s.id || !plain(t) || t.count >= max) continue;
    const n = Math.min(s.count, max - t.count);
    t.count += n; s.count -= n;
    if (s.count <= 0) { from[i] = null; return true; }
  }
  const late = into.indexOf(null, start), free = late >= 0 ? late : into.indexOf(null);
  if (free < 0) return false;
  into[free] = s; from[i] = null;
  return true;
}

export function countIn(slots: readonly Slot[], id: ItemId): number { let n = 0; for (const s of slots) if (s?.id === id) n += s.count; return n; }

/** Takes up to `count` and returns how many are still missing. */
export function drain(slots: Slot[], id: ItemId, count: number): number {
  for (let i = slots.length - 1; i >= 0 && count > 0; i--) {
    const s = slots[i];
    if (s?.id !== id) continue;
    const n = Math.min(count, s.count);
    s.count -= n; count -= n;
    if (s.count <= 0) slots[i] = null;
  }
  return count;
}
