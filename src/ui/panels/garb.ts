import type { Ctx, GarbId } from '../../core/contract';
import { mannequin } from '../../models/mannequin';
import { GARB_BY_ID, GARBS, garbSource } from '../../rpg/garbs';
import type { ModKey, PartialMods } from '../../rpg/mods';
import { button, el } from '../dom';
import { itemCard } from './items';

const percent = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`, whole = (v: number) => `${v > 0 ? '+' : ''}${v}`;
/** The numbers a garb can change, as a player reads them. */
const LINES: [ModKey, string, (v: number) => string][] = [
  ['attack', 'Weapon damage', percent], ['rite', 'Rite damage', percent], ['critChance', 'Critical chance', percent], ['defense', 'Defence', percent], ['maxHp', 'Health', whole], ['maxHpPct', 'Health', percent],
  ['speed', 'Speed', percent], ['maxStamina', 'Stamina', whole], ['maxDread', 'Dread', whole], ['dreadGain', 'Dread gained', percent],
];

/** What would change if this were worn instead of what is on now. */
function compare(ctx: Ctx, id: GarbId): HTMLElement | null {
  const mine = GARB_BY_ID.get(id), now = GARB_BY_ID.get(ctx.rpg.garb);
  if (!mine || !now || mine === now) return null;
  const a: PartialMods = mine.mods ?? {}, b: PartialMods = now.mods ?? {};
  const rows = LINES.map(([k, name, say]) => ({ name, say, by: (a[k] ?? 0) - (b[k] ?? 0) })).filter((r) => Math.abs(r.by) > 1e-6);
  return el('div', 'compare', el('h4', {}, `Instead of ${now.name}`),
    ...rows.map((r) => el('div', r.by > 0 ? 'up' : 'down', el('span', {}, r.name), el('b', {}, r.say(r.by)))),
    el('p', 'fact', el('b', {}, 'Lose'), now.effect));
}

/** Every garb there is. The ones not found yet are only a shape. */
export class Wardrobe {
  readonly root = el('div', 'grid garbs');
  private cells = new Map<GarbId, HTMLElement>();

  /** `look` turns the mirror to a garb, `say` fills the detail pane, `changed` is told when one is put on. */
  constructor(private ctx: Ctx, private look: (id: GarbId) => void, private say: (...content: (HTMLElement | string)[]) => void, private changed: () => void) {
    const { rpg } = ctx;
    look(rpg.garb);
    for (const { id, rarity } of GARBS) {
      const mine = rpg.garbs.has(id), show = () => this.describe(id);
      const cell = el('button', { class: `slot${mine ? '' : ' missing'}`, data: { rarity }, attr: { type: 'button', 'aria-label': mine ? rpg.items.get(id)!.name : 'A garb you have not found' }, on: { pointerenter: show, focus: show, click: () => this.wear(id), pointerleave: () => look(rpg.garb) } }, el('img', { attr: { src: rpg.icon(id), alt: '', draggable: 'false' } }));
      this.cells.set(id, cell); this.root.append(cell);
    }
    this.paint();
  }
  private paint() { for (const [id, c] of this.cells) c.classList.toggle('on', this.ctx.rpg.garb === id); }

  private wear(id: GarbId) {
    if (this.ctx.rpg.garb === id) return;
    if (!this.ctx.rpg.equipGarb(id)) { this.ctx.audio.sfx('denied'); return; }
    this.paint(); this.describe(id); this.changed();
  }

  private describe(id: GarbId) {
    const { ctx } = this, { rpg } = ctx;
    if (!rpg.garbs.has(id)) { this.say(el('div', 'item-card', el('small', {}, 'Garb'), el('h3', {}, 'Not found yet'), el('p', 'fact', el('b', {}, 'From'), garbSource(ctx, id)))); return; }
    this.look(id);
    const worn = rpg.garb === id;
    this.say(itemCard(ctx, { id, count: 1 }), compare(ctx, id) ?? '', el('div', 'acts', worn ? el('p', 'hint', 'You are wearing this.') : button(el('span', {}, 'Wear'), 'small', () => this.wear(id))));
  }
}

/** You, turning slowly, in whatever is being looked at. */
export class Mirror {
  readonly root = el('canvas', { class: 'mirror', attr: { width: '300', height: '420', 'aria-hidden': 'true' } });
  private pen = this.root.getContext('2d')!;
  private turn = 0.5;
  shows: GarbId = 'grave-coat';

  /** Real time, since the game stands still behind the bag. */
  update(dt: number) {
    this.turn += dt * 0.55;
    const m = mannequin(), { width, height } = this.root;
    m.dress(this.shows);
    this.pen.clearRect(0, 0, width, height);
    this.pen.drawImage(m.draw(width, height, this.turn, dt), 0, 0);
  }
}
