import type { Ctx, GarbId, ItemId, Rarity, SovereignId } from '../core/contract';
import type { PartialMods } from './mods';

export interface GarbDef {
  id: GarbId; name: string; rarity: Rarity;
  text: string;
  /** What it does besides numbers, in plain words. The doing is in garb-effects.ts. */
  effect: string;
  /** Where a player gets it. */
  from: string;
  mods?: PartialMods;
}

export const FIRST_GARB: GarbId = 'grave-coat';

export const GARBS: GarbDef[] = [
  { id: 'grave-coat', name: 'Grave Coat', rarity: 'common', from: 'You were buried in it.',
    text: 'The only thing they buried you in that fits.',
    effect: 'Drinking a flask throws back everything standing close to you.' },
  { id: 'wolf-pelt', name: 'Mourner’s Pelt', rarity: 'rare', from: 'Maren makes it at her forge.', mods: { speed: 0.05, maxStamina: 15 },
    text: 'The wolf was at the funeral. It is still at the funeral. +5% speed, +15 stamina.',
    effect: 'A cut straight out of a dodge or a sprint is followed by three claws, and leaves a bleeding wound.' },
  { id: 'crow-mantle', name: 'Crow Mantle', rarity: 'rare', from: 'In chests. Rare and sealed ones most of all.', mods: { critChance: 0.04 },
    text: 'Every feather was given. The beak was not asked. +4% critical chance.',
    effect: 'Jump again in the air and four feathers fly at the nearest enemies.' },
  { id: 'penitent-plate', name: 'Penitent Plate', rarity: 'cursed', from: 'Under the first dungeon you clear. Later, in chests.', mods: { defense: 0.12, speed: -0.04 },
    text: 'He carried his own headstone so nobody else would have to. +12% defence, -4% speed.',
    effect: 'Once you begin a heavy cut, no blow can knock you out of it. You still feel them.' },
  { id: 'crimson-haori', name: 'The Thousandth Haori', rarity: 'sovereign', from: 'Kagerou’s torn sleeve, sewn at Maren’s forge.', mods: { critChance: 0.05, attack: 0.05 },
    text: 'It was white for the first nine hundred. +5% critical chance, +5% weapon damage.',
    effect: 'A perfect dodge leaves your shadow behind. It cuts whoever missed you, twice.' },
  { id: 'storm-train', name: 'Unworn Wedding', rarity: 'sovereign', from: 'Raijuna’s burnt train, sewn at Maren’s forge.', mods: { speed: 0.06, rite: 0.06 },
    text: 'The guests are still up there, waiting for the music. +6% speed, +6% rite damage.',
    effect: 'Every third cut that lands calls down lightning, which jumps to two more. The drums on your back keep count.' },
  { id: 'furnace-habit', name: 'Furnace Habit', rarity: 'sovereign', from: 'Goroth’s cracked plate, recast at Maren’s forge.', mods: { defense: 0.15, maxHp: 20 },
    text: 'He kept the fire in here, so it would not get to them. +15% defence, +20 health.',
    effect: 'Every blow you guard or parry is kept as heat, up to three. Your next heavy cut lets it all out.' },
  { id: 'pale-tailcoat', name: 'Conductor’s Tails', rarity: 'sovereign', from: 'Shiora’s porcelain button, dressed at Maren’s forge.', mods: { rite: 0.12, maxDread: 10 },
    text: 'Pressed every evening for a concert that is always tomorrow. +12% rite damage, +10 Dread.',
    effect: 'Cast a rite and the masks on your shoulders sing after it: short, short, long. Each note is a needle of ice.' },
  { id: 'empty-robe', name: 'Nobody’s Robe', rarity: 'sovereign', from: 'Nihil’s empty sleeve, filled at Maren’s forge.', mods: { dreadGain: 0.12, maxHpPct: -0.1 },
    text: 'There is room in it for a king, or for you, or for neither. +12% Dread gained, -10% health.',
    effect: 'Every 30 seconds one blow finds nobody inside, and black hands take hold of whoever threw it. The eyes on the back are open when it is ready.' },
];
export const isGarb = (id: ItemId): id is GarbId => GARB_BY_ID.has(id);
export const GARB_BY_ID: ReadonlyMap<string, GarbDef> = new Map(GARBS.map((g) => [g.id, g]));

/** The scrap each Sovereign leaves, and what Maren can make of it. Relics are for the altar; these are for the forge. */
export const REMNANTS: Partial<Record<SovereignId, { id: ItemId; name: string; text: string; garb: GarbId }>> = {
  kagerou: { id: 'haori-scrap', name: 'Torn Crimson Sleeve', garb: 'crimson-haori', text: 'Kagerou tore it off so it would not slow the last cut. Maren can sew the rest back on.' },
  raijuna: { id: 'veil-train', name: 'Burnt Wedding Train', garb: 'storm-train', text: 'Raijuna stepped on it once, at the altar, and never again. Maren still has thread.' },
  goroth: { id: 'saints-plate', name: 'Cracked Saint’s Plate', garb: 'furnace-habit', text: 'Still too hot to hold. Goroth held it for thirty years. Maren has tongs.' },
  shiora: { id: 'choir-button', name: 'Porcelain Button', garb: 'pale-tailcoat', text: 'Shiora did it up before every concert. Maren can find a coat to go around it.' },
  nihil: { id: 'empty-sleeve', name: 'Empty Sleeve', garb: 'empty-robe', text: 'Something in it holds your hand back. Maren will only work on it by daylight, which is a joke.' },
};

/** Where a garb comes from, without naming Sovereigns nobody has met. */
export function garbSource(ctx: Ctx, id: GarbId): string {
  const owner = (Object.keys(REMNANTS) as SovereignId[]).find((s) => REMNANTS[s]!.garb === id);
  return owner && !ctx.story.slain.has(owner) && !ctx.rpg.garbs.has(id) ? 'Made from what a Sovereign leaves behind.' : GARB_BY_ID.get(id)!.from;
}
