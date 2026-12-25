import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { DungeonBoss } from './dungeonboss';
import { Model, blueprint } from './model';
import { Drift, Feet, damp, ease, floorAt, noise1, reach, settle } from './motion';
import { Sculpt, blob, box, loft, sheet, shell, taper, tube, type V3 } from './sculpt';

type Side = 'L' | 'R';
type Blade = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
type Bone = 'hips' | 'chest' | 'neck' | 'head' | 'heart' | 'halo' | 'staff' | `blade${Blade}` | `door${Side}` | `arm${Side}` | `fore${Side}` | `hand${Side}` | `thigh${Side}` | `shin${Side}` | `foot${Side}` | 'cape1' | 'cape2' | 'cape3' | 'tab';
const IRON = 0x34373d, DARK = 0x17181d, RUST = 0x5a3626, BONE = 0xcabfa9, GHOST = 0x4ff0d0;
const ARM = 0.92, FORE = 0.95, THIGH = 1.0, SHIN = 1.02;
const BLADES = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** A penitent sealed in his own iron maiden. Something in the cage still keeps the vow. */
const print = () => blueprint('ironpilgrim', () => {
  const s = new Sculpt<Bone>().bone('hips', null, 0, 2.02, 0).bone('chest', 'hips', 0, 0.35, 0).bone('neck', 'chest', 0, 1.02, -0.1).bone('head', 'neck', 0, 0.12, -0.05).bone('heart', 'chest', 0, 0.42, 0)
    .bone('halo', 'chest', 0, 1.0, 0.62).bone('staff', null, 0, 2, 0).bone('doorL', 'chest', -0.5, 0.42, -0.2).bone('doorR', 'chest', 0.5, 0.42, -0.2)
    .bone('cape1', 'chest', 0, 0.95, 0.42).bone('cape2', 'cape1', 0, -0.95, 0.1).bone('cape3', 'cape2', 0, -0.95, 0.08).bone('tab', 'hips', 0, -0.05, -0.34);
  for (const i of BLADES) { const a = (i / 8) * Math.PI * 2; s.bone(`blade${i}`, 'halo', Math.sin(a) * 0.82, Math.cos(a) * 0.82, 0); }
  for (const [k, x] of [['L', -1], ['R', 1]] as const) {
    s.bone(`arm${k}`, 'chest', x * 0.72, 0.86, 0).bone(`fore${k}`, `arm${k}`, 0, -ARM, 0).bone(`hand${k}`, `fore${k}`, 0, -FORE, 0);
    s.bone(`thigh${k}`, 'hips', x * 0.27, -0.06, 0).bone(`shin${k}`, `thigh${k}`, 0, -THIGH, 0).bone(`foot${k}`, `shin${k}`, 0, -SHIN, 0);
  }
  s.add('hips', loft([{ y: -0.22, rx: 0.3, rz: 0.26 }, { y: 0.05, rx: 0.4, rz: 0.32 }, { y: 0.3, rx: 0.3, rz: 0.25 }], 8), { c: DARK, c2: IRON });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; s.add('hips', shell([0.48, 0.5, 0.44], [a - 0.42, a + 0.42], [-1.05, 0.1], 0.12, [2, 2]), { c: i % 2 ? IRON : RUST, c2: DARK, at: [0, 0.12, 0] }); }
  // The cage: ribs of a coffin, with a soul for a lamp.
  s.add('chest', loft([{ y: -0.08, rx: 0.3, rz: 0.24 }, { y: 0.02, rx: 0.42, rz: 0.32 }], 8), { c: IRON, c2: DARK });
  s.add('chest', shell([0.62, 0.62, 0.48], [Math.PI * 0.42, Math.PI * 1.58], [-0.85, 0.95], 0.08, [7, 4]), { c: IRON, c2: DARK, at: [0, 0.42, 0] });
  for (const a of [1.15, 0.8, 0.45, 0.12]) s.pair('doorL', 'doorR', tube([-0.8, -0.4, 0, 0.4, 0.85].map((b): V3 => [Math.sin(a) * Math.cos(b) * 0.63 - 0.5, Math.sin(b) * 0.62, -Math.cos(a) * Math.cos(b) * 0.5 + 0.2]), 0.036, 5), { c: IRON, c2: RUST });
  for (const y of [-0.3, 0.05, 0.38]) s.pair('doorL', 'doorR', tube([1.2, 0.8, 0.45, 0.06].map((a): V3 => [Math.sin(a) * 0.63 * Math.cos(y) - 0.5, y, -Math.cos(a) * 0.5 * Math.cos(y) + 0.2]), 0.028, 4), { c: RUST });
  s.pair('doorL', 'doorR', taper(0.24, 0.035, 0.003, { sides: 4 }), { c: IRON, c2: BONE, at: [-0.22, 0.05, -0.06], rot: [1.57, 0, 0] });
  s.add('heart', blob(0.19, 0.24, 0.17, { rough: 0.35 }), { c: 0x18a08a, c2: GHOST, glow: 1.5 });
  for (let i = 0; i < 5; i++) { const a = i * 1.257; s.add('heart', tube([[Math.sin(a) * 0.12, 0.05, Math.cos(a) * 0.1], [Math.sin(a) * 0.3, 0.2 * Math.sin(i * 2), Math.cos(a) * 0.24], [Math.sin(a) * 0.52, 0.42 * Math.cos(i * 3), Math.cos(a) * 0.36]], [0.035, 0.02, 0.006], 4), { c: 0x0c4a42, c2: GHOST, glow: 0.4 }); }
  s.add('heart', loft([{ y: -0.02, rx: 0.05, rz: 0.04, z: -0.15 }, { y: 0.07, rx: 0.09, rz: 0.06, z: -0.15 }, { y: 0.16, rx: 0.05, rz: 0.04, z: -0.13 }], 7), { c: BONE });
  s.pair('heart', 'heart', blob(0.022, 0.028, 0.02, { rough: 0 }), { c: 0x020505, at: [0.035, 0.09, -0.205] });
  s.add('chest', loft([{ y: 0.86, rx: 0.5, rz: 0.4 }, { y: 1.0, rx: 0.42, rz: 0.34 }, { y: 1.1, rx: 0.18 }], 8), { c: IRON, c2: DARK });
  s.pair('chest', 'chest', shell([0.42, 0.36, 0.42], [-0.6, 3.6], [-0.35, 1.3], 0.16, [6, 3]), { c: IRON, c2: RUST, at: [0.68, 0.86, 0] });
  s.pair('chest', 'chest', shell([0.36, 0.34, 0.36], [-0.4, 3.4], [-0.75, -0.2], 0.16, [6, 1]), { c: DARK, c2: IRON, at: [0.74, 0.8, 0] });
  for (const [x, l, z] of [[0.62, 0.42, 0.12], [0.82, 0.34, -0.06], [0.95, 0.26, 0.1]] as const) s.pair('chest', 'chest', taper(l, 0.045, 0.004, { sides: 4 }), { c: IRON, c2: BONE, at: [x, 1.12 - (x - 0.62) * 0.4, z], rot: [0.1, 0, -(x - 0.45) * 0.9] });
  // Tall penitent's helm, welded shut, one slit of light and three tears under it.
  s.add('neck', taper(0.3, 0.16, 0.13, { sides: 7 }), { c: DARK, at: [0, -0.1, 0] });
  s.add('head', loft([{ y: -0.16, rx: 0.17, rz: 0.2, z: -0.05 }, { y: 0.02, rx: 0.23, rz: 0.25, z: -0.02 }, { y: 0.3, rx: 0.22, rz: 0.24 }, { y: 0.72, rx: 0.145, rz: 0.16, z: 0.07 }, { y: 1.12, rx: 0.06, rz: 0.07, z: 0.2 }, { y: 1.34, rx: 0.004, z: 0.31 }], 8), { c: IRON, c2: DARK });
  s.add('head', taper(0.72, 0.03, 0.02, { sides: 4 }), { c: RUST, at: [0, -0.1, -0.265], rot: [0.19, 0, 0] });
  s.add('head', box(0.34, 0.032, 0.05), { c: GHOST, glow: 2, at: [0, 0.16, -0.225] }); for (const [x, l] of [[-0.09, 0.13], [0, 0.2], [0.09, 0.13]] as const) s.add('head', taper(-l, 0.013, 0.003, { sides: 4 }), { c: GHOST, glow: 1.4, at: [x, 0.12, -0.262 + Math.abs(x) * 0.25] });
  for (let i = 0; i < 5; i++) s.pair('head', 'head', blob(0.022, 0.022, 0.022, { detail: 0 }), { c: BONE, at: [0.17 - i * 0.012, 0.3 + i * 0.14, -0.16 + i * 0.045] });
  s.add('head', tube([[-0.2, -0.06, -0.12], [0, -0.13, -0.27], [0.2, -0.06, -0.12]], 0.03, 4), { c: RUST });
  // Wheel of swords.
  s.add('halo', tube(Array.from({ length: 17 }, (_, i): V3 => [Math.sin((i / 16) * 6.2832) * 0.8, Math.cos((i / 16) * 6.2832) * 0.8, 0]), 0.045, 5), { c: RUST, c2: IRON });
  s.add('halo', tube(Array.from({ length: 13 }, (_, i): V3 => [Math.sin((i / 12) * 6.2832) * 0.36, Math.cos((i / 12) * 6.2832) * 0.36, 0]), 0.032, 4), { c: IRON });
  for (const i of BLADES) {
    const a = (i / 8) * Math.PI * 2;
    s.add('halo', taper(0.46, 0.022, 0.022, { sides: 4 }), { c: IRON, at: [Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0], rot: [0, 0, -a] });
    s.add(`blade${i}`, taper(0.92, 0.085, 0.004, { sides: 4, flat: 0.25 }), { c: IRON, c2: 0xaab4bc, rot: [0, 0, -a] });
    s.add(`blade${i}`, taper(0.66, 0.016, 0.003, { sides: 4 }), { c: GHOST, glow: 1.1, at: [0, 0, -0.026], rot: [0, 0, -a] });
    s.add(`blade${i}`, box(0.26, 0.05, 0.06), { c: RUST, rot: [0, 0, -a] });
  }
  s.pair('armL', 'armR', taper(-ARM, 0.17, 0.12, { sides: 7, bulge: 0.02 }), { c: DARK, c2: IRON });
  s.pair('armL', 'armR', shell([0.2, 0.28, 0.2], [-1.9, 1.9], [-0.9, 0.9], 0.15, [5, 2]), { c: IRON, c2: RUST, at: [0, -0.52, 0] });
  s.pair('foreL', 'foreR', loft([{ y: 0.12, rx: 0.13 }, { y: -0.05, rx: 0.17 }, { y: -0.4, rx: 0.2 }, { y: -0.85, rx: 0.13 }, { y: -0.92, rx: 0.19 }], 7), { c: DARK, c2: IRON });
  s.pair('foreL', 'foreR', taper(0.4, 0.07, 0.004, { sides: 4, flat: 0.5 }), { c: IRON, c2: BONE, at: [0, -0.06, 0.12], rot: [0.55, 0, 0] });
  s.pair('handL', 'handR', loft([{ y: 0, rx: 0.09, rz: 0.08 }, { y: -0.12, rx: 0.15, rz: 0.1 }, { y: -0.24, rx: 0.13, rz: 0.09 }], 6), { c: DARK, c2: IRON });
  for (let i = 0; i < 4; i++) s.pair('handL', 'handR', tube([[-0.1 + i * 0.066, -0.2, 0], [-0.1 + i * 0.066, -0.34, -0.03], [-0.09 + i * 0.06, -0.38, -0.13]], [0.036, 0.033, 0.018], 5), { c: IRON });
  s.pair('thighL', 'thighR', taper(-THIGH - 0.04, 0.2, 0.14, { sides: 7, bulge: 0.03 }), { c: DARK, c2: IRON });
  s.pair('thighL', 'thighR', shell([0.24, 0.44, 0.24], [-1.7, 1.7], [-0.9, 0.7], 0.14, [4, 2]), { c: IRON, c2: DARK, at: [0, -0.42, 0] });
  s.pair('shinL', 'shinR', loft([{ y: 0.12, rx: 0.13 }, { y: -0.1, rx: 0.19 }, { y: -0.5, rx: 0.18 }, { y: -SHIN + 0.04, rx: 0.12 }], 7), { c: IRON, c2: DARK });
  s.pair('shinL', 'shinR', loft([{ y: -0.12, rx: 0.1 }, { y: 0.05, rx: 0.13 }, { y: 0.24, rx: 0.02, z: -0.05 }], 5), { c: IRON, c2: BONE, at: [0, 0.02, -0.14] });
  s.pair('footL', 'footR', loft([{ y: -0.12, rx: 0.17, rz: 0.3, z: -0.12 }, { y: 0.02, rx: 0.14, rz: 0.2, z: -0.05 }, { y: 0.12, rx: 0.1 }], 7), { c: DARK, c2: IRON });
  s.soft(['cape1', 'cape2', 'cape3'], sheet(1.0, 1.7, 2.75, { cols: 6, rows: 8, torn: 0.16, curve: 0.3, seed: 6 }), { c: 0x2b1519, c2: 0x0a070a });
  s.add('tab', sheet(0.44, 0.36, 1.35, { cols: 3, rows: 5, torn: 0.2, seed: 4 }), { c: 0x3a171c, c2: 0x12090c }); s.add('tab', tube(Array.from({ length: 10 }, (_, i): V3 => [Math.sin((i / 10) * 6.6) * 0.11, -0.55 + Math.cos((i / 10) * 6.6) * 0.11, -0.03]), [0.022, 0.018, 0.012, 0.004, 0.004, 0.012, 0.018, 0.022], 4), { c: GHOST, glow: 0.8 });
  // Pilgrim's staff grown into a glaive, a votive lamp hung below the blade.
  s.add('staff', taper(4.1, 0.05, 0.05, { sides: 6 }), { c: RUST, c2: DARK, at: [0, -1.7, 0] });
  s.add('staff', tube([[0, 2.3, 0], [0, 2.75, -0.1], [0, 3.2, -0.06], [0, 3.75, 0.26]], [0.05, 0.22, 0.17, 0.004], 4, 0.16), { c: IRON, c2: 0xb9c2c8 });
  s.add('staff', tube([[0, 2.42, -0.16], [0, 2.78, -0.31], [0, 3.22, -0.22], [0, 3.68, 0.16]], [0.012, 0.022, 0.018, 0.004], 4), { c: GHOST, glow: 1.3 });
  s.add('staff', tube([[0, 2.3, 0.02], [0, 2.42, 0.3], [0, 2.24, 0.44]], [0.045, 0.035, 0.012], 5), { c: IRON }); s.add('staff', loft([{ y: 1.84, rx: 0.1 }, { y: 1.9, rx: 0.13 }, { y: 2.1, rx: 0.1 }, { y: 2.2, rx: 0.02 }], 6), { c: 0x12665a, c2: GHOST, glow: 1.4, at: [0, 0, 0.44] });
  return s.build();
});

