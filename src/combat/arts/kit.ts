import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage, type HeroAnim, type StatusKind } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import type { Combat } from '../combat';
import type { Strike, Zone } from '../hits';
import type { Shape } from '../movesets';
import { BOSS_SHARE, OPENING } from './table';

const OPEN_MARKS: StatusKind[] = ['stagger', 'dazed', 'hobbled', 'frozen'];

/** One use of an art: steps at set times, and `tick` every frame in between. */
export class Run {
  t = 0;
  private next = 0;
  /**
   * @param length seconds until it is over, though the player may be free sooner
   * @param hold seconds the art has the body: no other attack, and walking at `move`
   */
  constructor(public length: number, public hold: number, private steps: [at: number, fn: () => void][], private o: { lock?: boolean; move?: number; tick?: (dt: number, t: number) => void; catch?: (d: Damage) => boolean } = {}) {
    steps.sort((a, b) => a[0] - b[0]);
  }
  /** Adds a step, `seconds` after the start. */
  at(seconds: number, fn: () => void) {
    let i = this.next;
    while (i < this.steps.length && this.steps[i][0] <= seconds) i++;
    this.steps.splice(i, 0, [seconds, fn]);
  }
  get holds() { return this.t < this.hold; }
  /** No dodge and no guard either. */
  get locked() { return this.holds && (this.o.lock ?? true); }
  get move() { return this.holds ? this.o.move ?? 0 : 1; }
  /** Takes a blow meant for the player. True when it was taken. */
  catch(d: Damage) { return !!this.o.catch?.(d); }
  /** False once it is over. */
  update(dt: number) {
    this.t += dt;
    while (this.next < this.steps.length && this.steps[this.next][0] <= this.t) this.steps[this.next++][1]();
    this.o.tick?.(dt, this.t);
    return this.t < this.length;
  }
}

/** What every art needs: who it is aimed at, where it hits, and how a blow should feel. */
export class Kit {
  readonly dir = new THREE.Vector3();
  readonly start = new THREE.Vector3();
  target: Actor | null = null;
  private readonly zoneOut: Zone = { shape: 'arc', from: new THREE.Vector3(), dir: new THREE.Vector3(), range: 1, angle: 1, start: new THREE.Vector3() };
  /** Ordinary, boss, open ordinary, open boss. */
  private readonly groups: Actor[][] = [[], [], [], []];
  /** Game time until which everyone counts as open, after a parry or a perfect dodge. */
  openUntil = -1;
  /** The word OPENING has been shown for this use. */
  told = false;
  private readonly before: number[] = [];

  constructor(readonly ctx: Ctx, readonly combat: Combat) {}

  get hits() { return this.combat.melee.hits; }
  get player() { return this.ctx.player; }
  /** The colour of the held weapon's own element, crimson for plain steel. */
  get color() { const e = this.ctx.rpg.heldDef?.weapon?.element ?? 'steel'; return ELEMENT_COLOR[e === 'steel' ? 'cleave' : e]; }

  chest(out: THREE.Vector3) { const p = this.ctx.player.pos; return out.set(p.x, p.y + 1.1, p.z); }

