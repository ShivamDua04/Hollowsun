import * as THREE from 'three';
import type { Ctx, Damage, Element, StatusKind } from '../../core/contract';
import { Enemy, type EnemyStats } from '../enemy';
import type { Model } from './model';
import { clamp01, damp, ease } from './motion';
import { pack } from './pack';
import { Steering } from './pathing';

/** Behaviour written as a generator: every `yield` hands back the seconds since the last frame. */
export type Script = Generator<void, void, number>;
export type SpawnOpts = { tier?: number; site?: string; marker?: string };
export type Mood = 'idle' | 'patrol' | 'notice' | 'stalk' | 'attack' | 'search' | 'return' | 'flee';

export interface Blow {
  /** Multiplies the creature's own damage. */
  mult?: number; push?: number; lift?: number; element?: Element; poise?: number; parryable?: boolean; status?: Damage['status'];
}

const ELITE_RIM = 0xff2a3c;
/** Grave-fire on raiders: pale enough to stand out from a crimson elite, warm enough to belong to the dead. */
const RAID_RIM = 0xffb09a;
const BLOOD = 0xff2a2a;

/** Shared mind of every creature: senses, moods, manners in a group, telegraphed attacks and a proper death. */
export abstract class Creature extends Enemy {
  mood: Mood = 'idle';
  /** Knows where its target is and wants to fight. */
  aware = false;
  elite = false;
  /** A place it is walking to for reasons of its own, and how fast (1 is its full speed). */
  march: THREE.Vector3 | null = null; marchPace = 0.45;
  /** Body holder: scaled for elites, sunk while rising out of the ground. */
  protected body = new THREE.Group();
  protected model: Model | null = null;
  protected steer: Steering;
  protected age = 0;
  /** How brightly eyes and cracks burn at rest. */
  private glowBase = 1;
  /** 0..1 while an attack winds up. Drives pose and glow. */
  protected charge = 0;
  /** Seconds until it may attack again. Only runs down between attacks. */
  protected ready = 0.8 + Math.random();
  protected scale = 1;
  protected accent = BLOOD;
  /** How far it notices, chases from home, and how long it takes to climb out of the ground. */
  sight = 22; protected leash = 30; protected riseTime = 0.9;
  protected lastSeen = new THREE.Vector3();
  protected spin = Math.random() < 0.5 ? 1 : -1;
  private script: Script | null = null;
  private stepping = false;
  private senseClock = Math.random() * 0.2;
  private unseen = 0;
  private restClock = 1 + Math.random() * 3;
  private goal = new THREE.Vector3();
  private inkClock = 0;
  private flinch = 0;

  constructor(ctx: Ctx, kind: string, at: THREE.Vector3, stats: EnemyStats, o: SpawnOpts) {
    super(ctx, kind, at, stats, o);
    this.steer = new Steering(ctx.world, this);
    this.yaw = Math.random() * Math.PI * 2;
    this.root.add(this.body);
    this.lastSeen.copy(at);
  }

  protected wear(model: Model) { this.model = model; this.body.add(model.mesh); }

  /** Turns an ordinary creature into an elite: bigger, tougher and burning at the edges. */
  crown() {
    this.elite = true; this.scale = 1.16;
    this.hp = this.maxHp = Math.round(this.maxHp * 1.8);
    this.stats = { ...this.stats, damage: this.stats.damage * 1.25, poise: this.stats.poise * 1.7, ash: this.stats.ash * 3, xp: this.stats.xp * 3 };
    this.poiseLeft = this.stats.poise;
    this.model?.rim(ELITE_RIM, 2.6);
  }

  /** Marks one of a raid. They come at night, so they carry a hard pale rim and burning eyes that read against the dark. */
  brand() {
    this.glowBase = 2.6;
    if (!this.elite) this.model?.rim(RAID_RIM, 3.2);
  }