/** Slow, exact and long-armed while the cage is shut. Then the doors open and the swords come off the wheel. */
export class Ironpilgrim extends DungeonBoss {
  protected readonly title = { name: 'The Iron Pilgrim', title: 'Penance Without End' };
  protected accent = GHOST;
  private m = new Model<Bone>(print(), 0x2f7d70, GHOST);
  private feet = new Feet([{ x: -0.34, z: 0, group: 0 }, { x: 0.34, z: 0, group: 1 }], { stride: 1.25, seconds: 0.5, lift: 0.32, onStep: (at) => { this.ctx.audio.sfx('guard', { at, volume: 0.22, pitch: 0.4 }); } });
  private drift = new Drift();
  private open = 0; private kneel = 0; private spinRate = 0.3; private wheel = 0; private stomp = 0;
  /** Staff pose: hand height, forward reach, sideways angle and pitch of the pole. */
  private grip = { x: 0.95, y: 1.9, z: -0.35, pitch: 0, yaw: 0 }; private aimGrip = { ...this.grip }; private gripRate = 7;
  /** Blades that have left the wheel, in world space. */
  private loose = BLADES.map(() => ({ out: 0, at: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0) }));
  private hand = new THREE.Vector3(); private pole = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'ironpilgrim', at, { hp: 600, radius: 0.85, height: 3.9, speed: 2.4, damage: 22, poise: 150, weight: 1, xp: 210, ash: 110 }, o);
    this.wear(this.m);
  }
  private rest() { this.stance(0.95, 1.9, -0.35, 0, 0, 7); }
  private stance(x: number, y: number, z: number, pitch: number, yaw: number, rate: number) { Object.assign(this.aimGrip, { x, y, z, pitch, yaw }); this.gripRate = rate; }

  protected moves(d: number) {
    const two = this.phase === 2;
    return [
      { id: 'thrust', weight: d > 2.5 && d < 7.5 ? 3 : 0, make: () => this.thrust() },
      { id: 'arc', weight: d < 5.5 ? 3 : 0, make: () => this.arc() },
      { id: 'stomp', weight: d < 4 ? 2 : 0, make: () => this.quake() },
      { id: 'wheel', weight: !two && d > 5 ? 3 : 0, make: () => this.wheelThrow(), rest: 1.2 },
      { id: 'rain', weight: two && d > 3 ? 3 : 0, make: () => this.rain(), rest: 1.2 },
      { id: 'embrace', weight: two && d < 10 ? 2.4 : 0, make: () => this.embrace(), rest: 1.4 },
      { id: 'orbit', weight: two && d < 6 ? 2 : 0, make: () => this.release(), rest: 1.3 },
    ];
  }
  protected approach(dt: number, d: number) { if (d < 2) super.approach(dt, d); else if (d > 4.2) this.go(this.target.pos, this.stats.speed * (this.phase === 2 ? 1.35 : 1), dt, 2.6); else { this.halt(dt); this.faceTowards(this.target.pos, 2.4, dt); } }

  /** Long lunge along a marked line. Phase two chains three of them. */
  private *thrust(): Script {
    const n = this.phase === 2 ? 3 : this.tier >= 4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const secs = i ? 0.55 : 0.8;
      this.stance(0.75, 2.3, 1.1, -1.42, 0, 9);
      this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 0.8, seconds: secs, dir: this.aimFlat(), length: 7 });
      yield* this.windup(secs, { turn: 4, pitch: 0.7 + i * 0.12 });
      this.stance(0.35, 1.5, -1.75, -1.66, 0, 26);
      this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.9 });
      const f = this.forward(new THREE.Vector3());
      yield* this.dash(f, 6.5, 0.16);
      const a = this.pos.clone().setY(this.pos.y + 1.1), b = a.clone().addScaledVector(f, 5.6);
      this.ctx.fx.beam(a, b, { color: GHOST, width: 0.16, seconds: 0.18 });
      this.ctx.actors.damageLine(this.team, a, b, 0.55, this.blow({ push: 10, poise: 35 }, f));
      yield* this.wait(i === n - 1 ? 0.9 : 0.25);
    }
    this.rest();
  }
  /** Reaping sweep. The second swing comes back the other way after a beat. */
  private *arc(): Script {
    for (const side of this.phase === 2 || this.tier >= 3 ? [1, -1] : [1]) {
      const secs = side > 0 ? 0.8 : 0.6;
      this.stance(side * 1.2, 2.1, 0.2, -1.35, side * -1.7, 8);
      this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 5.2, seconds: secs, dir: this.aimFlat(), angle: 1.15 });
      yield* this.windup(secs, { turn: 3, pitch: 0.65 });
      this.stance(side * -0.4, 1.35, -1.0, -1.5, side * 1.6, 15);
      this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.65 });
      yield* this.wait(0.12);
      this.ctx.fx.slash(this.ground().setY(this.pos.y + 1.2), this.forward(new THREE.Vector3()), { color: GHOST, size: 5, roll: 0, seconds: 0.25, thickness: 0.6 });
      this.hit(4.6, 1.2, { push: 9, lift: 4, poise: 35 });
      yield* this.wait(0.25);
    }
    yield* this.wait(0.65); this.rest();
  }
  private *quake(): Script {
    this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 4.6, seconds: 0.85 });
    yield* this.windup(0.85, { turn: 1, pitch: 0.5, each: (_dt, t) => { this.stomp = ease(t, 0, 0.6); } });
    this.stomp = 0;
    this.impact(this.ground(), 4.5, 1.05, 0.7);
    if (this.phase === 2) this.wave(this.ground(), 12, 10, 0.6);
    yield* this.wait(0.95);
  }
  /** The whole wheel leaves his back, cuts a line out, hangs, and comes home. */
  private *wheelThrow(): Script {
    this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 1.3, seconds: 0.9, dir: this.aimFlat(), length: 14 });
    yield* this.windup(0.9, { turn: 4, pitch: 0.8, each: (_dt, t) => { this.spinRate = 0.3 + t * 16; } });
    const f = this.forward(new THREE.Vector3());
    this.ctx.audio.sfx('cleave', { at: this.pos, pitch: 0.6 });
    this.thrown = this.pos.clone().setY(this.pos.y + 1.15);
    let cool = 0;
    yield* this.wait(1.9, (dt, t) => {
      const out = Math.sin(t * Math.PI) * 13;
      this.thrown!.set(this.pos.x + f.x * (1 + out), this.pos.y + 1.15, this.pos.z + f.z * (1 + out));
      if ((cool -= dt) <= 0 && this.ctx.actors.damageArea(this.team, this.thrown!, 1.15, this.blow({ mult: 0.8, push: 5, parryable: true }, f)).length) cool = 0.7;
    });
    this.thrown = null; this.spinRate = 0.3;
    yield* this.wait(0.7);
  }
  private thrown: THREE.Vector3 | null = null;

  /** Swords rise over you and fall one after another. Keep moving. */
  private *rain(): Script {
    this.stance(1.1, 2.6, -0.2, 0, 0, 6);
    yield* this.windup(0.8, { turn: 3, pitch: 1.1, each: (_dt, t) => { this.spinRate = t * 9; for (const [i, l] of this.loose.entries()) { l.out = ease(t); this.hover(i, l.at, 5.5 + Math.sin(i * 2) * 0.6); l.dir.set(0, -1, 0); } } });
    for (const i of BLADES) {
      const t = this.target, lead = i % 2 ? 0.35 : 0, at = new THREE.Vector3(t.pos.x + t.vel.x * lead, 0, t.pos.z + t.vel.z * lead);
      at.y = floorAt(this.ctx.world, at.x, t.pos.y, at.z);
      const l = this.loose[i];
      this.mark(at, 1.45, 0.75, 0.7);
      this.falls.push({ l, to: at, left: 0.75, from: l.at.clone() });
      yield* this.wait(this.tier >= 4 ? 0.2 : 0.27, (dt) => this.faceTowards(this.target.pos, 2, dt));
    }
    yield* this.wait(1.4);
    this.rest();
  }
  private hover(i: number, out: THREE.Vector3, high: number) { const a = this.age * 1.5 + (i / 8) * Math.PI * 2; out.set(this.pos.x + Math.sin(a) * 2.2, this.pos.y + high, this.pos.z + Math.cos(a) * 2.2); }
  private falls: { l: { out: number; at: THREE.Vector3; dir: THREE.Vector3 }; to: THREE.Vector3; from: THREE.Vector3; left: number }[] = [];

  /** The cage breathes in. Everything near is drawn to the spikes, then the doors slam. */
  private *embrace(): Script {
    this.stance(1.5, 2.1, 0.2, 0.25, 0, 6);
    yield* this.windup(0.7, { turn: 4, pitch: 0.6 });
    const pull = new THREE.Vector3();
    this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 3.4, seconds: 1.5 });
    yield* this.wait(1.5, (dt, t) => {
      this.charge = t; this.faceTowards(this.target.pos, 2, dt);
      const d = this.distTo(this.target);
      // Stronger close in, but always weaker than a sprint.
      if (d < 11 && d > 1.2) this.ctx.player.vel.add(this.dirTo(this.target, pull).multiplyScalar(-(26 - d) * dt));
      if (Math.random() < dt * 30) { const a = Math.random() * 6.28, from = this.centre(new THREE.Vector3()).add(pull.set(Math.sin(a) * 6, Math.random() * 2 - 1, Math.cos(a) * 6)); this.ctx.fx.burst(from, { color: GHOST, count: 1, speed: 6, size: 0.08, seconds: 0.6, dir: pull.clone().negate().normalize(), spread: 0.1 }); }
    });
    this.charge = 0; this.open = 0;
    this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 0.5 });
    this.impact(this.ground(), 3.4, 1.5, 0.8);
    yield* this.wait(1.3, () => { this.kneel = 0.7; });
    this.kneel = 0; this.rest();
  }
  /** Blades circle outwards like petals. */
  private *release(): Script {
    this.ctx.fx.telegraph(this.ground(), { color: GHOST, radius: 7, seconds: 0.9 });
    yield* this.windup(0.9, { turn: 1, pitch: 0.9, each: (_dt, t) => { this.petals(t * 0.9, 1.6, ease(t)); } });
    this.ctx.audio.sfx('cleave', { at: this.pos, pitch: 0.8 });
    let cool = 0, a = 0.9;
    yield* this.wait(1.8, (dt, t) => {
      a += dt * 4.2;
      this.petals(a, 1.6 + Math.sin(t * Math.PI) * 5.2, 1);
      if ((cool -= dt) > 0) return;
      for (const l of this.loose) if (this.ctx.actors.damageArea(this.team, l.at, 0.5, this.blow({ mult: 0.65, push: 4 }, l.dir)).length) { cool = 0.6; break; }
    });
    yield* this.wait(0.8, (_dt, t) => { for (const l of this.loose) l.out = 1 - t; });
    for (const l of this.loose) l.out = 0;
  }
  private petals(a: number, r: number, out: number) {
    for (const [i, l] of this.loose.entries()) { const b = a + (i / 8) * Math.PI * 2; l.out = out; l.dir.set(Math.sin(b + 1.2), 0, Math.cos(b + 1.2)); l.at.set(this.pos.x + Math.sin(b) * r, this.pos.y + 1.05, this.pos.z + Math.cos(b) * r); }
  }

  protected *transform(): Script {
    this.kneel = 1; this.stance(0.6, 1.5, -0.7, 0, 0, 5);
    yield* this.wait(1.1, (_dt, t) => { this.charge = t; });
    this.kneel = 0;
    this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 0.7 });
    this.ctx.fx.light(this.centre(new THREE.Vector3()), { color: GHOST, intensity: 4, radius: 14, seconds: 1 });
    this.impact(this.ground(), 4, 0.5, 0.8);
    yield* this.wait(1, (dt) => { this.open = damp(this.open, 1, 7, dt); });
    this.rest();
  }
  protected interrupted() { super.interrupted(); this.kneel = this.stomp = 0; this.spinRate = 0.3; this.thrown = null; this.falls = []; for (const l of this.loose) l.out = 0; this.rest(); }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, k = this.scale, g = this.grip, to = this.aimGrip, hurt = this.staggered > 0 ? 1 : 0;
    this.drift.update(dt, this.vel, this.yaw);
    this.kneelNow = damp(this.kneelNow, Math.max(this.kneel, hurt * 0.75, fallen), 6, dt);
    if (this.phase === 2 && !this.immune && this.charge === 0) this.open = damp(this.open, this.acting ? 1 : 0.8, 3, dt); else if (this.phase === 1) this.open = damp(this.open, 0, 6, dt);
    const kn = this.kneelNow, br = Math.sin(t * 1.3), rate = 1 - Math.exp(-this.gripRate * dt);
    for (const key of ['x', 'y', 'z', 'pitch', 'yaw'] as const) g[key] += (to[key] - g[key]) * rate;
    const ahead = THREE.MathUtils.clamp(-g.z - 0.35, -1.2, 1.5);
    this.feet.update(dt, this.ctx.world, this.pos, this.yaw, this.vel, k);
    m.shift('hips', 0, -0.12 - kn * 0.62 - Math.abs(ahead) * 0.1 + br * 0.015 - fallen * 0.4, -ahead * 0.18);
    m.turn('hips', -kn * 0.12 - ahead * 0.08, g.yaw * -0.12, 0);
    m.turn('chest', -kn * 0.45 - ahead * 0.24 + this.charge * 0.1 + br * 0.012 - this.jolt * 0.05, g.yaw * -0.34, 0);
    m.turn('neck', -kn * 0.25 + ahead * 0.15, g.yaw * 0.25, 0); m.turn('head', -kn * 0.25 + 0.06 + this.open * 0.12, noise1(t * 0.4) * 0.12, noise1(t * 0.3 + 3) * 0.08 + hurt * Math.sin(t * 8) * 0.08);
    m.turn('doorL', 0, this.open * 1.9, 0); m.turn('doorR', 0, -this.open * 1.9, 0);
    const beat = 1 + Math.max(0, Math.sin(t * 5)) * 0.12 + this.open * 0.35 + this.charge * 0.25; m.b.heart.scale.setScalar(beat); m.turn('heart', 0, noise1(t) * 0.3, 0); m.shift('heart', 0, 0, -this.open * 0.16);
    this.wheel += this.spinRate * dt;
    if (this.thrown) { m.b.chest.updateWorldMatrix(true, false); m.b.halo.position.copy(m.b.chest.worldToLocal(_a.copy(this.thrown))); settle(m.b.halo, m.mesh, -Math.PI / 2, 0, 0); m.b.halo.rotateZ(this.wheel); } else { m.shift('halo', 0, 0, 0); m.turn('halo', 0.12, 0, this.wheel); }
    const lag = this.drift.forward;
    m.turn('cape1', 0.12 + lag * 0.08 + kn * 0.4 + br * 0.02, 0, -this.drift.side * 0.03); m.turn('cape2', 0.02 + lag * 0.07 + Math.sin(t * 1.4) * 0.04, 0, 0); m.turn('cape3', lag * 0.06 + Math.sin(t * 1.4 - 1) * 0.07, 0, 0);
    m.turn('tab', -Math.max(0, lag) * 0.05 + kn * 0.35 + Math.sin(t * 1.2) * 0.03, 0, 0);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const place = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(this.pos.x + (cos * x + sin * z) * k, this.pos.y + y * k, this.pos.z + (-sin * x + cos * z) * k);
    for (const [i, s] of (['L', 'R'] as const).entries()) {
      const x = i ? 1 : -1;
      this.hand.copy(this.feet.feet[i].at); this.hand.y += 0.13 * k + (i ? this.stomp * 1.1 : 0) + this.body.position.y;
      this.pole.set(-sin + cos * x * 0.25, 0.1, -cos - sin * x * 0.25);
      reach(m.b[`thigh${s}`], m.b[`shin${s}`], THIGH, SHIN, this.hand, this.pole); settle(m.b[`foot${s}`], m.mesh, i ? this.stomp * 0.3 : 0, -x * 0.12, 0);
    }
    // The staff leads and the hands follow it.
    m.b.staff.position.set(g.x, g.y - kn * 0.4 - fallen * 0.8, g.z); m.b.staff.rotation.set(g.pitch, g.yaw, fallen * 1.3, 'YXZ');
    m.mesh.updateWorldMatrix(true, false); m.b.staff.updateWorldMatrix(false, false);
    this.pole.set(cos * 0.7 + sin * 0.7, -0.6, -sin * 0.7 + cos * 0.7);
    reach(m.b.armR, m.b.foreR, ARM, FORE + 0.18, m.b.staff.localToWorld(this.hand.set(0, 0.1, 0)), this.pole); m.turn('handR', 0.3, 0, 0);
    const both = ease(Math.abs(g.pitch), 0.5, 1.2);
    m.b.staff.localToWorld(this.hand.set(0, -0.85, 0)); this.hand.lerp(place(-0.95 - this.open * 0.35, 1.75 + this.open * 0.3 + br * 0.02, -0.45 - this.charge * 0.3, _a), 1 - both);
    this.pole.set(-cos * 0.7 + sin * 0.7, -0.6, sin * 0.7 + cos * 0.7);
    reach(m.b.armL, m.b.foreL, ARM, FORE + 0.1, this.hand, this.pole); m.turn('handL', 0.25, 0, 0);
    this.poseBlades(dt);
  }
  private kneelNow = 0;

  private poseBlades(dt: number) {
    const m = this.m;
    for (const f of this.falls) {
      f.left -= dt;
      const u = 1 - Math.max(0, f.left) / 0.75;
      _a.set(f.to.x, f.to.y + 7, f.to.z);
      if (u < 0.75) f.l.at.lerpVectors(f.from, _a, ease(u / 0.75)); else f.l.at.lerpVectors(_a, f.to, ((u - 0.75) / 0.25) ** 2);
      f.l.dir.set(0, -1, 0);
      if (f.left < -0.9) f.l.out = Math.max(0, f.l.out - dt * 5);
    }
    this.falls = this.falls.filter((f) => f.l.out > 0);
    m.b.halo.updateWorldMatrix(true, false);
    for (const i of BLADES) {
      const l = this.loose[i], b = m.b[`blade${i}`];
      m.shift(`blade${i}`, 0, 0, 0); b.quaternion.identity();
      if (l.out <= 0) continue;
      const a = (i / 8) * Math.PI * 2;
      b.position.lerp(m.b.halo.worldToLocal(_a.copy(l.at)), l.out);
      // The blade was modelled pointing outwards from the wheel, so turn that direction to where it flies.
      _c.set(Math.sin(a), Math.cos(a), 0);
      _d.copy(l.dir).transformDirection(_m.copy(m.b.halo.matrixWorld).invert());
      b.quaternion.slerp(_q.setFromUnitVectors(_c, _d), l.out);
    }
  }
}
const _a = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
