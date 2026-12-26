import { SOVEREIGNS, type Ctx, type GarbId, type ItemDef } from '../../core/contract';
import { found } from '../../combat/reactions/discovery';
import { REACTIONS } from '../../combat/reactions/table';
import { garbSource } from '../../rpg/garbs';
import { foundOn } from '../../rpg/guide';
import { el } from '../dom';
import { purpose } from './needed';

const KIND: Record<ItemDef['kind'], string> = { weapon: 'Weapon', tool: 'Tool', block: 'Block', consumable: 'Supplies', material: 'Material', charm: 'Charm', garb: 'Garb', key: 'Key', furniture: 'Home' };
const STATION = { hand: 'By hand (Tab)', forge: 'Maren’s forge', altar: 'The altar' };
interface Entry { name: string; kind: string; what: string; get: string; icon?: string }

/** One row per thing in the game, from the same tables the game uses. */
function entries(ctx: Ctx): Entry[] {
  const { rpg } = ctx, name = (id: string) => rpg.items.get(id)?.name ?? id, out: Entry[] = [];
  for (const d of rpg.items.values()) {
    const made = rpg.recipes.find((r) => r.out.id === d.id);
    // Plain blocks are only worth a line when they are made from something.
    if (d.kind === 'block' && !made) continue;
    const from = d.kind === 'garb' ? garbSource(ctx, d.id as GarbId) : foundOn(d.id), recipe = made && `${STATION[made.station]}: ${made.needs.map((n) => `${n.count} ${name(n.id)}`).join(', ')}${made.unlocked ? ', once it opens' : ''}`;
    out.push({ name: d.name, kind: KIND[d.kind], what: purpose(ctx, d.id), get: [recipe, from && `From ${from}`].filter(Boolean).join('. ') || (d.id === 'gravebrand' ? 'You start with it' : 'Chests and the story'), icon: rpg.icon(d.id) });
  }
  for (const r of ctx.rites.defs) out.push({ name: r.name, kind: r.domain ? 'Domain' : 'Rite', what: `${r.description} ${r.cost} Dread.`, get: r.unlock.sovereign ? `Taken from ${SOVEREIGNS[r.unlock.sovereign].name}` : r.unlock.level ? `Remembered at level ${r.unlock.level}` : 'From the start' });
  for (const r of REACTIONS) out.push(found(ctx, r.id) ? { name: r.name, kind: 'Reaction', what: `${r.text} ${r.use}`, get: r.recipe } : { name: 'Not found yet', kind: 'Reaction', what: r.hint, get: 'Mix two elements on one enemy' });
  for (const e of rpg.enchants) out.push({ name: e.name, kind: 'Enchantment', what: e.description, get: `The altar, ${e.maxLevel} ranks` });
  for (const s of rpg.skills) out.push({ name: s.name, kind: 'Skill', what: s.description, get: `Skills (L)${s.branch ? `, ${s.branch}` : ''}${s.max > 1 ? `, ${s.max} ranks` : ''}` });
  return out;
}

/** The handbook's index of everything, with a search box. */
export function everythingPage(ctx: Ctx): HTMLElement[] {
  const all = entries(ctx), search = el('input', { attr: { type: 'text', placeholder: 'Search: iron, tonic, hearth, frost…', 'aria-label': 'Search everything' } }), count = el('p', 'goal'), list = el('div', 'stuff everything');
  const rows = all.map((e) => ({ hay: `${e.name} ${e.kind} ${e.what} ${e.get}`.toLowerCase(), row: el('div', 'thing', e.icon ? el('img', { attr: { src: e.icon, alt: '' } }) : null, el('div', {}, el('h4', {}, e.name, el('small', {}, ` ${e.kind}`)), el('p', {}, e.what), el('p', 'fact', el('b', {}, 'Get'), e.get))) }));
  const filter = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    for (const r of rows) { const on = words.every((w) => r.hay.includes(w)); r.row.hidden = !on; if (on) n++; }
    count.textContent = words.length ? `${n} of ${rows.length}` : `${rows.length} things. Type to narrow them down.`;
  };
  search.addEventListener('input', filter);
  list.append(...rows.map((r) => r.row));
  filter();
  return [el('p', {}, 'Every item, recipe, weapon, charm, garb, rite, reaction, enchantment and skill. What it is for, and how to get it.'), search, count, list];
}
