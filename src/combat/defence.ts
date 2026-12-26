import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage } from '../core/contract';
import type { Combat } from './combat';

const PARRY_SPAM = 0.07;
const DODGE_COST = 20, DODGE_TIME = 0.26, DODGE_FRAMES = 0.32, PERFECT = 0.24, AFTER_HIT = 0.4;
const POISE = 30;
/** A perfect dodge into the attacker, from this close, steps through it and leaves it bare for a moment. */
const THROUGH_REACH = 5, THROUGH_TIME = 1.2;
const SHOT = new THREE.SphereGeometry(0.16, 10, 8), SHOT_GLOW = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });

/** Guard, parry, dodge and everything that happens when the player is hit. */
export class Defence {
  guarding = false;
  private held = false;
  private guardFor = 0;
  private window = 0;
  private sinceGuard = 9;
  private sincePress = 9;
  /** A parry was landed with this guard, so letting go is not mashing. */
  private earned = false;
  private dodgeFor = 9;
  private perfect = false;
  private wanted = 0;
  private airDashed = false;
  private mercy = 0;
  private poise = POISE;
  private poiseRest = 0;
  /** Which way the last dodge went, flat and normalised. */
  private heading = new THREE.Vector3();

  constructor(private ctx: Ctx, private combat: Combat) {}

  /** Cannot be hurt because of a dodge, a recent hit or a cutscene. */
  get safe() { return this.mercy > 0 || this.dodgeFor < DODGE_FRAMES; }
  get dodging() { return this.dodgeFor < DODGE_TIME; }
  /** Too early in a dodge to do anything else. */
  get committed() { return this.dodgeFor < 0.13; }

  protect(seconds: number) { this.mercy = Math.max(this.mercy, seconds); }
  reset() { this.stopGuard(); this.held = false; this.poise = POISE; this.dodgeFor = 9; this.wanted = 0; }

  // --- Guard and dodge ----------------------------------------------------

  guard(down: boolean) {
    this.held = down;
    if (!down) { this.stopGuard(); return; }
    this.window = this.sinceGuard < 0.3 ? PARRY_SPAM : this.ctx.stakes.rules.parry;
    this.sincePress = 0;
    this.raise();
  }

  private raise() {
    const { combat, ctx } = this;
    if (this.guarding || !combat.canAct || this.committed || !combat.melee.cancellable) return;
    combat.melee.cancel();
    this.guarding = true;
    this.guardFor = 0;
    ctx.hero.play('guard');
    ctx.audio.sfx('swing', { volume: 0.35, pitch: 1.5 });
  }

  stopGuard() {
    if (!this.guarding) return;
    this.guarding = false;
    this.sinceGuard = this.earned ? 9 : 0;
    this.earned = false;
    if (this.ctx.hero.current === 'guard') this.ctx.hero.stop('guard');
  }

  dodge() {
    this.wanted = 0.25;
    // A heavy cut has the body. The dodge waits, and says so.
    if (this.combat.melee.locked) this.ctx.audio.sfx('denied', { volume: 0.35, pitch: 0.8 });
    this.tryDodge();
  }

  private tryDodge() {
    const { ctx, combat } = this, p = ctx.player;
    if (!combat.canAct || !combat.melee.cancellable || this.dodgeFor < DODGE_TIME + 0.06) return;
    const air = !p.onGround && !p.inWater;
    if (air && this.airDashed) { this.wanted = 0; return; }
    if (!combat.spendStamina(DODGE_COST)) { this.wanted = 0; return; }
    this.wanted = 0;
    this.airDashed = air;
    this.stopGuard();
    combat.melee.cancel();
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    let { x, y } = p.wish;
    // With no direction held: hop back from a locked enemy, otherwise go forward.
    if (!x && !y) y = combat.lockOn ? -1 : 1;
    p.dash(_a.set(-sin * y + cos * x, 0, -cos * y - sin * x), air ? 16 : 14.5, air ? 0.22 : DODGE_TIME, { float: air, exit: 5.4 });
    this.heading.copy(_a).normalize();
    this.dodgeFor = 0;
    this.perfect = false;
    ctx.hero.play('dash');
    ctx.audio.sfx('dash');
    if (!ctx.cam.first) combat.ghosts.emit(4, 0.055, ELEMENT_COLOR.cleave, { strength: 0.26 });
    else ctx.cam.punch(5);
    if (!air) ctx.fx.smoke(_a.copy(p.pos), { color: 0x4a4048, count: 5, size: 0.5, seconds: 0.4, rise: 0.4 });
    combat.melee.afterDodge(false);
  }

