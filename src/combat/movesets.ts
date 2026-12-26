import type { HeroAnim, WeaponClass } from '../core/contract';

/**
 * What a swing touches:
 * arc    everything within `angle` of the front
 * thrust a line in front, `angle` is its half-width in blocks
 * spin   everything around
 * slam   a circle on the ground in front, `angle` is its radius
 * pass   everything the player ran through, plus the reach in front
 */
export type Shape = 'arc' | 'thrust' | 'spin' | 'slam' | 'pass';

export interface Move {
  anim: HeroAnim;
  /** Whole animation, in seconds, for a weapon of speed 1. */
  time: number;
  shape: Shape; range: number; angle: number;
  /** Multipliers of the weapon's own damage and poise. */
  damage: number; poise: number;
  /** Blocks per second away from the player (negative pulls in) and upwards. */
  push: number; lift: number;
  /** Longest step towards the target before contact, in blocks. */
  step: number;
  /** Seconds after contact when the next light attack may start, and when the player is free again. */
  chain: number; recover: number;
  /** Tilt of the slash effect. */
  roll: number;
  /** Extra hits, in seconds after the first contact. Each does the full `damage`. */
  echo?: number[];
  /** Small hits do not interrupt it. */
  armor?: boolean;
}
/** What a fully charged heavy leaves behind. Blunt and overhead blows daze, cuts at the legs hobble. */
export type Blow = 'dazed' | 'hobbled';
/** The price of a heavy cut. Heavy weapons pay more and get more. */
export interface Commit {
  /** The charge can still be dropped with a dodge. Only the quick weapons allow it. */
  dodge: boolean;
  /** Seconds after the heavy lands before a dodge or guard may take over. */
  lock: number;
  /** Walking speed while charging, 0..1. */
  slow: number;
  /** Extra damage and balance damage of a full charge, as a share of the heavy's own. */
  power: number;
  /** What a full charge leaves behind, and how much longer than usual it lasts. */
  blow: Blow; hold: number;
}
export interface Moveset {
  light: [Move, Move, Move, Move];
  heavy: Move; sprint: Move; launcher: Move; air: Move;
  /** Seconds to a full charge. */
  charge: number;
  critBonus: number;
  /** Pitch of the swing sounds. */
  pitch: number;
  commit: Commit;
  /** How deep each light cut opens a wound, 1 for a katana. */
  bleed: number;
}

const BASE: Move = { anim: 'slash1', time: 0.42, shape: 'arc', range: 2.9, angle: 1.05, damage: 1, poise: 1, push: 3, lift: 1.5, step: 1.2, chain: 0.09, recover: 0.2, roll: 0 };
type Tweak = Partial<Move>;

/** Fills in a class from the four light hits and what makes the rest different. */
function moveset(common: Tweak, light: [Tweak, Tweak, Tweak, Tweak], heavy: Tweak, commit: Commit, more: { sprint?: Tweak; launcher?: Tweak; air?: Tweak; charge?: number; critBonus?: number; pitch?: number; bleed?: number } = {}): Moveset {
  const make = (anim: HeroAnim, t: Tweak): Move => ({ ...BASE, ...common, anim, ...t });
  const time = common.time ?? BASE.time, range = common.range ?? BASE.range;
  return {
    light: light.map((t, i) => make((['slash1', 'slash2', 'slash3', 'slash4'] as const)[i], t)) as Moveset['light'],
    heavy: make('heavy', { time: Math.max(0.5, time * 1.15), damage: 1.7, poise: 2.4, push: 9, lift: 3.5, step: 2, chain: 0.3, recover: 0.34, roll: 1.35, armor: true, ...heavy }),
    sprint: make('dashSlash', { time: 0.5, range: range + 0.4, damage: 1.35, poise: 1.5, push: 7, lift: 2.5, step: 4.2, chain: 0.14, recover: 0.26, roll: 0.15, ...more.sprint }),
    launcher: make('slash3', { time: Math.max(0.44, time), damage: 1.05, poise: 2, push: 0.8, lift: 12.5, step: 1.4, chain: 0.12, recover: 0.24, roll: 1.5, ...more.launcher }),
    air: make('airSlash', { time: Math.min(0.42, time * 0.85), angle: 1.3, damage: 0.85, poise: 1, push: 0.6, lift: 0, step: 1.6, chain: 0.07, recover: 0.16, ...more.air }),
    charge: more.charge ?? 0.7, critBonus: more.critBonus ?? 0, pitch: more.pitch ?? 1, commit, bleed: more.bleed ?? 1,
  };
}

