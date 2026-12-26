import * as THREE from 'three';
import { SOVEREIGNS, type Actor, type Ctx, type Damage, type StatusKind, type Team } from '../core/contract';
import { SOLID, waterLevel } from '../blocks';

export interface EnemyStats {
  hp: number; radius: number; height: number; speed: number; damage: number;
  /** Stagger threshold: poise damage needed to interrupt it. */
  poise: number;
  /** Knockback resistance, 0..1. */
  weight: number;
  xp: number; ash: number;
}
export interface Status { left: number; total: number; power: number; tick: number }
/** Light on a body that carries a status, strongest first. */
const TINT: readonly (readonly [StatusKind, number, number, number])[] = [
  ['frozen', 0.35, 0.95, 1.5], ['burn', 1.5, 0.55, 0.18], ['shock', 0.55, 0.8, 1.6], ['chill', 0.5, 0.95, 1.25], ['gravity', 0.75, 0.4, 1.4], ['bleed', 1.3, 0.25, 0.3],
];
/** Seconds after getting up from a stagger in which an ordinary enemy cannot be staggered again, so it gets its answer in. */
const GRIT = 1.3;
/** Seconds after a daze or hobble wears off before a Sovereign can be caught by either again. */
const SHRUG = 5;
let nextId = 1;
export const newActorId = () => nextId++;

/**
 * Base for everything that fights: health, statuses, poise, gravity, collision and death.
 * Subclasses add a model to `root` and implement `think` (behaviour) and `animate` (visuals).
 */
export abstract class Enemy implements Actor {
  readonly id = newActorId();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly root = new THREE.Group();
  readonly home = new THREE.Vector3();
  team: Team = 'hollow';
  hp: number; maxHp: number;
  radius: number; height: number;
  alive = true;
  isBoss = false;
  yaw = 0;
  onGround = false;
  /** Set for floating enemies: no gravity, moves freely in 3D. */
  flying = false;
  /** Passes through blocks. */
  ghost = false;
  immune = false;
  /** Seconds since death; the body is removed after `corpseTime`. */
  deadFor = 0;
  corpseTime = 1.6;
  /** 1 right after a hit, fading to 0. Use it for the white hit flash. */
  flash = 0;
  /** Seconds left staggered. While above 0, `think` is not called. */
  staggered = 0;
  readonly tier: number; readonly site?: string; readonly marker?: string;
  readonly light = new THREE.Color(1, 1, 1);
  protected poiseLeft: number;
  private poiseRegen = 0;
  readonly statuses = new Map<StatusKind, Status>();
  /** Seconds a boss stays covered in ice it is too strong to be held by. */
  private rime = 0;
  private blocked = 0;
  private grit = 0;
  private shrug = 0;

  constructor(protected ctx: Ctx, readonly kind: string, at: THREE.Vector3, public stats: EnemyStats, o: { tier?: number; site?: string; marker?: string } = {}) {
    this.tier = o.tier ?? 1; this.site = o.site; this.marker = o.marker;
    const scale = 1 + (this.tier - 1) * 0.45;
    this.maxHp = this.hp = Math.round(stats.hp * scale * ctx.stakes.hp(this.ruler));
    this.radius = stats.radius; this.height = stats.height;
    this.poiseLeft = stats.poise;
    this.pos.copy(at); this.home.copy(at);
  }

  protected abstract think(dt: number): void;
  protected abstract animate(dt: number): void;
  /** Called when poise breaks. */
  protected onStagger(): void {}
  protected onHurt(_d: Damage, _dealt: number): void {}
  protected onDeath(_d: Damage): void {}
  dispose(): void {}

  /** 0..1, how close it is to being staggered. */
  get strain() { return THREE.MathUtils.clamp(1 - this.poiseLeft / this.stats.poise, 0, 1); }

  /** In the middle of winding up an attack: a heavy cut landing now is a counter. */
  get winding() { return false; }
  /** How much of its speed a hobbled body keeps. */
  get limp() { return this.hasStatus('hobbled') ? (this.isBoss ? 0.7 : 0.45) : 1; }

  /** Damage scaled for tier, difficulty and New Game+. */
  get power() { return this.stats.damage * (1 + (this.tier - 1) * 0.35) * this.ctx.stakes.damage(this.ruler); }
  /** One of the six, as opposed to anything else with a health bar. */
  private get ruler() { return this.kind in SOVEREIGNS; }

