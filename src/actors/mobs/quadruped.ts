import * as THREE from 'three';
import { Creature } from './creature';
import type { Model } from './model';
import { Drift, clamp01, damp, floorAt, noise1, reach, settle } from './motion';
import { loft, taper, type Sculpt } from './sculpt';

export type Leg = 'FL' | 'FR' | 'BL' | 'BR';
export type BeastBone = 'hips' | 'chest' | 'neck' | 'head' | 'jaw' | 'earL' | 'earR' | 'tail1' | 'tail2' | 'tail3' | `up${Leg}` | `low${Leg}` | `paw${Leg}`;
export interface Build {
  /** Shoulder height, half the body length, half the stance width. */
  y: number; half: number; wide: number;
  upper: number; lower: number;
  /** Length of the long foot below the wrist (front) and the hock (back). */
  shank: [number, number];
  neck: [number, number]; head: [number, number]; tail: number;
}
const LEGS: Leg[] = ['FL', 'FR', 'BL', 'BR'];

/** The joints shared by every four-legged beast. */
export function beastBones(s: Sculpt<BeastBone>, b: Build) {
  s.bone('hips', null, 0, b.y, b.half).bone('chest', 'hips', 0, 0, -b.half * 2).bone('neck', 'chest', 0, b.neck[0], -b.neck[1]).bone('head', 'neck', 0, b.head[0], -b.head[1]).bone('jaw', 'head', 0, -0.03, 0)
    .bone('earL', 'head', -0.07, 0.1, 0.03).bone('earR', 'head', 0.07, 0.1, 0.03)
    .bone('tail1', 'hips', 0, 0.04, 0.14).bone('tail2', 'tail1', 0, 0, b.tail).bone('tail3', 'tail2', 0, 0, b.tail);
  for (const l of LEGS) s.bone(`up${l}`, l[0] === 'F' ? 'chest' : 'hips', (l[1] === 'L' ? -1 : 1) * b.wide, -0.04, 0).bone(`low${l}`, `up${l}`, 0, -b.upper, 0).bone(`paw${l}`, `low${l}`, 0, -b.lower, 0);
  return s;
}

/** Walks, trots and gallops with feet that match the ground speed. */
export abstract class Quadruped extends Creature {
  protected abstract beast: Model<BeastBone>;
  protected abstract build: Build;
  protected drift = new Drift();
  /** Extra pose: lowered head (0..1), crouch, open jaw, and leaping stretch. */
  protected bow = 0; protected crouch = 0; protected jawOpen = 0; protected sit = 0;
  private bowNow = 0; private crouchNow = 0; private jawNow = 0; private sitNow = 0; private airNow = 0;
  private phase = Math.random();
  private foot = new THREE.Vector3(); private pole = new THREE.Vector3();

