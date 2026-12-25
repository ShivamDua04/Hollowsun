import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Creature, type Script, type SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { clamp01, damp, ease, reach } from './motion';
import { Sculpt, blob, shell, taper, tube, type V3 } from './sculpt';

type Bone = 'core' | 'lid' | 'jaw' | 'tongue1' | 'tongue2' | 'tongue3' | 'thighL' | 'shinL' | 'thighR' | 'shinR';
const INK = 0x1b1420, HIDE = 0x31202e, BONE = 0xd9ccb0, GUM = 0x7a1626, FIRE = 0xff4a14;
const RADIUS = 0.44, THIGH = 0.3, SHIN = 0.32;

/** Two jaws that forgot the rest of the head. */
const print = () => blueprint('mawling', () => {
  const s = new Sculpt<Bone>().bone('core', null, 0, 0.5, 0)
    .bone('lid', 'core', 0, 0, 0.26).bone('jaw', 'core', 0, 0, 0.26)
    .bone('tongue1', 'jaw', 0, -0.06, -0.12).bone('tongue2', 'tongue1', 0, 0.02, -0.18).bone('tongue3', 'tongue2', 0, 0.02, -0.18)
    .bone('thighL', 'core', -0.2, -0.16, 0.1).bone('shinL', 'thighL', 0, -THIGH, 0)
    .bone('thighR', 'core', 0.2, -0.16, 0.1).bone('shinR', 'thighR', 0, -THIGH, 0);
  const c: V3 = [0, 0, -0.26], R: V3 = [RADIUS, RADIUS * 0.92, RADIUS * 1.22], ALL: [number, number] = [-Math.PI, Math.PI];
  s.add('lid', shell(R, ALL, [0.02, 1.45], 0.22, [11, 4]), { c: HIDE, c2: INK, at: c });
  s.add('jaw', shell([RADIUS * 1.04, RADIUS * 0.8, RADIUS * 1.27], ALL, [-0.02, -1.45], 0.22, [11, 3]), { c: HIDE, c2: INK, at: c });
  s.add('lid', shell([0.4, 0.34, 0.48], [-2.4, 2.4], [0, 0.4], 0.25, [9, 1]), { c: GUM, at: c, glow: 0.35 });
  s.add('jaw', shell([0.41, 0.3, 0.5], [-2.4, 2.4], [0, -0.4], 0.25, [9, 1]), { c: GUM, at: c, glow: 0.35 });
  s.add('core', blob(0.21, 0.17, 0.24, { rough: 0.3 }), { c: 0xff2a08, c2: 0xff8a30, glow: 1.3, at: [0, 0, 0.02] });
  // Overlapping plates break up the ball: a brow, cheek guards and a chin like a trap.
  s.add('lid', shell([0.5, 0.47, 0.6], [-0.75, 0.75], [0.5, 1.0], 0.13, [4, 1]), { c: 0x3d2733, c2: INK, at: c, rot: [0.12, 0, 0] });
  s.add('lid', shell([0.49, 0.5, 0.55], [-1.2, 1.2], [1.0, 1.5], 0.12, [5, 1]), { c: 0x35222e, c2: INK, at: [0, 0.01, c[2] + 0.06] });
  s.pair('lid', 'lid', shell([0.51, 0.42, 0.58], [1.15, 2.1], [0.08, 0.75], 0.14, [3, 2]), { c: 0x3d2733, c2: INK, at: c });
  s.add('jaw', shell([0.5, 0.42, 0.62], [-0.6, 0.6], [-0.28, -0.85], 0.16, [3, 1]), { c: 0x3d2733, c2: INK, at: c });
  s.pair('jaw', 'jaw', taper(0.3, 0.07, 0.004, { sides: 4, flat: 0.5 }), { c: INK, c2: BONE, at: [0.42, -0.12, 0.02 + c[2]], rot: [1.9, -0.4, 0] });
  // Mismatched teeth jut past the lips, with a crowded second row behind.
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.29 + Math.sin(i * 5.1) * 0.05, fang = Math.abs(i) === 2 ? 0.15 : 0, long = 0.15 + 0.1 * Math.abs(Math.sin(i * 2.4)) + fang, x = Math.sin(a), z = -Math.cos(a);
    s.add('lid', taper(-long, 0.05 + fang * 0.1, 0.004, { sides: 4 }), { c: 0x7c6448, c2: BONE, at: [x * 0.43, 0.05, z * 0.52 + c[2]], rot: [-z * 0.16, 0, x * 0.16] });
    const b = a + 0.15, tusk = i === -4 || i === 3 ? 0.2 : 0;
    s.add('jaw', taper(0.13 + 0.09 * Math.abs(Math.cos(i * 1.9)) + tusk, 0.045 + tusk * 0.1, 0.004, { sides: 4 }), { c: 0x7c6448, c2: BONE, at: [Math.sin(b) * 0.46, -0.05, -Math.cos(b) * 0.55 + c[2]], rot: [Math.cos(b) * -0.12, 0, Math.sin(b) * -0.12] });
    if (i % 2) s.add('lid', taper(-0.14, 0.035, 0.004, { sides: 3 }), { c: 0x5a4a3c, c2: BONE, at: [x * 0.32, 0.04, z * 0.38 + c[2]] });
  }
  // Broken bone quills sweep back over the skull.
  for (const [x, y, z, l, rx, rz] of [[0, 0.36, 0.1, 0.5, 0.95, 0], [0.16, 0.33, 0.06, 0.36, 0.85, -0.45], [-0.17, 0.33, 0.08, 0.3, 0.9, 0.5], [0.33, 0.22, 0.16, 0.34, 1.05, -0.9], [-0.33, 0.22, 0.16, 0.42, 1.05, 0.9], [0.09, 0.24, 0.36, 0.34, 1.5, -0.25], [-0.12, 0.2, 0.38, 0.28, 1.6, 0.3]] as const) s.add('lid', taper(l, 0.065, 0.003, { sides: 4, flat: 0.55 }), { c: INK, c2: BONE, at: [x, y, z + c[2]], rot: [rx, 0, rz] });
  // Too many eyes, none of them level.
  for (const [yaw, pitch, r] of [[0.42, 0.42, 0.042], [-0.3, 0.4, 0.06], [-0.72, 0.38, 0.032], [0.08, 0.46, 0.026], [0.78, 0.4, 0.028]] as const) {
    const n: V3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], on = (k: number): V3 => [n[0] * R[0] * k, n[1] * R[1] * k, n[2] * R[2] * k + c[2]];
    s.add('lid', blob(r * 1.7, r * 1.5, r * 1.2, { rough: 0 }), { c: 0x08050a, at: on(1) });
    s.add('lid', blob(r, r, r * 0.8, { rough: 0 }), { c: FIRE, glow: 1.6, at: on(1 + r * 2.2) });
  }
  s.soft(['tongue1', 'tongue2', 'tongue3'], tube([[0, 0, 0.05], [0, 0.03, -0.15], [0, 0.04, -0.35], [0, 0.02, -0.56]], [0.09, 0.085, 0.06, 0.012], 5, 0.4), { c: GUM, c2: 0xff3a2a, glow: 0.3, glow2: 0.8 });
  s.pair('thighL', 'thighR', taper(-THIGH, 0.075, 0.035, { sides: 5, bulge: 0.02 }), { c: HIDE, c2: INK });
  s.pair('shinL', 'shinR', taper(-SHIN, 0.04, 0.022, { sides: 4 }), { c: INK, c2: 0x4a3a3a });
  for (const a of [-0.55, 0, 0.55]) s.pair('shinL', 'shinR', taper(0.2, 0.034, 0.004, { sides: 3 }), { c: 0x4a3a3a, c2: BONE, at: [0, -SHIN + 0.03, 0.02], rot: [-1.72, a, 0] });
  return s.build();
});

