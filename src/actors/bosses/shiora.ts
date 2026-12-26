import * as THREE from 'three';
import type { Ctx, Damage } from '../../core/contract';
import { ANSWER_WARN, Boss, Minion, TAU, dirOf, v3, type Lines, type Move } from './boss';
import { arc, flare, type Cloth } from './kit/cloth';
import { Floater, SWORD, slender } from './kit/figure';
import { Crystals } from './kit/props';
import type { Pose } from './kit/rig';
import { outBack, outCubic, over, type Script } from './kit/script';
import { sculptShiora, type ShioraLook } from './looks/shiora';

const ICE = 0xa8f0ff, DEEP = 0x3f9fe0;
/** Turned away, one hand behind her back, the baton barely moving. She has not looked at you yet. */
const PODIUM: Pose = { hips: [0, 34, 0], chest: [6, 8, 0], head: [6, 0, -8], armR: [52, 0, 18], foreR: [74, 0, -10], handR: [-50, 0, 0], armL: [-26, 0, 4], foreL: [70, 0, 62], legL: [4, 0, -2], legR: [-8, 0, 3], shinR: [-14, 0, 0] };
const FACING: Pose = { hips: [0, 14, 0], spine: [-6, 0, 0], chest: [4, 10, 0], head: [2, -10, -10], armR: [66, 0, 26], foreR: [30, 0, 0], handR: [-60, 0, 0], armL: [20, 0, -46], foreL: [60, 0, 20], legL: [16, 0, -4], shinL: [-18, 0, 0], legR: [-12, 0, 5], shinR: [-14, 0, 0], drop: 0.03 };
const UPBEAT: Pose = { chest: [16, 0, 0], spine: [8, 0, 0], head: [-10, 0, 0], armR: [158, 0, 22], foreR: [26, 0, 0], handR: [-30, 0, 0], armL: [150, 0, -30], foreL: [22, 0, 0], legL: [6, 0, -2], legR: [-6, 0, 2] };
const DOWNBEAT: Pose = { chest: [-14, 0, 0], spine: [-20, 0, 0], head: [16, 0, 0], armR: [50, 0, 34], foreR: [8, 0, 0], handR: [-70, 0, 0], armL: [40, 0, -44], foreL: [10, 0, 0], legL: [34, 0, 0], shinL: [-40, 0, 0], legR: [-22, 0, 0], shinR: [-12, 0, 0], drop: 0.14 };
const HUSH: Pose = { head: [6, 0, 6], armL: [84, 0, 24], foreL: [104, 0, 30], armR: [160, 0, 20], foreR: [10, 0, 0], handR: [-60, 0, 0], chest: [6, 0, 0], legR: [-6, 0, 2] };
const TWIRL: Pose = { chest: [8, 0, 0], head: [-14, 0, 0], armR: [20, 0, 88], foreR: [4, 0, 0], handR: [-84, 0, 0], armL: [160, 0, -20], foreL: [30, 0, 0], legL: [4, 0, 0], legR: [44, 0, 0], shinR: [-96, 0, 0], drop: -0.05 };

/**
 * A conductor whose orchestra is a choir of masks. Everything she does has a tempo, except the silence,
 * when only the one who sings is real.
 */
export class Shiora extends Boss {
  readonly lines: Lines = {
    intro: ['Shh. You came in half a beat late.', 'Never mind. We shall take it again, from your first breath.'],
    phases: ['Do you hear that? No. Neither do I. Make it STOP.', 'Louder. Louder! If it ends I will hear the house again!'],
    ultimate: 'Requiem in White. Do not move during the rests.',
    taunt: 'A rest. A long one.',
    farewell: ['...It is so quiet.', 'After the fire there was no one left to say my name. So I made mouths. I made so many mouths.', 'It is not so bad, is it. The quiet. You can hear the snow.'],
  };
  readonly moves: Move[] = [
    { id: 'allegro', run: () => this.allegro(), far: 6, weight: 3 },
    { id: 'staccato', run: () => this.staccato(), near: 3, weight: 2.4, rest: 6 },
    { id: 'stanza', run: () => this.stanza(), weight: 2.2, rest: 7 },
    { id: 'crescendo', run: () => this.crescendo(), near: 3, weight: 1.8, rest: 11 },
    { id: 'chorus', run: () => this.chorus(), weight: 2, rest: 12 },
    { id: 'waltz', run: () => this.waltz(), near: 3, weight: 2.4, rest: 8 },
    { id: 'cadenza', run: () => this.cadenza(), far: 9, weight: 2, rest: 9, phases: [2, 3] },
    { id: 'silence', run: () => this.silence(), weight: 3, rest: 26, phases: [2, 3] },
  ];
  private look: ShioraLook;
  private choir: Floater[];
  /** Seconds each mask keeps its mouth open. */
  private voice = new Array<number>(6).fill(0);
  private crystals = new Crystals(140, ICE, 0x2a5a94);
  private spinning = 0;
  private hem: Cloth;

