import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Creature, type Script, type SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Drift, Feet, damp, ease, noise1, reach, settle } from './motion';
import { Sculpt, blob, loft, shell, taper, tube } from './sculpt';

type Side = 'L' | 'R';
type Bone = 'hips' | 'spine' | 'chest' | 'neck' | 'head' | 'tail1' | 'tail2' | 'tail3' | `arm${Side}` | `fore${Side}` | `blade${Side}` | `thigh${Side}` | `shin${Side}` | `foot${Side}`;
const INK = 0x120e1a, HIDE = 0x282036, PLATE = 0xd6cfc4, VOID = 0xa85cff;
const ARM = 0.68, FORE = 0.78, THIGH = 0.56, SHIN = 0.6;

/** All limbs and patience. A blank face with one slit that only opens when it has decided. */
const print = () => blueprint('stalker', () => {
  const s = new Sculpt<Bone>().bone('hips', null, 0, 1.0, 0.32).bone('spine', 'hips', 0, 0.08, -0.26).bone('chest', 'spine', 0, 0.08, -0.3).bone('neck', 'chest', 0, 0.12, -0.24).bone('head', 'neck', 0, 0.06, -0.26)
    .bone('tail1', 'hips', 0, 0.02, 0.1).bone('tail2', 'tail1', 0, 0, 0.42).bone('tail3', 'tail2', 0, 0, 0.42);
  for (const [side, x] of [['L', -1], ['R', 1]] as const) {
    s.bone(`arm${side}`, 'chest', x * 0.24, 0.06, -0.06).bone(`fore${side}`, `arm${side}`, 0, -ARM, 0).bone(`blade${side}`, `fore${side}`, 0, -FORE, 0);
    s.bone(`thigh${side}`, 'hips', x * 0.14, -0.02, 0).bone(`shin${side}`, `thigh${side}`, 0, -THIGH, 0).bone(`foot${side}`, `shin${side}`, 0, -SHIN, 0);
  }
  const along = [Math.PI / 2, 0, 0] as const;
  s.add('hips', loft([{ y: -0.26, rx: 0.07 }, { y: -0.08, rx: 0.15, rz: 0.13 }, { y: 0.1, rx: 0.12, rz: 0.12 }, { y: 0.2, rx: 0.04 }], 6, { rough: 0.2 }), { c: INK, c2: HIDE, rot: along });
  s.add('spine', loft([{ y: -0.32, rx: 0.12, rz: 0.13 }, { y: -0.12, rx: 0.075, rz: 0.08 }, { y: 0.14, rx: 0.07, rz: 0.08 }, { y: 0.28, rx: 0.1 }], 6, { rough: 0.15 }), { c: HIDE, c2: INK, rot: along });
  s.add('chest', loft([{ y: -0.28, rx: 0.1, rz: 0.12 }, { y: -0.1, rx: 0.24, rz: 0.24, z: 0.04 }, { y: 0.1, rx: 0.2, rz: 0.2, z: 0.03 }, { y: 0.32, rx: 0.07, rz: 0.08 }], 7, { rough: 0.2 }), { c: HIDE, c2: INK, rot: along });
  for (let i = 0; i < 4; i++) s.pair('chest', 'chest', tube([[0.03, 0.17, -0.14 + i * 0.1], [0.2, 0.08, -0.16 + i * 0.1], [0.22, -0.1, -0.13 + i * 0.1], [0.07, -0.24, -0.1 + i * 0.1]], [0.022, 0.02, 0.016, 0.005], 4), { c: 0x6a6072, c2: PLATE });
  s.add('chest', blob(0.09, 0.09, 0.14, { rough: 0.3 }), { c: VOID, glow: 1.1, at: [0, -0.2, 0.02] });
  // A ridge of quills that lifts when it is about to strike.
  for (let i = 0; i < 5; i++) { s.add('chest', taper(0.34 - i * 0.03, 0.035, 0.003, { sides: 4, flat: 0.5 }), { c: INK, c2: VOID, glow2: 0.7, at: [Math.sin(i * 2.2) * 0.05, 0.16, -0.12 + i * 0.09], rot: [0.85, 0, Math.sin(i * 2.2) * 0.35] }); s.add('spine', taper(0.24 - i * 0.02, 0.028, 0.003, { sides: 4, flat: 0.5 }), { c: INK, c2: PLATE, at: [0, 0.08, -0.16 + i * 0.09], rot: [1, 0, Math.sin(i * 3) * 0.3] }); }
  s.add('neck', tube([[0, 0, 0.08], [0, 0.05, -0.1], [0, 0.06, -0.28]], [0.09, 0.06, 0.055], 6), { c: HIDE, c2: INK });
  // The mask: a smooth blade of bone from brow to chin, split by the eye.
  s.add('head', loft([{ y: -0.32, rx: 0.02, rz: 0.02, z: -0.08 }, { y: -0.2, rx: 0.075, rz: 0.06, z: -0.07 }, { y: 0, rx: 0.135, rz: 0.1, z: -0.03 }, { y: 0.16, rx: 0.125, rz: 0.11 }, { y: 0.3, rx: 0.05, rz: 0.07, z: 0.05 }], 8), { c: 0xb8b0a4, c2: PLATE, rot: [-0.12, 0, 0] });
  s.add('head', shell([0.155, 0.27, 0.15], [Math.PI * 0.5, Math.PI * 1.5], [-0.9, 1.35], 0.2, [5, 4]), { c: INK, at: [0, 0.02, 0.0] });
  s.add('head', blob(0.026, 0.155, 0.03, { rough: 0 }), { c: 0x050208, at: [0, 0.03, -0.118], rot: [-0.12, 0, 0] });
  s.add('head', blob(0.0125, 0.12, 0.02, { rough: 0 }), { c: VOID, glow: 2, at: [0, 0.03, -0.136], rot: [-0.12, 0, 0] });
  for (const [x, y, l] of [[0.045, -0.1, 0.12], [0.075, 0.02, 0.09]] as const) s.pair('head', 'head', tube([[x, y, -0.118], [x + 0.012, y - l * 0.5, -0.112], [x - 0.012, y - l, -0.1]], 0.0045, 3), { c: 0x2a1c34 });
  s.pair('head', 'head', tube([[0.08, 0.2, 0.02], [0.24, 0.3, 0.1], [0.3, 0.5, 0.26], [0.2, 0.72, 0.42]], [0.04, 0.036, 0.024, 0.003], 5, 0.7), { c: INK, c2: 0x5b4a72 });
  s.soft(['tail1', 'tail2', 'tail3'], tube([[0, 0, -0.06], [0, 0.03, 0.4], [0, 0, 0.84], [0, 0.05, 1.3]], [0.08, 0.05, 0.03, 0.003], 5), { c: HIDE, c2: INK });
  s.add('tail3', taper(0.34, 0.05, 0.003, { sides: 4, flat: 0.3 }), { c: INK, c2: VOID, glow2: 0.8, at: [0, 0.03, 0.3], rot: [1.45, 0, 0] });
  s.pair('chest', 'chest', shell([0.17, 0.15, 0.18], [0.2, 2.9], [-0.3, 1.2], 0.25, [5, 2]), { c: 0x3a2f4c, c2: INK, at: [0.2, 0.06, -0.04] });
  s.pair('armL', 'armR', taper(-ARM, 0.075, 0.035, { sides: 5, bulge: 0.014 }), { c: HIDE, c2: INK });
  s.pair('foreL', 'foreR', taper(-FORE, 0.045, 0.03, { sides: 5, bulge: 0.016 }), { c: INK, c2: HIDE });
  s.pair('foreL', 'foreR', taper(0.24, 0.035, 0.003, { sides: 4 }), { c: HIDE, c2: PLATE, at: [0, -0.02, 0.02], rot: [0.5, 0, 0] });
  // Scythes grow from the wrists and fold back along the arms when it walks.
  s.pair('bladeL', 'bladeR', tube([[0, 0.05, 0], [0, -0.3, 0.06], [0, -0.66, 0.02], [0, -0.98, -0.16]], [0.045, 0.085, 0.06, 0.002], 4, 0.22), { c: 0x3c3048, c2: PLATE });
  s.pair('bladeL', 'bladeR', tube([[0, -0.08, -0.065], [0, -0.34, -0.03], [0, -0.68, -0.05], [0, -0.96, -0.17]], [0.008, 0.013, 0.01, 0.002], 4), { c: VOID, glow: 1.5 });
  s.pair('thighL', 'thighR', taper(-THIGH, 0.095, 0.045, { sides: 5, bulge: 0.025 }), { c: HIDE, c2: INK });
  s.pair('shinL', 'shinR', taper(-SHIN, 0.045, 0.026, { sides: 5, bulge: 0.01 }), { c: INK, c2: HIDE });
  for (const a of [-0.4, 0, 0.4]) s.pair('footL', 'footR', taper(0.24, 0.028, 0.003, { sides: 4 }), { c: HIDE, c2: PLATE, at: [0, 0.02, 0.03], rot: [-1.7, a, 0] });
  return s.build();
});

