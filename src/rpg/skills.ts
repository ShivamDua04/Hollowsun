import type { SkillDef } from '../core/contract';
import type { PartialMods } from './mods';

export type Branch = 'Blade' | 'Rite' | 'Body' | 'Chain';
export interface SkillNode extends SkillDef {
  branch: Branch;
  /** Depth in the tree, 0 for the root. */
  tier: number;
  /** Bonus per rank. Skills without one are triggered effects in procs.ts, or read by the grave chain. */
  mods?: PartialMods;
}

type Row = [id: string, name: string, max: number, cost: number, needs: string | undefined, description: string, mods?: PartialMods];

/** `cost` is in skill points per rank. */
const TREE: Record<Branch, Row[]> = {
  Blade: [
    ['blade-edge', 'Keen Edge', 5, 1, undefined, '+4% weapon damage per rank.', { attack: 0.04 }],
    ['blade-opening', 'Opening Cut', 1, 2, 'blade-edge', 'The first hit on an unhurt enemy lands again for 60% more.'],
    ['blade-line', 'Vital Line', 3, 1, 'blade-edge', '+4% critical chance per rank.', { critChance: 0.04 }],
    ['blade-cruel', 'Cruel Geometry', 3, 1, 'blade-line', '+15% critical damage per rank.', { critDamage: 0.15 }],
    ['blade-crescent', 'Crescent Debt', 1, 3, 'blade-opening', 'Every sixth weapon hit throws a crimson crescent through everything ahead.'],
    ['blade-riposte', 'Answer in Kind', 1, 2, 'blade-opening', 'A parry grants +60% weapon damage for 3 seconds.'],
    ['blade-ledger', 'Open Ledger', 3, 2, 'blade-cruel', 'Weapon hits heal 1.5% of their damage per rank.', { lifesteal: 0.015 }],
    ['blade-reaper', 'Reaper’s Rhythm', 3, 2, 'blade-crescent', 'Each kill grants +4% damage and speed per rank for 7 seconds. Stacks four times.'],
    ['blade-rites', 'Last Rites', 1, 3, 'blade-ledger', 'Weapon hits finish lesser enemies below 18% health. Each one returns 5 Dread.'],
  ],
  Rite: [
    ['rite-prayer', 'Loud Prayer', 5, 1, undefined, '+5% rite damage per rank.', { rite: 0.05 }],
    ['rite-well', 'Deep Well', 5, 1, 'rite-prayer', '+10 maximum Dread per rank.', { maxDread: 10 }],
    ['rite-hunger', 'Shared Hunger', 3, 1, 'rite-prayer', '+10% Dread gained per rank.', { dreadGain: 0.1 }],
    ['rite-tithe', 'Blood Tithe', 1, 2, 'rite-hunger', 'Kills return 8 Dread.'],
    ['rite-brand', 'Branded', 1, 2, 'rite-well', 'Rites mark enemies for 4 seconds. Marked enemies take 30% more damage.'],
    ['rite-blade', 'Spellblade', 3, 1, 'rite-tithe', 'Casting a rite grants +12% weapon damage per rank for 5 seconds.'],
    ['rite-voice', 'Second Voice', 1, 3, 'rite-tithe', 'One rite in four costs nothing. Vey finds this hilarious.'],
    ['rite-mercy', 'Quiet Mercy', 2, 2, 'rite-brand', 'Casting a rite heals 2.5% of your health per rank.'],
    ['rite-overflow', 'Overflow', 1, 3, 'rite-mercy', 'Casting above 90% Dread also releases a black nova around you.'],
  ],
  Body: [
    ['body-vigor', 'Borrowed Years', 5, 1, undefined, '+14 health per rank.', { maxHp: 14 }],
    ['body-lungs', 'Second Wind', 3, 1, 'body-vigor', '+12 stamina per rank.', { maxStamina: 12 }],
    ['body-scars', 'Scar Tissue', 5, 1, 'body-vigor', '+5% defence per rank.', { defense: 0.05 }],
    ['body-flask', 'Deeper Flask', 3, 2, 'body-scars', 'Carry one more Ember Flask per rank.', { flasks: 1 }],
    ['body-step', 'Graveyard Shift', 3, 1, 'body-lungs', '+4% speed per rank.', { speed: 0.04 }],
    ['body-scavenger', 'Gravedigger’s Eye', 3, 1, 'body-lungs', '+10% ash and better drops per rank.', { ash: 0.1, luck: 0.12 }],
    ['body-slow', 'Slow Sip', 2, 1, 'body-flask', 'Flasks heal 15% more per rank.', { flaskHeal: 0.15 }],
    ['body-sky', 'Third Step', 1, 3, 'body-step', 'Jump one more time in the air.', { airJumps: 1 }],
    ['body-wick', 'Last Wick', 1, 3, 'body-slow', 'Once per rest, falling below 25% health heals 40% and throws enemies back.'],
  ],
  // Read by src/combat/chain: ways of moving, for anyone who would rather not stand still.
  Chain: [
    ['chain-reach', 'Long Burial', 3, 1, undefined, 'The chain reaches 4 blocks further per rank.'],
    ['chain-quick', 'Quick Hands', 2, 1, 'chain-reach', 'The chain is ready again 25% sooner per rank.'],
    ['chain-strike', 'Reel Strike', 1, 2, 'chain-reach', 'Pulling yourself to an enemy ends in a cut that hits hard and breaks balance.'],
    ['chain-wall', 'Wall Walker', 1, 2, 'chain-quick', 'Sprint and jump beside a wall to run along it. Jump again to kick off.'],
    ['chain-drag', 'Undertow', 2, 2, 'chain-strike', 'Yanked enemies stay stunned longer. At rank 2 the chain drags heavy ones too.'],
    ['chain-drop', 'Headstone Drop', 1, 2, 'chain-wall', 'A plunge from high up lands as a shockwave. The further you fell, the wider and harder.'],
    ['chain-loop', 'Unbroken', 1, 3, 'chain-wall', 'Letting go of a swing at speed readies the chain at once. Swing from one hold to the next.'],
    ['chain-breath', 'Held Breath', 1, 2, 'chain-drag', 'Catching something in mid-air slows the world for a heartbeat.'],
    ['chain-debt', 'Debt Collector', 1, 3, 'chain-breath', 'Every hook that catches an enemy gives 8 Dread and +40% critical chance for 3 seconds.'],
  ],
};

export const SKILLS: SkillNode[] = (Object.entries(TREE) as [Branch, Row[]][]).flatMap(([branch, rows]) => {
  const tiers = new Map<string, number>();
  return rows.map(([id, name, max, cost, needs, description, mods]) => {
    const tier = needs ? tiers.get(needs)! + 1 : 0;
    tiers.set(id, tier);
    return { id, name, max, needs, description, mods, branch, tier, cost: () => cost };
  });
});
export const SKILL_BY_ID: ReadonlyMap<string, SkillNode> = new Map(SKILLS.map((s) => [s.id, s]));
