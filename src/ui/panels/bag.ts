import { BLOCKS } from '../../blocks';
import type { Ctx, GarbId, ItemStack } from '../../core/contract';
import { button, el } from '../dom';
import { Mirror, Wardrobe } from './garb';
import { itemCard } from './items';
import { binds } from '../../controls/keys';
import { Recipes } from './craft';

type Cell = { kind: 'slot' | 'charm'; i: number };

/** Slots that can be rearranged by dragging, or by clicking one and then another. */
export class Bag {
  readonly root = el('div', 'bag');
  private grid = el('div', 'grid'); private bar = el('div', 'grid hot'); private charms = el('div', 'grid charms'); private wardrobe: Wardrobe; private mirror = new Mirror(); private sheet = el('dl', 'stats'); private info = el('div', 'info'); private craft: Recipes;
  private ghost = el('img', { class: 'ghost', attr: { alt: '' } });
  /** What the detail pane goes back to when nothing is under the pointer. */
  private chosen: Cell; private sure = false;
  private held: Cell | null = null; private start = { x: 0, y: 0, moved: false }; private sig = '';
  private cells: { el: HTMLElement; at: Cell }[] = [];

  constructor(private ctx: Ctx, private redraw: () => void) {
    this.ghost.hidden = true;
    this.chosen = { kind: 'slot', i: ctx.rpg.selected };
    this.craft = new Recipes(ctx, 'hand', () => { this.paint(); this.redraw(); });
    this.wardrobe = new Wardrobe(ctx, (id) => { this.mirror.shows = id; }, (...content) => this.info.replaceChildren(...content), () => this.tally());
    this.root.append(
      el('div', 'left', el('div', 'bag-head', el('h2', {}, 'What you carry'), button([el('span', {}, 'Sort'), el('kbd', {}, 'R')], 'small', () => this.sort())), this.grid, el('h4', {}, 'In reach'), this.bar, el('div', 'wear', this.mirror.root, el('div', {}, el('h4', {}, 'Garb'), this.wardrobe.root, el('h4', {}, 'Charms'), this.charms)), this.sheet),
      el('div', 'right', this.info, el('h2', {}, 'Made by hand'), this.craft.root), this.ghost);
    for (let i = 9; i < 36; i++) this.grid.append(this.cell({ kind: 'slot', i }));
    for (let i = 0; i < 9; i++) this.bar.append(this.cell({ kind: 'slot', i }));
    for (let i = 0; i < 3; i++) this.charms.append(this.cell({ kind: 'charm', i }));
    this.root.addEventListener('pointermove', (e) => this.move(e));
    this.root.addEventListener('pointerup', (e) => this.up(e));
    this.root.querySelector('.left')!.addEventListener('pointerleave', () => this.describe());
    this.root.addEventListener('keydown', (e) => { if (e.code === 'KeyR') this.sort(); else if (e.code === 'KeyX') this.salvage(); });
    this.paint();
  }

