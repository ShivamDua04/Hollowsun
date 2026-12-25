import * as THREE from 'three';
import type { Actor, ActorsApi, Ctx, Damage, Projectile, Team } from '../core/contract';
import { SOLID } from '../blocks';
import type { Enemy } from './enemy';

export type EnemyFactory = (ctx: Ctx, at: THREE.Vector3, o: { tier?: number; site?: string; marker?: string }) => Enemy;
const registry = new Map<string, EnemyFactory>();
export const registerActor = (kind: string, make: EnemyFactory) => { registry.set(kind, make); };

const hostile = (a: Team, b: Team) => a !== b && a !== 'neutral' && b !== 'neutral' && !(a === 'hollow' && b === 'beast') && !(a === 'beast' && b === 'hollow');

/** Owns every living thing except the player, plus projectiles and damage queries. */
export class Actors implements ActorsApi {
  private enemies: Enemy[] = [];
  private shots: (Projectile & { seen: Set<number> })[] = [];
  readonly group = new THREE.Group();

  constructor(private ctx: Ctx) { ctx.scene.add(this.group); }

  get player(): Actor { return this.ctx.combat.actor; }
  get list(): readonly Actor[] { return this.enemies; }
  kinds() { return [...registry.keys()]; }

  spawn(kind: string, pos: THREE.Vector3, opts: { tier?: number; site?: string; marker?: string } = {}): Actor | null {
    const make = registry.get(kind);
    if (!make) { console.warn(`Unknown actor kind: ${kind}`); return null; }
    const e = make(this.ctx, pos, opts);
    this.enemies.push(e);
    this.group.add(e.root);
    e.root.position.copy(e.pos);
    return e;
  }

  remove(a: Actor) {
    const i = this.enemies.indexOf(a as Enemy);
    if (i < 0) return;
    const [e] = this.enemies.splice(i, 1);
    this.group.remove(e.root);
    e.dispose();
  }

  private targets(team: Team): Actor[] {
    const out: Actor[] = this.enemies.filter((e) => e.alive && hostile(team, e.team));
    if (hostile(team, 'player') && this.player.alive) out.push(this.player);
    return out;
  }

  hostiles(team: Team, at: THREE.Vector3, radius: number) {
    return this.targets(team).filter((a) => gap(a, at) <= radius).sort((a, b) => gap(a, at) - gap(b, at));
  }

