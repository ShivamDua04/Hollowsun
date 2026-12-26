import type { Ctx, Element } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import { found } from './discovery';
import { MARK_OF, REACTIONS } from './table';

const KEYS = ['Q', 'R', 'F', 'G'];
const CARRIES: Partial<Record<Element, string>> = { ember: 'It is burning', storm: 'It is still sparking', frost: 'It is chilled', blood: 'It is bleeding', void: 'The weight still holds it' };
const WITH: Partial<Record<Element, string>> = { ember: 'fire', storm: 'lightning', frost: 'frost', blood: 'a bleeding cut' };

/** The rite of a school the player could cast this moment. */
function key(ctx: Ctx, school: Element): string | null {
  const { rites, combat } = ctx, i = rites.equipped.findIndex((id) => { const d = id && rites.defs.find((x) => x.id === id); return !!d && d.school === school && rites.cooldown(d.id) <= 0 && combat.dread >= d.cost; });
  return i < 0 ? null : KEYS[i];
}

/** A reaction the player has never seen and could cause right now, on somebody close. */
export function chance(ctx: Ctx): { keys: string[]; text: string } | null {
  for (const a of ctx.actors.hostiles('player', ctx.player.pos, 14) as Enemy[]) {
    if (!a.statuses.size) continue;
    for (const r of REACTIONS) {
      if (found(ctx, r.id)) continue;
      if (r.trigger === 'cut') {
        if (r.carried === 'ice' ? a.ice > 0 : a.hasStatus('gravity')) return { keys: ['Hold click'], text: `${r.carried === 'ice' ? 'It is frozen' : CARRIES.void}. Give it a heavy cut` };
        continue;
      }
      for (const kind of a.statuses.keys()) {
        const mark = MARK_OF[kind], answer = mark && (mark === r.carried ? r.trigger : r.eitherWay && mark === r.trigger ? r.carried : null);
        const k = answer && answer !== 'ice' ? key(ctx, answer as Element) : null;
        if (k) return { keys: [k], text: `${CARRIES[mark!]}. Try ${WITH[answer as Element] ?? 'the weight'} on it` };
      }
    }
  }
  return null;
}

/** Two rites on the bar that would answer each other, for a word before the next fight. */
export function pair(ctx: Ctx): { keys: string[]; text: string } | null {
  const fire = key(ctx, 'ember'), bolt = key(ctx, 'storm');
  return fire && bolt ? { keys: [fire, bolt], text: 'Fire, then lightning, on the same enemy. See what happens' } : null;
}
