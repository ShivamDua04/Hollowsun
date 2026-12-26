import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Element, type StatusKind } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import { fxOf, type Fx } from '../../fx/fx';
import type { Reactions } from './reactions';
import type { ReactionDef } from './table';

type V3 = THREE.Vector3;
/** Bosses feel a reaction, but never as much as those who cannot fight back. BOSS_BITE is the least it takes, in shares of full health per `k`, so it still matters against the last of them. */
const BOSS_SHARE = 0.6, BOSS_POISE = 0.4, BOSS_BITE = 0.02;

/** One reaction as it happens: where, on whom, and safe ways to hurt and mark others. */
export class Moment {
  readonly fx: Fx;
  readonly color: number;
  /** Middle of the body it began on, and the ground below it. */
  readonly at = new THREE.Vector3();
  readonly floor = new THREE.Vector3();
  /** Damage that spent burns and wounds had left to do. The next hit deals it, so a reaction is never a bad trade. */
  private owed = new Map<Enemy, number>();

  constructor(readonly ctx: Ctx, private system: Reactions, readonly def: ReactionDef, readonly target: Enemy, private depth: number, private power: number, readonly blow: number) {
    this.fx = fxOf(ctx);
    this.color = ELEMENT_COLOR[def.element];
    this.place();
  }
  private place() { this.middle(this.target, this.at); this.floor.copy(this.target.pos); this.floor.y += 0.08; }

  begin() {
    this.place();
    this.spend(this.target);
    this.ctx.ui.damage(new THREE.Vector3(this.at.x, this.target.pos.y + this.target.height + 0.7, this.at.z), 0, { text: this.def.name.toUpperCase(), element: this.def.ink ?? this.def.element, crit: true });
  }

  middle(a: Enemy, out = new THREE.Vector3()) { return out.set(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z); }

  /** The nearest enemies in reach, the first one included. */
  near(radius: number, most: number, only?: (a: Enemy) => boolean): Enemy[] {
    const out = (this.ctx.actors.hostiles('player', this.at, radius) as Enemy[]).filter((a) => a !== this.target && (!only || only(a))).slice(0, most);
    if (this.target.alive) out.unshift(this.target);
    return out;
  }
  wet(a: Enemy) { return this.system.wet(a); }

  /** Takes the marks this reaction used, and lets the enemy rest from it. */
  spend(a: Enemy) {
    let owed = this.owed.get(a) ?? 0;
    for (const k of this.def.spends) {
      const s = a.statuses.get(k);
      if (s && (k === 'burn' || k === 'bleed' || k === 'shock')) owed += Math.max(0, s.left / 0.5) * s.power * (k === 'shock' ? 0.6 : 1);
      a.clearStatus(k);
    }
    if (owed) this.owed.set(a, owed);
    this.system.shield(a, this.def.id);
  }

  /** `k` multiplies the power of the player's gear, unless `amount` names the damage. These hits are 'dot', so no other effect answers them. */
  hurt(a: Enemy, k: number, o: { poise?: number; push?: V3; element?: Element; amount?: number } = {}) {
    const full = o.amount ?? this.power * k, poise = o.poise && o.poise * (a.isBoss ? BOSS_POISE : 1);
    const amount = (a.isBoss ? Math.max(full * BOSS_SHARE, a.maxHp * BOSS_BITE * k) : full) + (this.owed.get(a) ?? 0);
    this.owed.delete(a);
    this.system.within(this.depth, () => a.takeDamage({ amount, poise, element: o.element ?? this.def.element, source: this.ctx.combat.actor, kind: 'dot', parryable: false, knockback: o.push, point: this.middle(a) }));
  }
  mark(a: Enemy, kind: StatusKind, seconds: number, power?: number) { this.system.within(this.depth, () => a.applyStatus(kind, seconds, power)); }
  /** Damage of the blow that caused this, kept between sensible limits. */
  share(k: number) { return THREE.MathUtils.clamp(this.blow * k, this.power, this.power * 2.4); }
}
