import type { Ctx, ItemId, Recipe } from '../../core/contract';
import { ARTS } from '../../combat/arts/table';
import { isWeapon } from '../../combat/arts/mastery';
import { foundOn, howTo, usedFor } from '../../rpg/guide';

const CLASS = { katana: 'katana', greatsword: 'greatsword', twin: 'pair of twin blades', spear: 'spear', scythe: 'scythe', hammer: 'hammer', rapier: 'rapier' };
const STATION: Record<Recipe['station'], string> = { hand: 'by hand', forge: 'at Maren’s forge', altar: 'at the altar' };

/** The sentences of a description that say what it does, rather than how it feels. */
const effect = (text: string) => { const said = text.match(/[^.!?]+[.!?]/g)?.filter((s) => /\d/.test(s)).map((s) => s.trim()) ?? []; return said.length ? said.join(' ') : text; };

/** The most useful thing something is for: making or strengthening before enchanting. */
export const firstUse = (id: ItemId) => { const all = usedFor(id).split('; '); return all.find((u) => !u.endsWith('at the altar')) ?? all[0]; };

/** "What it is for", in one plain line. */
export function purpose(ctx: Ctx, id: ItemId): string {
  const d = ctx.rpg.items.get(id);
  if (!d) return '';
  const use = firstUse(id);
  switch (d.kind) {
    case 'material': case 'key': return use ? `For ${use}.` : effect(d.description);
    case 'block': return use ? `For building, and for ${use}.` : 'For building.';
    case 'weapon': return d.weapon ? `A ${CLASS[d.weapon.class]}.${isWeapon(id) ? ` Its art is ${ARTS[id].name}.` : ''} ${howTo(id)}` : howTo(id);
    case 'garb': return howTo(id);
    case 'consumable': return `${effect(d.description)} ${howTo(id)}`;
    default: return effect(d.description);
  }
}

/** Where more of something comes from, in a few words. */
function source(ctx: Ctx, id: ItemId): string {
  const from = foundOn(id, 2);
  if (from) return `from ${from}`;
  const made = ctx.rpg.recipes.find((r) => r.out.id === id && (r.unlocked?.(ctx) ?? true));
  if (made) return `make it ${STATION[made.station]} from ${made.needs.map((n) => ctx.rpg.items.get(n.id)?.name ?? n.id).join(' and ')}`;
  return ctx.rpg.items.get(id)?.kind === 'block' ? 'dig it up' : '';
}

/** What is still missing for a recipe, and where to find it. Empty when it can be made. */
export function shopping(ctx: Ctx, r: Recipe): string {
  const short = r.needs.filter((n) => ctx.rpg.stock(n.id) < n.count);
  return short.length ? `Missing ${short.map((n) => { const s = source(ctx, n.id); return `${n.count - ctx.rpg.stock(n.id)} ${ctx.rpg.items.get(n.id)?.name ?? n.id}${s ? ` (${s})` : ''}`; }).join(', ')}.` : '';
}

/**
 * The few things worth making right now, and why, from where the player is in Maren's plan.
 * Ingredients that can be made, and are short, come along with what needs them.
 */
export function needed(ctx: Ctx): Map<ItemId, string> {
  const { rpg, flags, story } = ctx, out = new Map<ItemId, string>();
  if (!story.slain.has('kagerou') && (flags.has('prep:lamp') || rpg.level >= 3)) {
    out.set('crimson-tonic', 'Maren says: drink one just before Kagerou.');
    out.set('gravesalt', 'Takes the edge off his cuts.');
  }
  if (flags.has('home:back') && !rpg.homestead.hearth && !rpg.count('hearth')) out.set('hearth', 'Somewhere of your own to rest and wake.');
  if (rpg.homestead.hearth && !rpg.count('strongbox')) out.set('strongbox', 'What is in it is never left in a grave.');
  for (const id of [...out.keys()]) {
    const r = rpg.recipes.find((x) => x.out.id === id);
    for (const n of r?.needs ?? []) if (rpg.stock(n.id) < n.count && rpg.recipes.some((x) => x.out.id === n.id && x.station === r!.station) && !out.has(n.id)) out.set(n.id, `For the ${rpg.items.get(id)!.name.toLowerCase()}.`);
  }
  return out;
}
