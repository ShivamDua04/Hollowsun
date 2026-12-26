import * as THREE from 'three';
import type { Actor, Ctx } from '../../core/contract';
import { CHEST, type Tether } from '../../player';
import { host } from '../../rpg/host';
import type { Combat } from '../combat';
import { castSolid } from '../cast';
import type { Zone } from '../hits';
import { Enemy } from '../../actors/enemy';
import { ChainAim, chest, hookable, MIN_REACH } from './aim';
import { ChainLook } from './look';
import { ChainSight } from './sight';

const REACH = 22, REACH_PER_RANK = 4;
const COOLDOWN = 1.5, MISS_COOLDOWN = 0.6;
/** Blocks per second the hook flies. */
const HOOK_SPEED = 85;
/** Reeling: starting speed of the pull, and how quickly it grows. */
const REEL = 16, REEL_GROWTH = 55;
/** How long a swing may hang, and how short it reels itself before it stops. */
const SWING_TIME = 8, SWING_REEL = 8;
const ZIP_TIME = 1.6, YANK_TIME = 0.42, RETRACT = 0.2;
/** Seconds after letting go in which a hard landing hurts nothing. */
const SOFT = 1.4;

type State = 'idle' | 'out' | 'hooked' | 'back';
/** What a hook that has bitten is doing. */
type Mode = 'swing' | 'zip' | 'pull' | 'yank' | 'miss';

/** The player may use the chain: Maren hands it over once a road lantern is lit, which comes before the first Sovereign. */
export function hasChain(ctx: Ctx): boolean {
  return ctx.mode === 'builder' || ctx.flags.has('chain') || ctx.flags.has('prep:lamp') || ctx.story.slain.size > 0;
}

/**
 * The grave chain. Tap to reel yourself to where it bites, hold to swing from it and let go to fling. A small
 * enemy is dragged to you, a big one drags you to it. Movement skills in the Chain branch change all of this.
 */
export class GraveChain {
  private state: State = 'idle';
  private mode: Mode = 'miss';
  private held = false;
  private wanted = 0;
  private cool = 0; private coolTotal = 1;
  /** Time in the current state. */
  private t = 0; private flight = 0.1;
  private foe: Actor | null = null;
  private readonly tip = new THREE.Vector3();
  private readonly launch = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  /** The block the hook bit into. */
  private readonly cell = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly tether: Tether = { at: this.anchor, length: 1, zip: false };
  private swingLength = 4;
  private stuck = 0;
  private twang = 0; private phase = 0; private rattle = 0;
  /** The next cooldown is skipped (Unbroken). */
  private free = false;
  private peak = 0;
  private breathAt = -9;
  private readonly aim: ChainAim;
  private readonly look: ChainLook;
  private readonly sight: ChainSight;

  constructor(private ctx: Ctx, private combat: Combat) {
    this.aim = new ChainAim(ctx);
    this.look = new ChainLook(ctx.scene);
    this.sight = new ChainSight(ctx);
    ctx.events.on('swung', (e) => { if (e.kind === 'plunge') this.slam(e.from); });
  }

  get unlocked() { return hasChain(this.ctx); }
  /** Busy: thrown, holding or coming back. */
  get active() { return this.state !== 'idle'; }
  private get reach() { return REACH + REACH_PER_RANK * this.ctx.rpg.rank('chain-reach'); }
  private rank(id: string) { return this.ctx.rpg.rank(id); }

  // --- Controls -----------------------------------------------------------

  press() {
    this.held = true;
    if (!this.unlocked) return;
    this.wanted = 0.2;
    this.tryThrow();
  }

  release() {
    this.held = false;
    if (this.state === 'hooked' && this.mode === 'swing') this.letGo(true);
  }

  /** Drops everything at once, for deaths and cutscenes. */
  drop() {
    if (this.ctx.player.tether === this.tether) this.ctx.player.tether = null;
    this.foe = null;
    if (this.state === 'out' || this.state === 'hooked') this.retract();
  }

