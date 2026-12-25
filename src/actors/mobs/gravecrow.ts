import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Creature, type Script, type SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { damp, ease, noise1 } from './motion';
import { teamOf } from './peaceful';
import { Sculpt, blob, loft, taper } from './sculpt';

type Side = 'L' | 'R';
type Bone = 'body' | 'head' | 'tail' | `wing${Side}` | `tip${Side}` | `leg${Side}`;
const INK = 0x0f0d16, SHEEN = 0x2f2a44, BONE = 0xcfc4ae, EYE = 0xff2438;

/** Three eyes, a beak of bone, and an opinion about you. */
const print = () => blueprint('gravecrow', () => {
  const s = new Sculpt<Bone>().bone('body', null, 0, 0.2, 0).bone('head', 'body', 0, 0.1, -0.13).bone('tail', 'body', 0, 0, 0.16);
  for (const [k, x] of [['L', -1], ['R', 1]] as const) s.bone(`wing${k}`, 'body', x * 0.06, 0.05, -0.03).bone(`tip${k}`, `wing${k}`, x * 0.26, 0, 0).bone(`leg${k}`, 'body', x * 0.04, -0.06, 0.02);
  s.add('body', loft([{ y: -0.17, rx: 0.045 }, { y: -0.03, rx: 0.085, rz: 0.09 }, { y: 0.1, rx: 0.075, rz: 0.08 }, { y: 0.19, rx: 0.02 }], 6), { c: SHEEN, c2: INK, rot: [Math.PI / 2, 0, 0] });
  s.add('head', blob(0.058, 0.056, 0.066, { rough: 0.1 }), { c: INK });
  s.add('head', taper(0.17, 0.03, 0.003, { sides: 4, flat: 0.8 }), { c: BONE, c2: 0x6b6152, at: [0, -0.005, -0.045], rot: [-1.75, 0, 0] });
  for (const [x, y, z] of [[0.046, 0.015, -0.03], [-0.046, 0.015, -0.03], [0, 0.048, -0.04]] as const) s.add('head', blob(0.013, 0.013, 0.013, { detail: 0, rough: 0 }), { c: EYE, glow: 2, at: [x, y, z] });
  for (let i = 0; i < 4; i++) s.add('head', taper(0.1, 0.017, 0.002, { sides: 3 }), { c: INK, c2: SHEEN, at: [(i - 1.5) * 0.02, 0.03, 0.03], rot: [1.1, 0, (i - 1.5) * -0.25] });
  for (const x of [-0.05, -0.02, 0.02, 0.05]) s.add('tail', taper(0.26, 0.03, 0.012, { sides: 4, flat: 0.15 }), { c: INK, c2: SHEEN, at: [x * 0.4, 0, 0], rot: [1.6, x * 4, 0] });
  for (let i = 0; i < 4; i++) s.pair('wingL', 'wingR', taper(0.24 + i * 0.012, 0.05, 0.028, { sides: 4, flat: 0.14 }), { c: INK, c2: SHEEN, at: [0.03 + i * 0.07, 0, -0.02], rot: [1.57, 0, 0] });
  s.pair('wingL', 'wingR', taper(0.28, 0.026, 0.016, { sides: 4 }), { c: INK, at: [0, 0.004, -0.03], rot: [0, 0, -1.57] });
  for (let i = 0; i < 5; i++) s.pair('tipL', 'tipR', taper(0.3 + i * 0.028, 0.034, 0.006, { sides: 4, flat: 0.14 }), { c: INK, c2: SHEEN, at: [0.01 + i * 0.035, 0, -0.03], rot: [1.57, 0.12 + i * 0.27, 0] });
  s.pair('legL', 'legR', taper(-0.13, 0.009, 0.007, { sides: 4 }), { c: BONE });
  for (const a of [-0.5, 0, 0.5]) s.pair('legL', 'legR', taper(0.055, 0.007, 0.002, { sides: 3 }), { c: BONE, at: [0, -0.125, 0], rot: [-1.6, a, 0] });
  return s.build();
});

