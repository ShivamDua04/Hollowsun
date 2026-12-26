import type { ItemId, Recipe } from '../core/contract';
import { BLOCKS } from '../blocks';
import { GARB_LOOKS } from '../models/garbs';
import { CHARM_BY_ID } from './charms';
import { FOES, SOVEREIGN_DROPS, worldSources } from './drops';
import { ENCHANTS } from './enchants';
import { FIRST_GARB, GARBS, REMNANTS } from './garbs';
import { ITEMS, SOVEREIGN_RELIC, SOVEREIGN_WEAPON } from './items';
import { RECIPES } from './recipes';
import { SKILLS } from './skills';
import { upgradeNeeds, MAX_WEAPON_LEVEL } from './economy';

/** Checks the item data for mistakes a player would otherwise find. Returns one line per problem. */
export function validateData(): string[] {
  const bad: string[] = [], known = (id: ItemId, where: string) => { if (!ITEMS.has(id)) bad.push(`${where}: unknown item "${id}"`); };
  const seen = new Set<string>();
  for (const r of RECIPES) {
    if (seen.has(r.id)) bad.push(`recipe ${r.id}: duplicate id`);
    seen.add(r.id);
    known(r.out.id, `recipe ${r.id}`);
    if (!r.needs.length) bad.push(`recipe ${r.id}: needs nothing`);
    for (const n of r.needs) {
      known(n.id, `recipe ${r.id}`);
      if (n.id === r.out.id) bad.push(`recipe ${r.id}: needs its own output`);
      if (n.count < 1 || !Number.isInteger(n.count) || n.count > (ITEMS.get(n.id)?.stack ?? 1) * 4) bad.push(`recipe ${r.id}: impossible amount of ${n.id}`);
    }
  }
  bad.push(...profitLoops(RECIPES));
  for (const [kind, f] of Object.entries(FOES)) for (const d of f.drops) known(d.id, `drops of ${kind}`);
  for (const [id, list] of Object.entries(SOVEREIGN_DROPS)) for (const d of list) known(d.id, `drops of ${id}`);
  for (const id of [...Object.values(SOVEREIGN_WEAPON), ...Object.values(SOVEREIGN_RELIC)]) known(id, 'sovereign rewards');
  for (const x of ENCHANTS) known(x.reagent, `enchantment ${x.id}`);
  for (let l = 0; l < MAX_WEAPON_LEVEL; l++) for (const n of upgradeNeeds(l)) known(n.id, `upgrade to +${l + 1}`);
  const skillIds = new Set(SKILLS.map((s) => s.id));
  for (const s of SKILLS) if (s.needs && !skillIds.has(s.needs)) bad.push(`skill ${s.id}: needs unknown "${s.needs}"`);

  const have = reachable();
  for (const r of RECIPES) for (const n of r.needs) if (!have.has(n.id)) bad.push(`recipe ${r.id}: "${n.id}" cannot be obtained in a story world`);
  for (const d of ITEMS.values()) if ((d.kind === 'weapon' || d.kind === 'charm' || d.kind === 'garb' || d.kind === 'consumable') && !have.has(d.id)) bad.push(`${d.id} cannot be obtained in a story world`);
  for (const id of CHARM_BY_ID.keys()) if (!RECIPES.some((r) => r.out.id === id)) bad.push(`charm ${id} has no recipe`);
  for (const g of GARBS) {
    if (!GARB_LOOKS[g.id]) bad.push(`garb ${g.id} has no look`);
    if (!g.effect || !g.from) bad.push(`garb ${g.id} does not say what it does or where it is`);
    if (g.rarity === 'sovereign' && !Object.values(REMNANTS).some((r) => r.garb === g.id)) bad.push(`garb ${g.id} belongs to no Sovereign`);
  }
  for (const r of Object.values(REMNANTS)) if (!RECIPES.some((x) => x.out.id === r.garb && x.needs.some((n) => n.id === r.id))) bad.push(`${r.id} makes nothing`);
  for (const b of BLOCKS) if (b?.category && !ITEMS.has(`block:${b.id}`)) bad.push(`block ${b.name} has no item`);
  return bad;
}

/** Everything a story player can get from the world, then from crafting with that, and so on. */
export function reachable(): Set<ItemId> {
  const have = worldSources();
  for (const id of ['gravebrand', 'gravepick', 'ember-flask', FIRST_GARB, ...Object.values(REMNANTS).map((r) => r.id), ...Object.values(SOVEREIGN_WEAPON), ...Object.values(SOVEREIGN_RELIC)]) have.add(id);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of RECIPES) if (!have.has(r.out.id) && r.needs.every((n) => have.has(n.id))) { have.add(r.out.id); grew = true; }
  }
  return have;
}

/** Turning A into B and back must never leave you with more than you started with. */
function profitLoops(recipes: Recipe[]): string[] {
  const out: string[] = [];
  for (const a of recipes) for (const b of recipes) {
    if (b.needs.length !== 1 || b.needs[0].id !== a.out.id) continue;
    const spent = a.needs.find((n) => n.id === b.out.id);
    if (spent && a.needs.length === 1 && (a.out.count / b.needs[0].count) * b.out.count > spent.count) out.push(`recipes ${a.id} and ${b.id} create ${b.out.id} from nothing`);
  }
  return out;
}
