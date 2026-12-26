import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { ANSWER_WARN, Boss, Minion, TAU, dirOf, v3, type Lines, type Move } from './boss';
import { arc, flare, type Cloth } from './kit/cloth';
import { SWORD, slender } from './kit/figure';
import type { Pose } from './kit/rig';
import { outBack, outCubic, over, type Script } from './kit/script';
import { sculptRaijuna, sculptSpear, type RaijunaLook } from './looks/raijuna';

const BLUE = 0x6fb7ff, DEEP = 0x2f7bff;
/** She floats, so weapon poses lose their footwork. */
const afloat = (p: Pose): Pose => ({ ...p, legL: [0, 0, 0], legR: [0, 0, 0], shinL: [0, 0, 0], shinR: [0, 0, 0], drop: 0 });
/** Hands folded, head bowed: a bride who has been told to wait here. */
const WAIT: Pose = { spine: [-4, 0, 0], head: [-14, 0, 4], armL: [34, 0, 10], foreL: [58, 0, 38], armR: [34, 0, -10], foreR: [58, 0, -38], handL: [-20, 0, 0], handR: [-20, 0, 0] };
const OPEN: Pose = { spine: [6, 0, 0], chest: [6, 0, 0], head: [-6, 0, 0], armL: [30, 0, -52], foreL: [40, 0, 10], armR: [30, 0, 52], foreR: [40, 0, -10] };
const CONDUCT: Pose = { spine: [10, 0, 0], chest: [10, 0, 0], head: [10, 0, 0], armL: [160, 0, -28], foreL: [16, 0, 0], armR: [160, 0, 28], foreR: [16, 0, 0] };
const STRIKE: Pose = { spine: [-22, 0, 0], chest: [-10, 0, 0], armL: [40, 0, -34], foreL: [8, 0, 0], armR: [40, 0, 34], foreR: [8, 0, 0] };
const THROW = afloat({ ...SWORD.thrustWind, armR: [150, 0, 30], foreR: [70, 0, 0], handR: [-130, 0, 0] });

/**
 * A storm in a wedding dress. Drums on her halo light up on the beat, spears she throws become lightning
 * rods, and the rods that were a danger all fight are the only shelter from her last thunderclap.
 */