export const MOVESETS: Record<WeaponClass, Moveset> = {
  /** All-rounder. The charged heavy is a drawing cut that passes through the enemy and hobbles it. */
  katana: moveset({},
    [{ roll: -0.45 }, { time: 0.4, roll: 0.45, damage: 1.05 }, { time: 0.44, roll: 0.05, damage: 1.15, angle: 1.35 }, { time: 0.58, roll: 1.4, damage: 1.75, poise: 2, push: 8, lift: 3, step: 1.9, range: 3.2, chain: 0.2, recover: 0.3 }],
    { shape: 'pass', angle: 1.1, step: 4.6, range: 2.6, damage: 1.8, roll: 0.02, push: 3 },
    { dodge: false, lock: 0.18, slow: 0.3, power: 1.2, blow: 'hobbled', hold: 1 }),
  /** Slow and wide. Small hits do not stop it, and a full heavy dazes. */
  greatsword: moveset({ time: 0.8, range: 3.6, angle: 1.35, push: 6, lift: 2.5, step: 1.4, chain: 0.2, recover: 0.34, armor: true, poise: 1.2 },
    [{ roll: -0.3 }, { roll: 0.3, damage: 1.05 }, { time: 0.84, roll: 0, shape: 'spin', range: 3.4, damage: 1.2 }, { time: 1, shape: 'slam', range: 3, angle: 2.4, roll: 1.5, damage: 1.9, poise: 2.2, push: 9, lift: 5, chain: 0.34, recover: 0.44 }],
    { time: 0.86, shape: 'slam', range: 3.2, angle: 3.2, damage: 2, poise: 3, push: 10, lift: 6 },
    { dodge: false, lock: 0.34, slow: 0.16, power: 1.45, blow: 'dazed', hold: 1.25 }, { charge: 0.95, pitch: 0.7, bleed: 0.6, sprint: { time: 0.68 } }),
  /** Very fast, short, many small hits that open deep wounds. A charge can still be dodged out of. */
  twin: moveset({ time: 0.29, range: 2.4, angle: 0.95, damage: 0.82, poise: 0.65, push: 1.6, lift: 1, step: 1.3, chain: 0.05, recover: 0.14 },
    [{ roll: -0.6 }, { roll: 0.6 }, { time: 0.36, roll: 0, echo: [0.08] }, { time: 0.56, roll: 0.9, angle: 1.3, echo: [0.07, 0.14, 0.21], damage: 0.7, push: 2.5, step: 1.8, chain: 0.3, recover: 0.36 }],
    { time: 0.5, shape: 'pass', angle: 1, step: 3.8, range: 2.2, damage: 0.8, poise: 1, echo: [0.07, 0.14], push: 2 },
    { dodge: true, lock: 0.06, slow: 0.55, power: 0.95, blow: 'hobbled', hold: 0.8 }, { charge: 0.5, critBonus: 0.05, pitch: 1.35, bleed: 1.35, air: { echo: [0.07], damage: 0.6 } }),
  /** Longest reach, narrow. */
  spear: moveset({ time: 0.45, shape: 'thrust', range: 4.4, angle: 0.7, push: 4, step: 1, chain: 0.1, recover: 0.22 },
    [{}, { damage: 1.05 }, { time: 0.52, shape: 'arc', range: 3.8, angle: 1.6, roll: 0, damage: 1.1 }, { time: 0.6, range: 5.2, step: 2.6, damage: 1.7, poise: 2, push: 9, chain: 0.22, recover: 0.32 }],
    { range: 6, angle: 0.9, step: 3.4, damage: 1.9, push: 12, lift: 2 },
    { dodge: false, lock: 0.2, slow: 0.3, power: 1.2, blow: 'hobbled', hold: 1 }, { bleed: 0.9, sprint: { shape: 'thrust', range: 4.8, angle: 0.8, step: 5 }, launcher: { shape: 'arc', range: 3.6, angle: 0.9 }, air: { shape: 'arc', range: 3.6 }, pitch: 1.1 }),
  /** Huge sweeps that drag enemies closer. */
  scythe: moveset({ time: 0.6, range: 3.8, angle: 1.7, push: -2.5, lift: 1.5, step: 1, chain: 0.15, recover: 0.28 },
    [{ roll: -0.2 }, { roll: 0.2, damage: 1.05 }, { time: 0.66, roll: -0.6, damage: 1.2, push: -5 }, { time: 0.78, shape: 'spin', roll: 0, range: 4.1, damage: 1.6, poise: 2, push: 7, lift: 4, chain: 0.26, recover: 0.36 }],
    { time: 0.76, shape: 'spin', range: 4.8, damage: 1.9, push: -7, lift: 3, roll: 0.1, step: 1.2 },
    { dodge: false, lock: 0.26, slow: 0.24, power: 1.3, blow: 'hobbled', hold: 1.15 }, { charge: 0.8, pitch: 0.85, bleed: 1.1 }),
  /** Slowest, breaks poise and the ground. The heavy holds the body longest and dazes longest. */
  hammer: moveset({ time: 0.92, range: 3, angle: 1.1, push: 9, lift: 3, step: 1.3, chain: 0.24, recover: 0.4, armor: true, poise: 1.3, damage: 1.05 },
    [{ roll: -0.35 }, { roll: 0.35 }, { shape: 'slam', range: 2.4, angle: 2.2, roll: 1.5, damage: 1.35, lift: 5 }, { time: 1.12, shape: 'slam', range: 2.6, angle: 3.2, roll: 1.5, damage: 2.1, poise: 2.4, push: 11, lift: 8, chain: 0.4, recover: 0.5 }],
    { time: 0.95, shape: 'slam', range: 2.8, angle: 4, damage: 2.3, poise: 3.4, push: 12, lift: 9 },
    { dodge: false, lock: 0.4, slow: 0.12, power: 1.6, blow: 'dazed', hold: 1.35 }, { charge: 1.05, pitch: 0.55, bleed: 0.5, sprint: { time: 0.78, shape: 'slam', range: 2.2, angle: 2.6 } }),
  /** Precise needle work: long thin thrusts, flurries and more critical hits. */
  rapier: moveset({ time: 0.31, shape: 'thrust', range: 3.6, angle: 0.55, damage: 0.72, poise: 0.7, push: 2, lift: 0.8, step: 1.4, chain: 0.06, recover: 0.15 },
    [{}, {}, { time: 0.42, damage: 0.48, echo: [0.07, 0.14] }, { time: 0.6, range: 4.4, step: 2.6, damage: 0.55, poise: 0.8, echo: [0.06, 0.12, 0.18, 0.24], push: 2.4, chain: 0.32, recover: 0.38 }],
    { time: 0.5, range: 5, angle: 0.8, step: 4.4, damage: 2.1, push: 6 },
    { dodge: true, lock: 0.08, slow: 0.5, power: 1.05, blow: 'dazed', hold: 0.85 }, { charge: 0.55, critBonus: 0.12, pitch: 1.5, bleed: 1.3, sprint: { shape: 'thrust', range: 4.2, angle: 0.7, step: 5, damage: 1.2 }, launcher: { shape: 'arc', range: 2.9, angle: 0.8 }, air: { shape: 'arc', range: 2.9 } }),
};

/** Last hit of an air combo: drives the enemy back into the ground. */
export const AIR_FINISH: Tweak = { damage: 1.5, poise: 2, lift: -22, push: 2, recover: 0.28, chain: 0.28, roll: 1.4 };
export const PLUNGE = { damage: 1.5, perBlock: 0.13, maxDamage: 4, poise: 3, radius: 2.6 };
/** On a Sovereign it always takes at least `bossShare` of its full health, or breaking one would not be worth the work. */
export const EXECUTE = { damage: 9, bossDamage: 6, bossShare: 0.045, seconds: 1.05 };