/** Picks over the ground in flocks, bursts into the air when you come near, and settles somewhere else. */
export class Gravecrow extends Creature {
  protected accent = EYE;
  protected sight = 7; protected riseTime = 0.01;
  private m = new Model<Bone>(print(), 0x3a3560, EYE);
  private flap = Math.random() * 6; private spread = 0; private peck = 0; private tilt = 0; private turn = 0;
  private spot = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'gravecrow', at, { hp: 5, radius: 0.22, height: 0.45, speed: 1.4, damage: 0, poise: 1, weight: 0, xp: 1, ash: 0 }, o);
    this.team = 'neutral';
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('enemyAlert', { at: this.pos, volume: 0.25, pitch: 2.3 }); }
  protected *surprise(): Script { yield* this.wait(Math.random() * 0.3); }
  protected think(dt: number) { this.team = teamOf(this.distTo(this.target) * 1.6, false); super.think(dt); }
  protected engage() { this.run(this.scatter()); }

  /** Up and out, a wide wheel overhead, then down again a little further on. */
  private *scatter(): Script {
    const from = this.target.pos, a = Math.atan2(this.pos.z - from.z, this.pos.x - from.x) + (Math.random() - 0.5) * 1.4, far = 16 + Math.random() * 10;
    const cx = this.pos.x + Math.cos(a) * far * 0.5, cz = this.pos.z + Math.sin(a) * far * 0.5, high = this.pos.y + 6 + Math.random() * 5, r = 6 + Math.random() * 4;
    this.flying = true;
    let ang = a + Math.PI, landing = false;
    for (let t = 0; t < 14;) {
      const dt = yield; t += dt;
      ang += this.spin * dt * 0.75;
      if (t > 5 + (this.id % 5) && !landing) {
        const x = cx + Math.cos(a) * far * 0.5, z = cz + Math.sin(a) * far * 0.5, y = this.ctx.world.isReady(Math.floor(x), Math.floor(z)) ? this.ctx.world.topSolid(Math.floor(x), Math.floor(z)) + 1 : this.pos.y;
        this.spot.set(x + (this.id % 3), y, z + (this.id % 4)); landing = true;
      }
      if (landing) _g.copy(this.spot); else _g.set(cx + Math.cos(ang) * r, high + noise1(t + this.id), cz + Math.sin(ang) * r);
      const d = _g.distanceTo(this.pos), speed = landing ? Math.min(7, 1.5 + d) : 7;
      if (landing && (d < 0.6 || (this.onGround && t > 8))) break;
      _g.sub(this.pos).normalize().multiplyScalar(speed);
      this.vel.lerp(_g, 1 - Math.exp(-3.2 * dt));
      const want = Math.atan2(-this.vel.x, -this.vel.z), off = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.turn = off; this.yaw += off * Math.min(1, 6 * dt);
    }
    this.flying = false; this.aware = false; this.home.copy(this.pos); this.turn = 0;
  }
  protected onStagger() { this.flying = false; super.onStagger(); }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, air = this.flying ? 1 : 0, climb = this.vel.y;
    this.spread = damp(this.spread, air, 9, dt); this.tilt = damp(this.tilt, this.turn * 0.9, 5, dt);
    this.flap += dt * (air ? (climb > -0.5 ? 15 : 5) : 0);
    this.peck = damp(this.peck, !air && Math.sin(t * 1.3 + this.id * 2) > 0.45 ? Math.abs(Math.sin(t * 7)) : 0, 14, dt);
    const s = this.spread, beat = Math.sin(this.flap) * (climb > -0.5 ? 0.85 : 0.2);
    m.shift('body', 0, 0.02 - fallen * 0.12, 0); m.turn('body', s * climb * 0.06 - this.peck * 0.6 + 0.25 * (1 - s), 0, this.tilt * s + fallen * 2);
    m.turn('head', -this.peck * 0.7 - 0.2 * (1 - s), noise1(t * 1.6 + this.id) * 0.8 * (1 - s), 0); m.turn('tail', 0.15 * s - 0.25 * (1 - s), 0, 0);
    const fold = 1 - ease(s);
    for (const [k, x] of [['L', -1], ['R', 1]] as const) {
      m.turn(`wing${k}`, 0, x * -1.35 * fold, x * (beat * s + 0.15 * fold * -4)); m.turn(`tip${k}`, 0, x * -0.25 * fold, x * (Math.sin(this.flap - 0.9) * 0.6 * s));
      m.turn(`leg${k}`, s * 1.4 + this.peck * 0.6 - 0.25 * (1 - s) + Math.sin(t * 14) * 0.4 * Math.min(1, Math.hypot(this.vel.x, this.vel.z)) * (1 - s) * x, 0, 0);
    }
  }
}
const _g = new THREE.Vector3();