  private tryThrow() {
    const { ctx, combat } = this, p = ctx.player;
    if (this.state !== 'idle' || this.cool > 0 || !combat.canAct || !combat.melee.cancellable || combat.defence.committed || p.headInWater) return;
    this.wanted = 0;
    const aim = this.aim.find(this.reach, this.rank('chain-drag'));
    combat.defence.stopGuard();
    combat.melee.cancel();
    ctx.hero.hand('L', this.launch);
    this.foe = aim.kind === 'foe' ? aim.foe : null;
    this.mode = aim.kind === 'foe' ? (aim.heavy ? 'pull' : 'yank') : aim.kind === 'ground' ? 'zip' : 'miss';
    this.anchor.copy(aim.kind === 'foe' || aim.kind === 'ground' ? aim.point : this.aim.far);
    this.cell.copy(aim.cell);
    this.flight = THREE.MathUtils.clamp(this.launch.distanceTo(this.anchor) / HOOK_SPEED, 0.06, 0.4);
    this.tip.copy(this.launch);
    this.state = 'out'; this.t = 0; this.twang = 0;
    if (!ctx.hero.current) ctx.hero.play('castPoint', { speed: 2.6 });
    ctx.audio.sfx('swing', { pitch: 0.62, volume: 0.85 });
    ctx.audio.sfx('click', { pitch: 0.5, volume: 0.6 });
    ctx.cam.punch(1.5);
  }

  // --- Frame --------------------------------------------------------------

  update(dt: number) {
    if (dt <= 0) return;
    const { ctx, combat } = this, p = ctx.player;
    this.cool = Math.max(0, this.cool - dt);
    this.peak = p.onGround || p.inWater ? p.pos.y : Math.max(this.peak, p.pos.y);
    p.wallRun = this.rank('chain-wall') > 0;
    this.wanted = Math.max(0, this.wanted - dt);
    if (this.wanted > 0) this.tryThrow();
    if (combat.dead || ctx.cam.inCinematic || combat.helpless) this.drop();

    this.t += dt;
    this.twang = Math.max(0, this.twang - dt * 2.6);
    this.phase += dt * 34;
    if (this.state === 'out') this.fly();
    else if (this.state === 'hooked') this.hold(dt);
    else if (this.state === 'back') this.reelBack();
    this.draw();
    this.aimView();
  }

  /** The hook in the air. It follows an enemy, so a throw that was right stays right. */
  private fly() {
    const { ctx } = this, k = Math.min(1, this.t / this.flight);
    if (this.foe) {
      if (!this.foe.alive) { this.foe = null; this.mode = 'miss'; } else chest(this.foe, this.anchor);
    }
    ctx.hero.hand('L', this.hand);
    this.tip.lerpVectors(this.hand, this.anchor, 1 - (1 - k) * (1 - k));
    if (k >= 1) this.bite();
  }