  protected pose(dt: number, fallen: number) {
    const m = this.beast, b = this.build, k = this.scale, t = this.age, speed = Math.hypot(this.vel.x, this.vel.z);
    const run = clamp01((speed - 2.2) / 3.5), stance = 0.66 - run * 0.28, reachy = (b.upper + b.lower) * (0.22 + run * 0.42), moving = clamp01(speed / 0.6);
    this.phase = (this.phase + (speed * stance * dt) / (2 * reachy * k)) % 1;
    this.drift.update(dt, this.vel, this.yaw);
    this.bowNow = damp(this.bowNow, this.bow, 5, dt); this.crouchNow = damp(this.crouchNow, this.crouch, 9, dt); this.jawNow = damp(this.jawNow, this.jawOpen, 18, dt);
    this.sitNow = damp(this.sitNow, this.sit, 6, dt); this.airNow = damp(this.airNow, this.onGround ? 0 : 1, 14, dt);
    const wave = this.phase * Math.PI * 2, gallop = run * Math.sin(wave), down = this.crouchNow * b.y * 0.28 + fallen * b.y * 0.72, pitch = gallop * 0.13 + THREE.MathUtils.clamp(this.vel.y * 0.05, -0.4, 0.4) * this.airNow - this.sitNow * 0.42;
    m.shift('hips', 0, -down * (0.8 + this.sitNow) - this.sitNow * b.y * 0.36 + Math.abs(Math.sin(wave)) * 0.05 * run + Math.sin(t * 2) * 0.008, this.crouchNow * 0.1);
    m.turn('hips', -pitch + this.crouchNow * 0.12, -this.drift.side * 0.02, fallen * 1.2 * this.spin + this.jolt * 0.12 * this.spin);
    m.turn('chest', pitch * 0.6 - gallop * 0.16 + this.sitNow * 0.1, this.drift.side * 0.05, 0);
    m.turn('neck', -this.bowNow * 1.15 + gallop * 0.12 - run * 0.25 + this.crouchNow * 0.2 + this.sitNow * 0.3 + this.airNow * 0.1, noise1(t * 0.5) * 0.2 * (1 - run), 0);
    m.turn('head', this.bowNow * 0.55 + run * 0.22 - this.crouchNow * 0.25 - this.charge * 0.2, noise1(t * 0.7 + 5) * 0.15 * (1 - run), noise1(t * 0.4) * 0.06);
    m.turn('jaw', -this.jawNow * 0.75, 0, 0);
    const ear = -run * 0.5 - this.charge * 0.6 + Math.max(0, Math.sin(t * 3 + this.id) - 0.94) * 6;
    m.turn('earL', ear, 0, 0.1); m.turn('earR', ear * 0.8, 0, -0.1);
    this.poseTail(dt, run);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), w = this.ctx.world;
    for (const l of LEGS) {
      const front = l[0] === 'F', left = l[1] === 'L', side = (left ? -1 : 1) * b.wide * k;
      // Diagonal pairs while walking, front and back pairs while galloping.
      const trot = front === left ? 0 : 0.5, bound = (front ? 0.5 : 0) + (left ? 0 : 0.1), p = (this.phase + trot + (bound - trot) * run) % 1;
      let off: number, lift: number;
      if (p < stance) { off = 1 - (2 * p) / stance; lift = 0; } else { const q = (p - stance) / (1 - stance); off = -Math.cos(q * Math.PI); lift = Math.sin(q * Math.PI) * (0.14 + run * 0.22) * b.y; }
      let fwd = (front ? b.half : -b.half) * k + off * reachy * k * moving, up = lift * k * moving;
      if (this.airNow > 0.02) { fwd += (front ? 0.45 : -0.45) * b.y * k * this.airNow; up += (front ? 0.45 : 0.1) * b.y * k * this.airNow; }
      if (!front) { fwd += this.sitNow * 0.22 * b.y; }
      if (this.charge && front) fwd += 0.18 * this.charge;
      this.foot.set(this.pos.x + cos * side - sin * fwd, 0, this.pos.z - sin * side - cos * fwd);
      this.foot.y = (this.onGround && !fallen ? floorAt(w, this.foot.x, this.pos.y, this.foot.z) : this.pos.y) + up + this.body.position.y;
      // Front knees bend back, hocks bend the other way: that is what makes it read as an animal.
      const bend = front ? 1 : -1;
      this.pole.set(sin * bend, 0.15, cos * bend);
      const long = b.shank[front ? 0 : 1] * k, heel = front ? 0.12 : 0.55, tip = up > 0.02 ? 0.35 : 0;
      this.foot.y += long * Math.cos(heel); this.foot.x += sin * long * Math.sin(heel); this.foot.z += cos * long * Math.sin(heel);
      if (fallen > 0) { m.turn(`up${l}`, (front ? 0.9 : -0.9) * fallen, 0, 0); m.turn(`low${l}`, front ? -1 * fallen : 1 * fallen, 0, 0); m.turn(`paw${l}`, 0, 0, 0); continue; }
      reach(m.b[`up${l}`], m.b[`low${l}`], b.upper, b.lower, this.foot, this.pole);
      // The foot keeps its own angle to the ground, whatever the leg above it does.
      settle(m.b[`paw${l}`], m.mesh, heel + tip);
    }
  }
  protected poseTail(_dt: number, run: number) {
    const m = this.beast, t = this.age;
    m.turn('tail1', -0.75 + run * 0.7 + this.charge * 0.5, Math.sin(t * 2.3) * 0.22 - this.drift.side * 0.06, 0);
    m.turn('tail2', 0.15 + Math.sin(t * 2.3 - 0.8) * 0.1, Math.sin(t * 2.3 - 0.9) * 0.28, 0); m.turn('tail3', 0.2 + Math.sin(t * 2.3 - 1.6) * 0.12, Math.sin(t * 2.3 - 1.8) * 0.32, 0);
  }
}

/** Haunch, shin and long foot for both sides, with joints that overlap so no gap opens when they bend. */
export function beastLegs(s: Sculpt<BeastBone>, b: Build, o: { c: number; c2: number; foot: number; thigh: [number, number]; shin: number; glow?: number }) {
  for (const [i, f] of (['F', 'B'] as const).entries()) {
    const r = o.thigh[i], long = b.shank[i];
    s.pair(`up${f}L`, `up${f}R`, loft([{ y: 0.09, rx: r * 0.5, rz: r * 0.8 }, { y: 0, rx: r * 0.85, rz: r * 1.35 }, { y: -b.upper * 0.4, rx: r * 0.7, rz: r * 1.05 }, { y: -b.upper * 0.82, rx: o.shin * 1.15, rz: o.shin * 1.4 }, { y: -b.upper - o.shin * 0.5, rx: o.shin * 0.8 }], 7, { rough: 0.12, seed: i + 2 }), { c: o.c, c2: o.c2, glow: o.glow });
    s.pair(`low${f}L`, `low${f}R`, taper(-b.lower - o.shin * 0.4, o.shin * 1.05, o.shin * 0.66, { sides: 6, bulge: o.shin * 0.22 }), { c: o.c2, c2: o.foot, at: [0, o.shin * 0.3, 0] });
    s.pair(`paw${f}L`, `paw${f}R`, taper(-long, o.shin * 0.72, o.shin * 0.6, { sides: 6 }), { c: o.foot });
    if (i) s.pair(`paw${f}L`, `paw${f}R`, taper(0.07, o.shin * 0.5, 0.002, { sides: 4 }), { c: o.foot, at: [0, -0.01, 0.01], rot: [0.5, 0, 0] });
  }
}
