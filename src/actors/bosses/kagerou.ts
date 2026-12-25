import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Boss, Minion, TAU, dirOf, v3, type Lines, type Move } from './boss';
import { arc, flare, type Cloth } from './kit/cloth';
import { Floater, SWORD, slender } from './kit/figure';
import type { Pose } from './kit/rig';
import { outBack, outCubic, over, type Script } from './kit/script';
import { sculptKagerou, type KagerouLook } from './looks/kagerou';

const RED = 0xff2e3c;
/** Sword resting on the shoulder, weight on one leg, the free hand in his sash. */
const IDLE: Pose = { hips: [0, 14, 0], chest: [4, -8, 3], head: [-4, -6, -7], armR: [24, 0, 16], foreR: [118, 0, -8], handR: [6, 0, 0], armL: [-8, 0, -22], foreL: [46, 0, 44], legL: [8, 0, -7], shinL: [-10, 0, 0], legR: [-5, 0, 8], shinR: [-6, 0, 0] };
/** Phase two: blade low, already leaning in. */
const HUNT: Pose = { hips: [0, 22, 0], spine: [-18, 0, 0], chest: [-6, 10, 0], head: [22, -26, 0], armR: [-18, 0, 30], foreR: [22, 0, 0], handR: [-46, 0, 0], armL: [30, 0, -16], foreL: [48, 0, 20], legL: [34, 0, -6], shinL: [-44, 0, 0], legR: [-18, 0, 10], shinR: [-24, 0, 0], drop: 0.13 };
const POINT: Pose = { chest: [0, 30, 0], armL: [92, 0, 8], foreL: [6, 0, 0], handL: [-10, 0, 0], armR: [-14, 0, 24], handR: [-40, 0, 0], legL: [20, 0, 0], shinL: [-20, 0, 0], legR: [-14, 0, 0] };

/**
 * Duelist. Everything he does is about time: cuts that hang in the air and land later than they should,
 * strings whose last beat comes late, clones that draw one after another.
 */
