import type { Rarity } from '../core/contract';
import type { PartialMods } from './mods';

/** States that switch on a charm's second set of bonuses. */
export type Condition = 'hurt' | 'unhurt' | 'brimming';
export interface CharmDef {
  id: string; name: string; rarity: Rarity; text: string;
  mods?: PartialMods;
  when?: { is: Condition; mods: PartialMods };
  /** Left by a Herald. Never found in chests. */
  herald?: true;
}

/** Charms with an effect that numbers cannot express are finished in procs.ts, by id. */
export const CHARMS: CharmDef[] = [
  { id: 'paper-heart', name: 'Paper Heart', rarity: 'common', mods: { maxHp: 25 },
    text: 'Folded by a child, for whoever needed one. +25 health.' },
  { id: 'fox-coin', name: 'Fox Coin', rarity: 'common', mods: { ash: 0.25 },
    text: 'Both sides are heads. Tomo swears this is legal. +25% ash.' },
  { id: 'bone-abacus', name: 'Bone Abacus', rarity: 'common', mods: { xp: 0.2 },
    text: 'Counts what you learn from each of them. +20% experience.' },
  { id: 'mawling-tooth', name: 'Mawling Tooth', rarity: 'common', mods: { critChance: 0.07 },
    text: 'It bites on its own schedule. +7% critical chance.' },
  { id: 'diggers-lamp', name: 'Gravedigger’s Lamp', rarity: 'common', mods: { luck: 0.3, magnet: 6 },
    text: 'Finds what the dead forgot they had. Better drops, pulled from further away.' },
  { id: 'black-candle', name: 'Black Candle', rarity: 'common', when: { is: 'hurt', mods: { attack: 0.4, lifesteal: 0.03 } },
    text: 'Burns brighter near the end. Below 35% health: +40% weapon damage, heal 3% of it.' },

  { id: 'storm-anklet', name: 'Storm Anklet', rarity: 'rare', mods: { speed: 0.12, maxStamina: 25 },
    text: 'You arrive slightly before the sound. +12% speed, +25 stamina.' },
  { id: 'crow-feather', name: 'Crow Feather', rarity: 'rare', mods: { airJumps: 1, speed: 0.04 },
    text: 'The sky owes you one more step. Jump once more in the air, +4% speed.' },
  { id: 'hollow-tongue', name: 'Hollow Tongue', rarity: 'rare', mods: { dreadGain: 0.1 },
    text: 'It repeats their last words so you do not have to. Kills restore 10 Dread.' },
  { id: 'monks-knot', name: 'Monk’s Knot', rarity: 'rare', when: { is: 'unhurt', mods: { rite: 0.3, attack: 0.1 } },
    text: 'Stay untied. Above 90% health: +30% rite damage, +10% weapon damage.' },
  { id: 'mirror-shard', name: 'Mirror Shard', rarity: 'rare',
    text: 'Shows them what they were about to do. Parries heal 8% and freeze everything close.' },
  { id: 'hunger-beads', name: 'Hunger Beads', rarity: 'rare', mods: { lifesteal: 0.06, flaskHeal: -0.5 },
    text: 'One feast or another. Heal 6% of weapon damage, but flasks heal half as much.' },

  { id: 'glass-oath', name: 'Glass Oath', rarity: 'cursed', mods: { attack: 0.5, rite: 0.5, maxHpPct: -0.4 },
    text: 'Swear to end it quickly, one way or the other. +50% to all damage, -40% health.' },
  { id: 'nail-of-spite', name: 'Nail of Spite', rarity: 'cursed', mods: { defense: -0.1 },
    text: 'Pull it out and it is their turn. After you are hurt: +45% weapon damage for 5 seconds. -10% defence.' },
  { id: 'drowned-bell', name: 'Drowned Bell', rarity: 'cursed', mods: { maxDread: 50, dreadGain: 0.3, maxHpPct: -0.15 },
    text: 'Rings when you are deep enough. +50 Dread, +30% Dread gained, -15% health.' },

  { id: 'thousandth-petal', name: 'The Thousandth Petal', rarity: 'sovereign', mods: { critDamage: 0.2 },
    text: 'She was going to give it to him. Each hit in a row adds 3% weapon damage, up to 45%. Being hurt ends it.' },
  { id: 'storm-vow', name: 'Storm Vow', rarity: 'sovereign', mods: { rite: 0.1 },
    text: 'I do, says the sky. Every rite you cast calls lightning on the nearest enemy.' },
  { id: 'saints-cinder', name: 'Saint’s Cinder', rarity: 'sovereign', mods: { defense: 0.25, maxHp: 30 },
    text: 'He only wanted them warm. +25% defence, +30 health, and whoever strikes you burns.' },
  { id: 'choir-mask', name: 'Choir Mask', rarity: 'sovereign', mods: { critChance: 0.05 },
    text: 'It hums along. Kills shatter into frost that chills and cuts everything near.' },
  { id: 'nameless-crown', name: 'Nameless Crown', rarity: 'sovereign', mods: { maxDread: 25 }, when: { is: 'brimming', mods: { attack: 0.35, rite: 0.35, speed: 0.1 } },
    text: 'Heavy only when full. Above 90% Dread: +35% to all damage, +10% speed.' },

  { id: 'drummers-knot', name: 'Drummer’s Knot', rarity: 'rare', herald: true, mods: { speed: 0.06, maxStamina: 20 },
    text: 'Tied round a drumstick worn flat. It still counts in. +6% speed, +20 stamina.' },
  { id: 'kettle-lid', name: 'Kettle Lid', rarity: 'rare', herald: true, mods: { defense: 0.12, maxHp: 15 },
    text: 'Still warm, somehow. +12% defence, +15 health.' },
  { id: 'second-voice', name: 'Second Voice', rarity: 'rare', herald: true, mods: { rite: 0.15, maxDread: 15 },
    text: 'She knew the whole part. +15% rite damage, +15 Dread.' },
  { id: 'falling-circle', name: 'Falling Circle', rarity: 'rare', herald: true, mods: { airJumps: 1, critDamage: 0.1 },
    text: 'Down is a suggestion. Jump once more in the air, +10% critical damage.' },
  { id: 'borrowed-button', name: 'Borrowed Button', rarity: 'rare', herald: true, mods: { critChance: 0.04 }, when: { is: 'unhurt', mods: { attack: 0.2, speed: 0.05 } },
    text: 'From your own coat. You lost it before you were buried. +4% critical chance. Above 90% health: +20% weapon damage, +5% speed.' },
];
export const CHARM_BY_ID: ReadonlyMap<string, CharmDef> = new Map(CHARMS.map((c) => [c.id, c]));
