import * as THREE from 'three';
import { SOVEREIGNS, type Ctx, type Site, type SovereignId } from '../../core/contract';
import { Arena } from './arena';
import { Boss, Minion } from './boss';
import { Barrier } from './kit/props';
import { Runner, over, type Script } from './kit/script';
import { remembered } from '../../story/again';

const WALL = 30;
/** After a loss you wake this far back from the gate, and walk to the grave you left there. */
const BACK = 14;

/** One Sovereign fight from the first step into the arena to the last line. */
export class Duel {
  readonly boss: Boss;
  /** The Sovereign is waiting, the fight is running, or everything is over and can be thrown away. */
  state: 'waiting' | 'running' | 'over' = 'waiting';
  private arena: Arena;
  private barrier: Barrier | null = null;
  private flow = new Runner(); private wall = new Runner();
  private lost = false; private won = false;
  private offs: (() => void)[] = [];
  private clock = 0;
  /** Where the player last stood before stepping in. A loss leaves its grave here. */
  private gate: THREE.Vector3 | null = null;
  /** A little farther out on the way in. The next try starts here. */
  private back: THREE.Vector3 | null = null;

  constructor(private ctx: Ctx, readonly site: Site) {
    const id = site.sovereign ?? (site.id.slice(6) as SovereignId);
    const spot = markerIn(ctx, site) ?? new THREE.Vector3(site.x + 0.5, site.y, site.z + 0.5);
    this.arena = new Arena(ctx, new THREE.Vector3(site.x + 0.5, site.y, site.z + 0.5), Math.min(WALL, site.radius) - 1);
    this.arena.centre.y = spot.y;
    spot.y = this.arena.floor(spot.x, spot.z);
    this.arena.centre.y = spot.y;
    this.boss = ctx.actors.spawn(id, spot, { site: site.id }) as Boss;
    this.boss.arena = this.arena;
    const p = ctx.player.pos;
    this.boss.yaw = Math.atan2(-(p.x - spot.x), -(p.z - spot.z));
    this.offs.push(
      ctx.events.on('playerDeath', () => { if (this.state === 'running' && !this.won) { this.lost = true; this.flow.run(this.defeat()); } }),
      ctx.events.on('respawn', () => {
        const wake = this.back ?? this.gate;
        if (this.lost && wake) { const p = ctx.player; p.pos.copy(wake); p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(site.x - p.pos.x), -(site.z - p.pos.z)); p.pitch = 0; }
        if (this.lost || this.state === 'running') this.end();
      }),
    );
  }
  private get id() { return this.boss.sovereign; }

  start(phase = 1, quick = false) {
    this.state = 'running';
    const { ctx, boss } = this;
    this.barrier = new Barrier(this.arena.centre, this.arena.radius, boss.color);
    ctx.scene.add(this.barrier.mesh);
    ctx.sky.setMood(this.id);
    ctx.audio.music(this.id); ctx.audio.intensity(0.15);
    this.clearOut();
    this.flow.run(this.opening(phase, quick || ctx.flags.has(`met:${this.id}`)));
  }

  // --- Scenes -------------------------------------------------------------

  private *opening(phase: number, seen: boolean): Script {
    const { ctx, boss } = this, p = ctx.player, s = SOVEREIGNS[this.id];
    this.raiseWall(1.2);
    this.turnPlayer();
    ctx.audio.sfx('bell', { at: boss.pos, pitch: 0.6 });
    if (!seen) {
      ctx.flags.add(`met:${this.id}`);
      const away = new THREE.Vector3(boss.pos.x - p.pos.x, 0, boss.pos.z - p.pos.z).normalize(), side = new THREE.Vector3(-away.z, 0, away.x);
      const from = p.pos.clone().addScaledVector(away, -3.2).addScaledVector(side, 1.6), to = p.pos.clone().addScaledVector(away, -1.8).addScaledVector(side, 1.1);
      from.y += 0.7; to.y += 1.3;
      ctx.cam.cinematic({ from, to, look: () => new THREE.Vector3(boss.pos.x, boss.pos.y + boss.height * 0.55, boss.pos.z), seconds: 2.2, fov: 42 });
      yield 0.7;
      boss.say(boss.lines.intro[0], 3);
      yield 1.5;
      boss.play(boss.entrance());
      boss.shot({ a: 0.9, d: boss.height * 1.7, h: 0.25 }, { a: 0.25, d: boss.height * 1.25, h: 0.5 }, 2.6, 46, 0.6);
      yield 0.8;
      ctx.ui.banner({ title: s.name, subtitle: s.title, kind: 'sovereign', seconds: 3.4 });
      ctx.audio.sfx('roar', { at: boss.pos, pitch: 0.9 });
      yield 1.8;
      boss.shot({ a: -0.45, d: boss.height * 0.8, h: 0.86 }, { a: -0.3, d: boss.height * 0.66, h: 0.86 }, 2, 38, 0.84);
      boss.say(boss.lines.intro[1], 3);
      yield 2;
      ctx.cam.cinematic(null);
      this.turnPlayer();
      yield 0.4;
    } else {
      ctx.ui.banner({ title: s.name, subtitle: s.title, kind: 'sovereign', seconds: 2.2 });
      boss.say(boss.lines.taunt, 2.6);
      boss.play(boss.entrance());
      yield 1.1;
    }
    const memory = remembered((f) => ctx.flags.has(f), this.id);
    if (memory) { boss.say(memory, 3.2); yield 2.4; }
    boss.engage(phase);
    ctx.events.emit('sovereignEngaged', { id: this.id, gate: this.gate ?? undefined });
  }

  private *defeat(): Script {
    this.boss.calm();
    this.clearMinions();
    yield 0.6;
    this.boss.say(this.boss.lines.taunt, 3);
  }

  private *victory(): Script {
    const { ctx, boss } = this, lines = boss.lines.farewell;
    this.clearMinions();
    ctx.hitstop(0.22); ctx.slowmo(0.2, 1.5);
    ctx.post.domain(null); ctx.post.flash(0xffffff, 0.9, 0.35); ctx.post.impact(1); ctx.cam.shake(0.7);
    ctx.audio.sfx('bossDown', { at: boss.pos });
    ctx.ui.boss(null); ctx.audio.intensity(0);
    ctx.fx.ring(boss.centre(), { color: 0xffffff, radius: 9, seconds: 0.5 });
    ctx.fx.burst(boss.centre(), { color: boss.color, count: 90, speed: 13, size: 0.2, seconds: 1.1 });
    boss.shot({ a: 1.3, d: boss.height * 1.6, h: 0.3 }, { a: 0.8, d: boss.height * 1.4, h: 0.35 }, 0.34, 40, 0.55);
    boss.play(boss.farewell());
    yield 0.33;
    ctx.combat.freeze(7.5);
    boss.place(1.15, Math.max(4, boss.height * 1.25));
    // The scene is written for six seconds, however many lines it has.
    boss.shot({ a: 0.55, d: boss.height * 1.35, h: 0.4 }, { a: 0.1, d: boss.height * 1.05, h: 0.6 }, (6 / lines.length) * (lines.length - 1) + 0.3, 46, boss.faceAt);
    for (const [i, line] of lines.entries()) {
      boss.say(line, 6 / lines.length);
      if (i === lines.length - 1) boss.shot({ a: -0.5, d: boss.height * 0.95, h: 0.75 }, { a: -0.35, d: boss.height * 1.5, h: 0.95 }, 6 / lines.length + 1.2, 44, boss.faceAt);
      yield 6 / lines.length;
    }
    const barrier = this.barrier!;
    yield* over(1.2, (k) => { barrier.power = 1 - k; });
    ctx.cam.cinematic(null);
    ctx.flags.add(`slain:${this.id}`);
    ctx.audio.music('victory');
    ctx.ui.banner({ title: SOVEREIGNS[this.id].name, subtitle: this.id === 'vey' ? 'is quiet, at last' : 'is given back to the dark', kind: 'victory', seconds: 4 });
    ctx.sky.setMood(null);
    this.arena.heal();
    ctx.events.emit('sovereignSlain', { id: this.id });
    ctx.save();
    // The story speaks five seconds after a victory, and by then the stage has to be its own.
    yield 4.6;
    ctx.audio.music(ctx.sky.isNight ? 'night' : 'explore');
    this.end(false);
  }

  // --- Frame --------------------------------------------------------------

  update(dt: number) {
    const { ctx, boss } = this;
    if (!ctx.actors.list.includes(boss)) { this.end(); return; }
    if (this.state === 'waiting') {
      const p = ctx.player, edge = Math.min(this.site.radius, 30) * 0.72 + 4, d = this.arena.distance(p.pos);
      if (p.onGround && !p.inWater && !ctx.combat.dead && d > edge) { (this.gate ??= new THREE.Vector3()).copy(p.pos); if (d > edge + BACK) (this.back ??= new THREE.Vector3()).copy(p.pos); }
    }
    if (this.state !== 'running') return;
    this.flow.tick(dt); this.wall.tick(dt);
    if (!this.barrier) return;
    this.barrier.update(ctx.time, ctx.camera.position);
    if (!this.won) this.keepInside();
    if (boss.fighting) {
      ctx.ui.boss({ name: boss.title.name, title: boss.title.title, hp: boss.hp / boss.maxHp, phase: boss.phase, phases: boss.phases, color: boss.color, stagger: boss.strain, broken: boss.staggered > 0 });
      ctx.audio.intensity(boss.quiet ? 0 : 0.25 + (0.75 * (boss.phase - 1)) / (boss.phases - 1));
    }
    if ((this.clock -= dt) <= 0) { this.clock = 1; if (!this.won) this.clearOut(); }
    if (!boss.alive && !this.won && !this.lost) { this.won = true; this.flow.run(this.victory()); }
  }

  private raiseWall(seconds: number) { const b = this.barrier!; this.wall.run(over(seconds, (k) => { b.power = k; })); }

  private turnPlayer() {
    const p = this.ctx.player, b = this.boss.pos;
    p.yaw = Math.atan2(-(b.x - p.pos.x), -(b.z - p.pos.z)); p.pitch = 0;
  }

  private keepInside() {
    const { ctx, arena } = this, p = ctx.player, out = _out.set(p.pos.x - arena.centre.x, 0, p.pos.z - arena.centre.z).normalize();
    if (arena.clamp(p.pos, 0.7)) { const v = p.vel.x * out.x + p.vel.z * out.z; if (v > 0) { p.vel.x -= out.x * v; p.vel.z -= out.z * v; } }
    if (p.pos.y < arena.centre.y - 10) {
      // Fell off the stage: back to the ring for a small price.
      const back = arena.at(Math.atan2(out.x, out.z), arena.radius * 0.55);
      p.pos.copy(back).y += 0.1; p.vel.set(0, 0, 0);
      ctx.combat.actor.takeDamage({ amount: Math.min(12, ctx.combat.hp - 1), element: 'steel', source: null, kind: 'fall', parryable: false });
    }
  }

  /** A duel is between two. Wandering Hollow are swept out of the ring. */
  private clearOut() {
    for (const a of [...this.ctx.actors.list]) if (a.team !== 'neutral' && !(a instanceof Boss) && !(a instanceof Minion) && this.arena.distance(a.pos) < this.arena.radius + 4) this.ctx.actors.remove(a);
  }
  private clearMinions() { for (const a of [...this.ctx.actors.list]) if (a instanceof Minion) this.ctx.actors.remove(a); }

  /** Puts the world back as it was. */
  end(restore = true) {
    if (this.state === 'over') return;
    const { ctx } = this, ran = this.state === 'running';
    this.state = 'over';
    this.flow.stop(); this.wall.stop();
    this.clearMinions();
    ctx.actors.remove(this.boss);
    this.barrier?.dispose(); this.barrier = null;
    this.arena.heal();
    for (const off of this.offs) off();
    if (!ran || !restore) return;
    ctx.sky.setMood(null); ctx.ui.boss(null); ctx.post.domain(null); ctx.cam.cinematic(null);
    ctx.audio.intensity(0); ctx.audio.music(ctx.sky.isNight ? 'night' : 'explore');
  }
}
const _out = new THREE.Vector3();

function markerIn(ctx: Ctx, site: Site): THREE.Vector3 | null {
  const places = ctx.world.gen.structures, r = site.radius;
  for (let cz = Math.floor(site.z - r) >> 4; cz <= Math.floor(site.z + r) >> 4; cz++) for (let cx = Math.floor(site.x - r) >> 4; cx <= Math.floor(site.x + r) >> 4; cx++) {
    const m = places.markersIn(cx, cz).find((k) => k.kind === 'bossSpawn' && k.site === site.id);
    if (m) return new THREE.Vector3(m.x + 0.5, m.y, m.z + 0.5);
  }
  return null;
}
