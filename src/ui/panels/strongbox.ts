import type { Ctx, ItemStack } from '../../core/contract';
import { button, el } from '../dom';
import { itemCard, nameOf } from './items';

/** The open strongbox on the left, the bag on the right. One click moves a stack across. */
export class StrongboxPanel {
  readonly root = el('div', 'strongbox');
  private info = el('div', 'info'); private count = el('small');
  private cells: { el: HTMLElement; stack: () => ItemStack | null }[] = [];

  constructor(private ctx: Ctx) {
    const home = ctx.rpg.homestead, { slots } = ctx.rpg, box = home.box?.slots ?? [];
    const grid = (cls: string, from: number, to: number, stack: (i: number) => ItemStack | null, move: (i: number) => void) => {
      const g = el('div', cls);
      for (let i = from; i < to; i++) g.append(this.cell(() => stack(i), () => move(i)));
      return g;
    };
    const stored = (i: number) => box[i] ?? null, own = (i: number) => slots[i];
    this.root.append(
      el('div', 'half',
        el('div', 'bag-head', el('h2', {}, 'In the strongbox ', this.count), button(el('span', {}, 'Take all'), 'small', () => { home.unstashAll(); this.moved(); })),
        grid('grid inside', 0, box.length, stored, (i) => home.unstash(i)),
        el('p', 'hint', home.box?.linked ? 'Close enough to your hearth. Any forge or altar can use what is in here.' : 'Too far from a burning hearth. Within 16 blocks of one, any forge or altar can use what is in here.')),
      el('div', 'half',
        el('div', 'bag-head', el('h2', {}, 'What you carry'), button(el('span', {}, 'Store all materials'), 'small', () => { home.stashMaterials(); this.moved(); })),
        grid('grid', 9, slots.length, own, (i) => home.stash(i)), el('h4', {}, 'In reach'), grid('grid hot', 0, 9, own, (i) => home.stash(i)), this.info));
    this.paint();
    this.describe(null);
  }

  private cell(stack: () => ItemStack | null, move: () => void) {
    const e = el('button', { class: 'slot', attr: { type: 'button' }, on: { click: () => { if (stack()) { move(); this.moved(); this.describe(stack()); } }, pointerenter: () => this.describe(stack()), focus: () => this.describe(stack()) } });
    this.cells.push({ el: e, stack });
    return e;
  }

  private moved() { this.ctx.audio.sfx('strongbox', { volume: 0.7 }); this.paint(); }

  private describe(s: ItemStack | null) { this.info.replaceChildren(s ? itemCard(this.ctx, s) : el('p', 'empty', 'Click a stack to move it to the other side.')); }

  private paint() {
    const { rpg } = this.ctx, box = rpg.homestead.box?.slots ?? [];
    this.count.textContent = `${box.filter((s) => s).length}/${box.length}`;
    for (const { el: e, stack } of this.cells) {
      const s = stack();
      e.dataset.rarity = s ? rpg.items.get(s.id)?.rarity ?? 'common' : '';
      e.setAttribute('aria-label', s ? `${nameOf(this.ctx, s)}, ${s.count}` : 'Empty slot');
      e.classList.toggle('bare', !s); e.classList.toggle('empty', s?.count === 0);
      e.replaceChildren(...(s ? [el('img', { attr: { src: rpg.icon(s.id), alt: '', draggable: 'false' } }), ...(s.count !== 1 ? [el('b', {}, String(s.count))] : [])] : []));
    }
  }
}
