import { SOVEREIGNS, type Ctx, type SovereignId } from '../../core/contract';
import { HERALDS } from '../../actors/heralds/roster';
import { el } from '../dom';
import type { GuidePage } from './guide';

/** Handbook pages for the Heralds the player has heard of: the road ahead, or one already met. */
export function heraldPages(ctx: Ctx, known: readonly SovereignId[]): { name: string; pages: GuidePage[] }[] {
  const met = HERALDS.filter((h) => ctx.flags.has(`known:${h.kind}`) || known.includes(h.serves));
  if (!met.length) return [];
  return [{ name: 'Heralds', pages: met.map((h): GuidePage => ({ title: h.name, body: () => [
    el('p', 'goal', ctx.flags.has(`known:${h.kind}`) ? 'Silent now. It waits there again in the next cycle.' : `${h.title}. Waits at ${h.place}, on the road to ${SOVEREIGNS[h.serves].name}. A rehearsal for that court.`),
    ...h.tells.map((t) => el('p', {}, t)),
    el('p', {}, 'Like every court, it counts your cuts. Four in a row and it flares. Cut, then step out.'),
  ] })) }];
}
