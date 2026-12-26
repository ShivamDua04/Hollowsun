import type { Ctx, Element, GarbId, ItemDef, ItemId, ItemStack, WeaponId } from '../../core/contract';
import type { Combat } from '../../combat/combat';
import { isWeapon } from '../../combat/arts/mastery';
import { ARTS, HONE, LEARN } from '../../combat/arts/table';
import { garbSource } from '../../rpg/garbs';
import { foundOn, howTo, usedFor } from '../../rpg/guide';
import { el } from '../dom';
import { binds } from '../../controls/keys';
import { elementColor } from '../icons';

const KIND: Record<ItemDef['kind'], string> = { weapon: 'Weapon', tool: 'Tool', block: 'Block', consumable: 'Consumable', material: 'Material', charm: 'Charm', garb: 'Garb', key: 'Key', furniture: 'Home' };
const CLASS = { katana: 'Katana', greatsword: 'Greatsword', twin: 'Twin blades', spear: 'Spear', scythe: 'Scythe', hammer: 'Hammer', rapier: 'Rapier' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const roman = (n: number) => ROMAN[n] ?? String(n);

export const nameOf = (ctx: Ctx, s: ItemStack) => `${ctx.rpg.items.get(s.id)?.name ?? s.id}${s.level ? ` +${s.level}` : ''}`;

/** Full description of an item. Give the slot it is in to show what tempering has done to it. */
export function itemCard(ctx: Ctx, s: ItemStack, slot = -1): HTMLElement {
  const def = ctx.rpg.items.get(s.id), box = el('div', { class: 'item-card', data: { rarity: def?.rarity ?? 'common' } });
  if (!def) return box;
  box.append(el('div', 'top', el('img', { attr: { src: ctx.rpg.icon(s.id), alt: '' } }), el('div', {}, el('small', {}, `${def.rarity === 'common' ? '' : `${def.rarity} `}${def.weapon ? CLASS[def.weapon.class] : KIND[def.kind]}`), el('h3', {}, nameOf(ctx, s)))));
  if (def.weapon) {
    const w = def.weapon, damage = (slot >= 0 && ctx.rpg.weaponDamage(slot)) || w.damage, stat = (name: string, v: number, max: number, text: string) => { const f = el('i'); f.style.transform = `scaleX(${Math.min(1, v / max)})`; return el('div', 'stat', el('span', {}, name), el('div', 'line', f), el('b', {}, text)); };
    box.append(stat('Damage', damage, 80, String(Math.round(damage))), stat('Speed', w.speed, 1.8, w.speed.toFixed(1)), stat('Stagger', w.poise, 60, String(Math.round(w.poise))));
    if (w.element !== 'steel') box.append(tag(w.element[0].toUpperCase() + w.element.slice(1), elementColor(w.element)));
    if (isWeapon(s.id)) box.append(artCard(ctx, s.id, w.element));
  }
  for (const e of s.enchants ?? []) {
    const d = ctx.rpg.enchants.find((x) => x.id === e.id);
    if (d) box.append(el('div', 'enchant', tag(`${d.name} ${roman(e.level)}`, elementColor(d.element)), el('p', {}, d.description)));
  }
  if (def.description) box.append(el('p', 'flavour', def.description));
  const facts: [string, string][] = def.kind === 'material' ? [['Use', usedFor(s.id)], ['Found', foundOn(s.id)]] : def.kind === 'garb' ? [['Worn', howTo(s.id)], ['From', garbSource(ctx, s.id as GarbId)]] : def.kind === 'key' ? [['Use', usedFor(s.id)]] : [['How', howTo(s.id)]];
  for (const [k, v] of facts) if (v) box.append(el('p', 'fact', el('b', {}, k), binds.say(v).replace(/^./, (c) => c.toUpperCase())));
  return box;
}
/** The weapon's art, and how close it is to being learned or honed. */
function artCard(ctx: Ctx, id: WeaponId, element: Element): HTMLElement {
  const art = ARTS[id], m = (ctx.combat as Combat).arts.mastery, tier = m.tier(id), points = Math.floor(m.of(id)), f = el('i');
  f.style.transform = `scaleX(${m.progress(id).toFixed(3)})`;
  const next: [string, string] = tier === 2 ? ['Honed', art.honed] : tier === 1 ? ['Hone', `At ${HONE}: ${art.honed.replace(/^./, (c) => c.toLowerCase())}`] : ['Learn', `At ${LEARN}. Hits, parries and kills with it in hand count.`];
  const box = el('div', 'art-card', el('h4', {}, el('small', {}, 'Weapon art '), art.name), el('p', {}, art.text), el('div', 'stat', el('span', {}, 'Mastery'), el('div', 'line', f), el('b', {}, tier === 2 ? 'Max' : String(points))), el('p', 'fact', el('b', {}, next[0]), next[1]));
  box.style.setProperty('--accent', elementColor(element === 'steel' ? 'cleave' : element));
  return box;
}
function tag(text: string, color: string) { const t = el('span', 'tag', text); t.style.setProperty('--accent', color); return t; }

/** What something costs, with what you own. */
export function costRow(ctx: Ctx, needs: { id: ItemId; count: number }[], ash = 0): HTMLElement {
  const row = el('div', 'cost');
  if (ash) row.append(el('span', ctx.rpg.ash >= ash ? '' : 'short', `${ash} ash`));
  for (const n of needs) {
    const own = ctx.rpg.stock(n.id);
    row.append(el('span', { class: own >= n.count ? '' : 'short' }, el('img', { attr: { src: ctx.rpg.icon(n.id), alt: '' } }), `${ctx.rpg.items.get(n.id)?.name ?? n.id} ${Math.min(own, 999)}/${n.count}`));
  }
  return row;
}
