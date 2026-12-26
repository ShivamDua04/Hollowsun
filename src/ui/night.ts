import type { Ctx, UiHooks } from '../core/contract';
import { DIFFICULTIES, RULES } from '../core/stakes';
import { clock, readRecords, recordKey } from '../modes/trial';
import { button, el } from './dom';

/** The Long Night page of the menu: best times so far, and the way in. Filled again each time it opens. */
export function fillNight(page: HTMLElement, ctx: Ctx, hooks: UiHooks, back: HTMLElement) {
  const r = readRecords(), time = (s: number | undefined) => (s === undefined ? 'Not yet' : clock(s));
  page.replaceChildren(
    el('p', {}, 'Every Sovereign again, one after another, on the build you carry now. Up to three flasks to start, one more after each fight. The clock runs only while something is trying to kill you.'),
    el('p', 'hint', 'Nothing here touches your story or your save. Only the times are kept.'),
    el('dl', 'records', ...DIFFICULTIES.map((d) => el('div', { class: d === ctx.stakes.difficulty ? 'on' : '' }, el('dt', {}, RULES[d].name), el('dd', {}, time(r.best[recordKey(d, false)])), el('dd', {}, `With the Heralds  ${time(r.best[recordKey(d, true)])}`)))),
    ...(r.title ? [el('p', 'goal', `Title earned: ${r.title}`)] : []),
    el('div', 'pair', button(el('span', {}, 'Begin the night'), 'act', () => hooks.night({ heralds: false })), button(el('span', {}, 'With the Heralds'), 'act', () => hooks.night({ heralds: true }))),
    back,
  );
}
