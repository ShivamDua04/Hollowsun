import type { ItemId, ItemStack } from '../core/contract';
import { FLASK } from './consumables';
import { ITEMS } from './items';

export const HOTBAR = 9, SLOTS = 36;
type Slot = ItemStack | null;

export const limit = (id: ItemId) => ITEMS.get(id)?.stack ?? 1;
/** Stacks merge only if nothing on them would be lost. */
export const plain = (s: ItemStack) => !s.level && !s.enchants?.length;
/** Things you reach for go to the hotbar first; the rest goes straight to the bag. */
const handy = (id: ItemId) => { const k = ITEMS.get(id)?.kind; return k === 'weapon' || k === 'tool' || k === 'consumable' || k === 'block' || k === 'furniture'; };

/** Slot arithmetic with no side effects, so it can be tested on its own. */
export class Inventory {
  readonly slots: Slot[] = Array<Slot>(SLOTS).fill(null);

  count(id: ItemId) { let n = 0; for (const s of this.slots) if (s?.id === id) n += s.count; return n; }

  /** How many of an item would still fit. */
  room(id: ItemId) {
    const max = limit(id);
    let n = 0;
    for (const s of this.slots) { if (!s) n += max; else if (s.id === id && plain(s)) n += Math.max(0, max - s.count); }
    return n;
  }

  /** Adds as many as fit and returns how many did not. */
  add(id: ItemId, count: number): number {
    const max = limit(id);
    if (max > 1) for (const s of this.slots) {
      if (count <= 0) return 0;
      if (s?.id !== id || !plain(s) || s.count >= max) continue;
      const n = Math.min(count, max - s.count);
      s.count += n; count -= n;
    }
    while (count > 0) {
      const i = this.freeSlot(handy(id));
      if (i < 0) return count;
      const n = Math.min(count, max);
      this.slots[i] = { id, count: n }; count -= n;
    }
    return 0;
  }

  freeSlot(hotbarFirst: boolean) {
    const bag = this.slots.indexOf(null, HOTBAR);
    if (!hotbarFirst && bag >= 0) return bag;
    return this.slots.indexOf(null);
  }

  /** All or nothing. Drains `prefer` first, then the bag from the end, so the hotbar stays stocked. */
  take(id: ItemId, count: number, prefer: number): boolean {
    if (count <= 0) return true;
    if (this.count(id) < count) return false;
    const drain = (i: number) => {
      const s = this.slots[i];
      if (s?.id !== id || count <= 0) return;
      const n = Math.min(count, s.count);
      s.count -= n; count -= n;
      if (s.count <= 0 && id !== FLASK) this.slots[i] = null;
    };
    drain(prefer);
    for (let i = SLOTS - 1; i >= 0; i--) drain(i);
    this.refill(prefer, id);
    return true;
  }

  /** Pulls the next stack into a slot that just ran out, so building does not stop. */
  refill(slot: number, id: ItemId) {
    if (this.slots[slot]) return;
    const next = this.slots.findIndex((s, i) => i >= HOTBAR && s?.id === id);
    if (next >= 0) { this.slots[slot] = this.slots[next]; this.slots[next] = null; }
  }

  move(from: number, to: number) {
    const a = this.slots[from], b = this.slots[to];
    if (from === to || a === undefined || b === undefined || !a) return;
    const max = limit(a.id);
    if (b && b.id === a.id && max > 1 && plain(a) && plain(b) && b.count < max) {
      const n = Math.min(a.count, max - b.count);
      b.count += n; a.count -= n;
      if (a.count <= 0) this.slots[from] = null;
      return;
    }
    this.slots[from] = b; this.slots[to] = a;
  }

  /** Merges stacks and orders the bag by kind. The hotbar is left alone. */
  sort() {
    const order = ['weapon', 'charm', 'consumable', 'tool', 'material', 'key', 'furniture', 'block'];
    const bag = this.slots.splice(HOTBAR).filter((s): s is ItemStack => !!s);
    const merged: ItemStack[] = [];
    for (const s of bag) {
      const max = limit(s.id);
      for (const m of merged) if (m.id === s.id && max > 1 && plain(m) && plain(s) && m.count < max) { const n = Math.min(s.count, max - m.count); m.count += n; s.count -= n; }
      if (s.count > 0) merged.push(s);
    }
    const rank = (s: ItemStack) => order.indexOf(ITEMS.get(s.id)?.kind ?? 'block');
    merged.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
    this.slots.push(...merged, ...Array<Slot>(SLOTS - HOTBAR - merged.length).fill(null));
  }
}
