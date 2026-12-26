import type { Ctx } from '../../core/contract';
import { found, foundCount } from '../../combat/reactions/discovery';
import { GLYPHS, glyphSvg } from '../../combat/reactions/glyphs';
import { REACTIONS } from '../../combat/reactions/table';
import { el, hex } from '../dom';
import { elementColor, elementIcon } from '../icons';

const QUESTION = 'M18 22 C18 4 46 4 46 22 C46 34 36 32 36 42 L28 42 C28 28 38 30 38 22 C38 14 26 14 26 22Z M28 48 L36 48 L36 57 L28 57Z';
const sign = (html: string, color: string) => { const e = el('div', { class: 'sign', html }); e.style.color = color; return e; };

/** Handbook page: what has been found, and a line to go on for the rest. */
export function reactionsPage(ctx: Ctx): HTMLElement[] {
  const n = foundCount(ctx);
  return [
    el('p', {}, 'Some elements answer each other. Leave a mark on an enemy with one, then hit it with another before the mark runs out. The signs over its head show what it carries, and for how long.'),
    el('p', 'goal', n === REACTIONS.length ? 'You have found all of them.' : `${n} of ${REACTIONS.length} found.`),
    el('div', 'stuff', ...REACTIONS.map((r) => found(ctx, r.id)
      ? el('div', 'thing', sign(elementIcon(r.element), elementColor(r.element)), el('div', {}, el('h4', {}, r.name), el('p', {}, `${r.recipe}. ${r.text}`), el('p', {}, r.use)))
      : el('div', 'thing unknown', sign(glyphSvg(QUESTION), '#8d8189'), el('div', {}, el('p', {}, r.hint))))),
    el('p', {}, 'The marks and where they come from:'),
    el('div', 'stuff', ...GLYPHS.map((g) => el('div', 'thing', sign(glyphSvg(g.path), hex(g.color)), el('div', {}, el('h4', {}, g.name), el('p', {}, `${g.from}.`))))),
    el('p', {}, 'A heavy cut is a held click, the last cut of a string, a plunge or a finishing move. Crescent and the other cleave rites count as well. Sovereigns react too, but less, and they need time to recover before they can be caught again.'),
  ];
}
