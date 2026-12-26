import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type CombatApi, type Ctx, type Damage, type StatusKind } from '../core/contract';
import { Afflictions } from './afflictions';
import { Arts } from './arts/arts';
import { Afterimages } from './afterimage';
import { castSolid, clearLine } from './cast';
import { GraveChain } from './chain/chain';
import { Defence } from './defence';
import { LockOn } from './lockon';
import { Melee } from './melee';
import { Reactions } from './reactions/reactions';

const COMBO_TIME = 2.6, ENGAGED = 5, AIM_RANGE = 90;
const STAMINA_REGEN = 36, STAMINA_REST = 0.45, SPRINT_DRAIN = 8;

/** The player as a fighter: vitals, and the glue between attack, defence, targeting and statuses. */
export class Combat implements CombatApi {
  hp = 100; dread = 40; stamina = 100;
  combo = 0;
  dead = false;
  readonly actor: Actor;
  readonly melee: Melee;
  readonly defence: Defence;
  readonly afflictions: Afflictions;
  readonly ghosts: Afterimages;
  readonly reactions: Reactions;
  readonly chain: GraveChain;
  readonly arts: Arts;
  private readonly lock: LockOn;
  private fresh = true;
  private knownMax = 0;
  private frozenFor = 0;
  private recovering = 0;
  private calm = 0;
  private lookout = 0;
  private comboLeft = 0;
  private staminaRest = 0;
  private tired = false;
  private later: { left: number; fn: () => void }[] = [];
  private aura = { level: -1, color: 0, wait: 0 };
  private braced: { left: number; struck: (d: Damage) => void } | null = null;

  constructor(private ctx: Ctx) {
    const self = this;
    this.actor = {
      id: 0, kind: 'player', team: 'player', radius: 0.35, height: 1.8, isBoss: false,
      get pos() { return ctx.player.pos; }, get vel() { return ctx.player.vel; },
      get hp() { return self.hp; }, set hp(v) { self.hp = v; }, get maxHp() { return self.maxHp; }, set maxHp(_v) { /* comes from stats */ },
      get alive() { return !self.dead; },
      takeDamage: (d) => (this.arts.intercept(d) || this.caught(d) ? 0 : this.defence.hurt(d)),
      applyStatus: (kind: StatusKind, seconds: number, power?: number) => { if (!this.defence.safe && !this.protectedByScene) this.afflictions.apply(kind, seconds, power); },
      hasStatus: (kind) => this.afflictions.has(kind),
    };
    this.ghosts = new Afterimages(ctx.scene, () => ctx.hero.root, () => ctx.camera);
    this.lock = new LockOn(ctx);
    this.reactions = new Reactions(ctx, () => this.melee.hits.weapon.damage);
    this.melee = new Melee(ctx, this);
    this.defence = new Defence(ctx, this);
    this.chain = new GraveChain(ctx, this);
    this.arts = new Arts(ctx, this);
    this.afflictions = new Afflictions(ctx, (kind, amount) => this.actor.takeDamage({ amount, element: kind === 'burn' ? 'ember' : kind === 'shock' ? 'storm' : 'blood', source: null, kind: 'dot' }));
    ctx.events.on('damage', (e) => this.onDamage(e.target, e.info, e.dealt));
    ctx.events.on('kill', (e) => { if (e.byPlayer) this.onKill(e.actor); });
  }

  get maxHp() { return this.ctx.rpg.stats.maxHp; }
  get maxDread() { return this.ctx.rpg.stats.maxDread; }
  get maxStamina() { return this.ctx.rpg.stats.maxStamina; }
  get lockOn() { return this.lock.target; }
  set lockOn(a: Actor | null) { this.lock.target = a; }
  get inCombat() { return this.calm > 0; }
  get protectedByScene() { return this.ctx.cam.inCinematic || this.melee.execution.active; }
  get dodging() { return this.defence.dodging; }
  get invulnerable() { return this.ctx.mode === 'builder' || this.dead || this.defence.safe || this.protectedByScene; }
  get helpless() { return this.afflictions.helpless; }
  /** The player is free to start something new. */
  get canAct() { return !this.dead && this.frozenFor <= 0 && this.recovering <= 0 && !this.helpless; }
  get busy() { return !this.canAct || this.melee.committed || this.defence.committed; }
  /** 0..1 while a heavy attack is charging. */
  get charge() { return this.melee.charge; }
  get locked() { return this.melee.locked; }

