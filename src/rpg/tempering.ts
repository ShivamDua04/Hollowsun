import type { Element, ItemStack, RpgApi } from '../core/contract';

/** How far a weapon looks forged: plain, lit edge (+3), written on (+6), burning (+10). */
export type Temper = 0 | 1 | 2 | 3;
export const TEMPERS = [3, 6, 10] as const;
export const temper = (level = 0): Temper => TEMPERS.filter((l) => level >= l).length as Temper;

/** What the smith promises at each of them. */
export const TEMPER_LOOK: Record<(typeof TEMPERS)[number], string> = {
  3: 'the edge takes light', 6: 'words rise in the blade', 10: 'it burns and does not go out',
};
/** The next change of look, or null at the end of the road. */
export function nextTemper(level = 0) { const at = TEMPERS.find((l) => l > level); return at ? { at, look: TEMPER_LOOK[at] } : null; }

/** What the streak behind a swing looks like: brightness, how long it lingers, how far past the tip it reaches. */
export const TRAIL: Record<Temper, { boost: number; linger: number; reach: number }> = {
  0: { boost: 1.5, linger: 1, reach: 1 }, 1: { boost: 1.9, linger: 1.15, reach: 1.02 }, 2: { boost: 2.4, linger: 1.35, reach: 1.06 }, 3: { boost: 3.1, linger: 1.6, reach: 1.12 },
};

/** The element a weapon burns in: its first inscription, or what it was made of. Null for plain steel. */
export function edgeElement(rpg: RpgApi, s: ItemStack | null): Element | null {
  if (!s) return null;
  const first = s.enchants?.[0]?.id, own = rpg.items.get(s.id)?.weapon?.element;
  return (first && rpg.enchants.find((e) => e.id === first)?.element) || (own && own !== 'steel' ? own : null);
}