  /** Sinks into the ground and climbs out again somewhere else, as the dead do. */
  resurface(at: THREE.Vector3) {
    this.cancel();
    this.ctx.fx.smoke(this.pos, { color: 0x120a16, count: 8, size: 0.7, seconds: 1, rise: 0.4 });
    this.pos.copy(at); this.vel.set(0, 0, 0);
    this.age = 0;
  }

  // --- Subclass hooks ---
  /** What to do while fighting and no attack is running. Called every frame. */
  protected abstract engage(dt: number, dist: number): void;
  /** Moves the joints. `fallen` is 0 while alive and rises to 1 in death. */
  protected abstract pose(dt: number, fallen: number): void;
  /** Cleans up after an attack that was cut short. */
  protected interrupted() {}
  protected cry() { this.ctx.audio.sfx('enemyAlert', { at: this.pos, volume: 0.7 }); }

  // --- Mind ---

  protected think(dt: number) {
    if (this.age < this.riseTime) return this.halt(dt);
    this.sense(dt);
    if (this.script) {
      const s = this.script;
      this.stepping = true;
      const over = s.next(this.hasStatus('dazed') ? dt * 0.6 : this.hasStatus('chill') || this.hasStatus('blind') ? dt * 0.7 : dt).done;
      this.stepping = false;
      // A parry or a death inside its own blow has already replaced or ended the script.
      if (this.script !== s) s.return(); else if (over) this.finish();
      return;
    }
    this.ready -= dt;
    if (this.mood === 'return') return this.goHome(dt);
    if (this.aware) { this.mood = 'stalk'; this.engage(dt, this.distTo(this.target)); } else if (this.mood === 'search') this.search(dt); else if (!this.marching(dt)) this.wander(dt);
  }

  get acting() { return !!this.script; }
  get winding() { return !!this.script && this.charge > 0; }
  /** Extra attackers the pack lets through at once. */
  get packRoom() { return this.ctx.stakes.rules.crowd; }
  /** Starts a scripted action, replacing any other. */
  protected run(s: Script) { this.drop(); this.script = s; this.mood = 'attack'; s.next(); }
  /** A generator cannot be closed from inside itself, so a running one is closed after its step. */
  private drop() { if (!this.stepping) this.script?.return(); }
  private finish() { this.script = null; this.charge = 0; pack.done(this); }
  protected cancel() {
    if (!this.script) return;
    this.drop(); this.finish(); this.interrupted();
  }
  /** Runs an attack if the group allows another attacker. `rest` is the pause afterwards. */
  protected attack(make: () => Script, rest: number, ranged = false): boolean {
    if (this.ready > 0 || this.hasStatus('dazed') || !pack.ask(this, ranged)) return false;
    this.ready = rest * (0.8 + Math.random() * 0.4);
    this.run(make());
    return true;
  }

  private sense(dt: number) {
    if ((this.senseClock -= dt) > 0) return;
    this.senseClock = 0.2;
    if (this.hasStatus('blind') && !this.isBoss) { this.lose(); return; }
    const t = this.target, d = t.pos.distanceTo(this.pos);
    if (!t.alive) { if (this.aware) { this.aware = false; this.mood = 'idle'; } return; }
    if (this.site && this.aware && this.pos.distanceTo(this.home) > this.leash && d > 5) { this.aware = false; this.mood = 'return'; return; }
    const range = this.aware ? this.sight * 1.5 : this.sight * (this.ctx.player.sneaking ? 0.45 : 1);
    const facing = this.forward(_v).dot(this.dirTo(t, _w)) > -0.15 || d < (this.ctx.player.sneaking ? 2.5 : 6);
    if (d < range && (this.aware || (facing && this.mood !== 'return')) && this.canSee(t)) {
      this.unseen = 0; this.lastSeen.copy(t.pos);
      if (!this.aware) this.notice();
    } else if (this.aware && (this.unseen += 0.2) > 5) { this.aware = false; this.mood = 'search'; this.restClock = 6; }
  }