  private perfectDodge(d: Damage) {
    const { ctx, combat } = this;
    this.perfect = true;
    ctx.slowmo(0.3, 0.6);
    ctx.audio.sfx('ready', { pitch: 1.3 });
    ctx.post.flash(0xdfe8ff, 0.18, 0.3);
    ctx.cam.punch(-5);
    const shadow = ctx.rpg.wears('crimson-haori');
    combat.ghosts.emit(shadow ? 2 : 5, 0.03, shadow ? ELEMENT_COLOR.cleave : 0xdfe8ff, { seconds: shadow ? 0.75 : 0.4, strength: shadow ? 1 : 0.6 });
    combat.gainDread(14);
    combat.stamina = Math.min(combat.maxStamina, combat.stamina + DODGE_COST);
    combat.melee.afterDodge(true);
    combat.engage();
    ctx.ui.damage(this.above(), 0, { text: 'PERFECT', element: 'frost' });
    if (d.source?.alive && !d.source.isBoss) d.source.applyStatus('chill', 1.2);
    this.stepThrough(d);
    this.protect(0.35);
    ctx.events.emit('perfectDodge', { attacker: d.source });
  }

  /** Dodging into the blow instead of away from it: the attacker is left bare, so the next heavy cut is a counter. */
  private stepThrough(d: Damage) {
    const a = d.source, p = this.ctx.player.pos;
    if (!a?.alive || a.team === 'player') return;
    _b.set(a.pos.x - p.x, 0, a.pos.z - p.z);
    const far = _b.length();
    if (far > THROUGH_REACH + a.radius || _b.normalize().dot(this.heading) < 0.55) return;
    a.applyStatus('bared', THROUGH_TIME);
    this.ctx.ui.damage(new THREE.Vector3(a.pos.x, a.pos.y + a.height + 0.6, a.pos.z), 0, { text: 'THROUGH', element: 'steel' });
    this.ctx.fx.ring(new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.5, a.pos.z), { color: 0xfff4dc, radius: a.radius + 1.4, seconds: 0.3, width: 0.4 });
    this.ctx.audio.sfx('swing', { at: a.pos, pitch: 0.6 });
  }

  private above() { const p = this.ctx.player.pos; return new THREE.Vector3(p.x, p.y + 2.1, p.z); }

  // --- Being hit ----------------------------------------------------------

  /** Returns the damage that got through. */
  hurt(d: Damage): number {
    const { combat, ctx } = this;
    if (combat.dead || ctx.mode === 'builder') return 0;
    if (d.kind === 'dot') return combat.lose(d.amount * combat.afflictions.vulnerability, d);
    if (d.kind === 'fall') { if (combat.melee.plunging) return 0; const n = combat.lose(d.amount, d); if (!combat.dead) { ctx.audio.sfx('hurt'); ctx.cam.shake(0.4); } return n; }
    if (combat.protectedByScene || this.mercy > 0) return 0;
    if (this.dodgeFor < DODGE_FRAMES) {
      if (!this.perfect && this.dodgeFor < PERFECT) this.perfectDodge(d);
      return 0;
    }
    combat.engage();
    if (this.guarding && this.facing(d)) {
      const parryable = d.parryable ?? (d.kind === undefined || d.kind === 'melee' || d.kind === 'projectile');
      if (parryable && this.guardFor <= this.window) { this.parry(d); return 0; }
      return this.block(d, parryable);
    }
    if (ctx.rpg.wardOff(d)) { this.protect(0.5); return 0; }
    return this.take(d, 1);
  }

  /** True if the attack comes from the half the player looks at. */
  private facing(d: Damage) {
    const p = this.ctx.player;
    if (d.source) _a.set(d.source.pos.x - p.pos.x, 0, d.source.pos.z - p.pos.z);
    else if (d.knockback) _a.copy(d.knockback).setY(0).negate();
    else return true;
    return _a.lengthSq() < 0.2 || (-Math.sin(p.yaw) * _a.x - Math.cos(p.yaw) * _a.z) / _a.length() > -0.17;
  }

  private parry(d: Damage) {
    const { ctx, combat } = this, a = d.source, at = this.clashPoint();
    this.earned = true;
    this.guardFor = 0;
    this.protect(0.3);
    ctx.audio.sfx('parry');
    ctx.hero.play('parry');
    ctx.fx.burst(at, { color: 0xfff0c8, count: 34, speed: 11, size: 0.07, seconds: 0.4, gravity: 9 });
    ctx.fx.ring(at, { color: 0xffe0a0, radius: 1.8, seconds: 0.22 });
    ctx.fx.light(at, { color: 0xffe0a0, intensity: 5, radius: 8, seconds: 0.25 });
    ctx.hitstop(0.09);
    ctx.slowmo(0.3, 0.35);
    ctx.cam.shake(0.4, 0.3);
    ctx.cam.punch(-6);
    ctx.post.flash(0xfff0d0, 0.2, 0.18);
    ctx.post.impact(0.5);
    ctx.ui.damage(this.above(), 0, { text: 'PARRY', element: 'steel' });
    combat.gainDread(18);
    combat.stamina = Math.min(combat.maxStamina, combat.stamina + 25);
    if (a?.alive) {
      if (d.kind === 'projectile') this.reflect(a, at, d);
      else {
        a.applyStatus('stagger', 1.5);
        if (!a.isBoss) combat.melee.execution.expose(a, 1.5);
        // The poise damage waits a frame so the attacker is not hurt in the middle of its own attack.
        combat.after(0, () => { if (a.alive) a.takeDamage({ amount: Math.max(1, combat.melee.hits.weapon.damage * 0.25), element: 'steel', source: combat.actor, kind: 'melee', poise: a.isBoss ? 45 : 5 }); });
      }
    }
    ctx.events.emit('parry', { attacker: a });
  }

  private reflect(a: Actor, at: THREE.Vector3, d: Damage) {
    const { combat, ctx } = this;
    const vel = new THREE.Vector3(a.pos.x - at.x, a.pos.y + a.height * 0.6 - at.y, a.pos.z - at.z).normalize().multiplyScalar(30);
    // One frame later, because a shot fired while the actor system is updating its shots would be dropped.
    combat.after(0, () => ctx.actors.shoot({
      pos: at, vel, radius: 0.3, life: 2.5, team: 'player', homing: { target: a, rate: 6 }, mesh: new THREE.Mesh(SHOT, SHOT_GLOW),
      damage: { ...d, amount: d.amount * 2, source: combat.actor, kind: 'projectile', poise: 30, knockback: vel.clone().multiplyScalar(0.25), status: undefined },
    }));
  }

  private block(d: Damage, solid: boolean): number {
    const { ctx, combat } = this, at = this.clashPoint(), poise = d.poise ?? 12;
    const cost = 6 + d.amount * 0.7 + poise * 0.25;
    if (d.knockback) ctx.player.impulse(_a.copy(d.knockback).multiplyScalar(0.45).setY(0), 0.12);
    const n = combat.lose((d.amount / ctx.rpg.stats.defense) * (solid ? 0.15 : 0.5), d, true);
    if (combat.dead) return n;
    ctx.fx.burst(at, { color: 0xffc27a, count: 14, speed: 7, size: 0.06, seconds: 0.3, gravity: 12 });
    ctx.audio.sfx('guard');
    ctx.events.emit('blocked', { attacker: d.source });
    ctx.cam.shake(0.22);
    ctx.hitstop(0.04);
    combat.gainDread(3);
    combat.drainStamina(cost);
    if (combat.stamina <= 0) {
      this.stopGuard();
      this.held = false;
      combat.afflictions.apply('stagger', 0.9);
      ctx.hero.play('hurt', { speed: 0.6 });
      ctx.audio.sfx('hitHeavy');
      ctx.cam.shake(0.5);
      ctx.ui.damage(this.above(), 0, { text: 'GUARD BROKEN', element: 'cleave', toPlayer: true });
    }
    return n;
  }

  private take(d: Damage, scale: number): number {
    const { ctx, combat } = this, armored = combat.melee.armored;
    const n = combat.lose((d.amount * scale * combat.afflictions.vulnerability * (armored ? 0.8 : 1)) / ctx.rpg.stats.defense, d);
    if (d.status) combat.afflictions.apply(d.status.kind, d.status.seconds, d.status.power);
    if (combat.dead) return n;
    const share = n / combat.maxHp, big = share > 0.16;
    this.poise -= (d.poise ?? 12) * (armored ? 0.4 : 1);
    this.poiseRest = 2;
    const broken = this.poise <= 0 && !combat.melee.unshaken;
    if (broken) this.poise = POISE;
    this.protect(broken ? 0.95 : AFTER_HIT);
    if (d.knockback) ctx.player.impulse(_a.copy(d.knockback).multiplyScalar(armored && !broken ? 0.25 : 1), broken ? 0.35 : 0.16);
    if (!armored || broken) {
      combat.melee.interrupt();
      ctx.hero.play('hurt', { speed: broken ? 0.8 : 1.25 });
      if (broken) combat.afflictions.apply('stagger', 0.5); else combat.recover(0.18);
    }
    ctx.audio.sfx('hurt', { pitch: big ? 0.85 : 1 });
    ctx.cam.shake(0.3 + Math.min(0.5, share * 2), 0.3);
    ctx.post.flash(0xff0020, 0.22 + Math.min(0.3, share), 0.25);
    if (big) { ctx.hitstop(0.07); ctx.post.impact(0.4); }
    ctx.fx.burst(this.clashPoint(), { color: 0xc4002f, count: 14, speed: 5, size: 0.08, seconds: 0.4, gravity: 16 });
    combat.gainDread(n * 0.35);
    return n;
  }

  private clashPoint() {
    const p = this.ctx.player;
    return new THREE.Vector3(p.pos.x - Math.sin(p.yaw) * 0.65, p.pos.y + 1.25, p.pos.z - Math.cos(p.yaw) * 0.65);
  }

  update(dt: number) {
    const { ctx, combat } = this, p = ctx.player;
    this.mercy = Math.max(0, this.mercy - dt);
    this.dodgeFor += dt;
    this.sinceGuard += dt;
    this.sincePress += dt;
    if (p.onGround || p.inWater) this.airDashed = false;
    if ((this.poiseRest -= dt) <= 0) this.poise = Math.min(POISE, this.poise + 25 * dt);
    if (this.wanted > 0) { this.wanted -= dt; this.tryDodge(); }
    if (this.guarding) {
      this.guardFor += dt;
      if (!combat.canAct) this.stopGuard();
      else if (ctx.hero.current === null) ctx.hero.play('guard');
    } else if (this.held && (this.sincePress < 0.2 || !combat.melee.active)) {
      // Holding on after an attack brings the guard back up, but only a fresh press can parry.
      if (this.sincePress > 0.2) this.window = 0;
      this.raise();
    }
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