  private tally() {
    const s = this.ctx.rpg.stats, pct = (v: number) => `${Math.round(v * 100)}%`;
    const stats: [string, string][] = [['Health', String(Math.round(s.maxHp))], ['Dread', String(Math.round(s.maxDread))], ['Stamina', String(Math.round(s.maxStamina))], ['Attack', pct(s.attack)], ['Rites', pct(s.rite)], ['Defence', pct(s.defense)], ['Critical', `${pct(s.critChance)} for ${pct(s.critDamage)}`], ['Lifesteal', pct(s.lifesteal)]];
    this.sheet.replaceChildren(...stats.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  }

  private at(c: Cell): ItemStack | null { return (c.kind === 'slot' ? this.ctx.rpg.slots : this.ctx.rpg.charms)[c.i] ?? null; }

  private cell(at: Cell) {
    const e = el('button', { class: 'slot', attr: { type: 'button' } });
    this.cells.push({ el: e, at });
    e.addEventListener('pointerdown', (ev) => { if (ev.button === 0) this.down(ev, at); });
    e.addEventListener('contextmenu', () => { if (at.kind === 'slot' && this.ctx.rpg.use(at.i)) this.paint(); });
    e.addEventListener('pointerenter', () => this.describe(at));
    e.addEventListener('focus', () => { this.chosen = at; this.describe(); });
    e.addEventListener('dblclick', () => { this.drop(); this.quick(at); });
    // Keyboard: Enter picks up and puts down.
    e.addEventListener('click', (ev) => { if (ev.detail === 0) { if (this.held) this.place(at); else this.pick(at); } });
    return e;
  }

  private pick(at: Cell) {
    const s = this.at(at);
    this.chosen = at; this.sure = false;
    if (!s) return;
    this.held = at;
    this.ghost.src = this.ctx.rpg.icon(s.id);
    this.cells.find((c) => c.at === at)!.el.classList.add('lifted');
    this.ctx.audio.sfx('click', { volume: 0.5 });
  }
  private drop() { this.held = null; this.ghost.hidden = true; this.cells.forEach((c) => c.el.classList.remove('lifted')); }

  private down(e: PointerEvent, at: Cell) {
    if (this.held) { this.place(at); this.start.moved = true; return; }
    this.start = { x: e.clientX, y: e.clientY, moved: false };
    this.pick(at);
    this.move(e);
  }
  private move(e: PointerEvent) {
    if (!this.held) return;
    if (Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > 6) this.start.moved = true;
    this.ghost.hidden = false;
    this.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
  }
  private up(e: PointerEvent) {
    if (!this.held || !this.start.moved) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot'), to = this.cells.find((c) => c.el === over);
    if (to && to.at !== this.held) this.place(to.at); else if (!to) this.drop();
  }

  private place(to: Cell) {
    const from = this.held!, r = this.ctx.rpg;
    this.drop();
    if (from === to) return;
    this.chosen = to;
    if (from.kind === 'slot' && to.kind === 'slot') r.move(from.i, to.i);
    else if (from.kind === 'slot') { if (r.items.get(r.slots[from.i]?.id ?? '')?.kind !== 'charm') { this.ctx.audio.sfx('denied'); return; } r.equipCharm(from.i, to.i); this.ctx.audio.sfx('equip'); }
    else if (to.kind === 'slot') { const there = r.slots[to.i]; if (there && r.items.get(there.id)?.kind !== 'charm') { this.ctx.audio.sfx('denied'); return; } r.equipCharm(to.i, from.i); }
    this.ctx.audio.sfx('click', { volume: 0.6, pitch: 0.8 });
    this.paint();
  }

  /** Double click: hotbar to bag and back, charms on and off. */
  private quick(at: Cell) {
    const r = this.ctx.rpg, s = this.at(at);
    if (!s) return;
    const free = (a: number, b: number) => { for (let i = a; i < b; i++) if (!r.slots[i]) return i; return -1; };
    if (at.kind === 'charm') r.equipCharm(-1, at.i); else if (r.items.get(s.id)?.kind === 'charm') r.equipCharm(at.i, Math.max(0, r.charms.indexOf(null)));
    else { const i = at.i < 9 ? free(9, 36) : free(0, 9); if (i >= 0) r.move(at.i, i); }
    this.paint();
  }

  private sort() { this.drop(); this.ctx.rpg.sort(); this.ctx.audio.sfx('equip', { volume: 0.6 }); this.paint(); }

  /** Rare things ask twice. */
  private salvage() {
    const r = this.ctx.rpg, c = this.chosen, s = this.at(c), def = s && r.items.get(s.id);
    if (!def || c.kind !== 'slot' || r.salvageValue(c.i) < 0) { this.ctx.audio.sfx('denied'); return; }
    if (!this.sure && (def.kind === 'weapon' || def.kind === 'charm')) { this.sure = true; this.describe(); return; }
    this.sure = false;
    if (r.salvage(c.i)) { this.ctx.audio.sfx('coin'); this.paint(); this.redraw(); }
  }

  private describe(over = this.chosen) {
    const s = this.at(over), r = this.ctx.rpg, def = s && r.items.get(s.id);
    if (!s || !def) { if (over === this.chosen) this.info.replaceChildren(el('p', 'empty', 'Choose something to look at it.')); return; }
    const slot = over.kind === 'slot' ? over.i : -1, worth = slot >= 0 ? r.salvageValue(slot) : -1, acts = el('div', 'acts');
    if (def.kind === 'consumable' && slot >= 0 && s.count > 0) acts.append(button(el('span', {}, 'Use'), 'small', () => { if (r.use(slot)) this.paint(); }));
    if (def.kind === 'charm') acts.append(button(el('span', {}, slot < 0 ? 'Take off' : 'Wear'), 'small', () => this.quick(over)));
    if (worth >= 0) acts.append(button([el('span', {}, this.sure && over === this.chosen ? `Really? It is gone for good` : `Salvage for ${worth} ash`), el('kbd', {}, 'X')], `small${this.sure ? ' danger' : ''}`, () => { this.chosen = over; this.salvage(); }));
    this.info.replaceChildren(itemCard(this.ctx, s, slot), acts);
  }

  private paint() {
    this.tally();
    const r = this.ctx.rpg;
    this.sig = JSON.stringify([r.slots, r.charms]);
    for (const { el: e, at } of this.cells) {
      const s = this.at(at);
      e.dataset.rarity = s ? r.items.get(s.id)?.rarity ?? 'common' : '';
      e.setAttribute('aria-label', s ? `${r.items.get(s.id)?.name ?? s.id}, ${s.count}` : at.kind === 'charm' ? 'Empty charm slot' : 'Empty slot');
      e.replaceChildren(...(s ? [el('img', { attr: { src: r.icon(s.id), alt: '', draggable: 'false' } }), ...(s.count !== 1 ? [el('b', {}, String(s.count))] : [])] : []), ...(at.kind === 'slot' && at.i < 9 ? [el('kbd', {}, String(at.i + 1))] : []));
      e.classList.toggle('empty', s?.count === 0); e.classList.toggle('bare', !s);
      e.classList.toggle('on', at.kind === 'slot' && at.i === r.selected);
    }
    this.craft.paint();
    this.describe();
  }
  update(dt: number) { this.mirror.update(dt); if (!this.held && JSON.stringify([this.ctx.rpg.slots, this.ctx.rpg.charms]) !== this.sig) this.paint(); }
}

/** Builder mode: every block there is, for free. */
export function blockShelf(ctx: Ctx): HTMLElement {
  const root = el('div', 'shelf'), name = el('span', 'hover', binds.say('Click a block to hold it. Press 1 to 9 to choose where it goes.')), bar = el('div', 'grid hot');
  const paint = () => bar.replaceChildren(...ctx.rpg.slots.slice(0, 9).map((s, i) => el('button', { class: `slot${i === ctx.rpg.selected ? ' on' : ''}`, attr: { type: 'button', 'aria-label': s ? ctx.rpg.items.get(s.id)?.name ?? s.id : 'Empty slot' }, on: { click: () => { ctx.rpg.select(i); paint(); } } }, s ? el('img', { attr: { src: ctx.rpg.icon(s.id), alt: '' } }) : null, el('kbd', {}, String(i + 1)))));
  const take = (id: string) => { ctx.rpg.slots[ctx.rpg.selected] = { id, count: 99 }; ctx.audio.sfx('equip', { volume: 0.6 }); paint(); };
  const wear = (id: string) => { ctx.rpg.equipGarb(id as GarbId); };
  const groups = el('div', 'groups');
  for (const cat of ['Building', 'Decoration', 'Nature', 'Colour'] as const) {
    groups.append(el('h4', {}, cat), el('div', 'grid wide', ...BLOCKS.filter((b) => b?.category === cat).map((b) => {
      const id = `block:${b.id}`, say = () => { name.textContent = b.name; };
      return el('button', { class: 'slot', attr: { type: 'button', 'aria-label': b.name }, on: { click: () => take(id), pointerenter: say, focus: say } }, el('img', { attr: { src: ctx.rpg.icon(id), alt: '' } }));
    })));
  }
  for (const [title, kinds, choose] of [['Arms and furniture', ['weapon', 'tool', 'furniture'], take], ['Garbs', ['garb'], wear]] as const) groups.append(el('h4', {}, title), el('div', 'grid wide', ...[...ctx.rpg.items.values()].filter((d) => (kinds as readonly string[]).includes(d.kind)).map((d) => { const say = () => { name.textContent = d.name; }; return el('button', { class: 'slot', data: { rarity: d.rarity }, attr: { type: 'button', 'aria-label': d.name }, on: { click: () => choose(d.id), pointerenter: say, focus: say } }, el('img', { attr: { src: ctx.rpg.icon(d.id), alt: '' } })); })));
  paint();
  root.append(el('div', 'shelf-head', el('h2', {}, 'Everything'), name), groups, bar);
  root.addEventListener('keydown', (e) => { const n = /^slot([1-9])$/.exec(binds.action(e.code) ?? ''); if (n) { ctx.rpg.select(+n[1] - 1); paint(); } });
  return root;
}