  /** Cannot see: drops what it was doing and gropes towards where the target was. */
  private lose() {
    if (!this.aware) return;
    this.cancel();
    this.aware = false; this.mood = 'search'; this.restClock = 6;
  }

  /** Spots the target and calls the others nearby. */
  notice(call = true) {
    if (this.aware || !this.alive || this.mood === 'return' || this.hasStatus('blind')) return;
    this.aware = true; this.unseen = 0; this.lastSeen.copy(this.target.pos);
    this.ready = Math.max(this.ready, 0.7 + Math.random() * 0.6);
    this.cry();
    if (!this.script) this.run(this.surprise());
    if (!call) return;
    for (const a of this.ctx.actors.list) if (a !== this && a instanceof Creature && a.team === this.team && a.pos.distanceTo(this.pos) < 12) a.notice(false);
  }
  protected *surprise(): Script { yield* this.wait(0.35 + Math.random() * 0.25, (dt) => this.faceTowards(this.target.pos, 9, dt)); }

  /** Keeps to its march, if it has one. Returns false when it is free to wander. */
  private marching(dt: number): boolean {
    if (!this.march) return false;
    this.mood = 'patrol'; this.home.copy(this.pos);
    if (Math.hypot(this.march.x - this.pos.x, this.march.z - this.pos.z) < 3) { this.march = null; return false; }
    this.go(this.march, this.stats.speed * this.marchPace, dt);
    return true;
  }