  private bite() {
    const { ctx, combat } = this, p = ctx.player;
    if (this.mode === 'miss') {
      ctx.audio.sfx('guard', { at: this.anchor, pitch: 1.9, volume: 0.35 });
      this.cool = MISS_COOLDOWN; this.coolTotal = MISS_COOLDOWN;
      this.retract();
      return;
    }
    ctx.flags.add('chain:used');
    this.state = 'hooked'; this.t = 0; this.stuck = 0; this.twang = 1;
    ctx.fx.burst(this.anchor, { color: 0xffd9b0, count: 14, speed: 6, size: 0.05, seconds: 0.25, gravity: 10 });
    ctx.fx.light(this.anchor, { color: 0xff2e3c, intensity: 1.6, radius: 3, seconds: 0.18 });
    ctx.cam.shake(0.12, 0.15);
    if (!p.onGround && this.rank('chain-breath') && ctx.time - this.breathAt > 2.5) { this.breathAt = ctx.time; ctx.slowmo(0.4, 0.3); }
    if (this.foe) {
      ctx.audio.sfx('hit', { at: this.anchor, pitch: 0.7 });
      ctx.audio.sfx('guard', { at: this.anchor, pitch: 0.6, volume: 0.6 });
      ctx.hitstop(0.045);
      combat.engage();
      if (this.rank('chain-debt')) { combat.gainDread(8); host(ctx).buff('chain-debt', { critChance: 0.4 }, 3); }
    } else ctx.audio.sfx('guard', { at: this.anchor, pitch: 0.75, volume: 0.9 });

    if (this.mode === 'yank') return this.yank(this.foe!);
    const d = this.distance();
    // A held key at the moment it bites means swing, a tap means reel all the way in.
    if (this.mode === 'zip' && this.held) {
      this.mode = 'swing';
      // Short enough that the bottom of the arc clears the ground under the hold.
      const floor = castSolid(ctx.world, this.anchor.x, this.anchor.y - 0.1, this.anchor.z, 0, -1, 0, 40);
      this.swingLength = THREE.MathUtils.clamp(Math.min(d * 0.72, floor - CHEST - 0.5), 3.2, d);
      this.tether.zip = false;
      // Bites a little short, so the swing starts with a tug.
      this.tether.length = Math.max(this.swingLength, d - 1.4);
      if (p.onGround) p.launch(5);
      ctx.audio.sfx('dash', { pitch: 0.65, volume: 0.7 });
    } else {
      this.tether.zip = true;
      this.tether.length = d;
      if (p.onGround) p.launch(4.2);
      ctx.audio.sfx('dash', { pitch: 0.8 });
      ctx.cam.punch(5);
    }
    p.tether = this.tether;
  }

  /** The chain holds. Each kind of hold ends in its own way. */
  private hold(dt: number) {
    const { ctx, combat } = this, p = ctx.player, foe = this.foe;
    if (this.mode === 'yank') { if (!foe?.alive || this.t > YANK_TIME || foe.pos.distanceTo(p.pos) < foe.radius + 1.9) this.retract(); else chest(foe, this.anchor); return; }
    // Jumping let go, or a dodge or a cut took over.
    if (p.tether !== this.tether) { this.letGo(this.mode === 'swing'); return; }
    if (p.inDash || !combat.canAct) { this.letGo(this.mode === 'swing'); return; }
    if (this.mode === 'pull') {
      if (!foe || !hookable(foe)) { this.letGo(false); return; }
      chest(foe, this.anchor);
    }
    p.soften(0.2);
    const d = this.distance(), speed = p.vel.length();
    if (this.mode === 'swing') {
      this.tether.length = Math.max(this.swingLength, Math.min(this.tether.length, d + 0.5) - SWING_REEL * dt);
      this.creak(dt, speed);
      if (this.t > SWING_TIME) this.letGo(true);
      return;
    }
    this.tether.length = Math.max(0.3, this.tether.length - (REEL + REEL_GROWTH * this.t) * dt);
    this.creak(dt, speed * 2);
    const near = this.mode === 'pull' ? foe!.radius + 1.5 : 1.45;
    const flat = Math.hypot(this.anchor.x - p.pos.x, this.anchor.z - p.pos.z);
    if (d < near || (this.mode === 'pull' && flat < near && Math.abs(this.anchor.y - p.pos.y - CHEST) < 2.2)) { this.arrive(); return; }
    this.stuck = speed < 2 && this.t > 0.15 ? this.stuck + dt : 0;
    if (this.stuck > 0.25 || this.t > ZIP_TIME) this.letGo(false);
  }

  /** Pulls a small enemy off its feet and drops it in front of you, stunned. */
  private yank(foe: Actor) {
    const p = this.ctx.player, dx = p.pos.x - foe.pos.x, dz = p.pos.z - foe.pos.z, d = Math.hypot(dx, dz) || 1;
    // A stunned body in the air loses speed as e^-t, so it is thrown hard enough to land where it should.
    const travel = Math.max(0, d - foe.radius - 1.2), flying = foe instanceof Enemy && foe.flying, k = 1 / (1 - Math.exp(-YANK_TIME));
    const rise = THREE.MathUtils.clamp(p.pos.y - foe.pos.y, -4, 4);
    foe.vel.set((dx / d) * travel * k, flying ? rise * k : 0.5 * 29 * YANK_TIME + rise / YANK_TIME, (dz / d) * travel * k);
    foe.applyStatus('stagger', 0.9 + 0.5 * this.rank('chain-drag'));
    this.ctx.audio.sfx('dash', { at: foe.pos, pitch: 0.7 });
  }

