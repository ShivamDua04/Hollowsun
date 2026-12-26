import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx } from '../core/contract';
import { castSolid } from './cast';
import type { Combat } from './combat';
import type { Hits, Zone } from './hits';
import { EXECUTE } from './movesets';

const REACH = 3.6;

/** Finishing moves on enemies whose guard is broken. */
export class Execution {
  /** Enemies open to a finishing move, and until when. */
  private open = new Map<Actor, number>();
  private staggered = new Set<Actor>();
  private running: { target: Actor; left: number } | null = null;
  private glint = 0;

  constructor(private ctx: Ctx, private combat: Combat, private hits: Hits) {
    ctx.events.on('damage', ({ target, info }) => {
      if (target === combat.actor || (info.kind === 'dot' && !info.poise) || !target.alive || !target.hasStatus('stagger') || this.staggered.has(target)) return;
      // Poise has just broken. Fodder also has to be weakened, or every second hit would end in a cutscene.
      if (target.isBoss || target.hp < target.maxHp * 0.35) this.expose(target, target.isBoss ? 2.2 : 1.1);
    });
  }

  get active() { return !!this.running; }

  /** Marks an enemy as open, for example after a parry. */
  expose(a: Actor, seconds: number) {
    if (!this.open.has(a)) this.ctx.audio.sfx('ready', { at: a.pos, pitch: 0.8 });
    this.open.set(a, this.ctx.time + seconds);
  }

  private candidate(): Actor | null {
    const p = this.ctx.player.pos;
    let best: Actor | null = null, near = Infinity;
    for (const a of this.open.keys()) {
      const d = Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - a.radius + (a === this.combat.lockOn ? -1 : 0);
      if (d < REACH && d < near && Math.abs(a.pos.y - p.y) < 2.2) { near = d; best = a; }
    }
    return best;
  }

  tryStart(): boolean {
    const a = this.candidate();
    if (!a || !this.ctx.player.onGround || !this.combat.canAct || this.running) return false;
    this.combat.melee.cancel();
    this.start(a);
    return true;
  }

  private start(a: Actor) {
    const { ctx, combat } = this, p = ctx.player;
    this.open.delete(a);
    a.applyStatus('stagger', a.isBoss ? 4 : 1.6);
    a.vel.set(0, 0, 0);
    this.running = { target: a, left: EXECUTE.seconds };
    combat.protect(EXECUTE.seconds + 0.4);
    const dir = new THREE.Vector3(a.pos.x - p.pos.x, 0, a.pos.z - p.pos.z), dist = dir.length();
    if (dist > 0.01) dir.divideScalar(dist); else dir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    p.yaw = Math.atan2(-dir.x, -dir.z);
    const stand = a.radius + 1.15;
    if (dist > stand) p.dash(dir, (dist - stand) / 0.16, 0.16, { careful: true });
    this.film(a, dir);
    const natural = ctx.hero.play('execute');
    ctx.hero.play('execute', { speed: natural / (EXECUTE.seconds * 0.9), onHit: () => this.finish(a, dir) });
    ctx.audio.sfx('swingHeavy', { pitch: 1.2 });
  }

  /** A low, close shot from whichever side has room. */
  private film(a: Actor, dir: THREE.Vector3) {
    const { ctx } = this, p = ctx.player.pos, size = Math.max(1, a.height / 1.9);
    const focus = new THREE.Vector3((p.x + a.pos.x) / 2, Math.max(p.y, a.pos.y) + 1.05 * size, (p.z + a.pos.z) / 2), wide = 3.4 * size;
    let best: THREE.Vector3 | null = null, room = 0;
    for (const s of [1, -1]) {
      const side = new THREE.Vector3(-dir.z * s, 0.12, dir.x * s).addScaledVector(dir, -0.45).normalize();
      const d = castSolid(ctx.world, focus.x, focus.y, focus.z, side.x, side.y, side.z, wide);
      if (d > room + 0.1) { room = d; best = side; }
    }
    if (!best || room < 2) return;
    const far = Math.min(wide, room - 0.3);
    ctx.cam.cinematic({
      from: focus.clone().addScaledVector(best, far), to: focus.clone().addScaledVector(best, far * 0.82).addScaledVector(dir, 0.5 * size),
      look: focus, seconds: EXECUTE.seconds, fov: 52,
    });
  }

  private finish(a: Actor, dir: THREE.Vector3) {
    if (!this.running) return;
    const { ctx, combat } = this, from = ctx.player.pos.clone().setY(ctx.player.pos.y + 1.1);
    const zone: Zone = { shape: 'arc', from, dir, range: 3, angle: 1, start: from };
    const at = new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
    const share = (EXECUTE.bossShare * a.maxHp) / (this.hits.weapon.damage * ctx.rpg.stats.attack);
    this.hits.strike([a], { damage: a.isBoss ? Math.max(EXECUTE.bossDamage, share) : EXECUTE.damage, poise: 4, push: 9, lift: 5, weight: 1, crit: false, heavy: true }, zone);
    ctx.hitstop(0.13);
    ctx.slowmo(0.25, 0.45);
    ctx.post.impact(0.9);
    ctx.post.flash(ELEMENT_COLOR.cleave, 0.22, 0.25);
    for (const roll of [0.75, -0.75]) ctx.fx.slash(at, dir, { color: ELEMENT_COLOR.cleave, size: 2.6 + a.radius, roll, seconds: 0.3, thickness: 1.2 });
    ctx.fx.burst(at, { color: 0xc4002f, count: 46, speed: 9, size: 0.11, seconds: 0.8, gravity: 16, dir, spread: 1.2 });
    combat.gainDread(22);
    combat.heal(combat.maxHp * 0.08);
  }

  update(dt: number) {
    const { ctx } = this;
    if (this.running && (this.running.left -= dt) <= 0) this.running = null;
    // Rebuilt from the live list, so despawned enemies drop out as well.
    this.staggered.clear();
    for (const a of ctx.actors.list) if (a.alive && a.hasStatus('stagger')) this.staggered.add(a);
    for (const [a, until] of this.open) if (!a.alive || until < ctx.time || !this.staggered.has(a)) this.open.delete(a);

    const near = this.running ? null : this.candidate();
    if (near) ctx.interactables.set('execute', { id: 'execute', pos: near.pos, radius: REACH + near.radius, prompt: 'Execute', use: () => this.tryStart() });
    else ctx.interactables.delete('execute');
    this.glint -= dt;
    if (this.glint > 0 || !this.open.size) return;
    this.glint = 0.16;
    for (const a of this.open.keys()) ctx.fx.burst(_a.set(a.pos.x, a.pos.y + a.height * 0.65, a.pos.z), { color: ELEMENT_COLOR.cleave, count: 4, speed: 2.4, size: 0.09, seconds: 0.35, gravity: -2 });
  }
}

const _a = new THREE.Vector3();