  takeDamage(d: Damage): number {
    if (!this.alive || this.immune) return 0;
    let amount = d.amount * (this.hasStatus('marked') ? 1.3 : 1) * (this.hasStatus('frozen') ? 1.4 : 1);
    amount = Math.max(1, Math.round(amount));
    const dealt = Math.min(this.hp, amount);
    this.hp -= amount;
    this.flash = 1;
    if (d.knockback && !this.isBoss) this.vel.addScaledVector(d.knockback, 1 - this.stats.weight);
    if (d.kind !== 'dot' && d.source?.team === 'player') this.ctx.combat.reactions.struck(this, d);
    if (d.status) this.applyStatus(d.status.kind, d.status.seconds, d.status.power);
    // Burns and bleeds never break poise, but triggered effects may ask to.
    if (d.kind !== 'dot' || d.poise) {
      this.poiseLeft -= d.poise ?? 10; this.poiseRegen = this.isBoss ? 4 : 2.5;
      if (this.poiseLeft <= 0 && this.grit > 0) this.poiseLeft = 1;
      else if (this.poiseLeft <= 0) {
        this.poiseLeft = this.stats.poise; this.staggered = Math.max(this.staggered, this.isBoss ? 1.6 * this.ctx.stakes.rules.broken : 0.7);
        if (!this.isBoss) this.grit = this.staggered + GRIT;
        this.onStagger();
      }
    }
    this.onHurt(d, dealt);
    this.ctx.events.emit('damage', { target: this, info: d, dealt });
    if (this.hp <= 0) this.die(d);
    return dealt;
  }

  protected die(d: Damage) {
    if (!this.alive) return;
    this.hp = 0; this.alive = false;
    this.onDeath(d);
    this.ctx.events.emit('kill', { actor: this, byPlayer: d.source?.team === 'player', info: d });
  }

  applyStatus(kind: StatusKind, seconds: number, power = 1) {
    if (kind === 'stagger') { this.staggered = Math.max(this.staggered, seconds * (this.isBoss ? 0.4 : 1)); return; }
    if (kind === 'frozen' && this.isBoss) { kind = 'chill'; this.rime = Math.max(this.rime, seconds + 1); }
    // A Sovereign is caught for a shorter while, and then not again for a time.
    if ((kind === 'dazed' || kind === 'hobbled') && this.isBoss) {
      if (this.shrug > 0) return;
      seconds *= kind === 'dazed' ? 0.45 : 0.55;
      this.shrug = seconds + SHRUG;
    }
    this.ctx.combat.reactions.touched(this, kind);
    const s = this.statuses.get(kind), left = Math.max(seconds, s?.left ?? 0);
    this.statuses.set(kind, { left, total: Math.max(left, s?.total ?? 0), power: Math.max(power, s?.power ?? 0), tick: s?.tick ?? 0.5 });
  }
  clearStatus(kind: StatusKind) { this.statuses.delete(kind); if (kind === 'frozen') this.rime = 0; }
  /** Seconds of ice left on it: frozen solid, or for a boss only covered. A heavy blow will shatter it. */
  get ice() { return Math.max(this.rime, this.statuses.get('frozen')?.left ?? 0); }
  hasStatus(kind: StatusKind) { return kind === 'stagger' ? this.staggered > 0 : this.statuses.has(kind); }

  update(dt: number) {
    this.flash = Math.max(0, this.flash - dt * 6);
    this.ctx.lightAt(this.pos, this.light);
    this.tint();
    if (!this.alive) { this.deadFor += dt; this.move(dt); this.sync(); this.animate(dt); return; }
    for (const [k, s] of this.statuses) {
      s.left -= dt; s.tick -= dt;
      if (s.tick <= 0 && (k === 'burn' || k === 'bleed' || k === 'shock')) {
        s.tick = 0.5;
        this.takeDamage({ amount: s.power * (k === 'shock' ? 0.6 : 1), element: k === 'burn' ? 'ember' : k === 'shock' ? 'storm' : 'blood', source: this.ctx.actors.player, kind: 'dot' });
        if (!this.alive) return;
      }
      if (s.left <= 0) this.statuses.delete(k);
    }
    this.rime = Math.max(0, this.rime - dt);
    this.grit = Math.max(0, this.grit - dt);
    this.shrug = Math.max(0, this.shrug - dt);
    this.poiseRegen -= dt;
    if (this.poiseRegen <= 0) this.poiseLeft = Math.min(this.stats.poise, this.poiseLeft + this.stats.poise * dt * (this.isBoss ? 0.1 : 0.5));
    this.staggered = Math.max(0, this.staggered - dt);
    if (this.staggered <= 0 && !this.hasStatus('frozen')) this.think(dt);
    this.move(dt);
    this.sync();
    this.animate(dt);
  }