  /** Reeled all the way in. On a ledge the last pull throws you over it. */
  private arrive() {
    const { ctx } = this, p = ctx.player, v = p.vel, foe = this.foe;
    p.tether = null;
    p.refreshAir();
    p.soften(SOFT);
    ctx.cam.punch(-3); ctx.cam.shake(0.14, 0.15);
    ctx.audio.sfx('guard', { at: this.anchor, pitch: 0.5, volume: 0.55 });
    if (this.mode === 'pull' && foe) {
      _to.set(foe.pos.x - p.pos.x, 0, foe.pos.z - p.pos.z).normalize();
      v.set(_to.x * 2, Math.min(v.y, 2), _to.z * 2);
      if (this.rank('chain-strike')) this.strike(foe, _to);
    } else {
      const top = this.ledge();
      if (top > p.pos.y - 0.3 && top < p.pos.y + 3.2) {
        _to.set(this.cell.x + 0.5 - p.pos.x, 0, this.cell.z + 0.5 - p.pos.z).normalize();
        v.set(_to.x * 4.5, Math.sqrt(2 * 29 * (top - p.pos.y + 0.75)), _to.z * 4.5);
      } else v.multiplyScalar(0.45);
    }
    this.retract();
  }

  /** Height of the floor on top of the block that was bitten, if there is room to stand there, or -1. */
  private ledge(): number {
    const w = this.ctx.world, { x, y, z } = this.cell, air = (h: number) => !w.isSolid(x, h, z) && !w.isSolid(x, h + 1, z);
    if (!w.isSolid(x, y, z)) return -1;
    if (air(y + 1)) return y + 1;
    return w.isSolid(x, y + 1, z) && air(y + 2) ? y + 2 : -1;
  }

  /** Reel Strike: the arrival is a cut. */
  private strike(foe: Actor, dir: THREE.Vector3) {
    const { ctx, combat } = this, from = ctx.player.eye(new THREE.Vector3());
    from.y -= 0.45;
    const zone: Zone = { shape: 'thrust', from, dir: dir.clone(), range: foe.radius + 2.4, angle: 0.8, start: ctx.player.pos.clone() };
    ctx.hero.play('dashSlash', { speed: 1.4 });
    ctx.fx.slash(chest(foe, new THREE.Vector3()), dir, { color: 0xff2e3c, size: 1.6, roll: 0.4, seconds: 0.22 });
    combat.melee.hits.strike([foe], { damage: 1.5, poise: 2.2, push: 4, lift: 1.5, weight: 0.8, heavy: true }, zone);
  }

  /** Letting go of a swing keeps its speed and adds a little. */
  private letGo(fling: boolean) {
    const { ctx } = this, p = ctx.player, v = p.vel;
    if (p.tether === this.tether) p.tether = null;
    const speed = v.length();
    if (fling && speed > 5) {
      v.x *= 1.12; v.z *= 1.12; v.y = Math.max(v.y + 3.2, 2);
      p.refreshAir();
      ctx.audio.sfx('dash', { pitch: 1.25, volume: 0.8 });
      ctx.cam.punch(4);
      this.free = speed > 9 && this.rank('chain-loop') > 0;
    }
    p.soften(SOFT);
    this.retract();
  }

  private retract() {
    this.state = 'back'; this.t = 0;
    this.launch.copy(this.tip);
    this.foe = null;
    this.ctx.audio.sfx('click', { pitch: 0.65, volume: 0.45 });
  }

  private reelBack() {
    const k = Math.min(1, this.t / RETRACT);
    this.ctx.hero.hand('L', this.hand);
    this.tip.lerpVectors(this.launch, this.hand, k * k);
    if (k < 1) return;
    this.state = 'idle';
    if (this.free) { this.free = false; this.cool = 0; return; }
    if (this.cool > 0) return;
    this.coolTotal = this.cool = COOLDOWN * (1 - 0.25 * this.rank('chain-quick'));
  }

