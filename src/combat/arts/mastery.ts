import { WEAPON_CLASS, type Ctx, type WeaponId } from '../../core/contract';
import { EARN, HONE, LEARN } from './table';

export const isWeapon = (id: string | undefined): id is WeaponId => !!id && id in WEAPON_CLASS;

/**
 * How well the player knows each weapon. Hits, parries and kills made with it in hand count.
 * At LEARN its art is learned, at HONE it is honed. Kept per weapon, not per copy.
 */
export class Mastery {
  private points = new Map<WeaponId, number>();
  /** Called the moment a weapon reaches a new tier: 1 learned, 2 honed. */
  onTier: (id: WeaponId, tier: 1 | 2) => void = () => {};

  constructor(private ctx: Ctx) {
    const { events } = ctx;
    events.on('damage', ({ target, info, dealt }) => { if (dealt > 0 && info.kind === 'melee' && info.source === ctx.combat.actor && target !== ctx.combat.actor) this.earn(EARN.hit); });
    events.on('parry', () => this.earn(EARN.parry));
    events.on('kill', ({ byPlayer, actor }) => { if (byPlayer && actor.team !== 'neutral') this.earn(EARN.kill); });
  }

  /** The weapon in hand, if it is one. */
  get held(): WeaponId | null { const id = this.ctx.rpg.held?.id; return isWeapon(id) ? id : null; }

  of(id: WeaponId) { return this.ctx.mode === 'builder' ? HONE : this.points.get(id) ?? 0; }
  /** 0 not yet, 1 learned, 2 honed. */
  tier(id: WeaponId): 0 | 1 | 2 { const p = this.of(id); return p >= HONE ? 2 : p >= LEARN ? 1 : 0; }
  /** 0..1 towards the next tier, 1 once honed. */
  progress(id: WeaponId) { const p = this.of(id); return p >= HONE ? 1 : p >= LEARN ? (p - LEARN) / (HONE - LEARN) : p / LEARN; }

  add(id: WeaponId, n: number) {
    const before = this.tier(id);
    this.points.set(id, Math.min(HONE, (this.points.get(id) ?? 0) + n));
    const after = this.tier(id);
    if (after > before) this.onTier(id, after as 1 | 2);
  }

  private earn(n: number) { const id = this.held; if (id && this.ctx.mode === 'story') this.add(id, n); }

  serialize() { return Object.fromEntries(this.points); }
  restore(data: unknown) {
    if (!data || typeof data !== 'object') return;
    for (const [id, n] of Object.entries(data)) if (isWeapon(id) && typeof n === 'number' && n > 0) this.points.set(id, Math.min(HONE, n));
  }
}
