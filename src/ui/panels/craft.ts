import type { Ctx, Recipe } from '../../core/contract';
import { button, el } from '../dom';
import { elementColor } from '../icons';
import { costRow, itemCard, nameOf, roman } from './items';

/** Recipes for one station. Ones you can make now come first. */
export function recipeList(ctx: Ctx, station: Recipe['station'], after: () => void): HTMLElement {
  const box = el('div', 'recipes');
  const all = ctx.rpg.recipes.filter((r) => r.station === station && (r.unlocked?.(ctx) ?? true));
  const able = new Map(all.map((r) => [r.id, ctx.rpg.canCraft(r)]));
  for (const r of all.sort((a, b) => +able.get(b.id)! - +able.get(a.id)!)) {
    const def = ctx.rpg.items.get(r.out.id), ok = able.get(r.id)!;
    const b = button([el('img', { attr: { src: ctx.rpg.icon(r.out.id), alt: '' } }), el('div', {}, el('h4', {}, `${def?.name ?? r.out.id}${r.out.count > 1 ? ` x${r.out.count}` : ''}`), costRow(ctx, r.needs))], `recipe${ok ? '' : ' off'}`, () => {
      if (ctx.rpg.craft(r.id)) { ctx.audio.sfx('craft'); after(); } else ctx.audio.sfx('denied');
    }, { 'data-rarity': def?.rarity ?? 'common', title: def?.description ?? '' });
    box.append(b);
  }
  if (!all.length) box.append(el('p', 'empty', station === 'hand' ? 'Nothing you can make with your hands yet.' : 'Nothing to make here yet.'));
  return box;
}

const weapons = (ctx: Ctx) => ctx.rpg.slots.map((s, i) => ({ s, i })).filter(({ s }) => s && ctx.rpg.items.get(s.id)?.kind === 'weapon');

/** Shared frame of the forge and the altar: your weapons, the work, and what can be made. */
function bench(ctx: Ctx, chosen: number, choose: (i: number) => void, middle: (slot: number) => HTMLElement, side: HTMLElement): HTMLElement {
  const list = weapons(ctx), slot = list.some((w) => w.i === chosen) ? chosen : list[0]?.i ?? -1;
  return el('div', 'bench',
    el('div', 'arms', el('h2', {}, 'Your arms'), ...list.map(({ s, i }) => button([el('img', { attr: { src: ctx.rpg.icon(s!.id), alt: '' } }), el('span', {}, nameOf(ctx, s!))], `arm${i === slot ? ' on' : ''}`, () => choose(i), { 'data-rarity': ctx.rpg.items.get(s!.id)!.rarity })), list.length ? null : el('p', 'empty', 'You have nothing sharp.')),
    slot >= 0 ? middle(slot) : el('div', 'work', el('p', 'empty', 'Bring a weapon.')), side);
}

export class Forge {
  readonly root = el('div'); private slot = this.ctx.rpg.selected;
  constructor(private ctx: Ctx) { this.paint(); }
  private paint() {
    const { ctx } = this, again = () => this.paint();
    this.root.replaceChildren(bench(ctx, this.slot, (i) => { this.slot = i; again(); }, (slot) => {
      const s = ctx.rpg.slots[slot]!, cost = ctx.rpg.upgradeCost(slot), top = !cost.ash && !cost.needs.length;
      const ok = !top && ctx.rpg.ash >= cost.ash && cost.needs.every((n) => ctx.rpg.count(n.id) >= n.count);
      return el('div', 'work', itemCard(ctx, s), top ? el('p', 'hint', 'This blade cannot be made any better. You can.') : el('div', 'step', el('h4', {}, `Temper to +${(s.level ?? 0) + 1}`), costRow(ctx, cost.needs, cost.ash)),
        top ? null : button(el('span', {}, ok ? 'Strike' : 'Not enough'), `act${ok ? '' : ' off'}`, () => { if (ctx.rpg.upgradeWeapon(slot)) { ctx.audio.sfx('craft'); again(); } else ctx.audio.sfx('denied'); }));
    }, el('div', 'side', el('h2', {}, 'Forge'), recipeList(ctx, 'forge', again))));
  }
}

export class Altar {
  readonly root = el('div'); private slot = this.ctx.rpg.selected;
  constructor(private ctx: Ctx) { this.paint(); }
  private paint() {
    const { ctx } = this, again = () => this.paint();
    this.root.replaceChildren(bench(ctx, this.slot, (i) => { this.slot = i; again(); }, (slot) => {
      const s = ctx.rpg.slots[slot]!;
      const list = ctx.rpg.enchants.map((e) => {
        const now = s.enchants?.find((x) => x.id === e.id)?.level ?? 0, full = now >= e.maxLevel, cost = ctx.rpg.enchantCost(slot, e.id), ok = !full && ctx.rpg.ash >= cost;
        const b = button([el('i', 'dot'), el('div', {}, el('h4', {}, `${e.name} ${roman(Math.min(e.maxLevel, now + 1))}`), el('p', {}, e.description)), el('b', ok || full ? '' : 'short', full ? 'Bound' : `${cost} ash`)], `rune${ok ? '' : ' off'}${now ? ' bound' : ''}`, () => {
          if (ctx.rpg.enchant(slot, e.id)) { ctx.audio.sfx('enchant'); again(); } else ctx.audio.sfx('denied');
        });
        b.style.setProperty('--accent', elementColor(e.element));
        return b;
      });
      return el('div', 'work', itemCard(ctx, s), el('div', 'runes', ...list, list.length ? null : el('p', 'empty', 'The altar is quiet.')));
    }, el('div', 'side', el('h2', {}, 'Offerings'), recipeList(ctx, 'altar', again))));
  }
}
