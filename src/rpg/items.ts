import { WEAPON_CLASS, type Element, type ItemDef, type Rarity, type SovereignId, type WeaponId } from '../core/contract';
import { BLOCKS } from '../blocks';
import { CHARMS } from './charms';
import { CONSUMABLES } from './consumables';
import { FURNITURE } from './home/furniture';
import { GARBS, REMNANTS } from './garbs';
import type { PartialMods } from './mods';

interface WeaponRow { name: string; rarity: Rarity; element: Element; damage: number; speed: number; poise: number; text: string; mods?: PartialMods }

/** `mods` apply while the weapon is held and are spelled out in the description. */
export const WEAPONS: Record<WeaponId, WeaponRow> = {
  gravebrand: { name: 'Gravebrand', rarity: 'common', element: 'steel', damage: 13, speed: 1, poise: 12,
    text: 'They buried it with you. It would rather have been buried with someone else. Grows 7% stronger with every Sovereign slain.' },
  mournweight: { name: 'Mournweight', rarity: 'rare', element: 'steel', damage: 27, speed: 0.84, poise: 34, mods: { defense: 0.08 },
    text: 'A cathedral door, sharpened. Slow to argue, hard to answer. +8% defence.' },
  twinfangs: { name: 'Twin Fangs', rarity: 'rare', element: 'blood', damage: 9, speed: 1.2, poise: 6, mods: { critChance: 0.06 },
    text: 'Two knives that finish each other’s sentences. +6% critical chance.' },
  widowpike: { name: 'Widowpike', rarity: 'rare', element: 'steel', damage: 15, speed: 1.02, poise: 15, mods: { maxStamina: 20 },
    text: 'Keeps the living at the length of a proper goodbye. +20 stamina.' },
  lastharvest: { name: 'Last Harvest', rarity: 'cursed', element: 'blood', damage: 21, speed: 0.92, poise: 20, mods: { lifesteal: 0.03 },
    text: 'The field was people. Heals 3% of the damage it deals.' },
  thousandcuts: { name: 'A Thousand Cuts', rarity: 'sovereign', element: 'cleave', damage: 17, speed: 1.12, poise: 13, mods: { critChance: 0.1 },
    text: 'Kagerou’s seventh blade, the one that hesitated. +10% critical chance.' },
  stormpiercer: { name: 'Stormpiercer', rarity: 'sovereign', element: 'storm', damage: 19, speed: 1.06, poise: 16, mods: { speed: 0.08 },
    text: 'A wedding gift from the sky, thrown rather than given. +8% speed.' },
  furnacemaul: { name: 'Furnace Maul', rarity: 'sovereign', element: 'ember', damage: 39, speed: 0.8, poise: 62, mods: { maxHp: 30 },
    text: 'Goroth kept a city warm with it. Once. +30 health.' },
  choirglass: { name: 'Choirglass', rarity: 'sovereign', element: 'frost', damage: 14.5, speed: 1.25, poise: 8, mods: { critDamage: 0.35 },
    text: 'A baton filed to a point. Every thrust is a note held too long. +35% critical damage.' },
  nullcrown: { name: 'Nullcrown', rarity: 'sovereign', element: 'void', damage: 32, speed: 0.88, poise: 44, mods: { rite: 0.12, dreadGain: 0.15 },
    text: 'A king’s spine with the name scraped off. +12% rite damage, +15% Dread gained.' },
  sixthmouth: { name: 'Sixth Mouth', rarity: 'sovereign', element: 'blood', damage: 24, speed: 1.15, poise: 20, mods: { lifesteal: 0.05, critChance: 0.08 },
    text: 'It says your name when you draw it. Do not answer. Heals 5% of damage, +8% critical chance.' },
};

export const SOVEREIGN_WEAPON: Record<SovereignId, WeaponId> = {
  kagerou: 'thousandcuts', raijuna: 'stormpiercer', goroth: 'furnacemaul', shiora: 'choirglass', nihil: 'nullcrown', vey: 'sixthmouth',
};
/** What each Sovereign could not put down. Kept, or burned at the altar for a charm. */
export const SOVEREIGN_RELIC: Partial<Record<SovereignId, string>> = {
  kagerou: 'cracked-mask', raijuna: 'wedding-veil', goroth: 'saints-rosary', shiora: 'silent-score', nihil: 'scratched-name',
};