export class Raijuna extends Boss {
  readonly lines: Lines = {
    intro: ['You are not him.', 'No matter. Someone must walk with me. The drums have been waiting so long.'],
    phases: ['Can you hear it? They have started the procession.', 'I waited. I waited. I waited.'],
    ultimate: 'Bells, then. Let everyone hear us.',
    taunt: 'He is late. He is only late.',
    farewell: ['Oh. The rain has stopped.', 'He was never lost, was he. He looked at the storm in me and he ran.', 'Leave the lamp lit... just in case.'],
  };
  readonly moves: Move[] = [
    { id: 'thrusts', run: () => this.thrusts(), far: 6, weight: 3 },
    { id: 'sleeve', run: () => this.sleeve(), far: 5, weight: 2 },
    { id: 'rod', run: () => this.throwRod(), near: 4, weight: 2.2, rest: 5 },
    { id: 'discharge', run: () => this.discharge(), weight: 3, rest: 9 },
    { id: 'drumroll', run: () => this.drumroll(), weight: 2.2, rest: 10 },
    { id: 'chase', run: () => this.chase(), near: 3, weight: 2, rest: 8 },
    { id: 'pearls', run: () => this.pearls(), near: 5, weight: 1.6, rest: 11 },
    { id: 'dive', run: () => this.dive(), near: 3, weight: 2, rest: 8 },
    { id: 'aisle', run: () => this.aisle(), near: 4, weight: 2.4, rest: 14, phases: [2, 3] },
  ];
  private look: RaijunaLook;
  private veil: Cloth;
  private spearHeld = false; private spearGone = false;
  private beat = new Array<number>(8).fill(0);
  private spin = 0; private spinRate = 0.18; private haloSize = 1;
  private crackle = 0;

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'raijuna', at, { hp: 4900, radius: 0.45, height: 2.2, speed: 3.8, damage: 19, poise: 230 }, { width: 3.2, height: 4.2 });
    this.flying = true; this.hover = 0.75; this.range = 6;
    this.makeRig(slender(2.3, { shoulders: 0.165 }));
    const { rig } = this;
    this.look = sculptRaijuna(rig, (p, g) => this.wear(p, g));
    this.stage.add(this.look.halo, this.look.spear);
    const bodies = [{ at: rig.bone.hips, r: 0.19, y: -0.2 }, { at: rig.bone.hips, r: 0.15, y: -0.6 }, { at: rig.bone.chest, r: 0.17, y: 0.15 }];
    const silk = this.skin.cloth({ top: 0xe6ecf6, hem: 0x5468c4, trim: 0x2a3c98, trimGlow: 0.25, pattern: 1 });
    // The train is longer than she is tall.
    const train = arc(0.17, -0.05, -1.35, 1.35, 13, 0.85);
    this.drape({ anchor: rig.bone.hips, top: train, hang: flare(train, 0.75, 2.5), rows: 14, material: silk, bodies, behind: 0.02, gravity: 7, wind: 0.8 });
    for (const [bone, s] of [['foreL', -1], ['foreR', 1]] as const) {
      const y = -rig.build.fore, top: [number, number, number][] = [0, 1, 2, 3, 4].map((i) => [s * 0.02, y * (0.12 + i * 0.17), 0.09]);
      this.drape({ anchor: rig.bone[bone], top, hang: [s * 0.04, -0.5, 0.8], rows: 9, material: silk, gravity: 9, wind: 0.6, bodies });
    }
    const hair = this.skin.cloth({ top: 0x10142c, hem: 0x27408c, tatter: 0.25 }), mane = arc(0.1, 0.12, -1.1, 1.1, 6);
    this.drape({ anchor: rig.bone.head, top: mane, hang: mane.map(([x]) => [x * 0.6, -1.15, 0.25]), rows: 10, material: hair, behind: 0, gravity: 8, wind: 0.6, bodies: [{ at: rig.bone.chest, r: 0.19, y: 0.1 }] });
    const lace = this.skin.cloth({ top: 0xf2f5ff, hem: 0xb9c8f0, trim: 0xc9a04a });
    const brow = [-0.17, -0.11, -0.055, 0, 0.055, 0.11, 0.17].map((x) => [x * 0.86, 0.355 - x * x * 5, -0.15 - Math.abs(x) * 0.1] as [number, number, number]);
    this.veil = this.drape({ anchor: rig.bone.head, top: brow, hang: [0, -0.36, -0.05], rows: 6, material: lace, gravity: 12, wind: 0.25, bodies: [{ at: rig.bone.head, r: 0.135, y: 0.14 }] });
    rig.rest(WAIT, 0.01);
    this.aura.strength = 0.25;
  }
  private get rods(): Rod[] { return this.ctx.actors.list.filter((a): a is Rod => a instanceof Rod && a.alive && a.owner === this); }

  /** Pressed too long, she lets the storm out through her skirts: a ring of bolts where the crowd stands. */
  protected *rebuke(reach: number, k: number): Script {
    const at = this.feet(), { ctx } = this;
    this.track = 0; this.rig.pose(CONDUCT, 0.12);
    this.warnCircle(at, reach, ANSWER_WARN); this.glint(false, this.centre());
    ctx.audio.sfx('charge', { at: this.pos, pitch: 1.7, volume: 0.7 });
    ctx.fx.burst(this.centre(), { color: BLUE, count: 24, speed: 3, size: 0.08, seconds: ANSWER_WARN });
    yield ANSWER_WARN;
    this.rig.pose(STRIKE, 0.08, outCubic);
    ctx.audio.sfx('thunder', { at: this.pos, volume: 0.8 }); ctx.cam.shake(0.45); ctx.post.flash(BLUE, 0.2, 0.15);
    for (let i = 0; i < 6; i++) { const p = this.arena.ground(at.clone().addScaledVector(dirOf((i / 6) * TAU), reach * 0.75)); ctx.fx.beam(v3(p.x, p.y + 7, p.z), p, { color: BLUE, width: 0.35, seconds: 0.2 }); }
    ctx.fx.ring(v3(at.x, at.y + 0.15, at.z), { color: BLUE, radius: reach, seconds: 0.3, width: 1 });
    this.blast(this.centre(), reach, k, { push: 9, lift: 4, poise: 60, status: { kind: 'shock', seconds: 2, power: 3 } });
  }

  transform(phase: number) {
    this.ctx.audio.sfx('thunder', { at: this.pos });
    this.strikeFx(this.pos.clone().setY(this.pos.y + 2), 14, true);
    if (phase === 2) {
      this.undrape(this.veil); this.look.eyes.position.z = 0.082; this.rig.rest(OPEN, 0.6); this.spinRate = 0.5; this.aura.strength = 0.6; this.skin.u.uGlow.value = 2.3;
      this.ctx.fx.burst(this.centre(), { color: 0xf2f5ff, count: 30, speed: 4, size: 0.12, seconds: 1.4, gravity: 1 });
    } else {
      this.look.hood.visible = false; this.look.horns.visible = true; this.spinRate = 1.1; this.haloSize = 1.35; this.aura.strength = 1; this.skin.u.uGlow.value = 3; this.skin.u.uRimPower.value = 1.5; this.stats.speed = 4.8;
    }
  }

  *entrance(): Script {
    this.rig.pose({ ...WAIT, head: [-30, 0, 10] }, 0.01);
    yield 1;
    for (let i = 0; i < 8; i++) { this.drum(i, 0.7 + i * 0.05); yield i < 4 ? 0.2 : 0.11; }
    this.rig.pose(CONDUCT, 0.3, outBack);
    this.strikeFx(this.pos, 16, true); this.ctx.cam.shake(0.4);
    yield 0.9;
    this.rig.pose({}, 0.7);
  }
  *farewell(): Script {
    this.flying = false; this.spearGone = true; this.spinRate = 0; this.aura.strength = 0;
    this.rig.pose({ spine: [-20, 0, 0], head: [30, 0, 0], armL: [20, 0, -8], foreL: [30, 0, 0], armR: [20, 0, 8], foreR: [30, 0, 0] }, 0.6);
    yield 1.4;
    // She looks up, because the sky has gone quiet.
    this.rig.look = 0;
    this.rig.pose({ spine: [8, 0, 0], head: [-34, 0, 0], armL: [70, 0, -14], foreL: [26, 0, 0], handL: [40, 0, 0], armR: [16, 0, 8], foreR: [30, 0, 0] }, 1.4);
    yield 2.4;
    for (let i = 0; i < 8; i++) { this.look.drums[i].visible = false; this.ctx.audio.sfx('hit', { at: this.pos, pitch: 0.5, volume: 0.4 }); yield 0.13; }
    this.rig.pose(WAIT, 0.9);
    yield 0.7;
    this.look.halo.visible = false;
    yield* this.dissolve(1, 1.9);
    this.root.visible = false;
  }
  protected onInterrupt() { this.spearHeld = this.spearGone = false; this.hover = 0.75; }

  // --- Storm effects ------------------------------------------------------

  private strikeFx(at: THREE.Vector3, tall = 16, big = false) {
    const top = v3(at.x + (Math.random() - 0.5) * 5, at.y + tall, at.z + (Math.random() - 0.5) * 5), { fx } = this.ctx;
    fx.lightning(top, at, { color: BLUE, width: big ? 0.45 : 0.28, seconds: big ? 0.35 : 0.24, branches: big ? 6 : 3 });
    fx.lightning(top, at, { color: 0xffffff, width: big ? 0.16 : 0.1, seconds: 0.14 });
    fx.ring(v3(at.x, at.y + 0.1, at.z), { color: BLUE, radius: big ? 4 : 2.4, seconds: 0.3 });
    fx.burst(at, { color: 0xbfe0ff, count: big ? 30 : 14, speed: big ? 10 : 7, seconds: 0.4 });
    fx.light(v3(at.x, at.y + 1, at.z), { color: BLUE, intensity: big ? 9 : 5, radius: 12, seconds: 0.25 });
  }
  /** Lights a drum on the halo and sounds it. */
  private drum(i: number, pitch = 1) { this.beat[i % 8] = 1; this.ctx.audio.sfx('hitHeavy', { at: this.pos, pitch: pitch * 0.6, volume: 0.7 }); }
  /** Sky bolt on a marked spot. */
  private skyBolt(at: THREE.Vector3, delay = 0.75, radius = 1.9, k = 0.9) {
    this.hazard(this.mine(at, radius, delay, k, { hit: { status: { kind: 'shock', seconds: 2, power: 2 } }, boom: (p) => { this.strikeFx(p); this.ctx.audio.sfx('thunder', { at: p, volume: 0.6, pitch: 1.1 + Math.random() * 0.2 }); this.ctx.cam.shake(0.15); } }));
  }
  /** Electric lane: a thin wire while it warns, then a bolt along its whole length. */
  private *lane(a: THREE.Vector3, b: THREE.Vector3, delay: number, k = 0.9, width = 0.7): Script {
    const up = v3(0, 1, 0), p = a.clone().add(up), q = b.clone().add(up), id = this.threads.take(), d = v3().subVectors(b, a).setY(0), len = d.length();
    this.warnLine(a, d.normalize(), len, width, delay);
    try {
      yield* over(delay, (t) => this.threads.set(id, p, q, 0.02 + 0.03 * t, 0.5 + 2 * t * (Math.sin(t * 60) > 0 ? 1 : 0.4)));
      this.ctx.fx.lightning(p, q, { color: BLUE, width: 0.35, seconds: 0.3, branches: 4 }); this.ctx.fx.lightning(p, q, { color: 0xffffff, width: 0.12, seconds: 0.16 });
      this.ctx.audio.sfx('zap', { at: p.clone().lerp(q, 0.5), volume: 0.8 });
      this.lance(p, q, width, k, { status: { kind: 'shock', seconds: 2, power: 2 } });
    } finally { this.threads.free(id); }
  }

  // --- Attacks ------------------------------------------------------------

  /** Don, don ... don. The third thrust waits for the drum. */
  private *thrusts(): Script {
    this.spearHeld = true; this.parried = false;
    const beats = this.phase === 1 ? [0.55, 0.36, 0.8] : this.phase === 2 ? [0.5, 0.32, 0.32, 0.85] : [0.45, 0.28, 0.28, 0.62, 0.28];
    for (const [i, wait] of beats.entries()) {
      const last = i === beats.length - 1;
      this.track = 8; this.rig.pose(afloat(SWORD.thrustWind), wait * 0.6);
      yield* this.hold(wait - 0.24);
      this.drum(i, last ? 0.8 : 1.1); this.glint(true, this.look.spearTip.getWorldPosition(v3()));
      yield* this.hold(0.2); this.track = 0; yield 0.04;
      this.rig.pose(afloat(SWORD.thrust), 0.08, outCubic);
      this.smear(this.look.spearButt, this.look.spearTip, 0.2, BLUE);
      this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.3 });
      yield* this.rush(this.forward(), last ? 4 : 2, 0.1);
      const a = this.feet(); a.y += 1.1; const b = a.clone().addScaledVector(this.forward(), 3.4);
      this.ctx.fx.lightning(a, b, { color: BLUE, width: 0.18, seconds: 0.18, branches: 2 });
      this.ctx.actors.damageLine(this.team, a, b, 0.55, this.blow(last ? 1.15 : 0.75, { push: last ? 9 : 4 }, this.forward()));
      yield* this.hold(0.1);
    }
    if (this.phase > 1) this.skyBolt(this.arena.ground(this.pos.clone().addScaledVector(this.forward(), 3)), 0.55, 2.4, 1);
    yield* this.hold(this.parried ? 1.1 : 0.75);
    this.spearHeld = false;
  }

  /** One slow turn with both sleeves out, then the same turn again, faster. */
  private *sleeve(): Script {
    this.parried = false;
    for (let n = 0; n < (this.phase > 1 ? 2 : 1); n++) {
      const wait = n ? 0.5 : 0.7;
      this.track = 6;
      this.rig.pose({ ...OPEN, chest: [0, -50, 0], spine: [0, -20, 0], armL: [70, 0, -40], armR: [60, 0, 80], foreL: [10, 0, 0], foreR: [10, 0, 0] }, wait * 0.8);
      this.warnCircle(this.feet(), 4.3, wait);
      yield* this.hold(wait - 0.24); this.glint(true, this.centre()); yield* this.hold(0.24);
      this.track = 0; this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 1.2 });
      this.rig.pose({ ...OPEN, armL: [20, 0, -88], armR: [20, 0, 88], foreL: [4, 0, 0], foreR: [4, 0, 0] }, 0.1);
      const from = this.yaw; let hit = false;
      for (let t = 0; t < 0.4;) {
        const dt = yield; t += dt; this.halt(dt); this.yaw = from + (t / 0.4) * TAU;
        if (!hit && t > 0.06) { hit = true; for (const r of [0, 2.1, 4.2]) this.ctx.fx.slash(this.centre(), dirOf(from + r), { color: BLUE, size: 4.2, roll: 0, seconds: 0.35 }); const c = this.feet(); c.y += 1; this.ctx.actors.damageArea(this.team, c, 4, this.blow(1, { push: 8 })); }
      }
      this.yaw = from;
    }
    this.rig.pose({}, 0.4);
    yield* this.hold(this.parried ? 1.2 : 0.85);
  }

  /** The spear leaves her hand and stays where it lands, humming. */
  private *throwRod(): Script {
    const n = this.phase === 1 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      this.spearHeld = true; this.track = 7;
      this.rig.pose(THROW, 0.35);
      yield* this.hold(0.42);
      const t = this.target, at = this.arena.ground(v3(t.pos.x + t.vel.x * 0.3, 0, t.pos.z + t.vel.z * 0.3)); this.arena.clamp(at, 2);
      this.glint(false, this.look.spearTip.getWorldPosition(v3()));
      this.warnCircle(at, 2.2, 0.55);
      yield* this.hold(0.38);
      this.rig.pose(STRIKE, 0.1, outCubic); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 1.4 });
      this.spearGone = true;
      this.ctx.fx.lightning(this.centre(), v3(at.x, at.y + 1, at.z), { color: BLUE, width: 0.25, seconds: 0.2 });
      yield 0.17;
      this.strikeFx(at); this.ctx.audio.sfx('thunder', { at, volume: 0.7 }); this.ctx.cam.shake(0.25);
      this.blast(v3(at.x, at.y + 0.8, at.z), 2.2, 1.1);
      this.plant(at);
      yield* this.hold(0.35); this.spearGone = false;
    }
    this.spearHeld = false;
    yield* this.hold(0.45);
    if (this.phase > 1 && this.rods.length > 1 && Math.random() < 0.6) yield* this.discharge();
  }
  private plant(at: THREE.Vector3): Rod {
    const old = this.rods;
    if (old.length >= 5) this.ctx.actors.remove(old[0]);
    const r = this.ctx.actors.spawn('raijuna-rod', at) as Rod; r.owner = this; return r;
  }

  /** Lightning runs from rod to rod and back to her. */
  private *discharge(): Script {
    while (this.rods.length < 2) { const p = this.around(Math.random() * TAU, 5 + Math.random() * 3); this.arena.clamp(p, 3); this.plant(this.arena.ground(p)); }
    this.rig.pose(CONDUCT, 0.35); this.track = 2;
    this.ctx.audio.sfx('charge', { at: this.pos, pitch: 1.4 });
    const rods = this.rods, spots = rods.map((r) => r.pos.clone()), last = spots.length - 1;
    for (const r of rods) r.hum(1.1);
    for (let i = 0; i <= last; i++) for (let j = i + 1; j <= last; j++) if (j === i + 1 || (i === 0 && j === last) || this.phase === 3) this.hazard(this.lane(spots[i], spots[j], 1.05));
    this.hazard(this.lane(this.feet(), spots[last], 1.05));
    for (let i = 0; i < 4; i++) { this.drum(i * 2, 0.9 + i * 0.1); yield* this.hold(0.26); }
    this.rig.pose(STRIKE, 0.12, outCubic);
    yield* this.hold(0.9);
  }

  /** Every lit drum is a ring along the ground. Jump on the beat. */
  private *drumroll(): Script {
    const songs = [[0.62, 0.62, 0.62], [0.62, 0.62, 0.42, 0.62], [0.6, 0.44, 0.44, 0.78, 0.44]], song = songs[this.phase - 1], c = this.feet();
    this.rig.pose(CONDUCT, 0.4); this.track = 2; this.steady = this.phase === 3;
    // She counts it in first, so the rhythm can be learned before it hurts.
    for (let i = 0; i < 3; i++) { this.drum(i, 1.5); yield* this.hold(0.36); }
    for (const [i, wait] of song.entries()) {
      this.rig.pose(STRIKE, 0.1, outCubic); this.drum(i + 3, 0.8);
      this.ctx.audio.sfx('thunder', { at: this.pos, volume: 0.55, pitch: 0.8 + i * 0.08 }); this.ctx.cam.shake(0.2);
      this.hazard(this.wave(c, { radius: 20, speed: 12.5, k: 0.85, hit: { push: 6 } }));
      yield* this.hold(wait * 0.45); this.rig.pose(CONDUCT, wait * 0.45); yield* this.hold(wait * 0.55);
    }
    this.steady = false;
    this.rig.pose({}, 0.4);
    yield* this.hold(0.9);
  }

  /** Bolts walk after the player. The last one lands where they are heading. */
  private *chase(): Script {
    this.rig.pose({ ...CONDUCT, armL: WAIT.armL, foreL: WAIT.foreL }, 0.3);
    const n = 4 + this.phase * 2;
    for (let i = 0; i < n; i++) {
      const t = this.target, final = i === n - 1, lead = final ? 0.75 : 0.15, p = v3(t.pos.x + t.vel.x * lead, 0, t.pos.z + t.vel.z * lead);
      this.arena.clamp(p, 1); this.skyBolt(this.arena.ground(p), 0.7, final ? 2.8 : 1.8, final ? 1.2 : 0.8);
      this.drum(i, 1.2);
      yield* this.hold(this.phase === 3 ? 0.26 : 0.36);
    }
    yield* this.hold(1.1);
  }

  /** Slow pearls of ball lightning that follow, and can be struck back out of the air. */
  private *pearls(): Script {
    this.rig.pose(OPEN, 0.3); this.track = 5;
    yield* this.hold(0.3);
    const n = 3 + this.phase;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.4, f = this.forward(), dir = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(this.side(f), Math.sin(a)).setY(0.25).normalize();
      this.ctx.audio.sfx('zap', { at: this.pos, pitch: 1.5, volume: 0.5 }); this.drum(i, 1.4);
      this.fire({ pos: this.centre().addScaledVector(dir, 0.8), vel: dir.multiplyScalar(7.5), radius: 0.38, life: 5, k: 0.7, homing: { target: this.target, rate: 1.7 }, mesh: new THREE.Mesh(pearlGeometry, pearlMaterial), hit: { push: 3 },
        onUpdate: (p) => { if (Math.random() < 0.3) this.ctx.fx.burst(p.pos, { color: BLUE, count: 2, speed: 2, size: 0.06, seconds: 0.25 }); },
        onHit: (p) => { this.ctx.fx.explosion(p.pos, { color: DEEP, radius: 1.1, seconds: 0.3 }); this.ctx.audio.sfx('zap', { at: p.pos }); } });
      yield* this.hold(0.2);
    }
    yield* this.hold(1);
  }

  /** Up out of sight, a shadow on the floor, then straight down. */
  private *dive(): Script {
    this.spearHeld = true; this.steady = true;
    this.rig.pose(CONDUCT, 0.25); this.ctx.audio.sfx('charge', { at: this.pos });
    yield* this.hold(0.4);
    this.hover = 11; this.ctx.audio.sfx('dash', { at: this.pos, pitch: 0.8 });
    this.ctx.fx.lightning(this.pos.clone(), v3(this.pos.x, this.pos.y + 11, this.pos.z), { color: BLUE, width: 0.3, seconds: 0.25 });
    for (let t = 0; t < 0.6;) { const dt = yield; t += dt; this.vel.x = (this.target.pos.x - this.pos.x) * 4; this.vel.z = (this.target.pos.z - this.pos.z) * 4; }
    const at = this.arena.ground(this.target.pos.clone().addScaledVector(this.target.vel, 0.2)); this.arena.clamp(at, 2);
    this.warnCircle(at, 3.4, 0.7); this.glint(false, this.centre());
    yield* this.hold(0.62);
    this.rig.pose({ ...STRIKE, armR: [70, 0, -10], handR: [-160, 0, 0] }, 0.08);
    this.hover = 0.1; this.pos.set(at.x, at.y + 0.6, at.z); this.vel.set(0, 0, 0);
    yield 0.08;
    this.strikeFx(at, 18, true); this.ctx.audio.sfx('thunder', { at }); this.ctx.cam.shake(0.6); this.ctx.post.impact(0.5);
    this.blast(v3(at.x, at.y + 0.8, at.z), 3.4, 1.4, { lift: 6 });
    this.hazard(this.wave(at, { radius: 11, speed: 12, k: 0.7 }));
    if (this.phase > 1) for (let i = 0; i < 6; i++) { const d = dirOf((i / 6) * TAU); this.hazard(this.lane(at.clone().addScaledVector(d, 2), at.clone().addScaledVector(d, 13), 0.85, 0.8, 0.55)); }
    this.steady = false;
    yield* this.hold(1.25);
    this.hover = 0.75; this.spearHeld = false;
    yield* this.hold(0.3);
  }

  /** Two walls of lightning make an aisle, and she comes down it, again and again. */
  private *aisle(): Script {
    this.steady = true;
    const passes = this.phase === 3 ? 3 : 2;
    for (let n = 0; n < passes; n++) {
      const d = this.facing(this.target.pos), s = this.side(d), c = this.feet();
      this.spearHeld = true; this.track = 0; this.yaw = Math.atan2(-d.x, -d.z);
      this.rig.pose(afloat(SWORD.thrustWind), 0.4);
      for (const k of [-1, 1]) this.hazard(this.lane(c.clone().addScaledVector(s, 3.2 * k), c.clone().addScaledVector(s, 3.2 * k).addScaledVector(d, 22), 0.9, 0.7, 0.5));
      for (let i = 0; i < 3; i++) { this.drum(i * 3, 0.9); yield* this.hold(0.3); }
      this.warnLine(c, d, 20, 1.3, 0.55); this.glint(true, this.look.spearTip.getWorldPosition(v3()));
      yield* this.hold(0.55);
      this.rig.pose(afloat(SWORD.thrust), 0.08, outCubic);
      this.smear(this.look.spearButt, this.look.spearTip, 0.5, BLUE); this.ctx.audio.sfx('dash', { at: this.pos }); this.ctx.audio.sfx('thunder', { at: this.pos, volume: 0.5 });
      let hit = false;
      const from = this.centre();
      yield* this.rush(d, 19, 0.34, () => { if (!hit && this.distTo(this.target) < 1.7) { hit = true; this.ctx.actors.damageArea(this.team, this.centre(), 1.8, this.blow(1.2, { push: 9 }, d)); } });
      this.ctx.fx.lightning(from, this.centre(), { color: BLUE, width: 0.4, seconds: 0.3, branches: 5 });
      yield* this.hold(0.35);
    }
    this.steady = false; this.spearHeld = false;
    yield* this.hold(1);
  }

  protected *surge(phase: number): Script {
    // Rods fall in a ring and answer each other across it.
    const n = phase === 2 ? 4 : 5, turn = Math.random() * TAU;
    this.rig.pose(CONDUCT, 0.3);
    for (const r of this.rods) this.ctx.actors.remove(r);
    for (let i = 0; i < n; i++) { const at = this.arena.at(turn + (i / n) * TAU, 11); this.warnCircle(at, 1.8, 0.6); this.later(0.6, () => { this.strikeFx(at); this.ctx.audio.sfx('thunder', { at, volume: 0.6 }); this.blast(at, 1.8, 0.8); this.plant(at); }); this.drum(i); yield* this.hold(0.22); }
    yield* this.hold(0.75);
    yield* this.discharge();
  }

  /**
   * The Wedding Bells. The whole floor becomes the storm. Only the ground around a rod is safe, and every
   * thunderclap burns out the rod that sheltered you.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, claps = 3, turn = Math.random() * TAU;
    for (const r of this.rods) ctx.actors.remove(r);
    this.warp(arena.centre.clone()); this.hover = 5.5;
    this.rig.pose(CONDUCT, 0.6); this.spinRate = 5; this.haloSize = 2.4; this.aura.strength = 1.6;
    ctx.post.domain(DEEP, 0.6); ctx.audio.sfx('domain', { at: this.pos });
    const rods: Rod[] = [], field = this.zone(arena.centre, arena.radius, 'storm', BLUE), safe: ReturnType<Boss['zone']>[] = [];
    try {
      for (let i = 0; i < claps + 1; i++) { const at = arena.at(turn + (i / (claps + 1)) * TAU, 9.5); this.strikeFx(at); ctx.audio.sfx('thunder', { at, volume: 0.5 }); const r = this.plant(at); r.sacred = true; rods.push(r); const z = this.zone(at, 2.7, 'safe', 0xd6ecff); z.power = 1; safe.push(z); yield* this.hold(0.3); }
      this.say('Stand by the spears, beloved. Or do not.', 2.6);
      for (let n = 0; n < claps; n++) {
        const charge = n ? 2.5 : 2.9;
        for (let t = 0, k = 0; t < charge;) {
          const dt = yield; t += dt; this.halt(dt); field.power = 0.25 + 0.6 * (t / charge);
          if (t > (k + 1) * (charge / 8)) { this.drum(k, 0.8 + k * 0.08); k++; if (k > 5) ctx.cam.shake(0.15); }
        }
        // The clap. Judged by where the feet are, once.
        const p = this.target.pos, home = safe.findIndex((z, i) => rods[i].alive && Math.hypot(p.x - z.at.x, p.z - z.at.z) < z.radius);
        for (let i = 0; i < 10; i++) this.strikeFx(arena.random(), 18);
        this.strikeFx(arena.centre, 22, true);
        ctx.audio.sfx('nuke', { at: this.pos, volume: 0.8 }); ctx.audio.sfx('thunder', { at: this.pos }); ctx.post.flash(0xbfe0ff, 0.8, 0.4); ctx.cam.shake(1, 0.7); field.power = 1.4;
        if (home < 0) this.target.takeDamage({ ...this.blow(2, { parry: false, lift: 6, status: { kind: 'shock', seconds: 3, power: 3 } }, v3()), kind: 'rite' });
        else { const at = rods[home].pos.clone(); ctx.fx.lightning(v3(at.x, at.y + 16, at.z), v3(at.x, at.y + 1.8, at.z), { color: 0xffffff, width: 0.5, seconds: 0.4, branches: 6 }); rods[home].burnOut(); safe[home].power = 0; }
        yield* this.hold(0.55); field.power = 0.25;
      }
      this.hover = 0.1; this.haloSize = 1.35; this.spinRate = 0.1;
      this.rig.pose(this.staggerPose, 0.5); this.steady = false;
      this.say('...Not one of you ever stays.', 2.5);
      ctx.post.domain(null);
      this.drop(field); for (const z of safe) this.drop(z);
      yield* this.hold(3);
    } finally { ctx.post.domain(null); this.spinRate = 1.1; this.haloSize = 1.35; this.hover = 0.75; this.aura.strength = 1; for (const r of rods) if (r.alive) ctx.actors.remove(r); }
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const { halo, drums, skins, spear } = this.look, f = this.forward(_f), chest = this.rig.bone.chest.getWorldPosition(_c), t = this.ctx.time;
    this.spin += dt * this.spinRate;
    if (this.alive) halo.visible = this.root.visible;
    _a.copy(chest).addScaledVector(f, -0.42).setY(chest.y + 0.28 + Math.sin(t * 0.9) * 0.05);
    if (halo.position.distanceTo(_a) > 3) halo.position.copy(_a); else halo.position.lerp(_a, 1 - Math.exp(-14 * dt));
    halo.rotation.set(0, this.yaw, 0); halo.rotateZ(this.spin);
    halo.scale.setScalar(halo.scale.x + (this.haloSize - halo.scale.x) * (1 - Math.exp(-4 * dt)));
    drums.forEach((d, i) => { this.beat[i] = Math.max(0, this.beat[i] - dt * 2.6); const k = 1 + this.beat[i] * 0.45; d.scale.set(k, k, 1); d.rotation.z = -this.spin; skins[i].scale.setScalar(1 + this.beat[i] * 0.7); });

    spear.visible = this.root.visible && !this.spearGone && this.alive;
    if (this.spearHeld) {
      const h = this.rig.bone.handR;
      h.getWorldPosition(_a); _b.set(0, 0, -1).transformDirection(h.matrixWorld);
      spear.position.lerp(_a, 1 - Math.exp(-30 * dt)); spear.quaternion.slerp(_q.setFromUnitVectors(_y, _b), 1 - Math.exp(-26 * dt));
    } else {
      _b.crossVectors(f, _y);
      spear.position.lerp(_a.copy(this.pos).addScaledVector(_b, 0.85).addScaledVector(f, 0.1).setY(this.pos.y + 1.25 + Math.sin(t * 1.4) * 0.08), 1 - Math.exp(-9 * dt));
      spear.quaternion.slerp(_q.setFromUnitVectors(_y, _a.set(_b.x * 0.16, 1, _b.z * 0.16).normalize()), 1 - Math.exp(-7 * dt));
    }
    spear.updateMatrixWorld(true);
    this.body.position.y = Math.sin(t * 1.1) * 0.07;
    if (this.alive && this.root.visible && (this.crackle -= dt) <= 0) {
      this.crackle = (this.fighting ? 0.34 : 0.9) / this.phase * (0.5 + Math.random());
      const a = Math.random() * TAU, r = 1.05 * halo.scale.x, p = _a.set(Math.sin(a) * r, Math.cos(a) * r, 0).applyQuaternion(halo.quaternion).add(halo.position).clone();
      this.ctx.fx.lightning(p, Math.random() < 0.5 ? this.centre() : v3(p.x + (Math.random() - 0.5) * 2, p.y - 1.2, p.z + (Math.random() - 0.5) * 2), { color: BLUE, width: 0.045, seconds: 0.12, branches: 1 });
    }
  }
}
const _f = v3(), _c = v3(), _a = v3(), _b = v3(), _y = v3(0, 1, 0), _q = new THREE.Quaternion();
const pearlGeometry = new THREE.IcosahedronGeometry(0.3, 1), pearlMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(BLUE).multiplyScalar(2) });

/** A spear standing in the ground. It can be cut down, which breaks the circuit. */
export class Rod extends Minion {
  /** Shelters of the final storm cannot be destroyed by hand. */
  sacred = false;
  private charge = 0; private spark = 0;
  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'raijuna-rod', at, { hp: 70, radius: 0.35, height: 2.2, speed: 0, damage: 0, poise: 999, weight: 1, xp: 0, ash: 0 });
    this.corpseTime = 0.05; this.flying = true;
    const m = new THREE.Mesh(rodGeometry(), rodMaterial); m.rotation.set(Math.PI + 0.12, 0, 0.1); m.position.y = 1.3; m.castShadow = true;
    this.root.add(m);
  }
  hum(seconds: number) { this.charge = seconds; }
  burnOut() { this.ctx.fx.explosion(this.centre(), { color: BLUE, radius: 1.6, seconds: 0.4 }); this.ctx.audio.sfx('shatter', { at: this.pos }); this.alive = false; this.ctx.actors.remove(this); }
  takeDamage(d: Parameters<Minion['takeDamage']>[0]) { return this.sacred ? 0 : super.takeDamage(d); }
  protected animate(dt: number) {
    this.vel.set(0, 0, 0); this.charge = Math.max(0, this.charge - dt);
    if ((this.spark -= dt) <= 0) {
      this.spark = this.charge > 0 || this.sacred ? 0.07 : 0.7;
      const top = v3(this.pos.x, this.pos.y + 2.2, this.pos.z);
      this.ctx.fx.lightning(top, v3(top.x + (Math.random() - 0.5) * 1.6, top.y + (Math.random() - 0.7) * 1.8, top.z + (Math.random() - 0.5) * 1.6), { color: BLUE, width: 0.05, seconds: 0.12, branches: 1 });
    }
  }
  protected onDeath() { this.ctx.fx.burst(this.centre(), { color: BLUE, count: 24, speed: 7, seconds: 0.5 }); this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 1.2 }); }
}
let sharedRod: THREE.BufferGeometry | null = null;
/** All rods share one geometry, coloured by plain vertex colours. */
function rodGeometry(): THREE.BufferGeometry {
  if (!sharedRod) { sharedRod = sculptSpear().build(); sharedRod.setAttribute('color', sharedRod.getAttribute('aColor')); }
  return sharedRod;
}
const rodMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