  /** Picks the enemy the player means within `reach`, and faces it, or faces where the player looks. */
  aim(reach: number) {
    const { ctx, combat } = this, p = ctx.player.pos, lock = combat.lockOn;
    this.start.copy(p);
    this.target = null;
    combat.aim(_a, this.dir);
    this.dir.setY(0);
    if (this.dir.lengthSq() < 1e-4) this.dir.set(-Math.sin(ctx.player.yaw), 0, -Math.cos(ctx.player.yaw));
    this.dir.normalize();
    if (lock?.alive && lock.pos.distanceTo(p) - lock.radius < reach + 3) this.target = lock;
    else {
      let low = Infinity;
      for (const a of ctx.actors.hostiles('player', p, reach)) {
        const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz) || 0.01, off = Math.acos(THREE.MathUtils.clamp((dx * this.dir.x + dz * this.dir.z) / d, -1, 1));
        if (off > 0.8) continue;
        const score = off * 1.5 + d / reach + (a.team === 'hollow' ? 0 : 0.6);
        if (score < low) { low = score; this.target = a; }
      }
    }
    this.face();
  }

  /** Turns towards the target, if there still is one. */
  face() {
    const t = this.target, p = this.ctx.player.pos;
    if (!t?.alive) return;
    const dx = t.pos.x - p.x, dz = t.pos.z - p.z;
    if (dx * dx + dz * dz > 0.04) this.dir.set(dx, 0, dz).normalize();
    if (!this.combat.lockOn && !this.ctx.cam.first) {
      const want = Math.atan2(-this.dir.x, -this.dir.z), d = Math.atan2(Math.sin(want - this.ctx.player.yaw), Math.cos(want - this.ctx.player.yaw));
      if (Math.abs(d) < 1.6) this.ctx.player.yaw += d * 0.5;
    }
  }

  /** Distance to the target's near side, or `fallback` without one. */
  gap(fallback: number) { const t = this.target, p = this.ctx.player.pos; return t?.alive ? Math.max(0, Math.hypot(t.pos.x - p.x, t.pos.z - p.z) - t.radius) : fallback; }

  /** A shared zone, valid until the next call. */
  zone(shape: Shape, from: THREE.Vector3, range: number, angle: number, start: THREE.Vector3 = from, dir: THREE.Vector3 = this.dir): Zone {
    const z = this.zoneOut;
    z.shape = shape; z.from.copy(from); z.dir.copy(dir); z.range = range; z.angle = angle; z.start.copy(start);
    return z;
  }

  /** Everyone in a zone, in a fresh list that may be kept. */
  gather(z: Zone): Actor[] { return this.hits.gather(z); }

  /**
   * Hits like a weapon blow, but bosses take a smaller share. Returns everyone it really hurt, in `out`.
   * `status` is put on each of them; bosses get the enemy's own shortened version.
   */
  strike(victims: readonly Actor[], s: Strike, z: Zone, out: Actor[] = [], status?: { kind: StatusKind; seconds: number; power?: number }): Actor[] {
    out.length = 0;
    const { groups, before } = this;
    for (const g of groups) g.length = 0;
    for (const a of victims) if (a.alive) groups[(a.isBoss ? 1 : 0) + (this.open(a) ? 2 : 0)].push(a);
    for (let k = 0; k < groups.length; k++) {
      const group = groups[k];
      if (!group.length) continue;
      for (let i = 0; i < group.length; i++) before[i] = group[i].hp;
      const share = this.share(group[0]);
      // A boss loses balance to an art no faster than it loses health.
      this.hits.strike(group, share === 1 ? s : { ...s, damage: s.damage * share, poise: s.poise * Math.min(1, share) }, z, this.target && group.includes(this.target) ? this.target : group[0]);
      for (let i = 0; i < group.length; i++) if (group[i].hp < before[i]) out.push(group[i]);
      if (k >= 2 && !this.told) { this.told = true; this.word(group[0], 'OPENING', true); }
    }
    if (status) for (const a of out) if (a.alive) a.applyStatus(status.kind, status.seconds, status.power);
    return out;
  }

  /**
   * Arts are made for openings: an enemy that is broken, dazed, hobbled or frozen, or just after a parry or a perfect dodge.
   * Used into a guard that is up, against a boss, they do little.
   */
  open(a: Actor) { return this.ctx.time < this.openUntil || OPEN_MARKS.some((k) => a.hasStatus(k)); }
  share(a: Actor) { return (a.isBoss ? BOSS_SHARE : 1) * (this.open(a) ? OPENING : 1); }

  /** Damage that is not a weapon blow: bleeding torn open, lightning from the sky. Bosses take their share. */
  extra(a: Actor, amount: number, element: Damage['element'], at: THREE.Vector3, kind: Damage['kind'] = 'dot', crit = true) {
    if (!a.alive) return 0;
    return a.takeDamage({ amount: amount * this.share(a), element, source: this.combat.actor, kind, crit, point: at.clone() });
  }

  /** What is still owed by an enemy's bleeding, which is then stopped. */
  drainBleed(a: Actor): number {
    const e = a as Enemy, b = e.statuses?.get('bleed');
    if (!b) return 0;
    e.clearStatus('bleed');
    return (b.left / 0.5) * b.power;
  }

  /** Weapon damage with the player's attack, for damage that does not go through a blow. */
  get blow() { return this.hits.weapon.damage * this.ctx.rpg.stats.attack; }

  /** Plays an animation so that it lasts `seconds`. */
  anim(name: HeroAnim, seconds: number) {
    const { hero } = this.ctx, natural = hero.play(name);
    hero.play(name, { speed: natural / Math.max(0.05, seconds) });
  }

  /** A ribbon off the blade for `seconds`. */
  trail(seconds: number, color = this.color) {
    const { ctx } = this, until = ctx.time + seconds;
    ctx.fx.trail((b, t) => ctx.hero.blade(b, t), { color, seconds: 0.22, boost: 1.4, alive: () => ctx.time < until });
  }

  /** A pause in the world, a shake and a flash, for the moment an art lands. */
  land(weight: number, color = this.color) {
    const { ctx } = this;
    ctx.hitstop(0.05 + 0.07 * weight);
    ctx.cam.shake(0.3 + 0.4 * weight, 0.3);
    ctx.post.impact(0.4 + 0.5 * weight);
    ctx.post.flash(color, 0.08 + 0.1 * weight, 0.18);
  }

  /** The word over the first one hurt. */
  word(a: Actor | undefined, text: string, crit = false) {
    if (!a) return;
    this.ctx.ui.damage(_b.set(a.pos.x, a.pos.y + a.height + 0.5, a.pos.z), 0, { text, crit });
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
