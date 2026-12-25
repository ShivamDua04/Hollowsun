import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage, type Element, type HeroAnim, type RiteDef, type SfxName, type StatusKind } from '../core/contract';
import { fxOf, type Fx } from '../fx/fx';
import { NO_GROUND, surfaceY } from '../fx/ground';
import type { Script } from '../fx/timeline';
import { raycast } from '../raycast';
import { Carver } from './terrain';

export type V3 = THREE.Vector3;
export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = Object.freeze(vec(0, 1, 0)) as V3;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** A power: what the menu shows plus how it plays out. */
export interface Rite {
  def: RiteDef;
  /** The cast, as a script on game time. The caster cannot start another rite for `lock` seconds. */
  run(k: Cast): Script;
  lock: number;
  /** Seconds to full charge for hold rites. */
  chargeTime?: number;
  /** Hold rites fire no weaker than this. A quick tap keeps charging until it is reached. */
  minCharge?: number;
  /** Letting go before `minCharge` cancels instead. */
  mustHold?: boolean;
  chargePose?: HeroAnim;
  /** Runs every frame while charging. */
  charging?(k: Cast, charge: number, dt: number): void;
  /** Health spent as a fraction of the maximum. */
  blood?: number;
}

export interface Hurt {
  poise?: number; push?: number; lift?: number; status?: StatusKind; seconds?: number; power?: number;
}

/** Everything one casting of a rite needs: aim, targets, scaled damage and shortcuts for feedback. */
export class Cast {
  readonly fx: Fx;
  readonly color: number;
  readonly carver: Carver;
  /** Eye position and aim when the rite fired. */
  readonly origin = vec();
  readonly dir = vec();
  /** Aim flattened onto the ground. */
  readonly flat = vec();
  charge = 1;
  /** Seconds since charging began. */
  time = 0;
  /** Scratch space for `charging`, such as effects to keep moving. */
  readonly props = new Map<string, unknown>();

  constructor(readonly ctx: Ctx, readonly rite: Rite, readonly school: Element = rite.def.school) {
    this.fx = fxOf(ctx);
    this.color = ELEMENT_COLOR[school];
    this.carver = new Carver(ctx);
    this.refresh();
  }

  /** Reads the current aim again. */
  refresh() {
    this.ctx.combat.aim(this.origin, this.dir);
    this.dir.normalize();
    this.flat.set(this.dir.x, 0, this.dir.z);
    if (this.flat.lengthSq() < 1e-4) this.flat.set(-Math.sin(this.ctx.player.yaw), 0, -Math.cos(this.ctx.player.yaw));
    this.flat.normalize();
  }

  get feet(): V3 { return this.ctx.player.pos; }
  /** Middle of the caster's body. */
  chest(out = vec()) { return out.copy(this.ctx.player.pos).setY(this.ctx.player.pos.y + 1.15); }
  hand(side: 'L' | 'R' = 'R', out = vec()) { return this.ctx.hero.hand(side, out); }
  /** Horizontal direction to the right of the aim. */
  get right(): V3 { return vec(-this.flat.z, 0, this.flat.x); }

  pose(anim: HeroAnim, speed = 1, onHit?: () => void) { return this.ctx.hero.play(anim, { speed, onHit }); }
  sfx(name: SfxName, at?: V3, o: { volume?: number; pitch?: number } = {}) { this.ctx.audio.sfx(name, { at, ...o }); }
  shake(strength: number, seconds?: number) { this.ctx.cam.shake(strength, seconds); }
  /** Screen shake that weakens with distance from the player. */
  quake(at: V3, strength: number, seconds = 0.5) { this.ctx.cam.shake(strength * THREE.MathUtils.clamp(1.25 - at.distanceTo(this.feet) / 60, 0.15, 1), seconds); }

  // --- Targets ---

