import type { Ctx, ItemDef, Recipe } from '../../core/contract';
import { nextTemper } from '../../rpg/tempering';
import { button, el } from '../dom';
import { elementColor } from '../icons';
import { costRow, itemCard, nameOf, roman } from './items';
import { needed, purpose, shopping } from './needed';

const SHELVES: [name: string, kinds: ItemDef['kind'][]][] = [['Home', ['furniture']], ['Arms', ['weapon', 'tool']], ['Garbs', ['garb']], ['Charms', ['charm']], ['Supplies', ['consumable', 'key', 'material']], ['Blocks', ['block']]];

/** Recipes for one station, in shelves. What matters now comes first, then what you can make. Every row says what the thing is for, and what is missing. */
export class Recipes {
  readonly root = el('div', 'craft');
  private shelf = ''; private ready = false; private list = el('div', 'recipes'); private chips = el('div', 'chips');
  constructor(private ctx: Ctx, private station: Recipe['station'], private after: () => void) { this.root.append(this.chips, this.list); this.paint(); }

  paint() {
    const { ctx, station } = this, kind = (r: Recipe) => ctx.rpg.items.get(r.out.id)?.kind;
    const all = ctx.rpg.recipes.filter((r) => r.station === station && (r.unlocked?.(ctx) ?? true)), able = new Set(all.filter((r) => ctx.rpg.canCraft(r)));
    const shelves = SHELVES.filter(([, kinds]) => all.some((r) => kinds.includes(kind(r)!)));
    const chip = (name: string, on: boolean, fn: () => void) => button(el('span', {}, name), `chip${on ? ' on' : ''}`, () => { fn(); this.paint(); this.list.scrollTop = 0; }, { 'aria-pressed': String(on) });
    this.chips.hidden = all.length < 7;
    this.chips.replaceChildren(chip('All', !this.shelf, () => { this.shelf = ''; }), ...(shelves.length > 1 ? shelves.map(([name]) => chip(name, this.shelf === name, () => { this.shelf = name; })) : []), chip(`Can make ${able.size}`, this.ready, () => { this.ready = !this.ready; }));
    const now = needed(ctx), first = (r: Recipe) => (now.has(r.out.id) && all.find((x) => x.out.id === r.out.id) === r ? 0 : able.has(r) ? 1 : 2);
    const kinds = shelves.find(([name]) => name === this.shelf)?.[1], shown = all.filter((r) => (!kinds || kinds.includes(kind(r)!)) && (!this.ready || able.has(r))).sort((a, b) => first(a) - first(b));
    const top = shown.filter((r) => !first(r)), rest = shown.filter((r) => first(r));
    this.list.replaceChildren(...(top.length ? [el('h5', 'shelf', 'Needed now'), ...top.map((r) => this.row(r, able.has(r), now.get(r.out.id))), el('h5', 'shelf', 'Everything else')] : []), ...rest.map((r) => this.row(r, able.has(r))), ...(shown.length ? [] : [el('p', 'empty', this.ready ? 'Nothing you have the parts for.' : 'Nothing to make here yet.')]));
  }

