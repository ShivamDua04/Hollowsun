/**
 * How hard the world pushes back: the difficulty chosen when it was made, and how many times it has been walked.
 *
 * Insane is planned. To add it, put 'insane' in `Difficulty` and a row in `RULES`. Every table keyed by
 * `Difficulty` then fails to compile until it says what Insane does, so nothing can be forgotten.
 */
export type Difficulty = 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['normal', 'hard'];

export interface Rules {
  name: string;
  /** One line for the new-world page. */
  blurb: string;
  foeHp: number; foeDamage: number;
  bossHp: number; bossDamage: number;
  /** Breathing room between attacks and after them. 1 is as written, less is faster. */
  recovery: number;
  /** How long a broken Sovereign stays down, as a share of the written time. */
  broken: number;
  /** Seconds between a Sovereign's ultimates in its last form. */
  ultimateEvery: number;
  /** Chance that a Sovereign goes straight from one attack into the next, with no opening between. */
  chain: number;
  /** Seconds after pressing guard in which a blow is parried. */
  parry: number;
  flasks: number;
  /** Extra Hollow allowed to swing at the player at the same time. */
  crowd: number;
  /** Ash and experience from kills, chests and Sovereigns. */
  rewards: number;
  /** Graves the world keeps for you. Dying when this many are waiting loses the oldest for good. */
  graves: number;
}

export const RULES: Record<Difficulty, Rules> = {
  normal: {
    name: 'Normal', blurb: 'The fight as it is meant to be. Fair, not soft. Two graves wait for you before one is lost.',
    foeHp: 1, foeDamage: 1, bossHp: 1, bossDamage: 1, recovery: 1, broken: 1, ultimateEvery: 55, chain: 0, parry: 0.24, flasks: 3, crowd: 0, rewards: 1, graves: 2,
  },
  hard: {
    name: 'Hard', blurb: 'They gang up, recover faster and chain their attacks. Two flasks, a tighter parry, one grave. Better pay.',
    foeHp: 1.25, foeDamage: 1.3, bossHp: 1.2, bossDamage: 1.3, recovery: 0.75, broken: 0.7, ultimateEvery: 32, chain: 0.3, parry: 0.17, flasks: 2, crowd: 1, rewards: 1.25, graves: 1,
  },
};

/** What each walk after the first adds. Players keep their level and gear, so the world has to catch up. */
export const CYCLE = { hp: 0.6, damage: 0.4, rewards: 0.5, luck: 0.15 };

export interface SavedStakes { difficulty: Difficulty; cycle: number; eased: boolean }

export class Stakes {
  difficulty: Difficulty;
  /** 0 on the first walk, 1 on New Game+, and so on. */
  cycle: number;
  /** Started on Hard and stepped down to Normal. It cannot be undone. */
  eased: boolean;

  constructor(d?: Partial<SavedStakes>) {
    this.difficulty = d?.difficulty && d.difficulty in RULES ? d.difficulty : 'normal';
    this.cycle = Math.max(0, Math.floor(Number(d?.cycle) || 0));
    this.eased = !!d?.eased;
  }

  get rules(): Rules { return RULES[this.difficulty]; }
  /** Multiplier for an enemy's health. */
  hp(boss: boolean) { return (boss ? this.rules.bossHp : this.rules.foeHp) * (1 + CYCLE.hp * this.cycle); }
  damage(boss: boolean) { return (boss ? this.rules.bossDamage : this.rules.foeDamage) * (1 + CYCLE.damage * this.cycle); }
  get rewards() { return this.rules.rewards * (1 + CYCLE.rewards * this.cycle); }
  /** Added to the player's own luck on every drop roll. */
  get luck() { return CYCLE.luck * this.cycle; }
  /** "Hard, second walk" */
  get label() { return `${this.rules.name}${this.eased ? ' (eased from Hard)' : ''}${this.cycle ? `, walk ${this.cycle + 1}` : ''}`; }

  /** Hard can be stepped down to Normal, once and for good. Nothing can be made harder mid-game. */
  ease(): boolean {
    if (this.difficulty !== 'hard') return false;
    this.difficulty = 'normal'; this.eased = true;
    return true;
  }

  serialize(): SavedStakes { return { difficulty: this.difficulty, cycle: this.cycle, eased: this.eased }; }
}
