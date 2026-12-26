import * as THREE from 'three';
import type { Ctx } from '../core/contract';
import { READY, bestBlade } from '../rpg/guide';
import type { UI } from '../ui/ui';
import type { Flame, Reward } from './types';

interface Step { id: string; title: string; detail: () => string; done: () => boolean; target?: () => THREE.Vector3 | undefined; reward?: Reward; after: string }

/** What Maren wants done before anybody goes near a Sovereign: every way of getting stronger, tried once. */
export class Prepare {
  readonly steps: Step[];

  constructor(private ctx: Ctx, lit: readonly Flame[], spots: { maren(): THREE.Vector3 | undefined; lamp(): THREE.Vector3 | undefined; loot(): THREE.Vector3 | undefined }, private pay: (r: Reward) => void) {
    const { rpg } = ctx, want = READY.kagerou;
    this.steps = [
      { id: 'forge', title: 'Strengthen your sword', target: spots.maren, done: () => bestBlade(ctx) >= 1,
        detail: () => 'Use Maren’s forge and strike your sword to +1. She gave you the iron and ash',
        after: 'Each + is 15% more damage. The next one costs more iron and ash, and the dead carry both.' },
      { id: 'skill', title: 'Spend a skill point', done: () => rpg.skills.some((s) => rpg.rank(s.id) > 0),
        detail: () => 'Press L and spend your skill point. Borrowed Years, for more health, is a good first one', reward: { ash: 40 },
        after: 'You get a point every level, and one for every dungeon you clear.' },
      { id: 'lamp', title: 'Light a road lantern', target: spots.lamp, done: () => lit.length > 0,
        detail: () => 'Find a lantern on the road and rest there with E', reward: { ash: 110, items: [['hollow-iron', 2]] },
        after: 'Resting heals you and refills your flasks. If you die, you wake at the last one you used.' },
      { id: 'strong', title: 'Get stronger', target: spots.loot, done: () => rpg.level >= want.level && bestBlade(ctx) >= want.blade,
        detail: () => `Kill the dead and open chests until you are ready: level ${Math.min(rpg.level, want.level)}/${want.level}, sword +${Math.min(bestBlade(ctx), want.blade)}/${want.blade}`,
        reward: { ash: 60, items: [['crimson-tonic', 2], ['gravesalt', 2]] },
        after: 'You are ready for Kagerou. Drink a tonic before you step into his field: hold it, then press Z.' },
    ];
  }
  get current() { return this.steps.find((s) => !this.ctx.flags.has(`prep:${s.id}`)); }
  /** Maren's gift, so that the first strike of the hammer is on her. */
  begin() { this.pay({ xp: 75, ash: 80, items: [['hollow-iron', 1]] }); }

  /** Ticks off whatever has been done, in any order. Returns true once nothing is left. */
  update(): boolean {
    for (const s of this.steps) {
      if (this.ctx.flags.has(`prep:${s.id}`) || !s.done()) continue;
      this.ctx.flags.add(`prep:${s.id}`);
      if (s.reward) this.pay(s.reward);
      (this.ctx.ui as UI).notice({ kind: 'Done', title: s.title, text: s.after, color: '#ffcf6b', seconds: 7 });
      this.ctx.audio.sfx('quest');
    }
    return !this.current;
  }
}
