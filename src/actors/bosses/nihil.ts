import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { ANSWER_WARN, Boss, TAU, dirOf, v3, type Lines, type Move } from './boss';
import { arc, flare } from './kit/cloth';
import type { Pose } from './kit/rig';
import { outCubic, over, smooth, type Script } from './kit/script';
import { NIHIL_BUILD, sculptHand, sculptNihil, type Grip, type NihilLook } from './looks/nihil';

const VIOLET = 0x9a4dff, PALE = 0xe0ccff;
/** Perfectly still, sleeves together, like something left on a chair. */
const EMPTY: Pose = { armL: [36, 0, 14], foreL: [62, 0, 30], armR: [36, 0, -14], foreR: [62, 0, -30], chest: [-4, 0, 0] };
const SPREAD: Pose = { armL: [24, 0, -72], foreL: [30, 0, 0], armR: [24, 0, 72], foreR: [30, 0, 0], chest: [10, 0, 0], neck: [-8, 0, 0] };
const LOFT: Pose = { armL: [150, 0, -34], foreL: [20, 0, 0], armR: [150, 0, 34], foreR: [20, 0, 0], chest: [14, 0, 0], neck: [10, 0, 0] };
const PRESS: Pose = { armL: [58, 0, -24], foreL: [6, 0, 0], armR: [58, 0, 24], foreR: [6, 0, 0], chest: [-18, 0, 0], spine: [-14, 0, 0] };

const _x = v3(), _y2 = v3(), _z = v3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
/** One of the great hands. It is told where to be, where its fingers point and where its palm faces. */
class Hand {
  readonly root = new THREE.Group();
  readonly goal = v3(); readonly fingers = v3(0, 0, -1); readonly palm = v3(0, -1, 0);
  busy = false; stiff = 6;
  private shapes: Record<Grip, THREE.Mesh>;
  constructor(readonly side: 1 | -1, make: (g: THREE.BufferGeometry) => THREE.Mesh, readonly size: number) {
    this.shapes = { open: make(sculptHand(side, 'open')), fist: make(sculptHand(side, 'fist')), point: make(sculptHand(side, 'point')) };
    this.root.add(...Object.values(this.shapes)); this.root.scale.setScalar(0.01); this.grip = 'open';
  }
  set grip(g: Grip) { for (const k of ['open', 'fist', 'point'] as const) this.shapes[k].visible = k === g; }
  aim(fingers: THREE.Vector3, palm: THREE.Vector3) { this.fingers.copy(fingers).normalize(); this.palm.copy(palm).normalize(); }
  update(dt: number, shown: boolean) {
    const k = 1 - Math.exp(-this.stiff * dt), s = this.root.scale.x + ((shown ? this.size : 0.001) - this.root.scale.x) * (1 - Math.exp(-7 * dt));
    this.root.scale.setScalar(s); this.root.visible = s > 0.03;
    this.root.position.lerp(this.goal, k);
    _z.copy(this.fingers).negate(); _x.crossVectors(_y2.copy(this.palm).negate(), _z).normalize(); _y2.crossVectors(_z, _x);
    this.root.quaternion.slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, _y2, _z)), 1 - Math.exp(-this.stiff * 1.5 * dt));
  }
}

/**
 * Empty robes, a crown of hands, and eyes that open in things that should not have them. He does not hit so
 * much as rearrange: the floor, the direction of down, and finally your name.
 */