  readonly faceAt = 0.6;

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'shiora', at, { hp: 7400, radius: 0.4, height: 2.2, speed: 4, damage: 23, poise: 260 }, { width: 3, height: 3.6 });
    this.range = 5.5;
    this.makeRig(slender(2.2, { shoulders: 0.165, hips: 0.075 }));
    const { rig } = this;
    this.look = sculptShiora(rig, (p, g) => this.wear(p, g));
    this.choir = this.look.masks.map((m) => { this.stage.add(m.mesh); return new Floater(m.mesh); });
    this.stage.add(this.crystals.mesh);
    const bodies = [{ at: rig.bone.hips, r: 0.25, y: -0.12 }, { at: rig.bone.legL, r: 0.12, y: -0.35 }, { at: rig.bone.legR, r: 0.12, y: -0.35 }];
    const coat = this.skin.cloth({ top: 0x14141c, hem: 0x05050a, trim: 0xa8d8f0, trimGlow: 0.12 }), lining = this.skin.cloth({ top: 0xdfe8f4, hem: 0x7fb4e0, tatter: 0.18 });
    // Two swallow tails, and a paler underskirt that shows when she turns.
    for (const s of [-1, 1]) { const top = arc(0.17, 0.05, s > 0 ? 0.04 : -1.25, s > 0 ? 1.25 : -0.04, 6, 0.85); this.drape({ anchor: rig.bone.hips, top, hang: top.map(([x, , z]) => [x * 0.7 + s * 0.06, -1.24, z * 1.1 + 0.2]), rows: 11, material: coat, bodies, behind: 0.05, gravity: 11, wind: 0.6 }); }
    const under = arc(0.2, -0.1, -2.2, 2.2, 15, 0.88);
    this.hem = this.drape({ anchor: rig.bone.hips, top: under, hang: flare(under, 0.26, 0.62), rows: 7, material: lining, bodies, gravity: 9, wind: 0.5 });
    rig.rest(PODIUM, 0.01);
    this.aura.strength = 0.2;
  }
  dispose() { this.crystals.dispose(); super.dispose(); }

  /** A finger to her lips. The rest in the music freezes everything standing next to her. */
  protected *rebuke(reach: number, k: number): Script {
    const at = this.feet(), { ctx } = this;
    this.track = 0; this.rig.pose(HUSH, 0.12);
    this.warnCircle(at, reach, ANSWER_WARN); this.glint(false, this.centre());
    ctx.audio.sfx('whisper', { at: this.pos, pitch: 1.3 });
    yield ANSWER_WARN;
    this.rig.pose(DOWNBEAT, 0.08);
    ctx.audio.sfx('ice', { at: this.pos }); ctx.audio.sfx('shatter', { at: this.pos, volume: 0.6, pitch: 1.3 }); ctx.cam.shake(0.4);
    ctx.fx.ring(v3(at.x, at.y + 0.15, at.z), { color: ICE, radius: reach, seconds: 0.4, width: 1.2 });
    ctx.fx.burst(v3(at.x, at.y + 0.3, at.z), { color: ICE, count: 40, speed: 9, size: 0.1, gravity: 10, seconds: 0.6, dir: v3(0, 1, 0), spread: 1.3 });
    this.blast(this.centre(), reach, k, { push: 8, lift: 2, poise: 60, status: { kind: 'chill', seconds: 1.6 } });
  }

  transform(phase: number) {
    this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 1.2 }); this.ctx.audio.sfx('ice', { at: this.pos });
    this.crystals.clump(this.feet(), 3, 26, 1.8, 1.6);
    this.look.cracks.visible = true; this.look.eyes.visible = true; this.look.lids.visible = false;
    if (phase === 2) { this.rig.rest(FACING, 0.6); this.aura.strength = 0.5; this.skin.u.uGlow.value = 2.3; } else {
      this.aura.strength = 0.95; this.skin.u.uGlow.value = 3.2; this.skin.u.uRimPower.value = 1.4; this.stats.speed = 4.8;
      this.ctx.fx.burst(this.centre(), { color: 0xffffff, count: 40, speed: 7, size: 0.1, gravity: 10, seconds: 1 });
    }
  }

  *entrance(): Script {
    this.rig.pose({ ...PODIUM, head: [-4, 30, 0] }, 0.01);
    yield 0.8;
    // Three taps of the baton and the choir wakes.
    for (let i = 0; i < 3; i++) { this.rig.pose({ ...PODIUM, foreR: [i % 2 ? 74 : 56, 0, -10] }, 0.1); this.ctx.audio.sfx('click', { at: this.pos, pitch: 1.4 }); yield 0.28; }
    this.rig.pose(UPBEAT, 0.5);
    for (let i = 0; i < 6; i++) { this.sing(i, 1.6, 0.8 + i * 0.1); yield 0.13; }
    yield 0.4;
    this.rig.pose({}, 0.8);
  }
  *farewell(): Script {
    this.quiet = true; this.aura.strength = 0;
    this.rig.pose(this.staggerPose, 0.4);
    yield 1;
    // One by one the choir stops, falls, and breaks.
    for (const [i, f] of this.choir.entries()) { f.busy = true; f.goal.set(f.obj.position.x, this.feet().y + 0.1, f.obj.position.z); this.afterDeath(0.45, () => { f.obj.visible = false; this.ctx.audio.sfx('shatter', { at: f.obj.position, volume: 0.5, pitch: 1.1 + i * 0.08 }); this.ctx.fx.burst(f.obj.position.clone(), { color: 0xffffff, count: 12, speed: 3, size: 0.07, gravity: 9, seconds: 0.7 }); }); yield 0.28; }
    this.rig.look = 0;
    this.rig.pose({ spine: [-8, 0, 0], head: [10, 0, 0], armL: [50, 0, 10], foreL: [70, 0, 30], armR: [50, 0, -10], foreR: [70, 0, -30], legL: [96, 0, 0], shinL: [-128, 0, 0], legR: [88, 0, 0], shinR: [-128, 0, 0], drop: 0.62 }, 1.2);
    yield 1.6;
    this.rig.pose({ spine: [4, 0, 0], head: [-24, 0, 6], armL: [80, 0, -6], foreL: [30, 0, 0], handL: [50, 0, 0], armR: [30, 0, 4], foreR: [40, 0, 0], legL: [96, 0, 0], shinL: [-128, 0, 0], legR: [88, 0, 0], shinR: [-128, 0, 0], drop: 0.62 }, 1.4);
    yield 1.4;
    yield* this.dissolve(1, 2);
    this.root.visible = false;
  }
  private falls: { t: number; fn: () => void }[] = [];
  /** Like `later`, but keeps running after death. */
  private afterDeath(t: number, fn: () => void) { this.falls.push({ t, fn }); }

  protected onInterrupt() {
    this.quiet = false; this.spinning = 0; this.crystals.clear(); this.voice.fill(0);
    for (const f of this.choir) f.busy = false;
    for (const a of [...this.ctx.actors.list]) if (a instanceof Understudy) this.ctx.actors.remove(a);
  }

  private sing(i: number, seconds = 0.4, pitch = 1) { this.voice[i % 6] = seconds; this.ctx.audio.sfx('bell', { at: this.choir[i % 6].obj.position, pitch, volume: 0.45 }); }
  private notes = [1, 1.12, 1.33, 1.5, 1.68, 2];

  // --- Attacks ------------------------------------------------------------

  /** Quick, quick, quick, quick ... and the note she was saving. */
  private *allegro(): Script {
    this.parried = false;
    const quick = 2 + this.phase, poses = [SWORD.thrust, { ...SWORD.thrust, armR: [94, 0, 12], chest: [0, 24, 0] } as Pose, { ...SWORD.thrust, armR: [112, 0, -14], chest: [0, 44, 0] } as Pose];
    this.track = 9; this.rig.pose(SWORD.thrustWind, 0.3); yield* this.hold(0.32); this.glint(); yield* this.hold(0.22);
    for (let i = 0; i < quick; i++) {
      this.rig.pose(poses[i % 3], 0.06, outCubic); this.sing(i, 0.2, this.notes[i % 6]);
      this.track = 0; yield* this.stab(0.42, i ? 0.8 : 1.6, 2.9);
      this.track = 9; this.rig.pose(SWORD.thrustWind, 0.13); yield* this.hold(0.2);
    }
    yield* this.hold(0.42); this.glint(); yield* this.hold(0.26); this.track = 0; yield 0.05;
    this.rig.pose(SWORD.thrust, 0.07, outCubic); this.smear(this.look.grip, this.look.tip, 0.25, ICE); this.sing(5, 0.6, 2);
    yield* this.stab(1.25, 5, 3.6);
    this.crystals.clump(this.arena.ground(this.pos.clone().addScaledVector(this.forward(), 2.4)), 0.8, 7, 1.4, 0.8);
    yield* this.hold(this.parried ? 1.3 : 0.85);
  }
  private *stab(k: number, step: number, reach: number): Script {
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.7 });
    yield* this.rush(this.forward(), step, 0.07);
    const a = this.feet(); a.y += 1.15; const b = a.clone().addScaledVector(this.forward(), reach);
    this.ctx.fx.beam(a, b, { color: ICE, width: 0.08, seconds: 0.12 });
    this.ctx.actors.damageLine(this.team, a, b, 0.4, this.blow(k, { push: k > 1 ? 8 : 2, lift: k > 1 ? 2 : 0 }, this.forward()));
  }

  /** The choir fires on the beat: short, short, long. */
  private *staccato(): Script {
    this.track = 5;
    const rhythm = [0.24, 0.24, 0.5, 0.24, 0.24, 0.5, 0.24, 0.24, 0.24, 0.24], n = 6 + this.phase * 2;
    this.rig.pose(UPBEAT, 0.3); yield* this.hold(0.4);
    for (let i = 0; i < n; i++) {
      const from = this.choir[i % 6].obj.position.clone();
      this.sing(i, 0.45, this.notes[i % 6]); this.glint(true, from);
      this.hazard(this.shard(i % 6, 0.38));
      this.rig.pose(i % 2 ? DOWNBEAT : UPBEAT, 0.16);
      yield* this.hold(rhythm[i % 10]);
    }
    yield* this.hold(1);
  }
  /** One mask draws breath, then spits a needle of ice at where the player is by then. */
  private *shard(i: number, delay: number, speed = 21): Script {
    yield delay;
    const from = this.choir[i].obj.position.clone(), aim = v3(this.target.pos.x, this.target.pos.y + 1, this.target.pos.z).sub(from).normalize();
    this.ctx.audio.sfx('ice', { at: from, volume: 0.5, pitch: 1.4 });
    this.icicle(from, aim, speed, 0.55);
  }
  private icicle(pos: THREE.Vector3, dir: THREE.Vector3, speed: number, k: number, life = 2.2, parry = true) {
    this.fire({ pos, vel: dir.clone().multiplyScalar(speed), radius: 0.22, life, k, mesh: new THREE.Mesh(needleGeometry, needleMaterial), hit: { push: 2, parry, status: { kind: 'chill', seconds: 1.2 } },
      onHit: (p) => { this.ctx.fx.burst(p.pos, { color: ICE, count: 7, speed: 4, size: 0.07, gravity: 9, seconds: 0.4 }); } });
  }

  /** Staves of ice run along the floor, line after line. */
  private *stanza(): Script {
    const verses = this.phase === 1 ? 2 : 3;
    for (let v = 0; v < verses; v++) {
      this.track = 6; this.rig.pose(SWORD.lowWind, 0.3); yield* this.hold(0.32);
      const d = this.facing(this.target.pos), s = this.side(d), from = this.feet(), rows = v === verses - 1 ? [-3.4, 0, 3.4] : v % 2 ? [-1.8, 1.8] : [0];
      this.track = 0;
      for (const r of rows) this.warnLine(from.clone().addScaledVector(s, r).addScaledVector(d, 1), d, 17, 0.9, 0.6);
      this.glint(false); yield* this.hold(0.5);
      this.rig.pose(SWORD.lowCut, 0.1, outBack); this.ctx.audio.sfx('ice', { at: this.pos }); this.sing(v, 0.5, this.notes[v]);
      for (const r of rows) this.hazard(this.spikes(from.clone().addScaledVector(s, r), d, 17));
      yield* this.hold(0.42);
    }
    yield* this.hold(0.9);
  }
  private *spikes(from: THREE.Vector3, d: THREE.Vector3, length: number): Script {
    let hit = false;
    for (let r = 1.4; r < length; r += 1.1) {
      const at = this.arena.ground(from.clone().addScaledVector(d, r));
      if (this.arena.distance(at) > this.arena.radius) break;
      this.crystals.clump(at, 0.5, 4, 1.7, 0.9);
      this.ctx.fx.burst(at, { color: ICE, count: 4, speed: 4, size: 0.07, gravity: 9, seconds: 0.4 });
      if (!hit && Math.hypot(this.target.pos.x - at.x, this.target.pos.z - at.z) < 1.15 && this.target.pos.y - at.y < 1.5) { hit = true; this.blast(at.setY(at.y + 0.5), 1.2, 0.9, { lift: 7, push: 2, status: { kind: 'chill', seconds: 2 } }); }
      yield 0.035;
    }
  }

  /** Rings of needles, each with gaps. The gaps turn from ring to ring. */
  private *crescendo(): Script {
    this.track = 2; this.rig.pose(UPBEAT, 0.4); this.warnCircle(this.feet(), 3, 0.7); yield* this.hold(0.7);
    const rings = 3 + this.phase, n = 30; let turn = Math.random() * TAU;
    for (let r = 0; r < rings; r++) {
      this.rig.pose(r % 2 ? UPBEAT : DOWNBEAT, 0.14, outCubic);
      for (let i = 0; i < 6; i++) this.voice[i] = 0.4;
      this.ctx.audio.sfx('bell', { at: this.pos, pitch: 0.8 + r * 0.14 }); this.ctx.audio.sfx('ice', { at: this.pos, volume: 0.6 });
      const c = this.feet(); c.y += 0.9;
      for (let i = 0; i < n; i++) { if (i % 10 < 3) continue; const d = dirOf(turn + (i / n) * TAU); this.icicle(c.clone().addScaledVector(d, 0.9), d, 9 + r * 0.6, 0.5, 2.4); }
      turn += 0.42 + Math.random() * 0.25;
      yield* this.hold(0.62 - r * 0.03);
    }
    yield* this.hold(1);
  }

  /** The choir takes its places on the balcony and sings straight through the room. */
  private *chorus(): Script {
    const verses = this.phase, c = this.arena.centre;
    this.rig.pose(UPBEAT, 0.4);
    for (let v = 0; v < verses; v++) {
      const turn = Math.random() * TAU, t = this.target.pos.clone();
      this.choir.forEach((f, i) => {
        f.busy = true;
        // Three aim at the player, three rule the floor across them.
        const a = turn + (i / 6) * TAU, r = Math.min(13, this.arena.radius - 3), p = i % 2 ? t : v3(t.x + Math.sin(a + 1.57) * 4.5, 0, t.z + Math.cos(a + 1.57) * 4.5);
        f.goal.set(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r); this.arena.clamp(f.goal, 1); f.goal.y = c.y + 1.3;
        f.dir.set(p.x - f.goal.x, 0, p.z - f.goal.z).normalize();
      });
      yield* this.hold(0.55);
      for (let i = 0; i < 6; i++) { const f = this.choir[i]; this.hazard(this.aria(i, f.goal.clone(), f.dir.clone(), 0.95)); yield* this.hold(0.16); }
      this.rig.pose(DOWNBEAT, 0.16); yield* this.hold(1.15); this.rig.pose(UPBEAT, 0.3);
    }
    for (const f of this.choir) f.busy = false;
    yield* this.hold(0.9);
  }
  private *aria(i: number, from: THREE.Vector3, d: THREE.Vector3, delay: number): Script {
    const id = this.threads.take(), b = from.clone().addScaledVector(d, 30), low = v3(from.x, this.arena.centre.y, from.z);
    this.warnLine(low, d, 28, 0.6, delay); this.sing(i, delay + 0.5, this.notes[i]);
    try {
      yield* over(delay, (k) => this.threads.set(id, from, b, 0.015 + 0.02 * k, 0.5 + k * 1.5));
      this.ctx.fx.beam(from, b, { color: ICE, width: 0.75, seconds: 0.4 }); this.ctx.audio.sfx('ice', { at: from, pitch: 0.7 }); this.ctx.cam.shake(0.12);
      this.lance(from, b, 0.55, 0.9, { status: { kind: 'chill', seconds: 2 } });
    } finally { this.threads.free(id); }
  }

  /** One-two-three, one-two-three. She turns as she comes, and the skirts are edged with ice. */
  private *waltz(): Script {
    const steps = 3 + this.phase, hand = Math.random() < 0.5 ? 1 : -1;
    this.rig.pose(TWIRL, 0.35); this.spinning = 8; this.track = 0; this.warnCircle(this.feet(), 2.6, 0.55); yield* this.hold(0.55);
    this.spinning = 17;
    for (let i = 0; i < steps; i++) {
      const d = this.facing(this.target.pos), s = this.side(d).multiplyScalar(hand * (i % 2 ? 1 : -1)), dist = Math.min(9, this.distTo(this.target) + 1.5);
      this.sing(i * 3, 0.3, this.notes[i % 6]); this.warnLine(this.feet(), d, dist, 1.4, 0.4);
      yield* this.hold(i ? 0.36 : 0.5); this.glint(true, this.centre()); yield* this.hold(0.16);
      let hit = false; this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.1 });
      const dir = v3();
      for (let t = 0; t < 0.42;) {
        const dt = yield; t += dt; const k = t / 0.42, v = dist / 0.42;
        dir.copy(d).addScaledVector(s, Math.cos(k * Math.PI) * 0.7); this.vel.x = dir.x * v; this.vel.z = dir.z * v;
        if (Math.random() < dt * 40) this.ctx.fx.burst(this.feet(), { color: ICE, count: 3, speed: 3, size: 0.07, gravity: 6, seconds: 0.5 });
        if (!hit && this.distTo(this.target) < 2.1) { hit = true; this.arcFx(2.6, 0); this.ctx.actors.damageArea(this.team, this.centre(), 2.2, this.blow(0.85, { push: 7 }, this.facing(this.target.pos))); }
      }
      this.vel.set(0, this.vel.y, 0);
    }
    this.spinning = 0; this.rig.pose({ ...DOWNBEAT, legR: [-60, 0, 0], legL: [70, 0, 0], shinL: [-90, 0, 0], drop: 0.4 }, 0.35);
    yield* this.hold(1.3);
  }

  /** Close quarters: a frozen floor, a lift, and a fall with the point down. */
  private *cadenza(): Script {
    this.rig.pose(DOWNBEAT, 0.3); const at = this.feet(); this.warnCircle(at, 6, 0.7); this.ctx.audio.sfx('charge', { at: this.pos, pitch: 1.5 });
    yield* this.hold(0.7);
    this.crystals.clump(at, 5.4, 34, 1.3, 1); this.ctx.audio.sfx('ice', { at }); this.ctx.cam.shake(0.3); this.blast(v3(at.x, at.y + 0.5, at.z), 6, 0.9, { lift: 7, status: { kind: 'chill', seconds: 2 } });
    this.hazard(this.burning(at, 5.5, 6, 0.2, { style: 'frost', warn: 0.2, hit: { status: { kind: 'chill', seconds: 1 } } }));
    this.rig.pose({ ...UPBEAT, armR: [176, 0, 4] }, 0.15); this.vel.y = 15; yield 0.42;
    this.vel.set(0, 0, 0); this.flying = true; this.hover = this.pos.y - this.arena.floor(this.pos.x, this.pos.z);
    const to = this.arena.ground(this.target.pos.clone().addScaledVector(this.target.vel, 0.15)); this.arena.clamp(to, 2); this.warnCircle(to, 2.6, 0.62); this.glint(false);
    yield 0.55; this.rig.pose(SWORD.thrust, 0.06);
    this.flying = false; this.hover = 0; this.pos.set(to.x, to.y + 0.4, to.z); this.vel.set(0, -10, 0); yield 0.07;
    this.crystals.clump(to, 2.2, 14, 1.9, 0.8); this.ctx.fx.ring(to, { color: ICE, radius: 3.4, seconds: 0.35 }); this.ctx.audio.sfx('shatter', { at: to }); this.ctx.cam.shake(0.4);
    this.blast(v3(to.x, to.y + 0.6, to.z), 2.6, 1.25);
    yield* this.hold(1.2);
  }

  /**
   * Silence. The music dies, and there are suddenly many of her. The one who sings is real. Strike a silent
   * one and it bursts. Let the piece finish and all of them strike.
   */
  private *silence(): Script {
    this.rig.pose(HUSH, 0.4); this.track = 5; this.say('...', 1.2);
    yield* this.hold(0.75);
    this.quiet = true; this.ctx.audio.intensity(0);
    this.ctx.fx.ring(this.feet(), { color: 0xffffff, radius: 20, seconds: 0.8 }); this.ctx.post.flash(0xe8f4ff, 0.5, 0.5);
    this.root.visible = false; this.immune = true; for (const f of this.choir) f.obj.visible = false;
    const n = this.phase === 2 ? 5 : 7, turn = Math.random() * TAU, cast: Understudy[] = [];
    let singer = Math.floor(Math.random() * n), found = false;
    try {
      for (let i = 0; i < n; i++) {
        const u = this.ctx.actors.spawn('shiora-understudy', this.arena.at(turn + (i / n) * TAU, 7.5)) as Understudy;
        u.owner = this; u.enter(this.rig.root, i, (who) => { if (who.sings) found = true; else this.hazard(this.wrong(who.pos.clone())); });
        cast.push(u);
      }
      cast[singer].sings = true;
      yield 0.9;
      for (let t = 0, swap = 0; t < 9 && !found;) {
        const dt = yield; t += dt; swap += dt;
        cast.forEach((u, i) => { const a = turn + (i / n) * TAU + t * 0.28, r = 7.5 - Math.min(2.2, t * 0.25); u.glide(this.arena.at(a, r), this.target.pos); });
        // In the last movement the song passes from mouth to mouth.
        if (this.phase === 3 && swap > 3) { swap = 0; cast[singer].sings = false; const left = cast.map((_, i) => i).filter((i) => cast[i].alive && i !== singer); singer = left[Math.floor(Math.random() * left.length)] ?? singer; cast[singer].sings = true; }
      }
      const at = cast[singer].pos.clone();
      this.warp(at); this.root.visible = true; this.immune = false; this.quiet = false; for (const f of this.choir) { f.obj.visible = true; f.snap(); }
      if (found) {
        this.ctx.audio.sfx('shatter', { at }); this.crystals.clump(this.arena.ground(at), 2, 14, 1.2, 0.7);
        this.poiseLeft = 1; this.takeDamage({ amount: this.maxHp * 0.035, element: 'steel', source: this.target, poise: 99, kind: 'melee' });
        return;
      }
      // Not found: a last chord from every side.
      for (const u of cast) if (u.alive && !u.sings) { const d = v3().subVectors(this.target.pos, u.pos).setY(0).normalize(); this.hazard(this.slit(this.arena.ground(u.pos), this.arena.ground(u.pos).addScaledVector(d, 18), 0.9, 0.8, { width: 0.6, color: ICE })); }
      yield* this.hold(1.6);
    } finally { this.root.visible = true; this.quiet = false; for (const f of this.choir) f.obj.visible = true; for (const u of cast) this.ctx.actors.remove(u); }
  }
  private *wrong(at: THREE.Vector3): Script {
    const g = this.arena.ground(at); this.warnCircle(g, 3, 0.55); this.ctx.audio.sfx('denied', { at }); yield 0.55;
    this.crystals.clump(g, 2.6, 18, 1.9, 0.9); this.ctx.audio.sfx('shatter', { at: g }); this.ctx.cam.shake(0.3); this.blast(v3(g.x, g.y + 0.6, g.z), 3, 0.9, { status: { kind: 'chill', seconds: 2 } });
  }

  protected *surge(phase: number): Script {
    this.rig.pose(UPBEAT, 0.4); yield* this.hold(0.5); this.rig.pose(DOWNBEAT, 0.12, outCubic);
    this.ctx.audio.sfx('ice', { at: this.pos }); this.ctx.cam.shake(0.5);
    // Ice crosses the hall in columns: even ones first, then the odd.
    const R = this.arena.radius - 1, d = dirOf(Math.random() * TAU), s = this.side(d), c = this.arena.centre;
    for (let round = 0; round < phase; round++) {
      for (let i = -5; i <= 5; i++) if (Math.abs(i + round) % 2 === 0) {
        const off = i * 3.6; if (Math.abs(off) > R) continue; const half = Math.sqrt(R * R - off * off), from = c.clone().addScaledVector(s, off).addScaledVector(d, -half);
        this.warnLine(from, d, half * 2, 1, 0.95); this.later(0.95, () => this.hazard(this.spikes(from, d, half * 2)));
      }
      for (let i = 0; i < 6; i++) this.voice[i] = 0.9;
      yield* this.hold(1.5);
    }
  }

  /**
   * Requiem in White. While the choir sings, ice keeps falling and you must move. When every mouth closes,
   * nothing may move. The rests are short; the choir watches your feet.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, bars = 4;
    this.warp(arena.centre.clone()); this.rig.pose(UPBEAT, 0.5); this.track = 3;
    ctx.post.domain(0xcfefff, 0.8); ctx.audio.sfx('domain', { at: this.pos });
    this.choir.forEach((f, i) => { f.busy = true; const p = arena.at((i / 6) * TAU, arena.radius - 4); f.goal.set(p.x, p.y + 4.2, p.z); });
    const floor = this.zone(arena.centre, arena.radius, 'frost', ICE);
    const watch = () => { for (const f of this.choir) f.dir.subVectors(this.target.pos, f.obj.position).normalize(); };
    try {
      yield* over(1.6, (k, dt) => { this.halt(dt); floor.power = 0.35 * k; watch(); });
      for (let bar = 0; bar < bars; bar++) {
        const song = 2.6 + bar * 0.2; let drip = 0, beat = 0;
        for (let t = 0; t < song;) {
          const dt = yield; t += dt; this.halt(dt); watch(); floor.power = 0.35;
          if ((beat -= dt) <= 0) { beat = 0.42; const k = Math.floor(t / 0.42); this.rig.pose(k % 2 ? DOWNBEAT : UPBEAT, 0.34); for (let i = 0; i < 6; i++) this.voice[i] = 0.36; ctx.audio.sfx('bell', { at: this.pos, pitch: this.notes[k % 6], volume: 0.7 }); }
          if ((drip -= dt) <= 0 && t < song - 0.7) { drip = 0.34 - bar * 0.03; const p = this.target.pos.clone().addScaledVector(this.target.vel, 0.2); arena.clamp(p, 1); this.hazard(this.mine(arena.ground(p), 1.8, 0.85, 0.7, { boom: (at) => { this.crystals.clump(at, 1.3, 8, 2, 0.7); ctx.audio.sfx('ice', { at, volume: 0.5 }); } })); }
        }
        // The rest. She raises one finger, and gives everyone time to stop.
        this.rig.pose(HUSH, 0.25); this.quiet = true; this.voice.fill(0);
        ctx.audio.sfx('telegraph', { at: this.pos, pitch: 0.6 }); ctx.post.flash(0xffffff, 0.45, 0.4);
        if (bar === 0) this.say('Rest.', 1.4);
        yield* over(0.75, (k, dt) => { this.halt(dt); watch(); floor.power = 0.35 + 0.6 * k; });
        const hold = 1.2 + bar * 0.2; let caught = 0;
        for (let t = 0; t < hold;) {
          const dt = yield; t += dt; this.halt(dt); watch(); caught -= dt;
          const v = this.target.vel;
          if (caught <= 0 && Math.hypot(v.x, v.z) > 1.4) {
            caught = 0.55; const at = arena.ground(this.target.pos);
            for (let i = 0; i < 6; i++) { this.voice[i] = 0.3; ctx.fx.beam(this.choir[i].obj.position.clone(), v3(at.x, at.y + 1, at.z), { color: ICE, width: 0.05, seconds: 0.45 }); }
            ctx.audio.sfx('shatter', { at, pitch: 1.6 });
            this.hazard(this.mine(at, 2, 0.5, 1.1, { hit: { status: { kind: 'chill', seconds: 2 } }, boom: (p) => { this.crystals.clump(p, 1.5, 14, 2.4, 0.9); ctx.audio.sfx('shatter', { at: p }); ctx.cam.shake(0.3); } }));
          }
        }
        this.quiet = false;
      }
      // Final chord: one ring outwards, then she has nothing left.
      this.rig.pose(DOWNBEAT, 0.12, outCubic); ctx.audio.sfx('nuke', { at: this.pos, pitch: 1.4, volume: 0.7 }); ctx.post.flash(0xffffff, 0.9, 0.5); ctx.cam.shake(0.9);
      this.hazard(this.wave(arena.centre, { radius: arena.radius, speed: 13, k: 1.1 }));
      yield* this.hold(0.4); this.steady = false; ctx.post.domain(null); this.drop(floor); this.rig.pose(this.staggerPose, 0.6);
      yield* this.hold(2.8);
    } finally { ctx.post.domain(null); this.quiet = false; for (const f of this.choir) f.busy = false; }
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const f = this.forward(_f), t = this.ctx.time, chest = this.rig.bone.chest.getWorldPosition(_c);
    _s.crossVectors(f, _up);
    if (this.spinning) { this.rig.root.rotation.y += this.spinning * dt; this.hem.gravity = 1; } else { this.rig.root.rotation.y *= Math.exp(-10 * dt); if (this.rig.root.rotation.y > Math.PI) this.rig.root.rotation.y %= TAU; this.hem.gravity = 9; }
    this.falls = this.falls.filter((k) => { k.t -= dt; if (k.t <= 0) k.fn(); return k.t > 0; });
    this.choir.forEach((m, i) => {
      this.voice[i] = Math.max(0, this.voice[i] - dt);
      const { mouth } = this.look.masks[i], open = this.voice[i] > 0 ? 1 : 0.06;
      mouth.scale.y += (open - mouth.scale.y) * (1 - Math.exp(-22 * dt)); mouth.position.y = (mouth.scale.y - 1) * 0.115;
      if (!m.busy) {
        // Two rows behind her, each bobbing in its own time.
        const row = i % 2, a = (i - 2.5) * 0.5, r = 1.25 + row * 0.5;
        m.goal.copy(chest).addScaledVector(_s, Math.sin(a) * r).addScaledVector(f, -Math.cos(a) * 0.55 - 0.2); m.goal.y = chest.y + 0.35 + row * 0.55 + Math.sin(t * 1.5 + i) * 0.07;
        m.dir.subVectors(this.target.pos, m.goal).setY(this.target.pos.y + 1.4 - m.goal.y).normalize();
      }
      m.update(dt, m.busy ? 6 : 7);
    });
    this.crystals.update(dt);
    if (this.alive && dt && Math.random() < dt * 5) this.ctx.fx.burst(v3(this.pos.x + (Math.random() - 0.5) * 3, this.pos.y + 2.8, this.pos.z + (Math.random() - 0.5) * 3), { color: 0xe8f8ff, count: 1, speed: 0.4, size: 0.06, gravity: 0.8, seconds: 2 });
  }
}
const _f = v3(), _c = v3(), _s = v3(), _up = v3(0, 1, 0);
const needleGeometry = new THREE.ConeGeometry(0.1, 0.9, 4).rotateX(Math.PI / 2), needleMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fe8ff).multiplyScalar(1.5) });

/** A copy of Shiora on the stage. Only one of them sings. */
export class Understudy extends Minion {
  sings = false;
  private struck: (who: Understudy) => void = () => {};
  private hum = 0; private goal = v3(); private glow: THREE.Mesh | null = null;
  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'shiora-understudy', at, { hp: 1, radius: 0.45, height: 2.2, speed: 0, damage: 0, poise: 999, weight: 1, xp: 0, ash: 0 });
    this.corpseTime = 0.05; this.flying = true; this.goal.copy(at);
  }
  enter(shape: THREE.Object3D, i: number, struck: (who: Understudy) => void) {
    this.struck = struck; this.hum = i * 0.1;
    // Copies share the original's geometry and material, so they are lit and coloured exactly like her.
    this.root.add(shape.clone(true));
    this.glow = new THREE.Mesh(auraGeometry, auraMaterial); this.glow.position.y = 1.86; this.glow.position.z = -0.17; this.root.add(this.glow);
  }
  glide(to: THREE.Vector3, face: THREE.Vector3) { this.goal.copy(to); this.yaw = Math.atan2(-(face.x - this.pos.x), -(face.z - this.pos.z)); }
  takeDamage(d: Damage) { return d.source?.team === 'player' ? super.takeDamage(d) : 0; }
  protected animate(dt: number) {
    this.vel.set(0, 0, 0); this.pos.lerp(this.goal, 1 - Math.exp(-5 * dt));
    if (this.glow) this.glow.visible = this.sings && Math.sin(this.ctx.time * 9) > -0.6;
    if (this.sings && (this.hum -= dt) <= 0) {
      this.hum = 0.55; const at = v3(this.pos.x, this.pos.y + 1.95, this.pos.z);
      this.ctx.audio.sfx('bell', { at, pitch: 1 + Math.random() * 0.6 });
      this.ctx.fx.burst(at, { color: ICE, count: 9, speed: 1.6, size: 0.13, gravity: -1.5, seconds: 1.1 });
      this.ctx.fx.ring(v3(this.pos.x, this.pos.y + 0.1, this.pos.z), { color: ICE, radius: 1.7, seconds: 0.5 });
    }
  }
  protected onDeath() { this.ctx.fx.burst(this.centre(), { color: 0xffffff, count: 26, speed: 6, size: 0.1, gravity: 8, seconds: 0.7 }); this.struck(this); }
}
const auraGeometry = new THREE.IcosahedronGeometry(0.065, 1), auraMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(DEEP).multiplyScalar(3) });