  // --- Controls -----------------------------------------------------------

  attack(down: boolean) {
    if (!down) { this.melee.release(); return; }
    if (this.dead) return;
    // Guard and click is the weapon art, once there is one ready.
    if (this.defence.guarding && this.arts.ready) { this.arts.press(); return; }
    this.defence.stopGuard();
    this.melee.press();
  }
  guard(down: boolean) { this.defence.guard(down); }
  dodge() { if (!this.dead) this.defence.dodge(); }
  toggleLock() { this.lock.toggle(); }
  freeze(seconds: number) { this.frozenFor = Math.max(this.frozenFor, seconds); this.melee.cancel(); }
  /** Short pause that a dodge has to wait for, after landing hard or being hit. */
  recover(seconds: number) { this.recovering = Math.max(this.recovering, seconds); }
  protect(seconds: number) { this.defence.protect(seconds); }
  brace(seconds: number, struck: (d: Damage) => void) { this.braced = { left: seconds, struck }; }
  /** A stance takes the first real blow meant for the player. */
  private caught(d: Damage) {
    const b = this.braced;
    if (!b || this.dead || d.kind === 'dot' || d.kind === 'fall' || d.source?.team === 'player' || this.protectedByScene) return false;
    this.braced = null; b.struck(d);
    return true;
  }

  aim(origin: THREE.Vector3, dir: THREE.Vector3) {
    const { player: p, camera: c, cam, world, actors, ui } = this.ctx, t = this.lockOn;
    p.eye(origin);
    if (t?.alive) {
      dir.set(t.pos.x - origin.x, t.pos.y + t.height * 0.55 - origin.y, t.pos.z - origin.z);
      if (dir.lengthSq() > 0.01) return dir.normalize();
    }
    dir.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
    if (cam.first || cam.inCinematic || ui.screen === 'title') return dir;
    // Find what the crosshair covers, starting beyond the player so nothing behind them counts.
    _ray.copy(dir);
    const skip = Math.max(0, _p.copy(origin).sub(c.position).dot(_ray)) + 0.4;
    _p.copy(c.position).addScaledVector(_ray, skip);
    let reach = castSolid(world, _p.x, _p.y, _p.z, _ray.x, _ray.y, _ray.z, AIM_RANGE);
    for (const a of actors.list) {
      if (!a.alive || a.team === 'neutral') continue;
      _q.set(a.pos.x, a.pos.y + a.height * 0.5, a.pos.z).sub(_p);
      const along = _q.dot(_ray);
      if (along <= 0 || along >= reach) continue;
      _q.addScaledVector(_ray, -along);
      if (Math.hypot(_q.x, _q.z) < a.radius + 0.15 && Math.abs(_q.y) < a.height * 0.5 + 0.15) reach = along;
    }
    _q.copy(_p).addScaledVector(_ray, reach).sub(origin);
    // Something right in front of the face would twist the shot sideways.
    return _q.dot(_ray) > 1.2 ? dir.copy(_q).normalize() : dir.copy(_ray);
  }

  // --- Vitals -------------------------------------------------------------

  heal(amount: number) { if (!this.dead) this.hp = Math.min(this.maxHp, this.hp + amount); }
  spendDread(amount: number) {
    if (this.ctx.mode === 'builder') return true;
    if (this.dread < amount) return false;
    this.dread -= amount;
    return true;
  }
  gainDread(amount: number) { this.dread = Math.min(this.maxDread, this.dread + amount * this.ctx.rpg.stats.dreadGain); }
  /** Takes stamina if there is enough left to try; the last effort may use up more than is there. */
  spendStamina(amount: number) {
    if (this.ctx.mode === 'builder') return true;
    if (this.stamina < amount * 0.5) { this.ctx.audio.sfx('denied', { volume: 0.5 }); return false; }
    this.drainStamina(amount);
    return true;
  }
  drainStamina(amount: number) { this.stamina = Math.max(0, this.stamina - amount); this.staminaRest = STAMINA_REST; }

  /** Keeps the fight going for music, regeneration and sprinting. */
  engage() { this.calm = ENGAGED; }