  private hurt(a: Actor, d: Damage, from: THREE.Vector3, scale = 1) {
    const point = d.point ?? new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z).lerp(from, Math.min(0.5, a.radius / Math.max(0.1, a.pos.distanceTo(from))));
    a.takeDamage({ ...d, amount: d.amount * scale, point });
  }

  damageArea(team: Team, at: THREE.Vector3, radius: number, d: Damage, falloff = false) {
    const hit = this.hostiles(team, at, radius);
    for (const a of hit) {
      const g = Math.max(0, gap(a, at));
      const k = d.knockback ?? new THREE.Vector3(a.pos.x - at.x, 0, a.pos.z - at.z).normalize().multiplyScalar(6).setY(4);
      this.hurt(a, { ...d, knockback: k }, at, falloff ? 1 - 0.6 * (g / radius) : 1);
    }
    return hit;
  }

  damageCone(team: Team, at: THREE.Vector3, dir: THREE.Vector3, range: number, angle: number, d: Damage) {
    const flat = new THREE.Vector3(), cos = Math.cos(angle);
    const hit = this.hostiles(team, at, range).filter((a) => {
      flat.set(a.pos.x - at.x, a.pos.y + a.height * 0.5 - at.y, a.pos.z - at.z);
      const len = flat.length();
      return len < a.radius + 0.6 || flat.dot(dir) / len >= cos;
    });
    for (const a of hit) this.hurt(a, d, at);
    return hit;
  }

  damageLine(team: Team, a: THREE.Vector3, b: THREE.Vector3, radius: number, d: Damage) {
    const hit = this.targets(team).filter((t) => segmentGap(t, a, b) <= radius);
    for (const t of hit) this.hurt(t, d, a);
    return hit;
  }

  shoot(p: Projectile) {
    this.shots.push({ ...p, seen: new Set() });
    if (p.mesh) { p.mesh.position.copy(p.pos); this.group.add(p.mesh); }
  }

  update(dt: number) {
    for (const e of [...this.enemies]) {
      e.update(dt);
      if (!e.alive && e.deadFor > e.corpseTime) this.remove(e);
    }
    // Keep bodies from standing inside each other.
    for (let i = 0; i < this.enemies.length; i++) for (let j = i + 1; j < this.enemies.length; j++) {
      const a = this.enemies[i], b = this.enemies[j];
      if (!a.alive || !b.alive || a.ghost || b.ghost) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, min = (a.radius + b.radius) * 0.9;
      if (d < min && Math.abs(a.pos.y - b.pos.y) < 2) {
        const push = ((min - d) / d) * 4 * dt;
        if (!a.isBoss) { a.vel.x -= dx * push * 8; a.vel.z -= dz * push * 8; }
        if (!b.isBoss) { b.vel.x += dx * push * 8; b.vel.z += dz * push * 8; }
      }
    }
    this.updateShots(dt);
  }

  private updateShots(dt: number) {
    const want = new THREE.Vector3();
    // Hit callbacks may shoot again, so new shots collect in a fresh list while this batch is processed.
    const batch = this.shots;
    this.shots = [];
    const flying = batch.filter((s) => {
      s.life -= dt;
      if (s.homing?.target.alive) {
        const t = s.homing.target, sp = s.vel.length();
        want.set(t.pos.x - s.pos.x, t.pos.y + t.height * 0.6 - s.pos.y, t.pos.z - s.pos.z).normalize();
        s.vel.normalize().lerp(want, Math.min(1, s.homing.rate * dt)).normalize().multiplyScalar(sp);
      }
      if (s.gravity) s.vel.y -= s.gravity * dt;
      let done = s.life <= 0, struck: Actor | null = null;
      const n = Math.max(1, Math.ceil((s.vel.length() * dt) / Math.max(0.25, s.radius)));
      for (let i = 0; i < n && !done; i++) {
        s.pos.addScaledVector(s.vel, dt / n);
        for (const a of this.targets(s.team)) {
          if (s.seen.has(a.id) || gap(a, s.pos) > s.radius) continue;
          s.seen.add(a.id);
          const dealt = a.takeDamage({ kind: 'projectile', ...s.damage, point: s.pos.clone() });
          if (dealt > 0 || !s.pierce) struck = a;
          if (s.pierce) s.onHit?.(s, a); else { done = true; break; }
        }
        const id = this.ctx.world.get(Math.floor(s.pos.x), Math.floor(s.pos.y), Math.floor(s.pos.z));
        if (!done && id > 0 && SOLID[id]) done = true;
      }
      s.onUpdate?.(s, dt);
      if (s.mesh) { s.mesh.position.copy(s.pos); s.mesh.lookAt(want.copy(s.pos).add(s.vel)); }
      if (done) { if (s.life > 0) s.onHit?.(s, struck); s.mesh?.removeFromParent(); }
      return !done;
    });
    this.shots.push(...flying);
  }
}

/** Distance from a point to an actor's body (a vertical capsule). Negative means inside. */
function gap(a: Actor, p: THREE.Vector3): number {
  const y = THREE.MathUtils.clamp(p.y, a.pos.y + a.radius * 0.5, a.pos.y + Math.max(a.radius * 0.5, a.height - a.radius * 0.5));
  return Math.hypot(p.x - a.pos.x, p.y - y, p.z - a.pos.z) - a.radius;
}
function segmentGap(t: Actor, a: THREE.Vector3, b: THREE.Vector3): number {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.4)), p = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i <= n; i++) best = Math.min(best, gap(t, p.lerpVectors(a, b, i / n)));
  return best;
}
