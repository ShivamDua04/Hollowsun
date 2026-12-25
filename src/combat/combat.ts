import * as THREE from 'three';
import type { Actor, CombatApi, Ctx, Damage, StatusKind } from '../core/contract';

/** STUB: health, one swing, simple dodge. Owned by the combat agent. */
export class Combat implements CombatApi {
  hp = 100; dread = 50; stamina = 100; combo = 0; lockOn: Actor | null = null;
  private iframes = 0; private lock = 0; private calm = 0;
  readonly actor: Actor;
  constructor(private ctx: Ctx) {
    const self = this;
    this.actor = {
      id: 0, kind: 'player', team: 'player', radius: 0.35, height: 1.8, isBoss: false,
      get pos() { return ctx.player.pos; }, get vel() { return ctx.player.vel; },
      get hp() { return self.hp; }, set hp(v) { self.hp = v; }, get maxHp() { return self.maxHp; }, set maxHp(_v) {},
      get alive() { return !self.dead; },
      takeDamage: (d) => this.hurt(d), applyStatus: (_k: StatusKind, _s: number) => {}, hasStatus: () => false,
    };
  }
  get maxHp() { return this.ctx.rpg.stats.maxHp; } get maxDread() { return this.ctx.rpg.stats.maxDread; } get maxStamina() { return this.ctx.rpg.stats.maxStamina; }
  dead = false;
  get invulnerable() { return this.iframes > 0 || this.ctx.mode === 'builder'; }
  get busy() { return this.lock > 0; }
  get inCombat() { return this.calm > 0; }
  private hurt(d: Damage) {
    if (this.dead || this.invulnerable) return 0;
    const n = Math.round(d.amount / this.ctx.rpg.stats.defense);
    this.hp -= n; this.iframes = 0.4; this.calm = 6;
    if (d.knockback) this.ctx.player.impulse(d.knockback, 0.2);
    this.ctx.hero.play('hurt'); this.ctx.audio.sfx('hurt'); this.ctx.cam.shake(0.3); this.ctx.post.flash(0xff0020, 0.3, 0.2);
    this.ctx.events.emit('damage', { target: this.actor, info: d, dealt: n });
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.ctx.hero.play('death'); this.ctx.events.emit('playerDeath', {}); }
    return n;
  }
  attack(down: boolean) {
    if (!down || this.busy) return;
    const w = this.ctx.rpg.heldDef?.weapon;
    this.lock = this.ctx.hero.play('slash1', { onHit: () => {
      const o = new THREE.Vector3(), d = new THREE.Vector3();
      this.aim(o, d);
      this.ctx.fx.slash(o, d, { color: 0xffffff, size: 2.4 });
      const hit = this.ctx.actors.damageCone('player', o, d, 3.4, 1, { amount: (w?.damage ?? 4) * this.ctx.rpg.stats.attack, element: 'steel', source: this.actor, kind: 'melee', poise: w?.poise ?? 8, knockback: d.clone().multiplyScalar(5).setY(2.5) });
      if (hit.length) { this.combo++; this.calm = 6; this.dread = Math.min(this.maxDread, this.dread + 6); this.ctx.hitstop(0.05); this.ctx.audio.sfx('hit'); }
    } });
    this.ctx.audio.sfx('swing');
  }
  guard(_d: boolean) {}
  dodge() {
    if (this.busy || this.stamina < 20) return;
    this.stamina -= 20; this.iframes = 0.3; this.lock = 0.3;
    const p = this.ctx.player, v = new THREE.Vector3(p.vel.x, 0, p.vel.z);
    if (v.length() < 0.5) v.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    p.impulse(v.normalize().multiplyScalar(13), 0.18); this.ctx.hero.play('dash'); this.ctx.audio.sfx('dash');
  }
  toggleLock() { this.lockOn = this.lockOn ? null : this.ctx.actors.hostiles('player', this.ctx.player.pos, 24)[0] ?? null; }
  heal(n: number) { this.hp = Math.min(this.maxHp, this.hp + n); }
  spendDread(n: number) { if (this.ctx.mode === 'builder') return true; if (this.dread < n) return false; this.dread -= n; return true; }
  aim(origin: THREE.Vector3, dir: THREE.Vector3) {
    const p = this.ctx.player; p.eye(origin);
    dir.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
  }
  freeze(s: number) { this.lock = Math.max(this.lock, s); }
  revive() { this.dead = false; this.hp = this.maxHp; this.dread = this.maxDread / 2; this.stamina = this.maxStamina; this.iframes = 2; this.ctx.hero.play('rise'); }
  update(dt: number) {
    this.iframes = Math.max(0, this.iframes - dt); this.lock = Math.max(0, this.lock - dt); this.calm = Math.max(0, this.calm - dt);
    this.stamina = Math.min(this.maxStamina, this.stamina + 30 * dt);
    if (this.lockOn && !this.lockOn.alive) this.lockOn = null;
  }
  serialize() { return { hp: this.hp, dread: this.dread }; }
  restore(d: unknown) { Object.assign(this, d as object); }
}
