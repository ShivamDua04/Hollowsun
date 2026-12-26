import type { Ctx } from '../../core/contract';
import { census } from '../../rpg/home/people/folk';
import { el } from '../dom';
import type { GuidePage } from './guide';

const text = (t: string) => el('p', {}, t);
const rows = (list: [string, string][]) => el('dl', 'moves', ...list.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));

/** Handbook: the living who can come home, and what they need and give. */
export function folkPage(ctx: Ctx): GuidePage {
  return { title: 'People at your hearth', body: () => {
    const met = census.view();
    return [
      text('A few people have lived through the ninety-nine days by hiding. You meet them in dungeons you clear, at road lanterns and on the land. Talk to them, and if your hearth has what they need, they come and live at it.'),
      text('Everyone needs a bedroll of their own near the fire. Each also wants one thing more: a workbench, a roof, light, walls, a strongbox, or a hearth that is Quiet. Until they have it, they live there but do not help.'),
      ...(met.length ? [el('dl', 'moves', ...met.map((p) => el('div', {}, el('dt', {}, p.name), el('dd', {}, `${p.role}. ${p.where}. ${p.gift} ${p.wants}`))))] : [el('p', 'goal', 'You have not met anyone yet.')]),
      text('They work by day and sleep at night. Each has one errand for you. When the dead raid, the brave ones fight beside you and the rest hide.'),
      text(ctx.stakes.difficulty === 'hard'
        ? 'If a raid puts the fire out, nobody dies. The brave are hurt for a while. The rest run to the Last Lantern, and on Hard they stay there until you go and ask them home.'
        : 'If a raid puts the fire out, nobody dies. The brave are hurt for a while, and the rest run to the Last Lantern and come back once the fear wears off.'),
    ];
  } };
}

/** Handbook: eclipse nights. */
export function eclipsePage(): GuidePage {
  return { title: 'Eclipse nights', body: () => [
    text('Once the first Sovereign is dead, the sun sometimes bleeds for a whole night. About one night in every two or three. Vey warns you first, and the sky turns red.'),
    rows([['The dead', 'More of them, one step stronger, and always hunting'], ['Red-eyed elites', 'Two walk at a time, trailing red sparks. Each carries Eclipse Glass'], ['The red cache', 'Marked on your map and compass, with a pillar of red light over it. It is guarded, and it is gone at dawn'], ['Spoils', 'More ash, more experience and better drops from everything until dawn'], ['Home', 'Raids come three times as often']]),
    text('Eclipse Glass falls only on these nights. Hesk, Sabi and Pell at your hearth can use it.'),
  ] };
}