  /** The enemy being aimed at: the lock-on target, or the best one near the crosshair. */
  target(range: number, wide = 0.45): Actor | null {
    const { combat, actors } = this.ctx;
    if (combat.lockOn?.alive && combat.lockOn.pos.distanceTo(this.feet) < range * 1.3) return combat.lockOn;
    let best: Actor | null = null, score = wide;
    for (const a of actors.hostiles('player', this.feet, range)) {
      const to = middle(a).sub(this.origin), d = to.length(), off = Math.acos(THREE.MathUtils.clamp(to.dot(this.dir) / d, -1, 1));
      const s = off - Math.atan2(a.radius + 0.3, d) + d * 0.004;
      if (s < score) { score = s; best = a; }
    }
    return best;
  }
  /** Where the rite should land: on the target, or on the terrain under the crosshair. */
  spot(range: number, snap = true): V3 {
    const t = snap ? this.target(range) : null;
    if (t) return this.ground(t.pos.clone());
    const hit = raycast(this.ctx.world, this.origin, this.dir, range, true);
    return this.ground(hit ? hit.point.clone().addScaledVector(hit.normal, 0.1) : this.origin.clone().addScaledVector(this.dir, range));
  }
  /** Moves a point down (or slightly up) to the surface. */
  ground(p: V3, down = 30): V3 {
    const y = surfaceY(this.ctx.world, p.x, p.y + 0.3, p.z, 6, down);
    if (y !== NO_GROUND) p.y = y;
    return p;
  }
  near(at: V3, radius: number) { return this.ctx.actors.hostiles('player', at, radius); }

  // --- Damage ---

  damage(amount: number, o: Hurt = {}): Damage {
    return {
      amount: amount * this.ctx.rpg.stats.rite, element: this.school, source: this.ctx.combat.actor, kind: 'rite', poise: o.poise ?? 30, parryable: false,
      status: o.status && { kind: o.status, seconds: o.seconds ?? 2, power: (o.power ?? 3) * this.ctx.rpg.stats.rite },
    };
  }
  /** Hits one enemy, pushed away from `from`. */
  strike(a: Actor, amount: number, from: V3, o: Hurt = {}): number {
    const d = this.damage(amount, o);
    d.knockback = vec(a.pos.x - from.x, 0, a.pos.z - from.z).normalize().multiplyScalar(o.push ?? 5).setY(o.lift ?? 2);
    d.point = middle(a);
    return a.takeDamage(d);
  }
  area(at: V3, radius: number, amount: number, o: Hurt & { edge?: number } = {}): Actor[] {
    const hit = this.near(at, radius);
    for (const a of hit) this.strike(a, amount * lerp(1, o.edge ?? 0.6, Math.min(1, a.pos.distanceTo(at) / radius)), at, o);
    return hit;
  }
  line(a: V3, b: V3, radius: number, amount: number, o: Hurt = {}): Actor[] {
    const d = this.damage(amount, o);
    d.knockback = b.clone().sub(a).setY(0).normalize().multiplyScalar(o.push ?? 6).setY(o.lift ?? 2);
    return this.ctx.actors.damageLine('player', a, b, radius, d);
  }

  /** Camera shot that starts and ends outside of walls. Offsets are right, up and back from the caster. */
  shot(from: [number, number, number], to: [number, number, number], look: V3 | (() => V3), seconds: number, fov?: number) {
    const eye = this.chest().setY(this.feet.y + 1.6), r = this.right, place = (o: [number, number, number]) => {
      const d = vec().addScaledVector(r, o[0]).addScaledVector(UP, o[1]).addScaledVector(this.flat, -o[2]), len = d.length();
      d.normalize();
      const wall = raycast(this.ctx.world, eye, d, len, true);
      return eye.clone().addScaledVector(d, wall ? Math.max(0.4, wall.dist - 0.4) : len);
    };
    this.ctx.cam.cinematic({ from: place(from), to: place(to), look, seconds, fov });
  }
}

export const middle = (a: Actor, out = vec()) => out.set(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z);

/** Pulls an actor towards a point. Bosses resist. */
export function drag(a: Actor, to: V3, force: number, dt: number) {
  const d = vec(to.x - a.pos.x, to.y - a.pos.y - a.height * 0.5, to.z - a.pos.z), len = d.length() || 1, k = a.isBoss ? 0.12 : 1;
  a.vel.addScaledVector(d, (force * k * dt) / len);
  // Without damping the victims orbit instead of falling in.
  a.vel.multiplyScalar(Math.exp(-(a.isBoss ? 0.5 : 3) * dt));
  if (!a.isBoss) a.vel.y += 26 * dt * Math.min(1, 6 / len);
}

/** Colour of ink used by every school's shadows. */
export const INK = 0x08060c;
