import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { EnemyStats } from '../enemy';
import { Creature, type Script, type SpawnOpts } from './creature';
import { floorAt } from './motion';

/** Rules shared by the three keepers of the dungeons: an entrance, a health bar, two phases and a proper end. */
export abstract class DungeonBoss extends Creature {
  protected abstract readonly title: { name: string; title: string };
  protected phase = 1;
  sight = 24; protected leash = 34;
  /** Lesser things it called up. They fall with it. */
  protected brood: Creature[] = [];
  private last = '';
  private shown = false; private farewell = 0;

  constructor(ctx: Ctx, kind: string, at: THREE.Vector3, stats: EnemyStats, o: SpawnOpts) {
    super(ctx, kind, at, stats, o);
    this.isBoss = true;
    this.corpseTime = 3.2;
    this.riseTime = 0.01;
  }
  /** Every attack it knows now, with how much it likes each one from this distance (0 = never). */
  protected abstract moves(dist: number): { id: string; weight: number; make: () => Script; rest?: number }[];
  /** Changes shape when the fight turns. */
  protected abstract transform(): Script;

  protected cry() { this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.7 }); }
  protected *surprise(): Script {
    const { ui, cam } = this.ctx;
    ui.banner({ title: this.title.name, subtitle: this.title.title, kind: 'place', seconds: 2.6 });
    cam.shake(0.35, 0.8);
    yield* this.wait(1.5, (dt, t) => { this.faceTowards(this.target.pos, 4, dt); this.charge = Math.sin(t * Math.PI) * 0.8; });
  }
  protected onStagger() {
    // It does not flinch out of its transformation.
    if (this.immune) { this.staggered = 0; return; }
    super.onStagger();
    this.ctx.audio.sfx('guard', { at: this.pos, pitch: 0.6 });
  }

  protected think(dt: number) {
    if (this.phase === 1 && this.aware && this.hp < this.maxHp * 0.5) {
      this.phase = 2;
      this.cancel();
      this.run(this.change());
      return;
    }
    super.think(dt);
  }
  private *change(): Script {
    this.immune = true;
    this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.5 });
    this.ctx.slowmo(0.4, 0.5);
    yield* this.transform();
    this.immune = false; this.charge = 0; this.ready = 0.6;
  }
  protected interrupted() { this.immune = false; }

  protected engage(dt: number, d: number) {
    if (this.ready <= 0 && this.canSee(this.target)) {
      const all = this.moves(d).filter((m) => m.weight > 0), pick = all.map((m) => ({ m, w: m.weight * (m.id === this.last ? 0.25 : 1) }));
      let r = Math.random() * pick.reduce((s, p) => s + p.w, 0);
      const chosen = pick.find((p) => (r -= p.w) <= 0)?.m;
      if (chosen) { this.last = chosen.id; this.ready = (chosen.rest ?? 0.9) * (this.phase === 2 ? 0.75 : 1); this.run(chosen.make()); return; }
    }
    this.approach(dt, d);
  }
  protected approach(dt: number, d: number) {
    if (d < this.radius + 1) { const away = this.dirTo(this.target).negate(); if (this.safe(away.x, away.z)) this.walk(away.x, away.z, this.stats.speed, dt); else this.halt(dt); this.faceTowards(this.target.pos, 2.5, dt); } else if (d > this.radius + 2.4) this.go(this.target.pos, this.stats.speed * (this.phase === 2 ? 1.25 : 1), dt, 3); else { this.halt(dt); this.faceTowards(this.target.pos, 2.5, dt); }
  }

  // --- Shared pieces of attacks ---

  protected ground(ahead = 0, side = 0): THREE.Vector3 {
    const f = this.forward(new THREE.Vector3()), at = new THREE.Vector3(this.pos.x + f.x * ahead - f.z * side, this.pos.y, this.pos.z + f.z * ahead + f.x * side);
    at.y = floorAt(this.ctx.world, at.x, at.y, at.z);
    return at;
  }
  /** Marks the ground, and hits it when the time is up. Runs beside the script, so several can overlap. */
  protected mark(at: THREE.Vector3, radius: number, seconds: number, mult: number, then?: () => void) {
    this.ctx.fx.telegraph(at, { color: this.accent, radius, seconds });
    this.marks.push({ at: at.clone(), radius, left: seconds, mult, then });
  }
  private marks: { at: THREE.Vector3; radius: number; left: number; mult: number; then?: () => void }[] = [];
  protected impact(at: THREE.Vector3, radius: number, mult: number, shake = 0.4) {
    const { fx, cam, audio } = this.ctx;
    fx.ring(at, { color: this.accent, radius: radius * 1.35, seconds: 0.4 });
    fx.smoke(at, { color: 0x2a2228, count: 14, size: 1, seconds: 0.9, rise: 0.8 });
    fx.burst(at, { color: this.accent, count: 18, speed: 7, size: 0.11, seconds: 0.6, gravity: 14 });
    audio.sfx('hitHeavy', { at, pitch: 0.6 });
    const near = 1 - Math.min(1, at.distanceTo(this.target.pos) / 18);
    if (near > 0) cam.shake(shake * near, 0.3);
    return mult > 0 && this.burstHit(at, radius, { mult });
  }
  /** Shockwaves that roll outwards. Jump over them or dodge through. */
  protected wave(at: THREE.Vector3, reach: number, speed: number, mult: number) {
    this.ctx.fx.ring(at, { color: this.accent, radius: reach, seconds: reach / speed, width: 0.5 });
    this.waves.push({ at: at.clone(), r: 0.5, reach, speed, mult, hit: false });
  }
  private waves: { at: THREE.Vector3; r: number; reach: number; speed: number; mult: number; hit: boolean }[] = [];

  protected animate(dt: number) {
    for (const m of this.marks) if ((m.left -= dt) <= 0) { this.impact(m.at, m.radius, m.mult, 0.3); m.then?.(); }
    this.marks = this.alive ? this.marks.filter((m) => m.left > 0) : [];
    const t = this.target;
    for (const w of this.waves) {
      w.r += w.speed * dt;
      const d = Math.hypot(t.pos.x - w.at.x, t.pos.z - w.at.z);
      if (!w.hit && Math.abs(d - w.r) < 0.55 && Math.abs(t.pos.y - w.at.y) < 0.7) { w.hit = true; t.takeDamage({ ...this.blow({ mult: w.mult, parryable: false }, null), point: t.pos.clone(), knockback: new THREE.Vector3(t.pos.x - w.at.x, 0, t.pos.z - w.at.z).normalize().multiplyScalar(6).setY(4) }); }
    }
    this.waves = this.alive ? this.waves.filter((w) => w.r < w.reach) : [];
    super.animate(dt);
    this.bar(dt);
  }
  private bar(dt: number) {
    const { ui } = this.ctx;
    if (!this.alive) { this.farewell += dt; if (this.shown && this.farewell > 1.2) { this.shown = false; ui.boss(null); } return; }
    if (this.aware) { this.shown = true; ui.boss({ ...this.title, hp: this.hp / this.maxHp, phase: this.phase, phases: 2, color: this.accent }); } else if (this.shown) {
      // It lost its prey: the wound closes and the fight starts over.
      this.shown = false; ui.boss(null); this.calmDown();
    }
  }
  /** Returns to its first shape when the fight is abandoned. */
  protected calmDown() { this.phase = 1; this.hp = this.maxHp; for (const c of this.brood) if (c.alive) c.crumble(); this.brood = []; }

  protected onDeath() {
    super.onDeath();
    for (const c of this.brood) if (c.alive) c.crumble();
    const { fx, audio, cam, events, sites } = this.ctx, c = this.centre(new THREE.Vector3());
    this.ctx.slowmo(0.25, 0.9);
    audio.sfx('bossDown'); cam.shake(0.7, 1);
    fx.explosion(c, { color: this.accent, radius: 4, seconds: 0.8 });
    fx.light(c, { color: this.accent, intensity: 4, radius: 16, seconds: 1.4 });
    const site = sites(this.home.x, this.home.z, 60).find((s) => s.id === this.site);
    if (site) events.emit('dungeonCleared', { site });
  }
  dispose() { if (this.shown) this.ctx.ui.boss(null); super.dispose(); }
}