  protected wander(dt: number) {
    this.restClock -= dt;
    if (this.mood === 'patrol') {
      if (this.restClock <= 0 || !this.go(this.goal, this.stats.speed * 0.32, dt) || this.pos.distanceTo(this.goal) < 1) { this.mood = 'idle'; this.restClock = 2 + Math.random() * 4; }
      return;
    }
    this.halt(dt);
    if (this.restClock > 0) return;
    const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
    this.goal.set(this.home.x + Math.cos(a) * r, this.pos.y, this.home.z + Math.sin(a) * r);
    this.mood = 'patrol'; this.restClock = 6;
  }
  private search(dt: number) {
    this.restClock -= dt;
    if (this.restClock <= 0 || this.pos.distanceTo(this.lastSeen) < 1.5 || !this.go(this.lastSeen, this.stats.speed * 0.6, dt)) {
      this.halt(dt);
      if (this.restClock < 3) { if (!this.site) this.home.copy(this.pos); this.mood = this.site ? 'return' : 'idle'; }
    }
  }
  private goHome(dt: number) {
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.15 * dt);
    if (this.pos.distanceTo(this.home) < 2) { this.mood = 'idle'; return; }
    if (!this.go(this.home, this.stats.speed * 0.8, dt)) this.halt(dt);
  }

  // --- Movement ---

  /** Walks towards a point around obstacles, facing the way it goes. False when there is no way. */
  protected go(to: THREE.Vector3, speed: number, dt: number, turn = 7): boolean {
    if (!this.steer.towards(to, dt, _dir)) { this.halt(dt); return false; }
    this.walk(_dir.x, _dir.z, speed, dt);
    if (turn) this.faceTowards(_v.copy(this.pos).add(_dir), turn, dt);
    return true;
  }
  /** Circles the target at a distance while watching it. */
  protected orbit(radius: number, speed: number, dt: number) {
    const t = this.target, d = this.dirTo(t, _dir), gap = this.distTo(t);
    if (gap > radius + 5) { this.go(t.pos, this.stats.speed, dt); return; }
    const pull = THREE.MathUtils.clamp((gap - radius) * 0.7, -1, 1);
    let x = d.x * pull - d.z * this.spin, z = d.z * pull + d.x * this.spin;
    const n = Math.hypot(x, z) || 1; x /= n; z /= n;
    this.faceTowards(t.pos, 8, dt);
    if (!this.safe(x, z)) {
      this.spin = -this.spin as 1 | -1;
      if (!this.safe(-d.x * pull, -d.z * pull)) return this.halt(dt);
      x = -x; z = -z;
    }
    this.walk(x, z, speed, dt);
  }
  /** Whether a step that way stays on solid, dry ground. */
  protected safe(x: number, z: number, ahead = 0.9): boolean {
    return this.steer.stand(Math.floor(this.pos.x + x * (ahead + this.radius)), Math.floor(this.pos.y + 0.3), Math.floor(this.pos.z + z * (ahead + this.radius))) >= 0;
  }

  // --- Building blocks for attack scripts ---

  /** Stands still for a while. On Hard every pause is shorter, so there is less time to punish it. */
  protected *wait(seconds: number, each?: (dt: number, t: number) => void): Script {
    seconds *= this.ctx.stakes.rules.recovery;
    for (let t = 0; t < seconds;) {
      const dt = yield;
      t += dt;
      this.halt(dt);
      each?.(dt, Math.min(1, t / seconds));
    }
  }
  /** Warns with pose, sound and glow. With `creep` it closes in to that distance meanwhile. It stops tracking for the last quarter, so a late dodge works. */
  protected *windup(seconds: number, o: { turn?: number; pitch?: number; volume?: number; creep?: number; each?: (dt: number, t: number) => void } = {}): Script {
    this.ctx.audio.sfx('telegraph', { at: this.pos, pitch: o.pitch ?? 1, volume: o.volume ?? 0.8 });
    for (let time = 0; time < seconds;) {
      const dt = yield;
      time += dt;
      const t = Math.min(1, time / seconds), track = t < 0.75;
      this.charge = Math.max(0.001, t);
      if (track) this.faceTowards(this.target.pos, o.turn ?? 7, dt);
      if (track && o.creep !== undefined && this.distTo(this.target) > o.creep) this.go(this.target.pos, this.stats.speed * 1.1, dt, 0); else this.halt(dt);
      o.each?.(dt, t);
    }
  }
  /** Lunges along a direction. It will not throw itself off a cliff. */
  protected *dash(dir: THREE.Vector3, speed: number, seconds: number, each?: (dt: number, t: number) => boolean | void): Script {
    // Hobbled legs do not lunge.
    const x = dir.x, z = dir.z, limp = this.limp * this.limp;
    for (let t = 0; t < seconds;) {
      const dt = yield;
      t += dt;
      const go = this.flying || !this.onGround || this.safe(x, z, 0.4);
      this.vel.x = go ? x * speed * limp : 0; this.vel.z = go ? z * speed * limp : 0;
      if (each?.(dt, Math.min(1, t / seconds))) return;
    }
  }

  /** Damage in front of the creature. */
  protected hit(range: number, angle: number, o: Blow = {}): boolean {
    const f = this.forward(_f), at = _at.set(this.pos.x, this.pos.y + Math.min(1, this.height * 0.5), this.pos.z);
    return this.ctx.actors.damageCone(this.team, at, f, range * this.scale, angle, this.blow(o, f)).length > 0;
  }
  /** Damage around a point. */
  protected burstHit(at: THREE.Vector3, radius: number, o: Blow = {}): boolean {
    return this.ctx.actors.damageArea(this.team, at, radius, this.blow({ parryable: false, ...o }, null)).length > 0;
  }
  protected blow(o: Blow, dir: THREE.Vector3 | null): Damage {
    return {
      amount: this.power * (o.mult ?? 1), element: o.element ?? 'steel', source: this, kind: 'melee', poise: o.poise ?? 15, parryable: o.parryable ?? true, status: o.status,
      knockback: dir ? new THREE.Vector3(dir.x, 0, dir.z).multiplyScalar(o.push ?? 6).setY(o.lift ?? 2.5) : undefined,
    };
  }
  /** Horizontal direction to the target, as a fresh vector scripts may keep. `lead` aims that many seconds ahead of it. */
  protected aimFlat(lead = 0) {
    const t = this.target;
    return new THREE.Vector3(t.pos.x + t.vel.x * lead - this.pos.x, 0, t.pos.z + t.vel.z * lead - this.pos.z).normalize();
  }

  // --- Being hit ---

  protected onHurt(d: Damage) {
    this.flinch = 1;
    if (d.kind === 'dot') return;
    this.ctx.audio.sfx('enemyHurt', { at: this.pos, volume: 0.5, pitch: 0.9 + Math.random() * 0.25 });
    if (this.mood !== 'return') this.notice();
  }
  protected onStagger() {
    this.cancel();
    this.ready = Math.max(this.ready, 0.5);
  }
  /** A concussion knocks the blow it was winding up out of it. A boss only slows down. */
  applyStatus(kind: StatusKind, seconds: number, power = 1) {
    super.applyStatus(kind, seconds, power);
    if (kind !== 'dazed' || !this.alive || this.isBoss) return;
    this.cancel();
    this.staggered = Math.max(this.staggered, 0.45);
    this.ready = Math.max(this.ready, seconds * 0.5);
  }
  /** The target deflected its blow. It reels, wide open. */
  parried() {
    if (!this.alive) return;
    this.cancel();
    this.applyStatus('stagger', 1.5);
    this.ready = 1;
  }
  /** 0..1 jolt right after a hit, for poses. */
  protected get jolt() { return this.flinch; }

  /** Falls apart by itself, with no reward for anyone. */
  crumble() { this.die({ amount: 0, element: 'void', source: null, kind: 'dot' }); }

  protected onDeath() {
    this.cancel(); pack.done(this);
    const c = this.centre(_at), size = this.height * this.scale;
    this.ctx.fx.smoke(c, { color: 0x0b0710, count: Math.round(8 + size * 4), size: 0.5 + size * 0.25, seconds: 1.4, rise: 1.2 });
    this.ctx.fx.burst(c, { color: this.accent, count: Math.round(14 + size * 8), speed: 3 + size, size: 0.09, seconds: 1, gravity: -2 });
    this.ctx.audio.sfx('enemyDie', { at: this.pos, pitch: THREE.MathUtils.clamp(2.2 / size, 0.5, 1.5) });
  }

  // --- Looks ---

  protected animate(dt: number) {
    this.age += dt;
    this.flinch = Math.max(0, this.flinch - dt * 5);
    const fallen = this.alive ? 0 : clamp01(this.deadFor / this.corpseTime), up = ease(this.age / this.riseTime);
    this.body.scale.setScalar(this.scale);
    this.body.position.y = -this.height * 0.95 * (1 - up);
    if (up < 1 && this.age >= this.inkClock) { this.inkClock += 0.12; this.ctx.fx.smoke(this.pos, { color: 0x120a16, count: 3, size: 0.6, seconds: 0.8, rise: 0.6 }); }
    const m = this.model;
    if (m) {
      m.shade(this.light, this.flash);
      m.glow = damp(m.glow, this.alive ? this.glowBase + this.charge * 2.4 + (this.staggered > 0 ? -0.6 : 0) : 2.5 * (1 - fallen), 14, dt);
      if (!this.alive) m.dissolve = ease(fallen, 0.25, 1);
    }
    if ((!this.alive && fallen < 0.8) || (this.elite && this.alive)) this.embers(dt, this.alive ? 0.35 : 0.09);
    this.pose(dt, fallen);
  }
  private emberClock = 0;
  private embers(dt: number, every: number) {
    if ((this.emberClock -= dt) > 0) return;
    this.emberClock = every;
    const at = _at.set(this.pos.x + (Math.random() - 0.5) * this.radius * 2, this.pos.y + Math.random() * this.height, this.pos.z + (Math.random() - 0.5) * this.radius * 2);
    this.ctx.fx.burst(at, { color: this.elite ? ELITE_RIM : this.accent, count: 2, speed: 0.8, size: 0.07, seconds: 0.9, gravity: -3 });
  }

  dispose() { pack.done(this); this.model?.dispose(); }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _f = new THREE.Vector3(), _at = new THREE.Vector3();