  /** Removes health and handles death. `d` is what caused it. */
  lose(amount: number, d: Damage, guarded = false): number {
    const n = Math.max(guarded ? 0 : 1, Math.round(amount));
    this.hp -= n;
    if (d.kind !== 'dot') { this.combo = guarded ? this.combo : 0; this.engage(); }
    this.ctx.events.emit('damage', { target: this.actor, info: d, dealt: n });
    if (this.hp <= 0) this.die();
    return n;
  }

  private die() {
    const { ctx } = this;
    this.hp = 0;
    this.dead = true;
    this.lock.target = null;
    this.melee.interrupt();
    this.defence.reset();
    this.afflictions.clear();
    this.combo = 0;
    ctx.player.stopDash();
    ctx.hero.play('death');
    ctx.audio.sfx('death');
    ctx.hitstop(0.12);
    ctx.slowmo(0.35, 1.1);
    ctx.cam.shake(0.7, 0.5);
    ctx.post.flash(0xff0020, 0.5, 0.6);
    ctx.events.emit('playerDeath', {});
  }

  revive() {
    this.dead = false;
    this.hp = this.maxHp;
    this.dread = Math.max(this.dread, this.maxDread * 0.4);
    this.stamina = this.maxStamina;
    this.calm = this.frozenFor = this.recovering = 0;
    this.afflictions.clear();
    this.defence.reset();
    this.protect(2.5);
    this.ctx.hero.stop('death');
    this.ctx.hero.play('rise');
  }

  /** Runs something later in game time, so hitstop and pausing are respected. */
  after(seconds: number, fn: () => void) { this.later.push({ left: seconds, fn }); }

  private onDamage(target: Actor, info: Damage, dealt: number) {
    if (target === this.actor || info.source !== this.actor || dealt <= 0) return;
    this.comboLeft = COMBO_TIME;
    const at = info.point?.clone() ?? new THREE.Vector3(target.pos.x, target.pos.y + target.height * 0.8, target.pos.z);
    at.y += 0.3;
    this.ctx.ui.damage(at, dealt, { crit: info.crit, element: info.element });
  }

  private onKill(a: Actor) {
    const { ctx } = this;
    const left = ctx.actors.hostiles('player', ctx.player.pos, 22).some((o) => o !== a && o.team === 'hollow');
    // The last blow of a fight gets its moment.
    if (!left && this.inCombat && a.team === 'hollow' && !ctx.cam.inCinematic) ctx.slowmo(0.35, 0.4);
  }

  // --- Frame --------------------------------------------------------------

  update(dt: number) {
    const { ctx } = this, p = ctx.player, builder = ctx.mode === 'builder';
    if (dt <= 0) return;
    if (this.braced && ((this.braced.left -= dt) <= 0 || this.dead)) this.braced = null;
    if (this.maxHp > this.knownMax && !this.dead) this.hp += this.fresh ? this.maxHp - this.hp : this.knownMax ? this.maxHp - this.knownMax : 0;
    this.fresh = false;
    this.knownMax = this.maxHp;
    this.hp = Math.min(this.hp, this.maxHp);

    this.frozenFor = Math.max(0, this.frozenFor - dt);
    this.recovering = Math.max(0, this.recovering - dt);
    this.calm = Math.max(0, this.calm - dt);
    if ((this.comboLeft -= dt) <= 0) this.combo = 0;
    this.runLater(dt);
    this.watch(dt);
    this.afflictions.update(dt);
    this.lock.update(dt);
    this.defence.update(dt);
    this.melee.update(dt);
    this.arts.update(dt);
    this.melee.hits.enchants.update(dt);
    this.chain.update(dt);
    this.ghosts.update(dt);
    this.reactions.update(dt);
    if (!this.dead) { this.faceLock(dt); this.regenerate(dt); this.keepApart(); }

    p.speedScale = ctx.rpg.stats.speed * this.afflictions.slow;
    p.gravityScale = this.afflictions.weight;
    p.actionScale = this.dead || this.frozenFor > 0 || this.helpless ? 0 : this.melee.moveScale * (this.defence.guarding ? 0.42 : 1) * (this.recovering > 0 ? 0.35 : 1);
    if (builder) { this.hp = this.maxHp; this.dread = this.maxDread; this.stamina = this.maxStamina; }
    ctx.post.danger(this.dead ? 1 : THREE.MathUtils.clamp(1 - this.hp / (this.maxHp * 0.35), 0, 1));
    if ((this.aura.wait -= dt) <= 0) this.updateAura();
  }