export class Kagerou extends Boss {
  readonly lines: Lines = {
    intro: ['Nine hundred and ninety-nine. I counted every one, so that someone would.', 'Draw. I would like to forget the last one.'],
    phases: ['Good. You make me want to be alive for this.', 'She asked me to stop. I had already swung.'],
    ultimate: 'Every cut I ever made. Stand between them.',
    taunt: 'Not the thousandth. Not you either.',
    farewell: ['...So that is what the other side of it feels like.', 'I killed them all to keep one person safe.', 'Tell her the count was wrong. Tell her it stopped at one.'],
  };
  readonly moves: Move[] = [
    { id: 'string', run: () => this.string(), far: 5.5, weight: 3 },
    { id: 'cross', run: () => this.cross(), far: 5.5, weight: 2, phases: [2, 3] },
    { id: 'iai', run: () => this.iai(), near: 4, far: 17, weight: 2.4 },
    { id: 'unfinished', run: () => this.unfinished(), weight: 2, rest: 9 },
    { id: 'volley', run: () => this.volleyOfSix(), near: 5, weight: 2, rest: 8 },
    { id: 'rain', run: () => this.rain(), near: 3, weight: 1.6, rest: 12 },
    { id: 'feint', run: () => this.feint(), weight: 2, rest: 7 },
    { id: 'wheel', run: () => this.wheel(), far: 6, weight: 1.6, rest: 11, phases: [2, 3] },
    { id: 'echoes', run: () => this.echoes(), weight: 2.2, rest: 16, phases: [2, 3] },
  ];
  private look: KagerouLook;
  private haori: Cloth;
  private swords: Floater[];
  /** How the six swords carry themselves when no attack is using them. */
  private formation: 'fan' | 'wheel' | 'spread' = 'fan';
  private spin = 0; private wheelR = 2;

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'kagerou', at, { hp: 1900, radius: 0.42, height: 2.15, speed: 3.6, damage: 17, poise: 150 }, { width: 3.4, height: 4 });
    this.makeRig(slender(2.15, { shoulders: 0.2 }));
    const { rig } = this;
    this.look = sculptKagerou(rig, (p, g) => this.wear(p, g));
    const bodies = [{ at: rig.bone.hips, r: 0.2, y: -0.05 }, { at: rig.bone.chest, r: 0.2, y: 0.1 }, { at: rig.bone.legL, r: 0.19, y: -0.3 }, { at: rig.bone.legR, r: 0.19, y: -0.3 }];
    const crimson = this.skin.cloth({ top: 0xb3142a, hem: 0x3c0610, trim: 0x120a10, tatter: 0.42 });
    const top = arc(0.23, rig.build.chest * 0.84, -1.75, 1.75, 13, 0.7);
    this.haori = this.drape({ anchor: rig.bone.chest, top, hang: flare(top, 0.42, 1.22), rows: 10, material: crimson, bodies, behind: 0.05, wind: 0.9, gravity: 11 });
    const hair = this.skin.cloth({ top: 0x17131b, hem: 0x060507, tatter: 0.5 });
    const mane: [number, number, number][] = [[-0.09, 0.17, 0.07], [-0.045, 0.2, 0.11], [0, 0.21, 0.125], [0.045, 0.2, 0.11], [0.09, 0.17, 0.07]];
    this.drape({ anchor: rig.bone.head, top: mane, hang: mane.map(([x]) => [x * 1.5, -0.8, 0.42]), rows: 8, material: hair, behind: 0.02, bodies: [{ at: rig.bone.chest, r: 0.21, y: 0.15 }], wind: 0.7, gravity: 9 });
    this.swords = this.look.blades.map((m) => { this.stage.add(m); return new Floater(m); });
    rig.rest(IDLE, 0.01);
    this.aura.strength = 0.35;
  }

  transform(phase: number) {
    this.formation = 'fan';
    if (phase === 2) {
      this.rig.rest(HUNT, 0.5); this.aura.strength = 0.65; this.skin.u.uGlow.value = 2.4; this.range = 4;
      this.look.maskL.visible = false;
      this.ctx.fx.burst(this.headAt(), { color: 0xe9e2d2, count: 24, speed: 5, size: 0.08, gravity: 12, seconds: 0.8 });
      this.ctx.audio.sfx('shatter', { at: this.pos });
    } else {
      this.look.maskR.visible = false; this.undrape(this.haori);
      this.aura.strength = 1; this.skin.u.uGlow.value = 3.2; this.skin.u.uRimPower.value = 1.4; this.range = 3.6; this.stats.speed = 4.4;
      this.ctx.fx.burst(this.headAt(), { color: 0xe9e2d2, count: 30, speed: 6, size: 0.08, gravity: 12, seconds: 0.8 });
      this.ctx.fx.burst(this.centre(), { color: 0xb3142a, count: 60, speed: 6, size: 0.16, gravity: 2, seconds: 1.4 });
      this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 0.8 });
    }
  }
  private headAt() { return this.rig.bone.head.getWorldPosition(v3()); }

  *entrance(): Script {
    this.rig.pose({ ...SWORD.draw, head: [30, 0, 0] }, 0.01);
    this.formation = 'spread';
    yield 0.9;
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 0.7 });
    this.formation = 'fan';
    this.rig.pose(SWORD.lowCut, 0.14, outBack);
    this.arcFx(3, 1.2);
    yield 0.6;
    this.rig.pose({}, 0.8);
  }
  *farewell(): Script {
    this.rig.pose({ spine: [-10, 0, 0], head: [26, 0, 0], armR: [10, 0, 20], foreR: [10, 0, 0], handR: [-50, 0, 0], armL: [4, 0, -8] }, 0.3);
    for (const s of this.swords) { s.busy = true; const p = this.arena.random(4); s.goal.set(this.pos.x + p.x - this.arena.centre.x, this.pos.y + 0.5, this.pos.z + p.z - this.arena.centre.z); s.dir.set(0.1, -1, 0.1).normalize(); }
    yield 1.2;
    this.rig.pose({ spine: [-24, 0, 0], head: [34, 0, 0], armR: [-6, 0, 26], foreR: [24, 0, 0], handR: [-20, 0, 0], armL: [-6, 0, -16], foreL: [20, 0, 0], legL: [92, 0, 0], shinL: [-96, 0, 0], legR: [4, 0, 0], shinR: [-96, 0, 0], footR: [40, 0, 0], drop: 0.5 }, 0.9);
    yield 2;
    this.rig.look = 0;
    this.rig.pose({ spine: [6, 0, 0], head: [-26, 0, 0], armR: [-6, 0, 26], foreR: [24, 0, 0], armL: [-6, 0, -20], foreL: [14, 0, 0], legL: [92, 0, 0], shinL: [-96, 0, 0], legR: [4, 0, 0], shinR: [-96, 0, 0], footR: [40, 0, 0], drop: 0.5 }, 1.2);
    this.aura.strength = 0;
    yield 1.6;
    yield* this.dissolve(1, 2);
    this.root.visible = false;
  }

  protected onInterrupt() { this.formation = 'fan'; for (const s of this.swords) s.busy = false; }

  // --- Attacks ------------------------------------------------------------

  /** One swing: wind up, glint, strike. The body commits just before the blade moves. */
  private *swing(wind: Pose, strike: Pose, o: { wait: number; k: number; step?: number; roll?: number; reach?: number; heavy?: boolean; after?: number }): Script {
    this.track = 7; this.parried = false;
    this.rig.pose(wind, Math.min(0.28, o.wait * 0.7));
    yield* this.hold(Math.max(0.02, o.wait - 0.26));
    this.glint();
    yield* this.hold(0.2);
    this.track = 0;
    yield 0.06;
    this.rig.pose(strike, 0.09, outCubic);
    this.smear(this.look.grip, this.look.tip, 0.2);
    this.ctx.audio.sfx(o.heavy ? 'swingHeavy' : 'swing', { at: this.pos });
    if (o.step) yield* this.rush(this.forward(), o.step, 0.09); else yield 0.05;
    this.arcFx(o.reach ?? 3.4, o.roll ?? 0);
    if (this.cut(o.k, { reach: (o.reach ?? 3.4) + 0.2, angle: 1.15, push: o.heavy ? 9 : 5 })) this.ctx.cam.shake(0.2);
    yield* this.hold(o.after ?? 0.16);
  }

  /** Three or four cuts. The last always arrives later than the hands expect. */
  private *string(): Script {
    yield* this.swing(SWORD.sideWind, SWORD.sideCut, { wait: 0.5, k: 0.8, step: 1.5 });
    yield* this.swing(SWORD.backWind, SWORD.backCut, { wait: 0.34, k: 0.8, step: 1.2, roll: Math.PI });
    if (this.phase > 1 && Math.random() < 0.6) yield* this.swing(SWORD.lowWind, SWORD.lowCut, { wait: 0.32, k: 0.8, step: 1.2, roll: -1.2 });
    yield* this.swing(SWORD.highWind, SWORD.highCut, { wait: Math.random() < 0.5 ? 0.62 : 0.98, k: 1.35, step: 1.8, roll: 1.5, heavy: true, after: 0.2 });
    const at = this.feet().addScaledVector(this.forward(), 2);
    this.ctx.fx.burst(at, { color: RED, count: 16, speed: 6, seconds: 0.4 });
    yield* this.hold(this.parried ? 0.95 : 0.6);
  }

  /** Two crossing cuts whose shapes stay in the air and go off again. */
  private *cross(): Script {
    yield* this.swing(SWORD.sideWind, SWORD.sideCut, { wait: 0.46, k: 0.7, step: 1.6, roll: 0.6 });
    const a = this.feet(), d = this.forward();
    yield* this.swing(SWORD.backWind, SWORD.backCut, { wait: 0.3, k: 0.7, step: 0.8, roll: 2.5 });
    const s = this.side(d), c = a.addScaledVector(d, 2.2);
    for (const k of [1, -1]) this.hazard(this.hang(c.clone().addScaledVector(s, 3 * k).addScaledVector(d, -1.6), c.clone().addScaledVector(s, -3 * k).addScaledVector(d, 1.6), 0.85, 0.9));
    // He steps back out of his own cut.
    this.rig.pose(SWORD.draw, 0.25);
    yield* this.rush(d.clone().negate(), 4, 0.25);
    yield* this.hold(0.95);
  }

  /** A cut that has been made but has not happened yet: a hanging thread that opens after `delay`. */
  private *hang(a: THREE.Vector3, b: THREE.Vector3, delay: number, k: number, o: { high?: number; width?: number } = {}): Script {
    const id = this.threads.take(), h = o.high ?? 1, up = v3(0, h, 0), p = a.clone().add(up), q = b.clone().add(up), dir = v3().subVectors(b, a).setY(0), len = dir.length(), mid = v3();
    dir.normalize();
    this.warnLine(a, dir, len, 0.5, delay);
    try {
      yield* over(delay, (t) => { mid.lerpVectors(p, q, Math.min(1, t * 4)); this.threads.set(id, p, mid, 0.018 + 0.02 * t, 0.7 + (t > 0.75 ? 5 : t * 1.5)); });
      this.ctx.fx.beam(p, q, { color: RED, width: 0.3, seconds: 0.22 });
      this.ctx.fx.slash(mid.lerpVectors(p, q, 0.5), dir, { color: 0xffffff, size: len * 0.32, roll: 1.57, seconds: 0.18 });
      this.ctx.audio.sfx('cleave', { at: mid, volume: 0.55, pitch: 1.2 + Math.random() * 0.3 });
      this.lance(p, q, o.width ?? 0.45, k);
      yield* over(0.12, (t) => { this.threads.set(id, p, q, 0.16 * (1 - t), 6 * (1 - t)); });
    } finally { this.threads.free(id); }
  }

  /** Sheathes, vanishes along a line, and the line opens behind him. */
  private *iai(): Script {
    const times = this.phase === 1 ? 1 : this.phase === 2 ? 2 : 3;
    for (let i = 0; i < times; i++) {
      this.track = 9; this.parried = false;
      this.rig.pose(SWORD.draw, 0.22);
      this.ctx.audio.sfx('charge', { at: this.pos, pitch: 1.3 });
      yield* this.hold(i ? 0.18 : 0.4);
      const d = this.facing(this.target.pos), len = Math.min(16, this.distTo(this.target) + 5), from = this.feet();
      this.track = 0;
      this.yaw = Math.atan2(-d.x, -d.z);
      this.warnLine(from, d, len, 0.7, 0.5);
      yield* this.hold(0.3);
      this.glint();
      yield* this.hold(0.22);
      this.ctx.audio.sfx('dash', { at: this.pos }); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 1.3 });
      this.rig.pose(SWORD.backCut, 0.08, outCubic);
      this.smear(this.look.grip, this.look.tip, 0.3);
      this.ctx.fx.smoke(from, { color: 0x3c0610, count: 8, size: 0.8, seconds: 0.6 });
      let struck = false;
      yield* this.rush(d, len, 0.17, () => { if (!struck && this.distTo(this.target) < 1.9) { struck = true; this.ctx.actors.damageArea(this.team, this.centre(), 1.9, this.blow(1.25, { push: 6 }, d)); } });
      const to = this.feet();
      this.ctx.fx.beam(from.clone().setY(from.y + 1), to.clone().setY(to.y + 1), { color: 0xffffff, width: 0.06, seconds: 0.3 });
      this.hazard(this.hang(from, to, 0.8, 0.9, { width: 0.8 }));
      yield* this.hold(i < times - 1 ? 0.4 : this.parried ? 1.1 : 0.75);
    }
  }

  /** Swings at nothing. Threads appear around the player and open in the order they were drawn. */
  private *unfinished(): Script {
    const n = 5 + this.phase * 2;
    this.track = 4;
    for (let i = 0; i < n; i++) {
      this.rig.pose(i % 2 ? SWORD.sideCut : SWORD.backCut, 0.12, outCubic);
      this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.4, volume: 0.6 });
      const t = this.target, lead = v3(t.vel.x, 0, t.vel.z).multiplyScalar(0.25), a = Math.random() * Math.PI, d = dirOf(a), c = v3(t.pos.x, 0, t.pos.z).add(lead);
      // Every third cut aims beside the player, so standing still is not always wrong.
      if (i % 3 === 2) c.addScaledVector(this.side(d), 2.2);
      c.y = this.arena.floor(c.x, c.z);
      this.hazard(this.hang(c.clone().addScaledVector(d, -4.5), c.clone().addScaledVector(d, 4.5), 1.05, 0.75));
      yield* this.hold(i % 4 === 3 ? 0.42 : 0.2);
    }
    this.rig.pose(SWORD.draw, 0.4);
    yield* this.hold(1.1);
  }

  /** The six swords point one by one, then fly in an uneven rhythm. */
  private *volleyOfSix(): Script {
    this.rig.pose(POINT, 0.3);
    this.track = 5;
    const beats = this.phase === 1 ? [0.38, 0.38, 0.38, 0.7, 0.3, 0.3] : [0.26, 0.26, 0.6, 0.2, 0.2, 0.7];
    this.swords.forEach((s, i) => { s.busy = true; const a = -1.1 + (i / 5) * 2.2, r = this.side(this.forward()).multiplyScalar(Math.sin(a) * 1.9); s.goal.copy(this.centre()).add(r).setY(this.pos.y + 1.7 + Math.cos(a) * 0.9); });
    const aim = () => { for (const s of this.swords) if (s.busy) s.dir.subVectors(this.target.pos, s.obj.position).setY(this.target.pos.y + 1 - s.obj.position.y).normalize(); };
    yield* over(0.55, aim);
    for (let i = 0; i < 6; i++) {
      const s = this.swords[i];
      this.glint(true, s.obj.position.clone());
      yield* over(beats[i], aim);
      this.throwSword(s, s.dir.clone(), 26);
    }
    yield* this.hold(0.9);
  }
  private throwSword(s: Floater, dir: THREE.Vector3, speed: number, k = 0.7) {
    const { obj } = s;
    this.ctx.audio.sfx('swing', { at: obj.position, pitch: 1.6 });
    this.ctx.fx.ring(obj.position, { color: RED, radius: 0.8, seconds: 0.2 });
    // The projectile is invisible; the sword itself rides on it and sticks where it lands.
    this.fire({
      pos: obj.position.clone(), vel: dir.multiplyScalar(speed), radius: 0.3, life: 1.6, k, hit: { push: 4 },
      onUpdate: (p) => { s.goal.copy(p.pos); s.dir.copy(p.vel).normalize(); s.snap(); },
      onHit: (p, who) => { this.ctx.fx.burst(p.pos, { color: who ? RED : 0xffffff, count: 10, speed: 5, seconds: 0.3 }); this.ctx.audio.sfx('guard', { at: p.pos, volume: 0.5, pitch: 1.4 }); },
    });
    this.later(1.9, () => { s.busy = false; });
  }

  /** All six go up. Shadows show where they come down. */
  private *rain(): Script {
    this.rig.pose({ armL: [168, 0, -10], chest: [12, 0, 0], head: [-16, 0, 0], armR: [-10, 0, 26], handR: [-50, 0, 0] }, 0.3);
    this.ctx.audio.sfx('charge', { at: this.pos });
    for (const s of this.swords) { s.busy = true; s.dir.set(0, 1, 0); s.goal.set(s.obj.position.x, this.pos.y + 16, s.obj.position.z); }
    yield* this.hold(0.75);
    this.rig.pose({ armL: [60, 0, -6], chest: [-14, 0, 0], armR: [-10, 0, 26], handR: [-50, 0, 0] }, 0.2);
    const rounds = this.phase === 3 ? 2 : 1;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < 6; i++) {
        const s = this.swords[i], t = this.target, p = i % 2 ? v3(t.pos.x + (Math.random() - 0.5) * 7, 0, t.pos.z + (Math.random() - 0.5) * 7) : v3(t.pos.x + t.vel.x * 0.35, 0, t.pos.z + t.vel.z * 0.35);
        this.arena.clamp(p, 2); p.y = this.arena.floor(p.x, p.z);
        s.goal.set(p.x, p.y + 15, p.z); s.dir.set(0, -1, 0);
        this.hazard(this.mine(p, 1.9, 0.85, 0.95, { boom: (at) => {
          s.goal.set(at.x, at.y + 1.05, at.z); s.dir.set(0.08, -1, 0.05).normalize(); s.snap();
          this.ctx.fx.beam(v3(at.x, at.y + 14, at.z), at, { color: RED, width: 0.16, seconds: 0.2 });
          this.ctx.fx.ring(v3(at.x, at.y + 0.1, at.z), { color: RED, radius: 2.2, seconds: 0.3 });
          this.ctx.fx.burst(at, { color: 0xffb0a8, count: 14, speed: 7, seconds: 0.4 });
          this.ctx.audio.sfx('hitHeavy', { at, volume: 0.7, pitch: 1.3 }); this.ctx.cam.shake(0.12);
        } }));
        yield* this.hold(0.27);
      }
      yield* this.hold(0.75);
    }
    for (const s of this.swords) s.busy = false;
    yield* this.hold(0.5);
  }

  /** Vanishes, comes back behind the player with the sword already raised, and waits. */
  private *feint(): Script {
    this.ctx.audio.sfx('dash', { at: this.pos, pitch: 0.8 });
    this.ctx.fx.burst(this.centre(), { color: 0xb3142a, count: 40, speed: 3, size: 0.14, seconds: 0.9, gravity: 1 });
    this.root.visible = false; this.immune = true; this.track = 0;
    yield 0.45;
    const fake = this.phase > 1 && Math.random() < 0.45;
    if (fake) {
      const p = this.around(Math.PI, 5); this.arena.clamp(p, 2); p.y = this.arena.floor(p.x, p.z);
      this.ctx.fx.burst(v3(p.x, p.y + 1.2, p.z), { color: 0xb3142a, count: 30, speed: 3, size: 0.14, seconds: 0.5 });
      this.ctx.audio.sfx('dash', { at: p });
      yield 0.35;
    }
    this.warp(this.around(fake ? Math.PI * 0.5 : 0, 2.6));
    this.root.visible = true; this.immune = false;
    this.ctx.fx.burst(this.centre(), { color: 0xb3142a, count: 30, speed: 4, size: 0.14, seconds: 0.6 });
    this.ctx.audio.sfx('enemyAlert', { at: this.pos, pitch: 0.7 });
    yield* this.swing(SWORD.highWind, SWORD.highCut, { wait: Math.random() < 0.5 ? 0.6 : 1, k: 1.4, step: 1.5, roll: 1.5, heavy: true });
    if (this.phase === 3) yield* this.swing(SWORD.lowWind, SWORD.lowCut, { wait: 0.36, k: 0.9, step: 1.6, roll: -1.2 });
    yield* this.hold(0.75);
  }

  /** The swords circle him and sweep outwards. Safe inside, safe outside, never on the line. */
  private *wheel(): Script {
    this.track = 2; this.steady = true;
    this.rig.pose({ ...SWORD.draw, drop: 0.3 }, 0.3);
    this.formation = 'wheel'; this.wheelR = 1.6;
    this.warnCircle(this.feet(), 5.6, 0.95);
    this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.8 });
    yield* this.hold(0.95);
    this.ctx.audio.sfx('cleave', { at: this.pos });
    let bite = 0;
    for (let t = 0; t < 2.4;) {
      const dt = yield; t += dt; bite -= dt; this.halt(dt);
      this.wheelR = 1.6 + Math.sin(Math.min(1, t / 2.4) * Math.PI) * 4.2;
      const d = this.distTo(this.target);
      if (bite <= 0 && Math.abs(d - this.wheelR - 0.5) < 0.75 && this.target.pos.y - this.arena.floor(this.target.pos.x, this.target.pos.z) < 1) { bite = 0.5; this.target.takeDamage(this.blow(0.7, { parry: true }, this.facing(this.target.pos))); }
    }
    this.formation = 'fan'; this.steady = false;
    yield* this.swing(SWORD.sideWind, SWORD.sideCut, { wait: 0.5, k: 1.1, step: 2.4, heavy: true, after: 0.8 });
  }

  /** Afterimages take their places around the player and draw in turn. Only the one with six swords bleeds. */
  private *echoes(): Script {
    const n = this.phase === 2 ? 3 : 5, ring = Math.random() * TAU, seat = Math.floor(Math.random() * n);
    this.ctx.audio.sfx('void', { at: this.pos, pitch: 1.3 });
    this.ctx.fx.burst(this.centre(), { color: RED, count: 40, speed: 6, seconds: 0.6 });
    this.root.visible = false;
    yield 0.3;
    this.root.visible = true;
    const spots = Array.from({ length: n }, (_, i) => { const p = v3(this.target.pos.x + Math.sin(ring + (i / n) * TAU) * 8, 0, this.target.pos.z + Math.cos(ring + (i / n) * TAU) * 8); this.arena.clamp(p, 2.5); p.y = this.arena.floor(p.x, p.z); return p; });
    this.warp(spots[seat]);
    const clones = spots.map((p, i) => (i === seat ? null : this.summonEcho(p)));
    this.rig.pose(SWORD.draw, 0.2);
    yield* this.hold(0.55);
    for (let i = 0; i < n; i++) {
      const k = (i + seat + 1) % n, clone = clones[k];
      if (clone) { clone.draw(this.target.pos); yield* this.hold(0.62); } else {
        // The real one always goes last.
        const d = this.facing(this.target.pos), from = this.feet();
        this.track = 0; this.yaw = Math.atan2(-d.x, -d.z);
        this.warnLine(from, d, 14, 0.8, 0.6);
        yield* this.hold(0.35); this.glint(); yield* this.hold(0.25);
        this.rig.pose(SWORD.backCut, 0.08, outCubic); this.smear(this.look.grip, this.look.tip, 0.3);
        this.ctx.audio.sfx('swingHeavy', { at: this.pos });
        let struck = false;
        yield* this.rush(d, 14, 0.18, () => { if (!struck && this.distTo(this.target) < 1.9) { struck = true; this.ctx.actors.damageArea(this.team, this.centre(), 1.9, this.blow(1.4, {}, d)); } });
      }
    }
    yield* this.hold(1);
  }
  private summonEcho(p: THREE.Vector3): Echo { const e = this.ctx.actors.spawn('kagerou-echo', p) as Echo; e.owner = this; e.wake(this.target.pos); return e; }
  /** Used by his echoes, which cut like he does. */
  echoCut(from: THREE.Vector3, d: THREE.Vector3) { this.ctx.actors.damageLine(this.team, from.clone().setY(from.y + 1), from.clone().addScaledVector(d, 13).setY(from.y + 1), 0.9, this.blow(0.85, { push: 5 }, d)); }
  echoWarn(from: THREE.Vector3, d: THREE.Vector3, seconds: number) { this.warnLine(from, d, 13, 0.7, seconds); }

  protected *surge(phase: number): Script {
    // Phase two opens with rings of threads, phase three with a storm that closes in.
    const c = this.arena.centre.clone(), n = phase === 2 ? 7 : 10;
    this.rig.pose(SWORD.draw, 0.3); this.track = 3;
    yield* this.hold(0.4);
    this.rig.pose(SWORD.lowCut, 0.1, outBack); this.ctx.audio.sfx('cleave', { at: this.pos });
    const tilt = Math.random() * Math.PI, d = dirOf(tilt), s = this.side(d), R = this.arena.radius - 2;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * (R * 2 / n), half = Math.sqrt(Math.max(4, R * R - off * off)), m = c.clone().addScaledVector(s, off);
      this.hazard(this.hang(m.clone().addScaledVector(d, -half), m.clone().addScaledVector(d, half), 1.4 + i * 0.12, 1, { width: 0.7 }));
    }
    yield* this.hold(1.4 + n * 0.12);
  }

  /**
   * Nine Hundred and Ninety-Nine. The world goes red and still, the whole floor is ruled with cuts that
   * open in waves with one safe lane each, and then he makes the last one himself. It can be parried.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, R = arena.radius - 1.5;
    this.warp(arena.centre.clone());
    this.rig.pose({ ...SWORD.highWind, armL: [20, 0, -20], foreL: [20, 0, 0] }, 0.5);
    ctx.post.domain(0xff2e3c, 0.6); ctx.audio.sfx('domain', { at: this.pos }); ctx.cam.shake(0.5);
    this.formation = 'spread'; this.aura.strength = 1.6;
    try {
      yield* this.hold(1.1);
      const waves = 6, lanes = 9, gap = (R * 2) / lanes;
      let safe = Math.floor(lanes / 2);
      for (let w = 0; w < waves; w++) {
        this.rig.pose(w % 2 ? SWORD.sideCut : SWORD.backCut, 0.12, outCubic);
        ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 1.2 });
        const d = dirOf((w * Math.PI) / waves * 2.3 + 0.3), s = this.side(d);
        // The lane next to the player stays open, never the one they stand in: move, but not far.
        const here = Math.round((s.dot(v3(this.target.pos.x - arena.centre.x, 0, this.target.pos.z - arena.centre.z)) + R) / gap - 0.5);
        safe = THREE.MathUtils.clamp(here + (Math.random() < 0.5 ? 1 : -1), 0, lanes - 1);
        if (safe === here) safe = here ? here - 1 : 1;
        for (let i = 0; i < lanes; i++) {
          if (i === safe) continue;
          for (const e of [-0.28, 0.28]) {
            const off = -R + (i + 0.5 + e) * gap, half = Math.sqrt(Math.max(2, R * R - off * off)), m = arena.centre.clone().addScaledVector(s, off);
            this.hazard(this.hang(m.clone().addScaledVector(d, -half), m.clone().addScaledVector(d, half), 1.3, 0.8, { width: gap * 0.24, high: 0.8 + Math.random() * 0.7 }));
          }
        }
        yield* this.hold(1.3 + (w === waves - 1 ? 0.7 : 0.28));
      }
      // The thousandth.
      ctx.post.domain(0xffffff, 0.2); this.say('The thousandth.', 2);
      this.warp(this.around(Math.PI, 11));
      this.track = 9; this.parried = false;
      this.rig.pose(SWORD.draw, 0.3);
      yield* this.hold(0.9);
      const d = this.facing(this.target.pos), len = this.distTo(this.target) + 4;
      this.track = 0; this.yaw = Math.atan2(-d.x, -d.z);
      this.warnLine(this.feet(), d, len, 1, 0.62, 0xffffff);
      yield* this.hold(0.4); this.glint(); yield* this.hold(0.22);
      this.rig.pose(SWORD.backCut, 0.07, outCubic); this.smear(this.look.grip, this.look.tip, 0.4, 0xffffff);
      ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.8 }); ctx.audio.sfx('cleave', { at: this.pos });
      let struck = false;
      yield* this.rush(d, len, 0.16, () => { if (!struck && this.distTo(this.target) < 2) { struck = true; ctx.actors.damageArea(this.team, this.centre(), 2, this.blow(2.4, { push: 10, lift: 4 }, d)); } });
      ctx.post.flash(0xffffff, 0.7, 0.3); ctx.post.domain(null);
      this.steady = false;
      if (this.parried) { this.poiseLeft = 1; this.takeDamage({ amount: this.maxHp * 0.05, element: 'steel', source: this.target, poise: 99, kind: 'melee' }); }
      yield* this.hold(2);
    } finally { ctx.post.domain(null); this.aura.strength = 1; this.formation = 'fan'; }
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const f = this.forward(_f), t = this.ctx.time, back = this.rig.bone.chest.getWorldPosition(_c).addScaledVector(f, -0.42);
    _s.crossVectors(f, _up);
    this.spin += dt * (this.formation === 'wheel' ? 7 : 0.6);
    this.swords.forEach((s, i) => {
      if (!s.busy) {
        if (this.formation === 'wheel') {
          const a = this.spin + (i / 6) * TAU; s.dir.set(Math.sin(a + 0.5), 0, Math.cos(a + 0.5));
          s.goal.set(this.pos.x + Math.sin(a) * this.wheelR, this.pos.y + 0.9, this.pos.z + Math.cos(a) * this.wheelR);
        } else {
          const open = this.formation === 'spread' ? 1 : 0, a = (-1.35 + (i / 5) * 2.7) * (1 + open * 0.12), r = 0.52 + open * 0.75 + Math.sin(t * 1.3 + i * 1.1) * 0.05;
          s.dir.copy(_up).multiplyScalar(Math.cos(a)).addScaledVector(_s, Math.sin(a)).addScaledVector(f, -0.16).normalize();
          s.goal.copy(back).addScaledVector(s.dir, r).setY(back.y + 0.12 + s.dir.y * r);
        }
      }
      s.update(dt, this.formation === 'wheel' ? 16 : 8);
      s.obj.visible = this.root.visible || s.busy;
    });
    if (this.fighting && this.phase > 1 && Math.random() < dt * 9 * this.phase) this.ctx.fx.burst(_c.addScaledVector(_s, (Math.random() - 0.5) * 0.9).setY(this.pos.y + Math.random() * 2), { color: RED, count: 1, speed: 0.8, size: 0.07, seconds: 1.1, gravity: -1.5 });
  }
}
const _f = v3(), _c = v3(), _s = v3(), _up = v3(0, 1, 0);

/** An afterimage: a red outline of him that draws once and is gone. One hit scatters it. */
export class Echo extends Minion {
  private life = 6; private cutIn = -1; private dir = v3(); private from = v3();
  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'kagerou-echo', at, { hp: 1, radius: 0.45, height: 2.1, speed: 0, damage: 1, poise: 999, weight: 1, xp: 0, ash: 0 });
    this.corpseTime = 0.05; this.flying = true;
  }
  /** Borrows the owner's shape, so it always matches his current phase. */
  wake(towards: THREE.Vector3) {
    this.yaw = Math.atan2(-(towards.x - this.pos.x), -(towards.z - this.pos.z));
    const own = this.owner as Kagerou, copy = own.rig.root.clone(true);
    copy.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = echoMaterial; o.castShadow = false; } });
    this.root.add(copy);
  }
  draw(towards: THREE.Vector3) {
    if (!this.alive) return;
    this.dir.set(towards.x - this.pos.x, 0, towards.z - this.pos.z).normalize(); this.from.copy(this.pos);
    this.yaw = Math.atan2(-this.dir.x, -this.dir.z); this.cutIn = 0.55;
    (this.owner as Kagerou).echoWarn(this.from, this.dir, 0.55);
    this.ctx.audio.sfx('telegraph', { at: this.pos, pitch: 1.5 });
  }
  protected animate(dt: number) {
    this.vel.set(0, 0, 0);
    if ((this.life -= dt) <= 0) { this.ctx.actors.remove(this); return; }
    if (this.cutIn > 0 && this.alive) {
      this.cutIn -= dt;
      if (this.cutIn <= 0) {
        (this.owner as Kagerou).echoCut(this.from, this.dir);
        const to = this.from.clone().addScaledVector(this.dir, 13), h = v3(0, 1.1, 0);
        this.ctx.fx.beam(this.from.clone().add(h), to.clone().add(h), { color: RED, width: 0.22, seconds: 0.25 });
        this.ctx.fx.slash(this.from.clone().addScaledVector(this.dir, 6).add(h), this.dir, { color: 0xffffff, size: 4, roll: 1.4, seconds: 0.2 });
        this.ctx.audio.sfx('cleave', { at: this.pos, pitch: 1.3 });
        this.pos.copy(to); this.life = 0.25;
      }
    }
  }
  protected onDeath() { this.ctx.fx.burst(this.centre(), { color: RED, count: 30, speed: 6, seconds: 0.5 }); this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 1.5 }); }
}
const echoMaterial = new THREE.ShaderMaterial({
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  uniforms: { uColor: { value: new THREE.Color(RED) } },
  vertexShader: 'varying vec3 vN, vV; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'uniform vec3 uColor; varying vec3 vN, vV; void main() { float e = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uColor * (0.08 + e * 1.3), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
});