/** Circles half-seen, then steps out of the dark beside you with both blades raised. */
export class Stalker extends Creature {
  protected accent = VOID;
  protected sight = 28;
  private m = new Model<Bone>(print(), 0x5a3a96, VOID);
  private feet: Feet; private drift = new Drift();
  private seen = 1; private rear = 0; private cut = 0; private side = 1; private crouch = 0;
  private hand = new THREE.Vector3(); private pole = new THREE.Vector3(); private free = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'stalker', at, { hp: 48, radius: 0.45, height: 1.7, speed: 5.4, damage: 12, poise: 16, weight: 0.2, xp: 22, ash: 8 }, o);
    this.wear(this.m);
    this.feet = new Feet([{ x: -0.3, z: -0.75, group: 0 }, { x: 0.3, z: -0.75, group: 1 }, { x: -0.24, z: 0.42, group: 1 }, { x: 0.24, z: 0.42, group: 0 }], { stride: 0.85, seconds: 0.22, lift: 0.28 });
  }
  protected cry() { this.ctx.audio.sfx('enemyAlert', { at: this.pos, volume: 0.6, pitch: 0.7 }); }

  protected engage(dt: number, d: number) {
    this.show(0.38, dt);
    this.orbit(7.5, 4.2, dt);
    if (d < 14) this.attack(() => this.ambush(), 2.6);
  }
  protected wander(dt: number) { this.show(1, dt); super.wander(dt); }
  private show(v: number, dt: number) { this.seen = damp(this.seen, v, 6, dt); }

  private *ambush(): Script {
    for (let feint = this.tier >= 3 && Math.random() < 0.5 ? 1 : 0; feint > 0; feint--) { yield* this.blink(3.4); yield* this.wait(0.3, (dt) => { this.faceTowards(this.target.pos, 14, dt); this.show(0.8, dt); }); }
    yield* this.blink(2.4);
    yield* this.windup(0.55, { turn: 9, pitch: 1.1, each: (dt) => { this.show(1, dt * 3); } });
    yield* this.slash(1);
    yield* this.windup(0.45, { turn: 6, pitch: 1.35 });
    yield* this.slash(-1);
    if (this.tier >= 4) { yield* this.windup(0.5, { turn: 6, pitch: 1.6 }); yield* this.slash(1); }
    // Spent and fully visible: the moment to cut it down.
    yield* this.wait(1.15, (dt) => { this.crouch = damp(this.crouch, 1, 8, dt); });
    this.crouch = 0;
    if (this.tier >= 2) yield* this.blink(8);
  }
  private *slash(side: number): Script {
    const f = this.aimFlat(), { fx, audio } = this.ctx;
    this.side = side; this.cut = 1;
    audio.sfx('swing', { at: this.pos, pitch: 1.2 });
    fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: VOID, size: 2.2, roll: side * 0.6, seconds: 0.2 });
    this.hit(2.3, 0.95, { push: 5 });
    yield* this.dash(f, 5, 0.12);
    yield* this.wait(0.1);
  }
  /** Folds into shadow and steps out somewhere around the target. A flare marks the place first. */
  private *blink(distance: number): Script {
    const { fx, audio } = this.ctx, spot = this.landing(distance);
    if (!spot) return;
    this.immune = true;
    audio.sfx('void', { at: this.pos, volume: 0.5, pitch: 1.4 });
    fx.smoke(this.centre(new THREE.Vector3()), { color: 0x1a0c2a, count: 10, size: 0.8, seconds: 0.6 });
    yield* this.wait(0.16, (_dt, t) => { this.seen = Math.min(this.seen, 1 - t); });
    this.seen = 0;
    fx.telegraph(spot, { color: VOID, radius: 0.9, seconds: 0.3 });
    fx.burst(_v.copy(spot).setY(spot.y + 1), { color: VOID, count: 10, speed: 2.5, size: 0.08, seconds: 0.4 });
    yield* this.wait(0.2);
    this.pos.copy(spot); this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(-(this.target.pos.x - spot.x), -(this.target.pos.z - spot.z));
    fx.smoke(this.centre(_v), { color: 0x1a0c2a, count: 8, size: 0.7, seconds: 0.5 });
    this.immune = false;
  }
  protected interrupted() { this.immune = false; this.seen = 1; this.crouch = 0; }

  private landing(r: number): THREE.Vector3 | null {
    const t = this.target.pos, behind = this.ctx.player.yaw;
    for (let i = 0; i < 8; i++) {
      const a = behind + (Math.random() - 0.5) * 2.6, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r;
      const y = this.steer.stand(Math.floor(x), Math.floor(t.y + 0.2), Math.floor(z));
      if (y >= 0 && Math.abs(y - t.y) < 2.5) return new THREE.Vector3(x, y, z);
    }
    return null;
  }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, w = this.ctx.world;
    m.fade = this.alive ? this.seen + this.flash * 0.6 : 1;
    this.drift.update(dt, this.vel, this.yaw);
    const up = this.charge > 0 || this.cut > 0 ? 1 : this.staggered > 0 ? 0.45 : 0;
    this.rear = damp(this.rear, this.alive ? up : 0, this.charge ? 11 : 6, dt);
    this.cut = Math.max(0, this.cut - dt * 3.2);
    const r = this.rear, low = this.crouch * 0.3 + fallen * 0.75, breath = Math.sin(t * 2.2) * 0.02, creep = Math.sin(this.pos.x + this.pos.z) * 0.03;
    this.feet.update(dt, w, this.pos, this.yaw, this.vel, this.scale);
    m.shift('hips', 0, -0.06 - low + breath + r * 0.06, -r * 0.1);
    m.turn('hips', r * 0.55 - this.jolt * 0.2, this.drift.side * 0.04, this.drift.side * 0.03);
    m.turn('spine', r * 0.35 + creep, this.cut * this.side * 0.35, 0);
    m.turn('chest', r * 0.3 - this.crouch * 0.3, this.cut * this.side * 0.5 - this.charge * this.side * 0.45, noise1(t) * 0.04);
    m.turn('neck', -r * 0.5 + 0.1 - this.crouch * 0.3, noise1(t * 0.8) * 0.15, 0);
    m.turn('head', -r * 0.45 + 0.05, noise1(t * 0.5) * 0.2, noise1(t * 0.9 + 2) * 0.28 * (1 - r) + this.charge * 0.35 * this.side);
    for (const [i, n] of (['tail1', 'tail2', 'tail3'] as const).entries()) m.turn(n, 0.12 - r * 0.5 + Math.sin(t * 1.6 - i) * 0.1, Math.sin(t * 2.1 - i * 0.9) * 0.22 - this.drift.side * 0.05, 0);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), k = this.scale;
    for (const [i, s] of (['L', 'R'] as const).entries()) {
      const x = i ? 1 : -1, leg = this.feet.feet[2 + i];
      this.pole.set(-sin + cos * x * 0.35, 0.15, -cos - sin * x * 0.35);
      this.hand.copy(leg.at); this.hand.y += this.body.position.y + 0.08 * k;
      reach(m.b[`thigh${s}`], m.b[`shin${s}`], THIGH, SHIN, this.hand, this.pole);
      settle(m.b[`foot${s}`], m.mesh);
      // Arms walk on their knuckles, then open wide and cross through the cut.
      const plant = this.feet.feet[i].at, sweep = this.side === x ? this.cut : this.cut * 0.4, wide = 0.75 + this.charge * 0.35, ahead = 0.35 - this.charge * 0.5 + sweep * 1.0;
      const px = x * (wide - sweep * 1.1), py = 1.35 + this.charge * 0.75 - sweep * 0.7;
      this.free.set(this.pos.x + (cos * px - sin * ahead) * k, this.pos.y + py * k, this.pos.z + (-sin * px - cos * ahead) * k);
      this.hand.copy(plant); this.hand.y += 0.06 * k + this.body.position.y;
      this.hand.lerp(this.free, ease(r, 0.1, 0.8));
      this.pole.set(sin * 0.8 + cos * x, 0.5 - r * 0.6, cos * 0.8 - sin * x);
      reach(m.b[`arm${s}`], m.b[`fore${s}`], ARM, FORE, this.hand, this.pole);
      m.turn(`blade${s}`, -2.75 * (1 - ease(r, 0.2, 0.9)) - 0.35 - sweep * 0.8, 0, 0);
    }
  }
}

const _v = new THREE.Vector3();