  /** Colours the light that falls on it, so every kind of body shows what it carries. */
  private tint() {
    if (!this.statuses.size || !this.alive) return;
    for (const t of TINT) {
      if (!this.statuses.has(t[0])) continue;
      const l = this.light, solid = t[0] === 'frozen', lum = (solid ? 0.9 : 0.5) + (l.r + l.g + l.b) / 3, k = solid ? 0.9 : 0.6;
      l.setRGB(l.r + (t[1] * lum - l.r) * k, l.g + (t[2] * lum - l.g) * k, l.b + (t[3] * lum - l.b) * k);
      return;
    }
  }

  private sync() { this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; }

  // --- Helpers for behaviour ---

  get target(): Actor { return this.ctx.actors.player; }
  distTo(a: Actor) { return Math.hypot(a.pos.x - this.pos.x, a.pos.z - this.pos.z); }
  dirTo(a: Actor, out = new THREE.Vector3()) { return out.set(a.pos.x - this.pos.x, 0, a.pos.z - this.pos.z).normalize(); }
  centre(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.height * 0.6, this.pos.z); }
  /** Forward vector of the current yaw (models face -Z at yaw 0). */
  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  faceTowards(p: THREE.Vector3, rate: number, dt: number) {
    const want = Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z));
    const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }
  /** Accelerates along the ground. Hops up single blocks and slides around walls. */
  walk(dx: number, dz: number, speed: number, dt: number) {
    const slow = (this.hasStatus('chill') ? 0.5 : this.hasStatus('gravity') ? 0.7 : 1) * this.limp, k = 1 - Math.exp(-9 * dt);
    if (this.blocked > 0.25) { const s = this.id % 2 ? 1 : -1; [dx, dz] = [dx * 0.3 - dz * s, dz * 0.3 + dx * s]; }
    this.vel.x += (dx * speed * slow - this.vel.x) * k;
    this.vel.z += (dz * speed * slow - this.vel.z) * k;
  }
  halt(dt: number) { this.walk(0, 0, 0, dt); }
  canSee(a: Actor): boolean {
    const from = this.centre(), to = new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.8, a.pos.z), n = Math.ceil(from.distanceTo(to) * 1.5);
    for (let i = 1; i < n; i++) {
      const t = i / n, id = this.ctx.world.get(Math.floor(from.x + (to.x - from.x) * t), Math.floor(from.y + (to.y - from.y) * t), Math.floor(from.z + (to.z - from.z) * t));
      if (id > 0 && SOLID[id]) return false;
    }
    return true;
  }

  private hits(x: number, y: number, z: number): boolean {
    const r = Math.min(this.radius, 0.95), w = this.ctx.world;
    for (let by = Math.floor(y); by <= Math.floor(y + this.height - 0.01); by++) {
      for (let bz = Math.floor(z - r); bz <= Math.floor(z + r); bz++) for (let bx = Math.floor(x - r); bx <= Math.floor(x + r); bx++) if (w.isSolid(bx, by, bz)) return true;
    }
    return false;
  }

  private move(dt: number) {
    const p = this.pos, v = this.vel;
    if (this.ctx.world.get(Math.floor(p.x), THREE.MathUtils.clamp(Math.floor(p.y), 0, 127), Math.floor(p.z)) < 0) { v.set(0, 0, 0); return; }
    if (this.ghost) { p.addScaledVector(v, dt); return; }
    if (!this.flying) {
      const wet = waterLevel(this.ctx.world.get(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z))) > 0;
      v.y = wet ? Math.min(3, v.y + 14 * dt) : Math.max(-50, v.y - 29 * dt);
    }
    if (!this.alive || this.staggered > 0) { const f = Math.exp(-(this.onGround ? 7 : 1) * dt); v.x *= f; v.z *= f; }
    const n = Math.max(1, Math.ceil((v.length() * dt) / 0.4)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const ny = p.y + v.y * h;
      this.onGround = false;
      if (this.hits(p.x, ny, p.z)) {
        if (v.y < 0) { p.y = Math.floor(ny) + 1; this.onGround = true; if (this.hits(p.x, p.y, p.z)) p.y += 0.02; }
        v.y = 0;
      } else p.y = ny;
      let stuck = false;
      const nx = p.x + v.x * h;
      if (!this.hits(nx, p.y, p.z)) p.x = nx; else stuck = true;
      const nz = p.z + v.z * h;
      if (!this.hits(p.x, p.y, nz)) p.z = nz; else stuck = true;
      if (stuck && this.alive) {
        this.blocked = Math.min(1, this.blocked + h);
        if (this.onGround && !this.hits(p.x + Math.sign(v.x) * 0.4, p.y + 1.05, p.z + Math.sign(v.z) * 0.4)) { v.y = 8.7; this.blocked = 0; }
      } else this.blocked = Math.max(0, this.blocked - h * 0.7);
    }
    if (p.y < -10) { this.alive = false; this.deadFor = 99; }
  }
}