export class Nihil extends Boss {
  readonly lines: Lines = {
    intro: ['There is no one here.', 'I gave my name away, and it was peaceful. Give me yours.'],
    phases: ['Down is a habit. Let me take it from you.', 'WHO IS SPEAKING. WHO IS SPEAKING WITH MY MOUTH.'],
    ultimate: 'Look at me. Tell me who I am.',
    taunt: 'There. Now there are two of us who are no one.',
    farewell: ['...Someone is here.', 'They promised the war would end if there was no king. So I made sure there had never been one.', 'You remember it. My name. Say it once... Ah. Yes. That was me.'],
  };
  readonly moves: Move[] = [
    { id: 'slap', run: () => this.slap(), weight: 3 },
    { id: 'clap', run: () => this.clap(), weight: 2.4, rest: 6 },
    { id: 'flick', run: () => this.flick(), near: 4, weight: 2.2, rest: 6 },
    { id: 'gaze', run: () => this.gaze(), near: 3, weight: 2, rest: 11 },
    { id: 'vanish', run: () => this.vanish(), weight: 2.4, rest: 8 },
    { id: 'well', run: () => this.well(), weight: 1.8, rest: 14 },
    { id: 'rubble', run: () => this.rubble(), near: 4, weight: 2, rest: 11 },
    { id: 'fists', run: () => this.fists(), far: 9, weight: 3, rest: 5 },
    { id: 'flip', run: () => this.flip(), weight: 2.4, rest: 17, phases: [2, 3] },
  ];
  private look: NihilLook;
  private hands: Hand[];
  private wide = 1; private crownLift = 0; private blink = 0; private lids: number[];

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'nihil', at, { hp: 8800, radius: 0.55, height: 3.3, speed: 3.2, damage: 26, poise: 290 }, { width: 5, height: 6 });
    this.flying = true; this.hover = 0.35; this.range = 8;
    this.makeRig(NIHIL_BUILD); this.rig.breath = 0.35;
    const { rig } = this;
    this.look = sculptNihil(rig, (p, g) => this.wear(p, g));
    this.stage.add(this.look.crown);
    this.lids = this.look.eyes.map(() => 1);
    const bodies = [{ at: rig.bone.hips, r: 0.38, y: 0.1 }, { at: rig.bone.hips, r: 0.42, y: -0.45 }, { at: rig.bone.hips, r: 0.42, y: -0.95 }];
    const robe = this.skin.cloth({ top: 0x1c1230, hem: 0x06030c, trim: 0x6a24c8, trimGlow: 0.35, tatter: 0.2, pattern: 2 }), inner = this.skin.cloth({ top: 0x3a2166, hem: 0x0a0614, trim: 0xb8954a, tatter: 0.35 });
    const outer = arc(0.56, 0.3, -2.75, 2.75, 23, 0.74);
    this.drape({ anchor: rig.bone.chest, top: outer, hang: flare(outer, 0.5, 2.5), rows: 13, material: robe, bodies, gravity: 7, wind: 0.5 });
    const front = arc(0.42, 0.3, Math.PI - 0.62, Math.PI + 0.62, 7, 0.85);
    this.drape({ anchor: rig.bone.chest, top: front, hang: flare(front, 0.24, 2.2), rows: 11, material: inner, bodies, gravity: 9, wind: 0.4 });
    this.hands = [1, -1, 1, -1, 1, -1].map((s, i) => new Hand(s as 1 | -1, (g) => this.skin.mesh(g), i < 2 ? 1.5 : 1.25));
    for (const h of this.hands) this.stage.add(h.root);
    rig.rest(EMPTY, 0.01);
    this.aura.strength = 0.25;
  }
  dispose() { for (const h of this.hands) h.root.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); }); super.dispose(); }
  protected handAt() { return this.look.eyes[0].getWorldPosition(v3()); }
  private get active() { return this.fighting || !this.alive ? this.phase * 2 : 2; }

  /** Too near the throne: it presses the air flat around itself, as if closing a book. */
  protected *rebuke(reach: number, k: number): Script {
    const at = this.feet(), { ctx } = this;
    this.track = 0; this.rig.pose(SPREAD, 0.12);
    this.warnCircle(at, reach, ANSWER_WARN); this.glint(false, this.centre());
    ctx.audio.sfx('void', { at: this.pos, pitch: 0.7, volume: 0.7 });
    yield ANSWER_WARN;
    this.rig.pose(PRESS, 0.08);
    this.thud(at, reach); ctx.post.impact(0.4);
    this.blast(this.centre(), reach, k, { push: 11, lift: 6, poise: 60 });
  }

  transform(phase: number) {
    this.ctx.audio.sfx('void', { at: this.pos }); this.rig.rest(SPREAD, 0.7);
    this.ctx.fx.explosion(this.centre(), { color: VIOLET, radius: 4.5, seconds: 0.7 });
    if (phase === 2) { this.aura.strength = 0.55; this.skin.u.uGlow.value = 2.3; this.crownLift = 0.25; } else { this.aura.strength = 1; this.skin.u.uGlow.value = 3.2; this.crownLift = 0.7; this.skin.u.uRimPower.value = 1.4; this.title = { name: 'N', title: 'The King Who Is Not There' }; }
  }

  *entrance(): Script {
    this.wide = 0; this.rig.pose({ ...EMPTY, spine: [-60, 0, 0], drop: 0.7 }, 0.01);
    yield 1;
    this.rig.pose({}, 1.3); this.ctx.audio.sfx('whisper', { at: this.pos });
    yield 0.9;
    this.wide = 1; this.ctx.audio.sfx('void', { at: this.pos, pitch: 0.7 });
    yield 0.6;
    this.rig.pose(SPREAD, 0.5); yield 1; this.rig.pose({}, 0.8);
  }
  *farewell(): Script {
    this.aura.strength = 0; this.flying = true; this.hover = 0.1;
    this.rig.pose(PRESS, 0.4);
    yield 1;
    // The hands let go of him, two by two, and the last one waves.
    for (let i = this.hands.length - 1; i > 0; i--) { this.hands[i].busy = true; this.gone.add(this.hands[i]); yield 0.22; }
    this.rig.pose({ ...EMPTY, neck: [-14, 0, 0] }, 1); this.title = { name: 'Nihil', title: 'The King' };
    const h = this.hands[0], f = this.forward(), s = this.side(f); h.busy = true; h.grip = 'open';
    for (let t = 0; t < 2.2;) { t += yield; h.goal.copy(this.pos).addScaledVector(s, 1.2).addScaledVector(f, 0.6).setY(this.pos.y + 2.3); h.aim(v3(0, 1, 0).addScaledVector(s, Math.sin(t * 5) * 0.3), f); }
    this.wide = 0.35;
    yield 0.8;
    this.wide = 0; this.gone.add(h);
    this.rig.pose({ ...EMPTY, spine: [-70, 0, 0], chest: [-30, 0, 0], drop: 0.9 }, 1.8);
    yield 0.9;
    yield* this.dissolve(1, 1.9);
    this.root.visible = false; this.look.crown.visible = false;
  }
  private gone = new Set<Hand>();

  protected onInterrupt() {
    for (const h of this.hands) { h.busy = false; h.stiff = 6; h.grip = 'open'; }
    this.wide = 1; this.hover = 0.35;
  }

  // --- Attacks ------------------------------------------------------------

  /** Hands rise over the player and fall, one, two, and a late third. */
  private *slap(): Script {
    const n = 2 + this.phase; this.rig.pose(LOFT, 0.4);
    for (let i = 0; i < n; i++) {
      const h = this.hands[i % this.active], last = i === n - 1;
      this.hazard(this.palmDown(h, last ? 1.05 : 0.8, last ? 3.2 : 2.4, last ? 1.35 : 1));
      yield* this.hold(last ? 1.05 : 0.55);
    }
    this.rig.pose(PRESS, 0.15, outCubic); yield* this.hold(1);
  }
  private *palmDown(h: Hand, delay: number, radius: number, k: number): Script {
    h.busy = true; h.grip = 'open'; h.stiff = 11;
    const t = this.target, at = v3(), follow = delay * 0.3;
    for (let c = 0; c < follow;) { c += yield; at.copy(t.pos).addScaledVector(t.vel, 0.12); this.arena.clamp(at, 1.5); h.goal.set(at.x, this.arena.centre.y + 5.5, at.z); h.aim(this.facing(at), _down); }
    this.arena.ground(at, at); this.warnCircle(at, radius, delay - follow); this.glint(false, h.root.position.clone());
    yield delay - follow - 0.1;
    h.stiff = 34; h.goal.set(at.x, at.y + 0.25, at.z); yield 0.1;
    this.thud(at, radius); this.blast(v3(at.x, at.y + 0.6, at.z), radius, k, { lift: 6 });
    yield 0.35; h.stiff = 6; h.busy = false;
  }
  private thud(at: THREE.Vector3, radius: number) {
    const { ctx } = this; ctx.audio.sfx('hitHeavy', { at, pitch: 0.6 }); ctx.audio.sfx('void', { at, volume: 0.5, pitch: 1.3 }); ctx.cam.shake(0.35);
    ctx.fx.ring(v3(at.x, at.y + 0.1, at.z), { color: VIOLET, radius: radius * 1.5, seconds: 0.35 }); ctx.fx.burst(at, { color: PALE, count: 20, speed: 8, size: 0.12, gravity: 12, seconds: 0.6 }); ctx.fx.smoke(at, { color: 0x140a24, count: 6, size: 1.2, seconds: 0.8 });
  }

  /** Both palms, from both sides. Step out of the line between them, or jump it. */
  private *clap(): Script {
    for (let i = 0; i < this.phase; i++) {
      const [a, b] = [this.hands[(i * 2) % this.active], this.hands[(i * 2 + 1) % this.active]], turn = Math.random() * TAU, c = v3();
      this.rig.pose(SPREAD, 0.3); a.busy = b.busy = true; a.grip = b.grip = 'open'; a.stiff = b.stiff = 10;
      const d = dirOf(turn);
      yield* over(0.5, () => { c.copy(this.target.pos); a.goal.copy(c).addScaledVector(d, 4.6).setY(c.y + 1.2); b.goal.copy(c).addScaledVector(d, -4.6).setY(c.y + 1.2); a.aim(_up, _t.copy(d).negate()); b.aim(_up, d); });
      this.arena.ground(c, c); this.warnLine(c.clone().addScaledVector(d, -4.6), d, 9.2, 1.1, 0.55); this.glint(false, a.root.position.clone());
      yield* this.hold(0.47);
      a.stiff = b.stiff = 30; a.goal.copy(c).addScaledVector(d, 0.35).setY(c.y + 1.2); b.goal.copy(c).addScaledVector(d, -0.35).setY(c.y + 1.2); this.rig.pose(EMPTY, 0.1, outCubic);
      yield 0.08;
      this.thud(v3(c.x, c.y + 1, c.z), 2.4); this.ctx.fx.ring(v3(c.x, c.y + 1.2, c.z), { color: PALE, radius: 5, seconds: 0.25 });
      this.lance(c.clone().addScaledVector(d, -4).setY(c.y + 0.9), c.clone().addScaledVector(d, 4).setY(c.y + 0.9), 0.7, 1.15, { push: 0, lift: 8 });
      yield* this.hold(0.42); a.busy = b.busy = false; a.stiff = b.stiff = 6;
    }
    yield* this.hold(0.95);
  }

  /** A pointing finger, and small holes in the air. */
  private *flick(): Script {
    this.rig.pose({ ...SPREAD, armR: [90, 0, 10] }, 0.3); this.track = 5;
    const beats = [0.42, 0.42, 0.24, 0.24, 0.7, 0.3, 0.3, 0.3, 0.6], n = 4 + this.phase * 2 - 1;
    const used = this.hands.slice(0, this.active); for (const h of used) { h.busy = true; h.grip = 'point'; h.stiff = 9; }
    const aim = () => used.forEach((h, i) => { const f = this.facing(this.target.pos), s = this.side(f), row = Math.floor(i / 2); h.goal.copy(this.pos).addScaledVector(s, h.side * (1.7 + row * 0.8)).addScaledVector(f, 0.9 - row * 0.4).setY(this.pos.y + 1.9 + row * 0.9); _t.copy(this.target.pos).setY(this.target.pos.y + 1).sub(h.root.position); h.aim(_t, _down); });
    yield* over(0.5, (_k, dt) => { this.halt(dt); aim(); });
    for (let i = 0; i < n; i++) {
      const h = used[i % used.length], tip = () => h.root.position.clone().addScaledVector(h.fingers, 1.2);
      this.glint(true, tip()); yield* over(beats[i % 9], (_k, dt) => { this.halt(dt); aim(); });
      const from = tip(); this.ctx.audio.sfx('void', { at: from, pitch: 1.7, volume: 0.6 }); h.root.position.addScaledVector(h.fingers, -0.6);
      this.ctx.fx.ring(from, { color: VIOLET, radius: 1, seconds: 0.2 });
      this.fire({ pos: from, vel: h.fingers.clone().multiplyScalar(23), radius: 0.32, life: 2, k: 0.75, mesh: new THREE.Mesh(orbGeometry, orbMaterial), hit: { push: 6 },
        onUpdate: (p) => { if (Math.random() < 0.5) this.ctx.fx.burst(p.pos, { color: VIOLET, count: 1, speed: 1, size: 0.12, seconds: 0.3 }); }, onHit: (p) => { this.ctx.fx.explosion(p.pos, { color: VIOLET, radius: 1, seconds: 0.25 }); } });
    }
    for (const h of used) { h.busy = false; h.grip = 'open'; h.stiff = 6; }
    yield* this.hold(0.9);
  }

  /** The largest eye opens all the way, and its look sweeps the room. Roll through it, or jump it twice as high. */
  private *gaze(): Script {
    const passes = this.phase === 1 ? 1 : 2; this.track = 0; this.steady = true;
    this.rig.pose(SPREAD, 0.4);
    let way = Math.random() < 0.5 ? 1 : -1; const id = this.threads.take();
    try {
      for (let p = 0; p < passes; p++, way = -way) {
        const start = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z) - way * 1.05; let hit = false;
        const from = v3(), to = v3(), len = this.arena.radius * 2;
        const place = (a: number) => { from.copy(this.look.eyes[0].getWorldPosition(_t)); const d = dirOf(a), f = this.feet(); to.set(f.x + d.x * len, f.y + 0.9, f.z + d.z * len); this.yaw = a + Math.PI; };
        this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.7 });
        yield* over(0.95, (k, dt) => { this.halt(dt); this.wide = 1 + k; place(start); this.threads.set(id, from, to, 0.02 + 0.03 * k, 0.8 + k * 2); });
        this.glint(false); this.ctx.audio.sfx('void', { at: this.pos, pitch: 0.6 });
        for (let t = 0; t < 1.5;) {
          const dt = yield; t += dt; this.halt(dt);
          const a = start + way * smooth(Math.min(1, t / 1.5)) * 2.3; place(a);
          this.threads.set(id, from, to, 0.32 + Math.sin(t * 50) * 0.05, 3.2); this.ctx.cam.shake(0.05);
          const d = dirOf(a), o = this.feet(), r = this.distTo(this.target), rel = _t.set(this.target.pos.x - o.x, 0, this.target.pos.z - o.z), along = rel.dot(d), off = Math.abs(rel.x * d.z - rel.z * d.x);
          if (Math.random() < dt * 50) { const g = Math.random() * 16 + 2; this.ctx.fx.burst(v3(o.x + d.x * g, o.y + 0.2, o.z + d.z * g), { color: VIOLET, count: 3, speed: 4, size: 0.1, gravity: 6, seconds: 0.4 }); }
          // The look passes once: a dodge at the right moment is a dodge.
          if (!hit && along > 0 && r > 0.9 && off < 0.55 && this.target.pos.y - o.y < 1.25) { hit = true; this.target.takeDamage({ ...this.blow(1.2, { parry: false, push: 6 }, d), kind: 'rite' }); }
        }
        this.threads.set(id, from, to, 0, 0); this.wide = 1;
        yield* this.hold(0.25);
      }
    } finally { this.threads.free(id); this.steady = false; }
    this.rig.pose(PRESS, 0.4); yield* this.hold(1.1);
  }

  /** The robes fall empty. Something round and dark follows the player across the floor. */
  private *vanish(): Script {
    for (let n = 0; n < (this.phase === 3 ? 2 : 1); n++) {
      this.rig.pose({ ...EMPTY, spine: [-60, 0, 0], drop: 0.8 }, 0.3); this.wide = 0; this.ctx.audio.sfx('whisper', { at: this.pos }); yield* this.hold(0.3);
      this.ctx.fx.smoke(this.centre(), { color: 0x140a24, count: 14, size: 1.4, seconds: 0.9 }); this.root.visible = false; this.immune = true;
      const at = this.feet(), hole = this.zone(at, 0.3, 'void'); hole.power = 1;
      for (let t = 0; t < 1.35;) {
        const dt = yield; t += dt; const d = _t.set(this.target.pos.x - hole.at.x, 0, this.target.pos.z - hole.at.z), l = d.length(), v = Math.min(l, (t < 1 ? 13 : 3) * dt);
        if (l > 0.01) hole.at.addScaledVector(d.normalize(), v); hole.at.y = this.arena.floor(hole.at.x, hole.at.z); hole.radius = Math.min(2.5, hole.radius + dt * 2.4);
      }
      this.warnCircle(hole.at, 2.6, 0.55); this.glint(false, v3(hole.at.x, hole.at.y + 0.5, hole.at.z)); yield 0.55;
      const c = hole.at.clone(); this.drop(hole);
      this.warp(c.clone()); this.root.visible = true; this.immune = false; this.wide = 1.6; this.rig.pose(LOFT, 0.1);
      this.thud(c, 3); this.ctx.audio.sfx('roar', { at: c, pitch: 0.6 }); this.ctx.fx.explosion(v3(c.x, c.y + 1.5, c.z), { color: VIOLET, radius: 3, seconds: 0.4 });
      this.blast(v3(c.x, c.y + 0.8, c.z), 2.6, 1.3, { lift: 9 });
      yield* this.hold(0.75); this.wide = 1;
    }
    yield* this.hold(0.9);
  }

  /** A hole in the room. Walk away from it while it breathes in, because it breathes out. */
  private *well(): Script {
    const p = this.target.pos.clone().lerp(this.pos, 0.35); this.arena.clamp(p, 6); this.arena.ground(p, p);
    this.rig.pose(SPREAD, 0.4); this.ctx.audio.sfx('void', { at: p, pitch: 0.5 }); this.warnCircle(p, 5.2, 3.2);
    const orb = new THREE.Mesh(orbGeometry, orbMaterial), core = v3(p.x, p.y + 1.6, p.z); orb.position.copy(core); this.stage.add(orb);
    try {
      let fling = 0;
      for (let t = 0; t < 3.1;) {
        const dt = yield; t += dt; this.halt(dt); orb.scale.setScalar(0.5 + t * 1.1 + Math.sin(t * 20) * 0.1); orb.rotation.y += dt * 3;
        const d = _t.set(core.x - this.target.pos.x, 0, core.z - this.target.pos.z), l = d.length();
        // Weaker than a walk, so moving away always works, only slowly.
        if (l > 0.6 && l < 12) { d.normalize().multiplyScalar(26 * dt * Math.min(1, t)); this.target.vel.x += d.x; this.target.vel.z += d.z; }
        if (Math.random() < dt * 40) { const a = Math.random() * TAU, r = 5 + Math.random() * 2, q = v3(core.x + Math.sin(a) * r, p.y + Math.random() * 3, core.z + Math.cos(a) * r); this.ctx.fx.burst(q, { color: VIOLET, count: 1, speed: 9, size: 0.12, seconds: 0.55, dir: core.clone().sub(q).normalize(), spread: 0.05 }); }
        if (this.phase > 1 && (fling -= dt) <= 0 && t < 2.4) { fling = 0.95; this.hazard(this.palmDown(this.hands[Math.floor(t) % this.active], 0.8, 2, 0.8)); }
      }
      this.ctx.audio.sfx('explosion', { at: core }); this.ctx.audio.sfx('void', { at: core }); this.ctx.cam.shake(0.7); this.ctx.post.impact(0.5);
      this.ctx.fx.explosion(core, { color: VIOLET, radius: 5.2, seconds: 0.6 }); this.blast(v3(p.x, p.y + 0.8, p.z), 5.2, 1.4, { push: 14, lift: 7 });
    } finally { orb.removeFromParent(); }
    this.rig.pose(PRESS, 0.3); yield* this.hold(1.1);
  }

  /** Pieces of the room leave the floor and are thrown, in no hurry. */
  private *rubble(): Script {
    const n = 4 + this.phase * 2, stones: { m: THREE.Mesh; a: number; r: number; h: number }[] = [];
    this.rig.pose(LOFT, 0.6); this.ctx.audio.sfx('void', { at: this.pos, pitch: 0.8 }); this.ctx.cam.shake(0.3, 0.8);
    try {
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(stoneGeometry, stoneMaterial); m.castShadow = true; m.scale.setScalar(0.7 + Math.random() * 0.6); this.stage.add(m); stones.push({ m, a: (i / n) * TAU, r: 2.6 + (i % 2) * 0.9, h: 2 + (i % 3) * 0.9 }); }
      let k = 0;
      const orbit = (dt: number) => { k = Math.min(1, k + dt * 1.3); this.halt(dt); for (const s of stones) { s.a += dt * 1.6; s.m.position.set(this.pos.x + Math.sin(s.a) * s.r, this.pos.y - 0.6 + smooth(k) * s.h, this.pos.z + Math.cos(s.a) * s.r); s.m.rotation.x += dt; s.m.rotation.y += dt * 0.7; } };
      yield* over(0.9, (_k, dt) => orbit(dt));
      for (let i = 0; i < n; i++) {
        const { m } = stones[0]; this.glint(false, m.position.clone()); yield* over(i % 3 === 2 ? 0.62 : 0.36, (_k, dt) => orbit(dt));
        stones.shift(); m.removeFromParent();
        const lead = this.target.pos.clone().addScaledVector(this.target.vel, 0.28); lead.y = this.target.pos.y + 0.8;
        const dir = lead.clone().sub(m.position), time = dir.length() / 20; this.warnCircle(this.arena.ground(lead), 1.6, time + 0.1); this.ctx.audio.sfx('swingHeavy', { at: m.position, pitch: 0.8 });
        this.fire({ pos: m.position.clone(), vel: dir.normalize().multiplyScalar(20), radius: 0.55, life: 2.5, k: 0.95, mesh: m, hit: { parry: false, push: 9 }, onUpdate: (p) => { m.rotation.z += 0.2; if (Math.random() < 0.3) this.ctx.fx.burst(p.pos, { color: VIOLET, count: 1, speed: 1, size: 0.1, seconds: 0.3 }); }, onHit: (p) => { this.thud(p.pos.clone(), 1.6); this.blast(p.pos, 1.5, 0.6); } });
      }
    } finally { for (const s of stones) s.m.removeFromParent(); }
    yield* this.hold(1);
  }

  /** The honest attack: knuckles, left and right, with a rhythm to parry. */
  private *fists(): Script {
    this.parried = false; const waits = this.phase === 1 ? [0.7, 0.5, 0.85] : [0.65, 0.42, 0.42, 0.9]; this.track = 5;
    for (const [i, wait] of waits.entries()) {
      const h = this.hands[i % 2], last = i === waits.length - 1; h.busy = true; h.grip = 'fist'; h.stiff = 12; this.rig.pose(i % 2 ? { ...SPREAD, chest: [0, -26, 0] } : { ...SPREAD, chest: [0, 26, 0] }, 0.25);
      const back = () => { const f = this.facing(this.target.pos), s = this.side(f); h.goal.copy(this.pos).addScaledVector(s, h.side * 1.6).addScaledVector(f, -0.6).setY(this.pos.y + 1.7); h.aim(f, _down); };
      yield* over(wait - 0.24, (_k, dt) => { const d = this.dirTo(this.target); this.walk(d.x, d.z, this.distTo(this.target) > 4 ? 5 : 0, dt); back(); });
      this.glint(true, h.root.position.clone().addScaledVector(h.fingers, 0.6)); yield* this.hold(0.24);
      const f = this.facing(this.target.pos), reach = Math.min(8, this.distTo(this.target) + 1); h.stiff = 40; h.goal.copy(this.feet()).addScaledVector(f, reach).setY(this.feet().y + 1.1); h.aim(f, _down);
      this.ctx.audio.sfx(last ? 'swingHeavy' : 'swing', { at: this.pos, pitch: 0.7 }); yield 0.07;
      const a = this.feet(); a.y += 1.1; const b = a.clone().addScaledVector(f, reach);
      this.ctx.actors.damageLine(this.team, a, b, 0.75, this.blow(last ? 1.3 : 0.75, { push: last ? 12 : 5 }, f)); this.ctx.fx.ring(b, { color: PALE, radius: last ? 2.4 : 1.4, seconds: 0.22 }); this.ctx.cam.shake(0.15);
      yield* this.hold(0.2); h.stiff = 7;
    }
    for (const h of this.hands) { h.busy = false; h.grip = 'open'; h.stiff = 6; }
    yield* this.hold(this.parried ? 1.4 : 0.9);
  }

  /** Down is taken away. Everyone rises; the floor goes dark except for a few islands; then down comes back. */
  private *flip(): Script {
    const p = this.ctx.player, c = this.target.pos.clone(), turn = Math.random() * TAU; this.steady = true;
    this.rig.pose(LOFT, 0.5); this.glint(false); this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.6 }); this.ctx.post.domain(0x5a20c0, 0.5);
    const isles = [0, 1, 2].map((i) => { const at = v3(c.x + Math.sin(turn + i * 2.1) * (4 + i), 0, c.z + Math.cos(turn + i * 2.1) * (4 + i)); this.arena.clamp(at, 3.5); return this.zone(this.arena.ground(at), 2.8, 'safe', 0xe9dcff); });
    const dark = this.zone(this.arena.centre, this.arena.radius, 'void');
    try {
      yield* over(0.95, (k, dt) => { this.halt(dt); dark.power = 0.45 * k; for (const z of isles) z.power = k; if (Math.random() < dt * 60) { const a = this.arena.random(); this.ctx.fx.burst(v3(a.x, a.y + 0.2, a.z), { color: VIOLET, count: 1, speed: 5, size: 0.1, seconds: 1, dir: _up, spread: 0.05, gravity: -4 }); } });
      this.hover = 5; this.ctx.audio.sfx('void', { at: this.pos }); this.ctx.cam.shake(0.4);
      // Gravity belongs to the player's own body, so the lift is a speed held against it frame by frame.
      const lift = (v: number, dt: number) => { p.vel.y = v + 29 * dt; p.onGround = false; };
      yield* over(0.7, (k, dt) => { this.halt(dt); lift(9 * (1 - k * 0.92), dt); });
      yield* over(1.75, (k, dt) => { this.halt(dt); dark.power = 0.45 + 0.75 * k; lift(0.35 - 0.7 * k, dt); });
      this.rig.pose(PRESS, 0.15, outCubic); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.5 });
      for (let t = 0; t < 1.2;) { const dt = yield; t += dt; if (p.vel.y < -16) p.vel.y = -16; if (p.pos.y - this.arena.floor(p.pos.x, p.pos.z) < 0.15) break; }
      this.ctx.cam.shake(0.8); this.ctx.audio.sfx('explosion', { at: this.pos }); this.ctx.post.flash(VIOLET, 0.5, 0.3); dark.power = 1.6;
      if (!isles.some((z) => Math.hypot(p.pos.x - z.at.x, p.pos.z - z.at.z) < z.radius)) this.target.takeDamage({ ...this.blow(1.5, { parry: false, lift: 7 }, v3()), kind: 'rite' });
      yield* over(0.4, (k) => { dark.power = 1.6 * (1 - k); for (const z of isles) z.power = 1 - k; });
    } finally { this.ctx.post.domain(null); this.hover = 0.35; this.steady = false; this.drop(dark); for (const z of isles) this.drop(z); }
    yield* this.hold(1.1);
  }

  protected *surge(phase: number): Script {
    if (phase === 2) { yield* this.flip(); return; }
    // Six hands come down in a closing ring, then on the player.
    this.rig.pose(LOFT, 0.4);
    for (let round = 0; round < 2; round++) {
      const turn = Math.random() * TAU;
      this.hands.forEach((h, i) => { const at = this.arena.at(turn + (i / 6) * TAU, 7 + round * 5); this.hazard(this.palmAt(h, at, 1, 3, 1.1)); });
      yield* this.hold(1.5);
    }
    yield* this.slap();
  }
  private *palmAt(h: Hand, at: THREE.Vector3, delay: number, radius: number, k: number): Script {
    h.busy = true; h.grip = 'open'; h.stiff = 9; h.goal.set(at.x, at.y + 5.5, at.z); h.aim(dirOf(0), _down); this.warnCircle(at, radius, delay);
    yield delay - 0.1; h.stiff = 34; h.goal.y = at.y + 0.25; yield 0.1;
    this.thud(at, radius); this.blast(v3(at.x, at.y + 0.6, at.z), radius, k, { lift: 6 }); yield 0.35; h.busy = false; h.stiff = 6;
  }

  /**
   * Who Am I. The lights go out and great eyes open around the room, each watching its own slice of floor.
   * Every round one of them is shut: stand in front of it. In the end every hand closes on you at once, and
   * that can be parried.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, c = arena.centre, n = 6, name = this.title; this.warp(c.clone()); this.hover = 6;
    this.rig.pose(LOFT, 0.6); ctx.post.domain(0x3a0a90, 0.8); ctx.audio.sfx('domain', { at: this.pos }); this.title = { name: '???', title: 'Who Am I' };
    const eyes = Array.from({ length: n }, (_, i) => { const g = new THREE.Group(), white = new THREE.Mesh(eyeGeometry, eyeWhite), iris = new THREE.Mesh(eyeGeometry, eyeIris), pupil = new THREE.Mesh(eyeGeometry, eyePupil); iris.scale.setScalar(0.46); iris.position.z = 0.6; pupil.scale.set(0.14, 0.32, 0.2); pupil.position.z = 0.93; g.add(white, iris, pupil); const a = (i / n) * TAU; g.position.set(c.x + Math.sin(a) * (arena.radius + 0.5), c.y + 4.4, c.z + Math.cos(a) * (arena.radius + 0.5)); g.lookAt(c.x, c.y + 1.2, c.z); this.stage.add(g); return { g, open: 0, want: 1, a }; });
    const wedge = new THREE.Mesh(new THREE.CircleGeometry(arena.radius, 72).rotateX(-Math.PI / 2), wedgeMaterial); wedge.position.set(c.x, c.y + 0.09, c.z); wedge.renderOrder = 1; this.stage.add(wedge);
    const lit = wedgeMaterial.uniforms, tick = (dt: number) => { this.halt(dt); lit.uTime.value = ctx.time; eyes.forEach((e, i) => { e.open += (e.want - e.open) * (1 - Math.exp(-9 * dt)); e.g.scale.set(3.4, Math.max(0.04, 2 * e.open), 1.6); lit.uOpen.value[i] = e.open; }); };
    try {
      lit.uPower.value = 0; yield* over(1.2, (k, dt) => { lit.uPower.value = 0.5 * k; tick(dt); });
      let safe = Math.floor(Math.random() * n);
      const rounds = 5;
      for (let r = 0; r < rounds; r++) {
        // The next shut eye is never more than two slices away.
        safe = (safe + [1, n - 1, 2, n - 2][Math.floor(Math.random() * 4)]) % n;
        const time = 2.1 - r * 0.16; eyes.forEach((e, i) => { e.want = i === safe ? 0 : 1; }); ctx.audio.sfx('telegraph', { at: eyes[safe].g.position, pitch: 0.6 }); ctx.audio.sfx('whisper', { at: eyes[safe].g.position });
        yield* over(time, (k, dt) => { lit.uPower.value = 0.5 + 0.6 * k * k; tick(dt); });
        const a = Math.atan2(this.target.pos.x - c.x, this.target.pos.z - c.z), slice = ((Math.round((a / TAU) * n) % n) + n) % n;
        lit.uPower.value = 2.4; ctx.audio.sfx('void', { at: c }); ctx.post.flash(VIOLET, 0.6, 0.25); ctx.cam.shake(0.6);
        if (slice !== safe) { this.target.takeDamage({ ...this.blow(1.35, { parry: false, push: 0, lift: 4 }, v3()), kind: 'rite' }); ctx.fx.explosion(v3(this.target.pos.x, this.target.pos.y + 1, this.target.pos.z), { color: VIOLET, radius: 2, seconds: 0.35 }); }
        yield* over(0.4, (k, dt) => { lit.uPower.value = 2.4 - 1.9 * k; tick(dt); });
      }
      for (const e of eyes) e.want = 0;
      // Every hand he has.
      this.say('GIVE IT BACK.', 2); this.parried = false; this.hover = 0.35; this.steady = true;
      this.hands.forEach((h) => { h.busy = true; h.grip = 'open'; h.stiff = 8; });
      const ring = (r: number) => this.hands.forEach((h, i) => { const d = dirOf((i / 6) * TAU + 0.3); h.goal.copy(this.target.pos).addScaledVector(d, r).setY(this.target.pos.y + 1.5); h.aim(_up, _t.copy(d).negate()); });
      yield* over(1.3, (_k, dt) => { ring(6); lit.uPower.value *= Math.exp(-4 * dt); tick(dt); });
      this.warnCircle(arena.ground(this.target.pos), 3, 0.6, 0xffffff); this.glint(true, v3(this.target.pos.x, this.target.pos.y + 2.4, this.target.pos.z));
      const at = this.target.pos.clone(); yield* over(0.52, (_k, dt) => tick(dt));
      for (const h of this.hands) h.stiff = 36;
      this.hands.forEach((h, i) => { const d = dirOf((i / 6) * TAU + 0.3); h.goal.copy(at).addScaledVector(d, 0.6).setY(at.y + 1.3); }); yield 0.08;
      ctx.actors.damageArea(this.team, v3(at.x, at.y + 1, at.z), 2.6, this.blow(2, { push: 0, lift: 8 })); this.thud(at, 4); ctx.post.impact(0.8);
      this.steady = false;
      if (this.parried) { this.poiseLeft = 1; this.takeDamage({ amount: this.maxHp * 0.05, element: 'steel', source: this.target, poise: 99, kind: 'melee' }); }
      this.rig.pose(PRESS, 0.4); ctx.post.domain(null); yield* this.hold(2.4);
    } finally { ctx.post.domain(null); this.title = name; for (const e of eyes) e.g.removeFromParent(); wedge.removeFromParent(); wedge.geometry.dispose(); this.onInterrupt(); }
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const t = this.ctx.time, f = this.forward(_f), { crown, crownHands, eyes } = this.look, neck = this.rig.bone.neck.getWorldPosition(_c);
    _s.crossVectors(f, _up);
    if (this.alive) crown.visible = this.root.visible;
    crown.position.lerp(_t.set(neck.x, neck.y + 0.78 + this.crownLift + Math.sin(t * 0.8) * 0.05, neck.z), 1 - Math.exp(-(this.alive ? 12 : 3) * dt)); if (crown.position.distanceTo(_t) > 3) crown.position.copy(_t);
    crown.rotation.set(0.12, this.yaw + Math.sin(t * 0.3) * 0.2, 0, 'YXZ');
    // Bored fingers, drumming one after another.
    crownHands.forEach((h, i) => { h.rotation.x = -0.16 - Math.max(0, Math.sin(t * 2.2 - i * 0.7)) * 0.3 * (1 + this.crownLift); });
    if ((this.blink -= dt) <= 0) { this.blink = 0.25 + Math.random() * 1.1; this.lids[Math.floor(Math.random() * eyes.length)] = 0; }
    eyes.forEach((e, i) => { this.lids[i] = Math.min(1, this.lids[i] + dt * 3.5); const open = this.wide * (this.lids[i] < 0.5 ? 0.08 : 1) * (i === 0 ? 1 : Math.min(1.3, this.wide)); e.scale.y += (Math.max(0.03, open) - e.scale.y) * (1 - Math.exp(-20 * dt)); e.scale.x = 1 + Math.max(0, this.wide - 1) * (i === 0 ? 0.6 : 0.1); });
    this.hands.forEach((h, i) => {
      if (!h.busy) {
        const row = Math.floor(i / 2), sway = Math.sin(t * 0.9 + i * 1.7) * 0.14; h.stiff = 5;
        h.goal.copy(this.pos).addScaledVector(_s, h.side * (1.35 + row * 0.55)).addScaledVector(f, 0.35 - row * 0.5); h.goal.y = this.pos.y + 1.35 + row * 0.95 + sway;
        // One beckons, one waits.
        const curl = i % 2 ? 0 : Math.max(0, Math.sin(t * 1.6)) * 0.5;
        h.aim(_t.copy(f).multiplyScalar(0.75).addScaledVector(_s, h.side * 0.35).setY(0.35 + row * 0.4 + curl), _t2.copy(_s).multiplyScalar(-h.side * 0.8).addScaledVector(f, i % 2 ? -0.1 : 0.2).setY(i % 2 ? -0.5 : 0.6));
      }
      h.update(dt, i < this.active && !this.gone.has(h) && (this.root.visible || h.busy) && this.skin.u.uDissolve.value < 0.5);
    });
    if (this.alive && dt && Math.random() < dt * 12) this.ctx.fx.smoke(v3(this.pos.x + (Math.random() - 0.5), this.pos.y + 0.2, this.pos.z + (Math.random() - 0.5)), { color: 0x120822, count: 1, size: 0.9, seconds: 1.3, rise: 0.4 });
  }
}
const _f = v3(), _c = v3(), _s = v3(), _t = v3(), _t2 = v3(), _up = v3(0, 1, 0), _down = v3(0, -1, 0);
const stoneGeometry = new THREE.BoxGeometry(1, 1, 1), stoneMaterial = new THREE.MeshLambertMaterial({ color: 0x3a2c52, emissive: 0x1a0a38 });
const orbGeometry = new THREE.IcosahedronGeometry(0.4, 3);
/** A small hole: black in the middle, bright where it eats the light. */
const orbMaterial = new THREE.ShaderMaterial({
  vertexShader: 'varying vec3 vN, vV; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: 'varying vec3 vN, vV; void main() { float e = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(vec3(0.5, 0.12, 1.6) * smoothstep(0.35, 0.95, e) * 1.6, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
});
const eyeGeometry = new THREE.SphereGeometry(1, 24, 14), eyeWhite = new THREE.MeshBasicMaterial({ color: 0xd8ccee }), eyeIris = new THREE.MeshBasicMaterial({ color: new THREE.Color(VIOLET).multiplyScalar(1.5) }), eyePupil = new THREE.MeshBasicMaterial({ color: 0x020004 });
/** Floor lit by the great eyes: one slice per eye, dark where the eye is shut. */
const wedgeMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  uniforms: { uOpen: { value: [0, 0, 0, 0, 0, 0] }, uPower: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec2 vP; uniform float uOpen[6]; uniform float uPower, uTime;
    void main() {
      float s = atan(vP.x, vP.y) / 6.2831853 * 6.0, i = floor(s + 0.5), f = abs(s - i); int k = int(mod(i + 6.0, 6.0));
      float open = 0.0; for (int j = 0; j < 6; j++) if (j == k) open = uOpen[j];
      float r = length(vP), edge = smoothstep(0.5, 0.47, f), ring = step(0.5, fract(r * 0.35 - uTime * 0.8));
      vec3 c = vec3(0.42, 0.1, 1.1) * open * edge * (0.45 + 0.3 * ring) + vec3(0.8, 0.75, 1.0) * (1.0 - open) * smoothstep(0.42, 0.47, f) * edge * 0.8;
      gl_FragColor = vec4(c * uPower, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