  /** The chain talks while it works: a rattle while reeling, a creak while swinging fast. */
  private creak(dt: number, speed: number) {
    if ((this.rattle -= dt) > 0 || speed < 3) return;
    this.rattle = THREE.MathUtils.clamp(2.2 / speed, 0.06, 0.4);
    this.ctx.audio.sfx('click', { pitch: 0.42 + Math.random() * 0.15, volume: 0.22 });
  }

  /** Headstone Drop: a plunge from high up becomes a shockwave. */
  private slam(from: THREE.Vector3) {
    const { ctx, combat } = this, p = ctx.player, fallen = this.peak - p.pos.y;
    this.peak = p.pos.y;
    if (!this.rank('chain-drop') || fallen < 4) return;
    const radius = Math.min(8.5, 3 + fallen * 0.35), at = new THREE.Vector3(p.pos.x, p.pos.y + 0.1, p.pos.z);
    const zone: Zone = { shape: 'slam', from: from.clone(), dir: new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), range: 0.01, angle: radius, start: at };
    const victims = combat.melee.hits.gather(zone);
    if (victims.length) combat.melee.hits.strike(victims, { damage: Math.min(2.4, 0.5 + fallen * 0.08), poise: 1.6, push: 10, lift: 6, weight: 1, heavy: true }, zone);
    ctx.fx.ring(at, { color: 0xff2e3c, radius, seconds: 0.55, width: 1.2 });
    ctx.fx.ring(at, { color: 0xe8e4da, radius: radius * 0.6, seconds: 0.35 });
    ctx.fx.smoke(at, { color: 0x1a1418, count: 16, size: 1.2, seconds: 0.9, rise: 1 });
    ctx.cam.shake(0.6, 0.45); ctx.post.impact(0.8);
    ctx.audio.sfx('explosion', { at, pitch: 0.7, volume: 0.8 });
  }

  // --- Looks --------------------------------------------------------------

  private distance() { const p = this.ctx.player.pos; return Math.hypot(p.x - this.anchor.x, p.y + CHEST - this.anchor.y, p.z - this.anchor.z); }

  private draw() {
    if (this.state === 'idle') { this.look.hide(); return; }
    const { ctx } = this, p = ctx.player;
    ctx.hero.hand('L', this.hand);
    if (this.state === 'hooked') this.tip.copy(this.anchor);
    const len = this.hand.distanceTo(this.tip);
    let sag = 0, wave = this.twang * 0.22;
    if (this.state === 'out') { const k = Math.min(1, this.t / this.flight); sag = len * 0.07 * (1 - k); wave = 0.18 * (1 - k); }
    else if (this.state === 'back') { sag = len * 0.12; wave = 0.12; }
    else if (p.tether === this.tether) sag = Math.sqrt(Math.max(0, this.tether.length * this.tether.length - len * len)) * 0.45;
    _head.subVectors(this.tip, this.hand);
    if (this.state === 'back') _head.negate();
    if (_head.lengthSq() < 1e-6) _head.set(0, 0, -1);
    this.look.draw(this.hand, this.tip, Math.min(sag, 3), wave, this.phase, _head.normalize(), Math.max(this.twang, this.state === 'out' ? 1 : 0));
  }

  /** Marks what a throw would catch. */
  private aimView() {
    const { ctx } = this, c = ctx.combat;
    if (!this.unlocked || this.state !== 'idle' || ctx.ui.screen !== 'play' || ctx.cam.inCinematic || c.dead) { this.sight.show('off', this.anchor, false, 1); return; }
    const aim = this.aim.find(this.reach, this.rank('chain-drag'));
    const close = aim.kind === 'ground' && aim.point.distanceTo(ctx.player.pos) < MIN_REACH + 2;
    this.sight.show(close ? 'none' : aim.kind, aim.point, aim.heavy, this.cool > 0 ? 1 - this.cool / this.coolTotal : 1);
  }
}

const _to = new THREE.Vector3(), _head = new THREE.Vector3();