  private row(r: Recipe, ok: boolean, why?: string) {
    const { ctx } = this, def = ctx.rpg.items.get(r.out.id), missing = ok ? '' : shopping(ctx, r);
    return button([el('img', { attr: { src: ctx.rpg.icon(r.out.id), alt: '' } }), el('div', {}, el('h4', {}, `${def?.name ?? r.out.id}${r.out.count > 1 ? ` x${r.out.count}` : ''}`), why ? el('p', 'why', why) : null, el('p', 'for', purpose(ctx, r.out.id)), costRow(ctx, r.needs), missing ? el('p', 'missing', missing) : null)], `recipe${ok ? '' : ' off'}${why ? ' now' : ''}`, () => {
      if (ctx.rpg.craft(r.id)) { ctx.audio.sfx('craft'); this.after(); } else ctx.audio.sfx('denied');
    }, { 'data-rarity': def?.rarity ?? 'common', title: def?.description ?? '' });
  }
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
  readonly root = el('div'); private slot: number; private recipes: Recipes;
  constructor(private ctx: Ctx) { this.slot = ctx.rpg.selected; this.recipes = new Recipes(ctx, 'forge', () => this.paint()); this.paint(); }
  private paint() {
    const { ctx } = this, r = ctx.rpg;
    this.recipes.paint();
    this.root.replaceChildren(bench(ctx, this.slot, (i) => { this.slot = i; this.paint(); }, (slot) => {
      const s = r.slots[slot]!, level = s.level ?? 0, cost = r.upgradeCost(slot), top = !cost.ash && !cost.needs.length;
      const ok = !top && r.ash >= cost.ash && cost.needs.every((n) => r.stock(n.id) >= n.count), now = r.weaponDamage(slot), next = r.weaponDamage(slot, level + 1), look = nextTemper(level);
      return el('div', 'work', itemCard(ctx, s, slot), ...(top ? [el('p', 'hint', 'This blade cannot be made any better. You can.')] : [
        el('div', 'step', el('h4', {}, `Temper to +${level + 1}`), el('p', 'better', `Damage ${Math.round(now)} `, el('b', {}, `to ${Math.round(next)}`)), look && el('p', 'hint', `At +${look.at}, ${look.look}.`), costRow(ctx, cost.needs, cost.ash)),
        button(el('span', {}, ok ? 'Strike' : 'Not enough'), `act${ok ? '' : ' off'}`, () => { if (r.upgradeWeapon(slot)) { ctx.audio.sfx('craft'); this.paint(); } else ctx.audio.sfx('denied'); })]));
    }, el('div', 'side', el('h2', {}, 'Forge'), this.recipes.root)));
  }
}

export class Altar {
  readonly root = el('div'); private slot: number; private recipes: Recipes;
  constructor(private ctx: Ctx) { this.slot = ctx.rpg.selected; this.recipes = new Recipes(ctx, 'altar', () => this.paint()); this.paint(); }
  private paint() {
    const { ctx } = this, r = ctx.rpg;
    this.recipes.paint();
    this.root.replaceChildren(bench(ctx, this.slot, (i) => { this.slot = i; this.paint(); }, (slot) => {
      const s = r.slots[slot]!, used = s.enchants?.length ?? 0, room = r.enchantSlots(slot);
      const list = r.enchants.map((e) => {
        const now = s.enchants?.find((x) => x.id === e.id)?.level ?? 0, full = now >= e.maxLevel, cost = r.enchantCost(slot, e.id), needs = full ? [] : r.enchantNeeds(slot, e.id), crowded = !now && used >= room;
        const ok = !full && !crowded && r.ash >= cost && needs.every((n) => r.stock(n.id) >= n.count);
        const b = button([el('i', 'dot'), el('div', {}, el('h4', {}, `${e.name} ${roman(Math.min(e.maxLevel, now + 1))}`), el('p', {}, e.description), full ? null : costRow(ctx, needs, cost)), el('b', {}, full ? 'Bound' : now ? roman(now) : '')], `rune${ok ? '' : ' off'}${now ? ' bound' : ''}`, () => {
          if (r.enchant(slot, e.id)) { ctx.audio.sfx('enchant'); this.paint(); } else ctx.audio.sfx('denied');
        });
        b.style.setProperty('--accent', elementColor(e.element));
        return { b, rank: now ? 0 : ok ? 1 : 2 };
      }).sort((a, b) => a.rank - b.rank);
      return el('div', 'work', itemCard(ctx, s, slot), el('p', 'hint', used >= room ? `All ${room} bindings are taken. The ones you have can still grow.` : `${used} of ${room} bindings used.`), el('div', 'runes', ...list.map((x) => x.b), list.length ? null : el('p', 'empty', 'The altar is quiet.')));
    }, el('div', 'side', el('h2', {}, 'Offerings'), this.recipes.root)));
  }
}
