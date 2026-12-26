import type { WeaponId } from '../../core/contract';

/** Mastery points for each thing done with a weapon in hand. */
export const EARN = { hit: 1, parry: 4, kill: 3 };
/** Points to learn a weapon's art, and to hone it. */
export const LEARN = 100, HONE = 450;
/** Stamina an art costs. The real price is the cooldown. */
export const ART_STAMINA = 18;
/** Share of an art's damage a Sovereign or a dungeon boss takes. Their control is cut down by the enemy itself. */
export const BOSS_SHARE = 0.3;
/** Damage on an enemy that is open: broken, dazed, hobbled, frozen, or just after a parry or a perfect dodge. */
export const OPENING = 1.8;
/** Seconds after a parry or a perfect dodge in which everyone counts as open. */
export const OPEN_TIME = 1.6;
/** A honed art comes back this much sooner. */
export const HONED_COOL = 0.75;

export interface ArtDef {
  name: string;
  /** What it does, for the bag and the handbook. One or two plain lines. */
  text: string;
  /** What honing adds. */
  honed: string;
  /** Seconds before it can be used again. */
  cooldown: number;
}

export const ARTS: Record<WeaponId, ArtDef> = {
  gravebrand: { name: 'Burial Draw', cooldown: 12,
    text: 'A pause, then a drawing cut that passes through everything in a line. The cut lands a moment later. It hobbles.',
    honed: 'Reaches further and opens a wound.' },
  thousandcuts: { name: 'The Seventh Blade', cooldown: 13,
    text: 'A drawing cut through a line, then six cuts from nowhere on everyone it passed. The seventh hesitates, and is sure.',
    honed: 'Eight cuts before the last.' },
  sixthmouth: { name: 'Say Your Name', cooldown: 14,
    text: 'A lunge and a bite. Tears open every bleeding wound it closes on, and gives you back a share of what it took.',
    honed: 'Gives back more, and a little Dread.' },
  mournweight: { name: 'Earthsplitter', cooldown: 14,
    text: 'An overhead blow that splits the ground ahead. Everyone on the crack is thrown up and dazed.',
    honed: 'A longer crack that bursts at the end.' },
  nullcrown: { name: 'Abdication', cooldown: 16,
    text: 'Raise the crown and everyone near falls towards it, held by gravity. Then bring it down on all of them.',
    honed: 'Pulls from further away.' },
  twinfangs: { name: 'Red Whirl', cooldown: 12,
    text: 'Spin through them, cutting all around. Every cut deepens their bleeding, and the last one tears it open.',
    honed: 'Spins longer, and you move faster while it lasts.' },
  widowpike: { name: 'Widow’s Vault', cooldown: 12,
    text: 'Plant the spear and vault over them, then come down point first. Nothing touches you on the way up. It hobbles.',
    honed: 'A wider landing that hits harder.' },
  stormpiercer: { name: 'Thrown, Not Given', cooldown: 13,
    text: 'Hurl a bolt of lightning down a long line, shocking all it passes. The sky answers each of them a moment later.',
    honed: 'The answer jumps to one more.' },
  lastharvest: { name: 'Gleaning', cooldown: 13,
    text: 'One huge reaping circle that drags everyone in, then a cut across all of them. Heals you a little for each.',
    honed: 'A wider circle.' },
  furnacemaul: { name: 'The Saint Keeps Warm', cooldown: 16,
    text: 'Leap and bring it down. The ground breaks in three waves. The first dazes, the others set them burning.',
    honed: 'A fourth wave.' },
  choirglass: { name: 'Held Note', cooldown: 13,
    text: 'Stand still and hold the note. The next blow that comes is turned aside and answered with a flurry that freezes. If nothing comes, it is back twice as soon.',
    honed: 'Holds longer, and answers with more.' },
};
