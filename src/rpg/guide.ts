import type { Ctx, ItemId, SovereignId } from '../core/contract';
import { FOES, DUNGEON_BOSSES, HERALD_KINDS, blockSources, inChests } from './drops';
import { MAX_WEAPON_LEVEL, upgradeNeeds } from './economy';
import { ENCHANTS } from './enchants';
import { ITEMS } from './items';
import { RECIPES } from './recipes';
import { FLASK } from './consumables';
import { GARB_BY_ID } from './garbs';

/** Plain answers to "what is this for" and "where do I get more", worked out from the real tables so they cannot go stale. */

const FOE_NAMES: Record<string, string> = {
  husk: 'Husks', mawling: 'Mawlings', wailer: 'Wailers', stalker: 'Stalkers', paperwitch: 'Paper Witches', gravewarden: 'Grave Wardens', boneknight: 'Bone Knights',
  ashdeer: 'Ash Deer', mournwolf: 'Mourn Wolves', gravecrow: 'Grave Crows', emberfox: 'Ember Foxes',
};
/** How often each is met near the start. Nobody should be sent after a Bone Knight for something a Husk carries. */
const MET: Record<string, number> = { husk: 16, mawling: 6, mournwolf: 4, ashdeer: 4, gravecrow: 3, wailer: 2 };
const list = (all: string[], most = 3) => { const a = [...new Set(all)].slice(0, most); return a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? ''; };

export function foundOn(id: ItemId, most = 4): string {
  // Best source first: how often it drops times how many.
  const foes = Object.entries(FOES).flatMap(([kind, f]) => f.drops.filter((d) => d.id === id && !DUNGEON_BOSSES.has(kind) && !HERALD_KINDS.has(kind)).map((d) => ({ kind, worth: d.chance * ((d.min ?? 1) + (d.max ?? 1)) * (MET[kind] ?? 1) }))).sort((a, b) => b.worth - a.worth).map((x) => FOE_NAMES[x.kind] ?? x.kind);
  const guards = [...DUNGEON_BOSSES].some((k) => FOES[k].drops.some((d) => d.id === id)), out = [...foes.slice(0, 2), ...blockSources(id).slice(0, 1), ...(guards ? ['dungeon guardians'] : []), ...(inChests(id) ? ['chests'] : [])];
  return list(out, most);
}

export function usedFor(id: ItemId): string {
  const out: string[] = [], steps: number[] = [];
  for (let l = 0; l < MAX_WEAPON_LEVEL; l++) if (upgradeNeeds(l).some((n) => n.id === id)) steps.push(l + 1);
  if (steps.length) out.push(steps[0] === 1 ? 'strengthening any weapon at the forge' : `strengthening weapons to +${steps[0]} and beyond`);
  const runes = ENCHANTS.filter((e) => e.reagent === id).map((e) => e.name);
  if (runes.length) out.push(`${list(runes)} at the altar`);
  const made = RECIPES.filter((r) => !r.out.id.startsWith('block:') && r.out.id !== id && r.needs.some((n) => n.id === id)).map((r) => ITEMS.get(r.out.id)!.name);
  if (made.length) out.push(`making ${list(made, 2)}`);
  return out.join('; ');
}

/** How to use a thing, in one line. Empty when the item speaks for itself. */
export function howTo(id: ItemId): string {
  const d = ITEMS.get(id);
  if (!d) return '';
  if (id === FLASK) return 'Press Z at any time to drink, even in the middle of a fight. Rest at a lantern to refill.';
  switch (d.kind) {
    case 'consumable': return 'Hold it with 1 to 9, then press Z.';
    case 'charm': return 'Works only while worn. Double-click it in your bag. You can wear three.';
    case 'weapon': return 'Drag it to a slot from 1 to 9. Maren can make it stronger.';
    case 'garb': return GARB_BY_ID.get(id)!.effect;
    case 'tool': return 'Hold it, then hold click to dig.';
    case 'furniture': return 'Hold it with 1 to 9, then right click to set it down. Mine it to take it back.';
    default: return '';
  }
}

/** Strength at which a Sovereign is a fair fight. */
export const READY: Record<SovereignId, { level: number; blade: number }> = {
  kagerou: { level: 4, blade: 2 }, raijuna: { level: 7, blade: 3 }, goroth: { level: 10, blade: 4 }, shiora: { level: 13, blade: 5 }, nihil: { level: 16, blade: 6 }, vey: { level: 19, blade: 7 },
};
export const bestBlade = (ctx: Ctx) => ctx.rpg.slots.reduce((n, s) => (s && ITEMS.get(s.id)?.kind === 'weapon' ? Math.max(n, s.level ?? 0) : n), 0);
export const readyFor = (ctx: Ctx, id: SovereignId) => ctx.rpg.level >= READY[id].level && bestBlade(ctx) >= READY[id].blade;
export const readyText = (id: SovereignId) => `level ${READY[id].level}, weapon +${READY[id].blade}`;

/** What to watch for. The first two are the ones that matter most. */
export const TELLS: Record<SovereignId, readonly string[]> = {
  kagerou: [
    'A white spark runs along his sword just before it moves. That spark is your moment to guard.',
    'The last cut of a string comes late. Wait for its own spark, not for the rhythm.',
    'Red threads hang in the air, then open. Step off the line and you are safe.',
    'When his six swords rise, watch the circles on the ground and keep moving.',
    'When he surrounds you with copies, the real one has six swords and always goes last.',
  ],
  raijuna: [
    'Her third thrust waits for the drum. Guard on the beat, not before it.',
    'Rings along the ground can be jumped. She counts them in first.',
    'The spears she leaves standing carry her lightning. Cut them down to break the circuit.',
    'When the whole floor becomes the storm, stand beside a spear. Each one shelters you once.',
  ],
  goroth: [
    'His armour soaks half of every hit until it breaks. Keep hitting: breaking it leaves him open.',
    'After the bell lands, a ring runs outwards. Jump it.',
    'His wide sweeps miss anyone standing close to him. Do not back away.',
    'When he kneels to pray, hurt him. It shrinks the sun. Then run to the edge before it falls.',
  ],
  shiora: [
    'Her choir fires short, short, long. Save your guard for the long one.',
    'When the music stops there are many of her. Strike the one who is singing.',
    'Rings of needles always have gaps, and the gaps turn. Move with them.',
    'In the Requiem, stand perfectly still whenever the mouths close.',
  ],
  nihil: [
    'The great hands fall one, two, and a late third. Keep moving until all three are down.',
    'Walk away from the black hole while it pulls. It pushes when it is done.',
    'His fists can be parried, left and right, in a steady rhythm.',
    'When the lights go out, stand in front of the eye that is shut.',
  ],
  vey: [
    'It copies the weapon in your hand. You already know its reach.',
    'When it raises its guard, leave it alone. Hit it and it answers.',
    'After it vanishes it always comes out behind you.',
    'Rings of teeth each have one tooth missing. Find the gap, or dodge through.',
  ],
};