/** Rolls in, hops around its prey, gapes, and leaps. If it misses it lands on its back, legs kicking. */
export class Mawling extends Creature {
  protected accent = FIRE;
  protected riseTime = 0.6;
  private m = new Model<Bone>(print(), 0x7a2a20, FIRE);
  private landedBite = false;
  private open = 0; private spinAngle = 0; private rolling = 0; private flipped = 0; private hop = Math.random() * 6;
  private foot = new THREE.Vector3(); private pole = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'mawling', at, { hp: 16, radius: 0.42, height: 0.95, speed: 6.4, damage: 7, poise: 9, weight: 0, xp: 5, ash: 2 }, o);
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('enemyAlert', { at: this.pos, volume: 0.4, pitch: 1.8 }); }

  protected engage(dt: number, d: number) {
    const roll = d > (this.rolling > 0.5 ? 4 : 6.5);
    this.rolling = damp(this.rolling, roll ? 1 : 0, 9, dt);
    if (roll) { this.go(this.target.pos, this.stats.speed, dt); return; }
    this.orbit(3.3, 3, dt);
    if (this.onGround && Math.random() < dt * 1.6) this.vel.y = 4.5;
    if (this.canSee(this.target)) this.attack(() => (this.tier >= 3 && Math.random() < 0.4 ? this.skipBite() : this.bite()), 1.5);
  }

  private *bite(): Script {
    yield* this.windup(0.55, { pitch: 1.6, volume: 0.5 });
    yield* this.leap();
    if (this.landedBite) { yield* this.wait(0.35); return; }
    this.flipped = 1;
    yield* this.wait(1.15);
    this.flipped = 0;
    yield* this.wait(0.25);
  }
  /** A short feint to the side, then the real bite. */
  private *skipBite(): Script {
    const d = this.aimFlat();
    this.vel.y = 4;
    yield* this.dash(new THREE.Vector3(-d.z * this.spin, 0, d.x * this.spin), 6, 0.35);
    yield* this.bite();
  }
  private *leap(): Script {
    const power = Math.min(1.25, Math.max(0.6, this.distTo(this.target) / 4));
    this.vel.y = 5.2;
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.5, volume: 0.5 });
    let bitten = false;
    yield* this.dash(this.aimFlat(0.28), 9.5 * power, 0.42, () => {
      if (!bitten) bitten = this.hit(0.7, 1.2, { push: 4 });
      if (bitten) { this.vel.set(-this.vel.x * 0.4, 4, -this.vel.z * 0.4); return true; }
    });
    this.landedBite = bitten;
  }
  protected interrupted() { this.flipped = 0; }

  protected pose(dt: number, fallen: number) {
    const m = this.m, moving = clamp01(Math.hypot(this.vel.x, this.vel.z) / 3), t = this.age;
    if (!this.acting) { this.hop += dt * (2 + moving * 9); if (!this.aware) this.rolling = damp(this.rolling, 0, 9, dt); } else this.rolling = damp(this.rolling, 0, 14, dt);
    const chatter = this.aware && !this.charge ? Math.max(0, Math.sin(t * 17 + this.id)) * 0.16 : 0;
    const gape = !this.alive ? 0.9 : this.staggered > 0 ? 0.7 : this.charge > 0 ? ease(this.charge, 0, 0.6) * 1.25 : this.acting && !this.onGround ? 0.9 : 0.3 + chatter + Math.sin(t * 2) * 0.03;
    this.open = damp(this.open, gape * (1 - this.rolling), this.acting && !this.charge ? 26 : 12, dt);
    this.spinAngle = this.rolling > 0.4 ? this.spinAngle - (Math.hypot(this.vel.x, this.vel.z) / 0.45) * dt : damp(this.spinAngle % (Math.PI * 2), 0, 12, dt);
    const flip = this.alive ? this.flipped : ease(fallen, 0, 0.3), shake = this.charge * Math.sin(t * 60) * 0.05;
    const crouch = ease(this.charge) * 0.14, bob = Math.abs(Math.sin(this.hop)) * 0.07 * (1 - this.rolling);
    this.roll = damp(this.roll, flip * Math.PI, 12, dt);
    m.shift('core', shake, bob - crouch - this.rolling * 0.08 - Math.sin(this.roll) * 0.05, crouch * 0.8);
    m.turn('core', this.spinAngle + this.charge * 0.35 - this.jolt * 0.5, Math.sin(t * 1.3 + this.id) * 0.1, this.roll + Math.sin(this.hop * 0.5) * 0.08);
    m.turn('lid', this.open * 0.85, 0, 0); m.turn('jaw', -this.open * 0.5, 0, 0);
    const lick = Math.sin(t * 7) * 0.25;
    m.turn('tongue1', 0.2 + this.open * 0.3, lick * 0.5, 0); m.turn('tongue2', 0.2 * Math.sin(t * 5), lick, 0); m.turn('tongue3', -0.4 * this.open, lick, 0);
    m.b.tongue1.scale.setScalar(0.35 + this.open * 0.8);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), kick = flip > 0.5;
    this.pole.set(-sin, 0.1, -cos);
    for (const [side, thigh, shin] of [[-1, 'thighL', 'shinL'], [1, 'thighR', 'shinR']] as const) {
      const p = this.hop + (side > 0 ? Math.PI : 0), fwd = Math.cos(p) * 0.24 * moving, x = side * 0.24;
      this.foot.set(this.pos.x + cos * x - sin * fwd, this.body.position.y + (this.onGround ? this.pos.y : this.pos.y - 0.12) + 0.03 + Math.max(0, -Math.sin(p)) * 0.2 * moving, this.pos.z - sin * x - cos * fwd);
      if (kick || this.rolling > 0.4) { m.turn(thigh, 1.3 + Math.sin(t * 22 + side) * 0.5 * flip, 0, side * 0.3); m.turn(shin, -1.9 + Math.sin(t * 25 - side) * 0.6 * flip, 0, 0); } else reach(m.b[thigh], m.b[shin], THIGH, SHIN, this.foot, this.pole);
    }
  }
  private roll = 0;
}