  private runLater(dt: number) {
    if (!this.later.length) return;
    const due = this.later.filter((l) => (l.left -= dt) <= 0);
    if (!due.length) return;
    this.later = this.later.filter((l) => l.left > 0);
    for (const l of due) l.fn();
  }

  private regenerate(dt: number) {
    const p = this.ctx.player, sprinting = p.sprinting && this.inCombat && Math.hypot(p.vel.x, p.vel.z) > 5;
    this.staminaRest = Math.max(0, this.staminaRest - dt);
    if (sprinting) this.stamina = Math.max(0, this.stamina - SPRINT_DRAIN * dt);
    else if (this.staminaRest <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + STAMINA_REGEN * (this.defence.guarding ? 0.35 : 1) * (this.afflictions.has('shock') ? 0.5 : 1) * dt);
    if (this.stamina <= 0) this.tired = true; else if (this.stamina > 25) this.tired = false;
    p.canSprint = !this.tired;
    if (!this.inCombat && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.035 * dt);
  }

  /** Close enemies that can see the player keep the fight alive even between blows. */
  private watch(dt: number) {
    if ((this.lookout -= dt) > 0) return;
    this.lookout = 0.4;
    const eye = this.ctx.player.eye(_p);
    for (const a of this.ctx.actors.list) {
      if (!a.alive || a.team !== 'hollow' || a.pos.distanceToSquared(this.ctx.player.pos) > (a.isBoss ? 2500 : 144)) continue;
      if (clearLine(this.ctx.world, eye, a.pos.x, a.pos.y + a.height * 0.8, a.pos.z)) { this.calm = Math.max(this.calm, 1.5); return; }
    }
  }

  /** While locked on, the view follows the target. */
  private faceLock(dt: number) {
    const t = this.lockOn, { player: p, cam } = this.ctx;
    if (!t || cam.inCinematic) return;
    const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
    if (dist > 0.4) {
      const want = Math.atan2(-dx, -dz), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
      p.yaw += d * (1 - Math.exp(-dt * 11));
    }
    const pitch = THREE.MathUtils.clamp(Math.atan2(t.pos.y + t.height * 0.55 - p.pos.y - p.eyeHeight, Math.max(1.5, dist)), -1, 1);
    p.pitch += (pitch - p.pitch) * (1 - Math.exp(-dt * 8));
  }

  /** Bodies do not overlap, except while dodging or passing through with a cut. */
  private keepApart() {
    const p = this.ctx.player;
    if (p.inDash || p.flying) return;
    for (const a of this.ctx.actors.list) {
      if (!a.alive || a.team === 'neutral' || p.pos.y > a.pos.y + a.height || p.pos.y + p.height < a.pos.y) continue;
      const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, min = a.radius + 0.3;
      if (d >= min) continue;
      const push = (min - d) * (a.isBoss ? 0.5 : 0.25);
      p.nudge((dx / d) * push, (dz / d) * push);
      if (!a.isBoss) { a.vel.x -= (dx / d) * push * 6; a.vel.z -= (dz / d) * push * 6; }
    }
  }

  /** The flame around the body grows with Dread. Rites may override it while they are cast. */
  private updateAura() {
    const { ctx } = this;
    this.aura.wait = 0.1;
    if (ctx.rites.activeDomain || ctx.hero.current?.startsWith('cast')) { this.aura.level = -1; return; }
    const fill = this.dread / this.maxDread, imbue = this.melee.hits.imbues[0];
    const level = this.dead ? 0 : Math.round((this.inCombat ? 0.15 + 0.6 * fill : 0.12 * fill) * 10 + this.melee.charge * 4) / 10;
    const color = imbue ? ELEMENT_COLOR[imbue.element] : ELEMENT_COLOR.cleave;
    if (level === this.aura.level && color === this.aura.color) return;
    this.aura.level = level;
    this.aura.color = color;
    ctx.hero.setAura(color, Math.min(1, level));
  }

  serialize() { return { hp: Math.max(1, this.hp), dread: this.dread, arts: this.arts.serialize() }; }
  restore(data: unknown) {
    const s = data as Partial<{ hp: number; dread: number; arts: unknown }> | null;
    if (typeof s?.hp === 'number' && s.hp > 0) { this.hp = s.hp; this.fresh = false; }
    if (typeof s?.dread === 'number') this.dread = s.dread;
    this.arts.restore(s?.arts);
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _ray = new THREE.Vector3();