const MATERIALS: [id: string, name: string, rarity: Rarity, text: string][] = [
  ['hollow-iron', 'Hollow Iron', 'common', 'Iron that has forgotten it was ever in the ground. Rings before you strike it.'],
  ['bone-shard', 'Bone Shard', 'common', 'Someone’s. They have stopped asking for it back.'],
  ['spirit-thread', 'Spirit Thread', 'common', 'What a ghost leaves on a doorframe. Holds a stitch, and a grudge.'],
  ['cinder', 'Cinder', 'common', 'A coal that refused to go out with the sun.'],
  ['beast-sinew', 'Beast Sinew', 'common', 'Still twitches when wolves howl.'],
  ['storm-glass', 'Storm Glass', 'rare', 'Sand, one second after lightning. Hums before rain.'],
  ['ember-core', 'Ember Core', 'rare', 'The warm part of something that is no longer warm.'],
  ['frost-tear', 'Frost Tear', 'rare', 'Wept in tune. Never melts, only gets quieter.'],
  ['void-silk', 'Void Silk', 'rare', 'Cloth cut from the space behind a door.'],
  ['blood-amber', 'Blood Amber', 'rare', 'There is something in the middle. It has your eyes.'],
  ['eclipse-glass', 'Eclipse Glass', 'cursed', 'Falls out of the sky on a red night, still warm. The people at your hearth know what to do with it.'],
  ['sun-splinter', 'Sun Splinter', 'cursed', 'A crumb from the meal. Four of them remember being a shard.'],
  ['sun-shard', 'Sun Shard', 'sovereign', 'A fifth of the morning. Warm the way a hand is warm.'],
];

const KEYS: [id: string, name: string, rarity: Rarity, text: string][] = [
  ['headstone-chip', 'Chip of Your Headstone', 'common', 'Your name, spelled right. The date is wrong by ninety-nine days.'],
  ['iori-ribbon', 'Iori’s Ribbon', 'rare', 'Red once. Tied in the knot you taught her.'],
  ['cracked-mask', 'Cracked White Mask', 'sovereign', 'Kagerou painted 999 marks inside. The last one is a flower.'],
  ['wedding-veil', 'Singed Wedding Veil', 'sovereign', 'Raijuna never lifted it. Nobody ever came to.'],
  ['saints-rosary', 'The Saint’s Rosary', 'sovereign', 'One bead for each house Goroth kept warm. It is a long rosary.'],
  ['silent-score', 'Unplayed Score', 'sovereign', 'Shiora’s last page. Every bar is a rest.'],
  ['scratched-name', 'A Name, Scratched Out', 'sovereign', 'Hold it to the light and it is almost yours.'],
];

function build(): ItemDef[] {
  const out: ItemDef[] = [];
  for (const [id, w] of Object.entries(WEAPONS) as [WeaponId, WeaponRow][]) {
    out.push({ id, name: w.name, kind: 'weapon', rarity: w.rarity, description: w.text, stack: 1, weapon: { class: WEAPON_CLASS[id], damage: w.damage, speed: w.speed, poise: w.poise, element: w.element } });
  }
  out.push({ id: 'gravepick', name: 'Gravepick', kind: 'tool', rarity: 'common', description: 'Maren used it to put you in. You used it to get out. Digs twice as fast as bare hands.', stack: 1 });
  for (const [id, name, rarity, description] of MATERIALS) out.push({ id, name, kind: 'material', rarity, description, stack: 999 });
  for (const [id, name, rarity, description] of KEYS) out.push({ id, name, kind: 'key', rarity, description, stack: 1 });
  for (const c of CONSUMABLES) out.push({ id: c.id, name: c.name, kind: 'consumable', rarity: c.rarity, description: c.text, stack: c.stack, use: c.use });
  for (const c of CHARMS) out.push({ id: c.id, name: c.name, kind: 'charm', rarity: c.rarity, description: c.text, stack: 1 });
  for (const f of FURNITURE) out.push({ id: f.id, name: f.name, kind: 'furniture', rarity: 'common', description: f.text, stack: 20 });
  for (const g of GARBS) out.push({ id: g.id, name: g.name, kind: 'garb', rarity: g.rarity, description: g.text, stack: 1 });
  for (const r of Object.values(REMNANTS)) out.push({ id: r.id, name: r.name, kind: 'key', rarity: 'sovereign', description: r.text, stack: 1 });
  for (const b of BLOCKS) if (b?.category) out.push({ id: blockItem(b.id), name: b.name, kind: 'block', rarity: 'common', description: b.light >= 8 ? 'Gives light.' : b.gravity ? 'Falls when nothing holds it up.' : '', stack: 250 });
  return out;
}

export const blockItem = (id: number) => `block:${id}`;
export const ITEMS: ReadonlyMap<string, ItemDef> = new Map(build().map((d) => [d.id, d]));
