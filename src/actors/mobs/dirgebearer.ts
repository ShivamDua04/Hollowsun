import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Creature, type Script, type SpawnOpts } from './creature';
import { DungeonBoss } from './dungeonboss';
import { Model, blueprint } from './model';
import { Drift, Feet, damp, ease, floorAt, noise1, reach, settle } from './motion';
import { Sculpt, blob, box, loft, sheet, taper, tube, type V3 } from './sculpt';

type Side = 'L' | 'R';
type Link = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
type Bone = 'hips' | 'spine' | 'chest' | 'neck' | 'head' | 'bell' | 'clapper' | `arm${Side}` | `fore${Side}` | `fist${Side}` | `thigh${Side}` | `shin${Side}` | `foot${Side}` | 'veil1' | 'veil2' | 'skirtF' | 'skirtB' | `link${Link}`;
const INK = 0x141017, HIDE = 0x2d2730, BONE = 0xd2c6ae, BRONZE = 0x3e3a2c, GILT = 0x7d6a35, TOLL = 0xffb03a;
const ARM = 1.25, FORE = 1.35, THIGH = 0.8, SHIN = 0.85;
const LINKS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** The last pallbearer. It could not put the bell down, so it grew around it. */
const print = () => blueprint('dirgebearer', () => {
  const s = new Sculpt<Bone>().bone('hips', null, 0, 1.55, 0.45).bone('spine', 'hips', 0, 0.35, -0.2).bone('chest', 'spine', 0, 0.55, -0.45).bone('neck', 'chest', 0, 0.1, -0.62).bone('head', 'neck', 0, -0.12, -0.32)
    .bone('bell', null, 0, 3.6, 0.35).bone('clapper', 'bell', 0, -0.35, 0)
    .bone('veil1', 'head', 0, 0.2, -0.16).bone('veil2', 'veil1', 0, -0.18, 0).bone('skirtF', 'hips', 0, 0.05, -0.32).bone('skirtB', 'hips', 0, 0.05, 0.3);
  for (const [k, x] of [['L', -1], ['R', 1]] as const) {
    s.bone(`arm${k}`, 'chest', x * 0.78, 0.12, -0.12).bone(`fore${k}`, `arm${k}`, 0, -ARM, 0).bone(`fist${k}`, `fore${k}`, 0, -FORE, 0);
    s.bone(`thigh${k}`, 'hips', x * 0.36, -0.1, 0).bone(`shin${k}`, `thigh${k}`, 0, -THIGH, 0).bone(`foot${k}`, `shin${k}`, 0, -SHIN, 0);
  }
  for (const i of LINKS) s.bone(`link${i}`, null, 0, 2, 0);
  s.add('hips', loft([{ y: -0.35, rx: 0.32 }, { y: -0.05, rx: 0.52, rz: 0.42 }, { y: 0.35, rx: 0.42, rz: 0.36 }], 8, { rough: 0.2 }), { c: INK, c2: HIDE });
  s.add('spine', loft([{ y: -0.3, rx: 0.4, rz: 0.34, z: 0.1 }, { y: 0.1, rx: 0.42, rz: 0.34, z: -0.05 }, { y: 0.6, rx: 0.6, rz: 0.46, z: -0.35 }], 8, { rough: 0.2 }), { c: HIDE, c2: INK });
  s.add('chest', loft([{ y: -0.45, rx: 0.48, rz: 0.4, z: 0.12 }, { y: -0.1, rx: 0.78, rz: 0.55 }, { y: 0.25, rx: 0.8, rz: 0.55, z: 0.02 }, { y: 0.5, rx: 0.5, rz: 0.4, z: 0.1 }], 9, { rough: 0.18 }), { c: INK, c2: HIDE });
  for (let i = 0; i < 5; i++) s.pair('chest', 'chest', tube([[0.05, 0.12 - i * 0.13, -0.6 + i * 0.03], [0.42, 0.16 - i * 0.13, -0.5 + i * 0.03], [0.74 - i * 0.04, 0.12 - i * 0.12, -0.16]], [0.05, 0.055, 0.015], 5), { c: 0x7d735f, c2: BONE });
  s.add('chest', blob(0.17, 0.24, 0.12, { rough: 0.35 }), { c: TOLL, glow: 0.9, at: [0, -0.12, -0.46] });
  // Knuckled spine pushing through the hide where the bell has worn it raw.
  for (let i = 0; i < 6; i++) s.add(i < 3 ? 'spine' : 'chest', blob(0.12, 0.1, 0.14, { rough: 0.2, seed: i }), { c: BONE, c2: 0x8d8270, at: i < 3 ? [0, 0.05 + i * 0.24, 0.3 - i * 0.16] : [0, 0.12 + (i - 3) * 0.14, 0.42 - (i - 3) * 0.16] });
  // Hanging head: a long bone mask behind a widow's veil.
  s.add('neck', tube([[0, 0.1, 0.3], [0, 0.05, 0], [0, -0.08, -0.3]], [0.34, 0.22, 0.17], 7), { c: HIDE, c2: INK });
  s.add('head', loft([{ y: -0.42, rx: 0.07, rz: 0.08, z: -0.12 }, { y: -0.24, rx: 0.16, rz: 0.15, z: -0.09 }, { y: 0, rx: 0.23, rz: 0.22, z: -0.04 }, { y: 0.2, rx: 0.21, rz: 0.22 }, { y: 0.32, rx: 0.09, rz: 0.12, z: 0.04 }], 9), { c: 0x9c9079, c2: BONE, rot: [0.15, 0, 0] });
  s.pair('head', 'head', blob(0.075, 0.085, 0.06, { rough: 0.3 }), { c: 0x040305, at: [0.1, 0.0, -0.225], rot: [0, 0, -0.5] });
  s.pair('head', 'head', blob(0.036, 0.011, 0.02, { rough: 0 }), { c: 0xff8a1a, glow: 1.5, at: [0.098, 0.0, -0.28], rot: [0, 0, 0.45] });
  for (let i = -3; i <= 3; i++) s.add('head', taper(-0.13 - (i % 2 ? 0.05 : 0), 0.022, 0.004, { sides: 4 }), { c: BONE, at: [i * 0.034, -0.2, -0.235 + Math.abs(i) * 0.012] });
  s.pair('head', 'head', tube([[0.16, 0.22, 0], [0.4, 0.3, 0.1], [0.62, 0.18, -0.02], [0.66, -0.08, -0.22], [0.52, -0.26, -0.34]], [0.085, 0.08, 0.062, 0.04, 0.005], 6), { c: INK, c2: BONE });
  s.soft(['veil1', 'veil2'], sheet(0.5, 0.56, 0.36, { cols: 6, rows: 3, torn: 0.9, curve: -0.13, seed: 5 }), { c: 0x15121a, c2: 0x3a2f2c, at: [0, 0.12, -0.05], rot: [0.12, 0, 0] });
  // The bell: cracked, gilded, lit from inside by a heart that swings.
  const bell = [[-0.98, 1.02], [-0.86, 0.94], [-0.55, 0.76], [0, 0.66], [0.42, 0.58], [0.64, 0.4], [0.74, 0.12]] as const;
  s.add('bell', loft(bell.map(([y, rx]) => ({ y, rx })), 12, { open: true, rough: 0.03 }), { c: BRONZE, c2: 0x5a5138 });
  s.add('bell', loft(bell.slice(0, 5).map(([y, rx]) => ({ y: y + 0.01, rx: rx * 0.9 })), 12, { open: true }), { c: 0x1a0d06, c2: 0x5a2408, glow: 0.5 });
  for (const [y, r] of [[-0.9, 1.0], [-0.5, 0.765], [0.36, 0.615]] as const) s.add('bell', tube(ringPath(r, y, 12), 0.045, 5), { c: GILT });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.add('bell', box(0.13, 0.42, 0.04, 0.8), { c: i % 3 ? GILT : TOLL, glow: i % 3 ? 0 : 0.9, at: [Math.sin(a) * 0.72, -0.14, Math.cos(a) * 0.72], rot: [-0.12, a, 0] }); }
  s.add('bell', tube([[0.52, 0.42, -0.42], [0.42, 0.18, -0.56], [0.58, -0.08, -0.42], [0.44, -0.34, -0.6], [0.62, -0.62, -0.58], [0.5, -0.95, -0.86]], [0.012, 0.03, 0.022, 0.034, 0.026, 0.04], 4), { c: TOLL, glow: 1.6 });
  s.add('bell', tube([[-0.14, 0.72, 0], [-0.16, 1.0, 0], [0.16, 1.0, 0], [0.14, 0.72, 0]], 0.07, 6), { c: GILT });
  s.add('clapper', taper(-0.55, 0.035, 0.045, { sides: 6 }), { c: BRONZE }); s.add('clapper', blob(0.19, 0.23, 0.19, { rough: 0.25 }), { c: 0xff6a18, c2: TOLL, glow: 1.6, at: [0, -0.62, 0] });
  for (const [i, a] of [0.4, 1.7, 2.9, 4.3, 5.4].entries()) { const h = 0.16 + (i % 3) * 0.07; s.add('chest', taper(h, 0.045, 0.036, { sides: 6 }), { c: 0xcdbf9f, at: [Math.sin(a) * 0.55, 0.36, 0.05 + Math.cos(a) * 0.22] }); s.add('chest', taper(0.11, 0.025, 0.002, { sides: 4 }), { c: 0xff8a2a, c2: 0xffd070, glow: 2, at: [Math.sin(a) * 0.55, 0.36 + h, 0.05 + Math.cos(a) * 0.22] }); }
  s.pair('chest', 'chest', blob(0.36, 0.32, 0.36, { rough: 0.25, seed: 9 }), { c: HIDE, c2: INK, at: [0.72, 0.14, -0.08] });
  s.pair('armL', 'armR', taper(-ARM - 0.05, 0.27, 0.15, { sides: 7, bulge: 0.05 }), { c: HIDE, c2: INK });
  s.pair('foreL', 'foreR', taper(-FORE - 0.05, 0.17, 0.2, { sides: 7, bulge: 0.08 }), { c: INK, c2: HIDE, at: [0, 0.05, 0] });
  for (let i = 0; i < 4; i++) s.pair('foreL', 'foreR', tube(ringPath(0.24 - i * 0.004, -0.42 - i * 0.2, 7), 0.045, 4), { c: 0x57534f });
  s.pair('foreL', 'foreR', sheet(0.44, 0.34, 0.8, { cols: 3, rows: 3, torn: 0.5 }), { c: 0x1d1820, c2: 0x08070a, at: [0, -0.3, 0.22], rot: [0.25, 0, 0] });
  s.pair('fistL', 'fistR', blob(0.29, 0.25, 0.31, { rough: 0.2 }), { c: INK, c2: HIDE, at: [0, -0.12, -0.02] });
  for (let i = 0; i < 4; i++) { s.pair('fistL', 'fistR', blob(0.082, 0.09, 0.1, { rough: 0.15, seed: i }), { c: BONE, at: [-0.19 + i * 0.125, -0.1, -0.27] }); s.pair('fistL', 'fistR', taper(-0.2, 0.07, 0.045, { sides: 5 }), { c: INK, at: [-0.19 + i * 0.125, -0.14, -0.28], rot: [0.5, 0, 0] }); }
  s.pair('thighL', 'thighR', taper(-THIGH - 0.05, 0.27, 0.17, { sides: 7, bulge: 0.04 }), { c: HIDE, c2: INK, at: [0, 0.05, 0] });
  s.pair('shinL', 'shinR', taper(-SHIN, 0.18, 0.14, { sides: 6, bulge: 0.04 }), { c: INK, c2: HIDE, at: [0, 0.04, 0] });
  s.pair('footL', 'footR', loft([{ y: -0.16, rx: 0.2, rz: 0.27, z: -0.1 }, { y: 0.06, rx: 0.14, rz: 0.16 }], 7), { c: INK });
  s.add('skirtF', sheet(0.85, 0.72, 1.15, { cols: 5, rows: 3, torn: 0.4, curve: -0.12, seed: 8 }), { c: 0x2e1f1a, c2: 0x0b080a });
  s.add('skirtB', sheet(0.95, 1.05, 1.25, { cols: 5, rows: 3, torn: 0.4, curve: 0.14, seed: 3 }), { c: 0x2e1f1a, c2: 0x0b080a });
  for (const i of LINKS) s.add(`link${i}`, tube([[-0.07, -0.13, 0], [-0.09, 0, 0], [-0.07, 0.13, 0], [0.07, 0.13, 0], [0.09, 0, 0], [0.07, -0.13, 0], [-0.07, -0.13, 0]], 0.035, 4), { c: 0x55504a });
  return s.build();
});
function ringPath(r: number, y: number, n: number): V3[] { return Array.from({ length: n + 1 }, (_, i): V3 => [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r]); }

/**
 * Phase one it walks on its fists under the weight, and tolls. Phase two the strap breaks:
 * lighter, angrier, it swings the bell by its chain.
 */
export class Dirgebearer extends DungeonBoss {
  protected readonly title = { name: 'The Dirgebearer', title: 'It Carries the Bell for Everyone' };
  protected accent = TOLL;
  private m = new Model<Bone>(print(), 0x7a5226, TOLL);
  private feet = new Feet([{ x: -0.85, z: -1.05, group: 0 }, { x: 0.85, z: -1.05, group: 1 }, { x: -0.42, z: 0.5, group: 1 }, { x: 0.42, z: 0.5, group: 0 }], { stride: 1.3, seconds: 0.42, lift: 0.4, onStep: (at) => this.step(at) });
  private drift = new Drift();
  private raise = 0; private swipe = 0; private swipeSide = 1; private stoop = 0; private ring = 0; private free = 0;
  private bell = new THREE.Vector3(); private bellTilt = 0;
  /** Where the flail wants the bell, or null while it hangs from the hand. */
  private throwTo: THREE.Vector3 | null = null;
  private hand = new THREE.Vector3(); private pole = new THREE.Vector3(); private want = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'dirgebearer', at, { hp: 520, radius: 1.1, height: 3.7, speed: 2.5, damage: 20, poise: 130, weight: 1, xp: 180, ash: 90 }, o);
    this.wear(this.m);
    this.bell.set(at.x, at.y + 3.6, at.z);
  }
  private step(at: THREE.Vector3) {
    const near = 1 - at.distanceTo(this.target.pos) / 16;
    if (near > 0) this.ctx.cam.shake(0.07 * near, 0.1);
    this.ctx.audio.sfx('hit', { at, volume: 0.3, pitch: 0.4 });
    this.ctx.fx.smoke(at, { color: 0x2a2428, count: 3, size: 0.6, seconds: 0.6 });
  }

  protected moves(d: number) {
    const near = d < 5, two = this.phase === 2;
    return [
      { id: 'slam', weight: near ? 3 : 0, make: () => this.slam() },
      { id: 'sweep', weight: near ? 3 : 0, make: () => this.sweep() },
      { id: 'toll', weight: two ? 0 : d < 13 ? 2 : 0, make: () => this.toll(), rest: 1.2 },
      { id: 'charge', weight: d > 6 ? 3 : 0, make: () => this.ram(), rest: 1 },
      { id: 'throw', weight: two && d > 4 ? 4 : 0, make: () => this.hurl() },
      { id: 'whirl', weight: two && d < 7 ? 3 : 0, make: () => this.whirl(), rest: 1.4 },
      { id: 'mourners', weight: this.tier >= 2 && this.crowd() === 0 ? 1.4 : 0, make: () => this.summon(), rest: 1.5 },
    ];
  }
  private crowd() { return this.ctx.actors.list.filter((a) => a.alive && a !== this && a.team === 'hollow' && a.pos.distanceTo(this.pos) < 25).length; }

  private *slam(): Script {
    yield* this.windup(0.9, { turn: 3, pitch: 0.6, each: (dt) => { this.raise = damp(this.raise, 1, 7, dt); } });
    this.raise = 0; this.stoop = 1;
    this.impact(this.ground(2.6), 2.9, 1.2, 0.6);
    yield* this.wait(0.3);
    if (this.phase === 2 || this.tier >= 4) this.wave(this.ground(2.6), 9, 9, 0.7);
    yield* this.wait(0.85, () => { this.stoop = 1; });
    this.stoop = 0;
  }
  private *sweep(): Script {
    this.swipeSide = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < (this.phase === 2 ? 2 : 1); i++) {
      yield* this.windup(i ? 0.5 : 0.7, { turn: 4, pitch: 0.75, each: (dt) => { this.swipe = damp(this.swipe, -1, 9, dt); } });
      this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.7 });
      let hit = false;
      yield* this.wait(0.22, (_dt, t) => { this.swipe = -1 + t * 2.4; if (!hit && t > 0.35) { hit = true; this.hit(3.6, 1.25, { push: 11, lift: 4, poise: 40 }); } });
      yield* this.wait(0.15);
      this.swipeSide = -this.swipeSide;
    }
    yield* this.wait(0.7, (dt) => { this.swipe = damp(this.swipe, 0, 5, dt); });
    this.swipe = 0;
  }
  /** Three tolls, three rings along the ground. */
  private *toll(): Script {
    yield* this.windup(1, { turn: 1, pitch: 0.4, each: (dt) => { this.ring = damp(this.ring, 0.6, 5, dt); } });
    for (let i = 0; i < (this.tier >= 3 ? 4 : 3); i++) {
      this.ring = i % 2 ? -1 : 1;
      this.ctx.audio.sfx('bell', { at: this.pos, pitch: 0.45 });
      this.ctx.cam.shake(0.2, 0.3);
      this.wave(this.ground(), 15, 9.5, 0.75);
      yield* this.wait(0.72, (dt) => { this.ring = damp(this.ring, 0, 2.2, dt); });
    }
    yield* this.wait(0.8, () => { this.stoop = 0.6; });
    this.stoop = 0;
  }
  /** Runs head down until something stops it. A wall stops it for a while. */
  private *ram(): Script {
    this.ctx.fx.telegraph(this.ground(), { color: TOLL, radius: 1.4, seconds: 0.95, dir: this.aimFlat(), length: 13 });
    yield* this.windup(0.95, { turn: 3.5, pitch: 0.5, each: () => { this.stoop = 0.8; } });
    const from = this.pos.clone(), dir = this.forward(new THREE.Vector3());
    let hit = false, slow = 0, crashed = false;
    yield* this.dash(dir, 11.5, 1.25, (dt) => {
      if (!hit) hit = this.hit(1.3, 1.2, { mult: 1.15, push: 13, lift: 6, poise: 50 });
      slow = Math.hypot(this.pos.x - from.x, this.pos.z - from.z) < 3 * dt ? slow + dt : 0;
      from.copy(this.pos);
      if (slow > 0.12) { crashed = true; return true; }
    });
    if (crashed) { this.impact(this.ground(1), 2, 0, 0.7); this.stoop = 0; this.applyStatus('stagger', 5); yield; }
    yield* this.wait(0.8);
    this.stoop = 0;
  }
  /** Throws the bell at where you stand, then drags it back through where you ran. */
  private *hurl(): Script {
    const aim = this.target.pos.clone();
    yield* this.windup(0.85, { turn: 4, pitch: 0.6, each: (_dt, t) => { this.swipeSide = 1; this.swipe = -t; if (t < 0.55) aim.copy(this.target.pos); } });
    const reach = 11, d = aim.clone().sub(this.pos).setY(0), len = Math.min(reach, d.length());
    d.normalize(); aim.copy(this.pos).addScaledVector(d, len); aim.y = floorAt(this.ctx.world, aim.x, this.pos.y, aim.z);
    this.mark(aim, 2.7, 0.42, 1.25, () => this.ctx.audio.sfx('bell', { at: aim, pitch: 0.6 }));
    this.swipe = 1; this.throwTo = aim.clone().setY(aim.y + 0.75);
    this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.5 });
    yield* this.wait(1);
    this.swipe = -0.5; this.throwTo = null;
    this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.7 });
    let hit = false;
    yield* this.wait(0.4, () => { if (!hit) hit = this.burstHit(this.bell, 1.1, { mult: 0.8 }); });
    this.swipe = 0;
    yield* this.wait(0.6);
  }
  private *whirl(): Script {
    this.ctx.fx.telegraph(this.ground(), { color: TOLL, radius: 6, seconds: 0.95 });
    yield* this.windup(0.95, { turn: 2, pitch: 0.55 });
    let next = 0, a = this.yaw;
    yield* this.wait(1.9, (dt, t) => {
      a += dt * 8.5; this.swipe = 0.6;
      const r = 2.6 + Math.sin(t * Math.PI) * 2.4;
      (this.throwTo ??= new THREE.Vector3()).set(this.pos.x + Math.sin(a) * r, this.pos.y + 1.1, this.pos.z + Math.cos(a) * r);
      this.yaw = a + Math.PI;
      if ((next -= dt) <= 0 && this.burstHit(this.bell, 1.35, { mult: 0.9 })) next = 0.5;
    });
    this.throwTo = null; this.swipe = 0; this.stoop = 0.8;
    // Dizzy: the best opening in the fight.
    yield* this.wait(1.5);
    this.stoop = 0;
  }
  private *summon(): Script {
    yield* this.windup(0.9, { turn: 1, pitch: 0.5, each: () => { this.raise = 0.5; } });
    this.raise = 0; this.ring = 1;
    this.ctx.audio.sfx('bell', { at: this.pos, pitch: 0.7 });
    for (let i = 0; i < 2 + Math.floor(this.tier / 2); i++) {
      const a = this.yaw + 1 + i * 1.3, x = this.pos.x + Math.sin(a) * 4, z = this.pos.z + Math.cos(a) * 4, y = this.steer.stand(Math.floor(x), Math.floor(this.pos.y), Math.floor(z));
      const risen = y >= 0 && this.ctx.actors.spawn(i % 2 ? 'mawling' : 'husk', new THREE.Vector3(x, y, z), { tier: Math.max(1, this.tier - 1) });
      if (risen instanceof Creature) { this.brood.push(risen); risen.notice(false); }
    }
    yield* this.wait(0.7);
  }
  protected *transform(): Script {
    this.stoop = 1; this.throwTo = null;
    yield* this.wait(1, (_dt, t) => { this.charge = t; this.ring = Math.sin(t * 40) * 0.4; });
    this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 0.6 }); this.ctx.audio.sfx('bell', { at: this.pos, pitch: 0.35 });
    this.impact(this.ground(-1.5), 3, 0.5, 0.8);
    this.stoop = 0; this.raise = 1;
    yield* this.wait(1.1, (dt) => { this.free = damp(this.free, 1, 5, dt); });
    this.free = 1; this.raise = 0;
  }
  protected interrupted() { super.interrupted(); this.raise = this.swipe = this.stoop = 0; this.throwTo = null; }
  protected calmDown() { super.calmDown(); this.free = 0; }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, w = this.ctx.world, k = this.scale;
    this.drift.update(dt, this.vel, this.yaw);
    const hurt = this.staggered > 0 ? 1 : 0;
    this.stoopNow = damp(this.stoopNow, Math.max(this.stoop, hurt * 0.9, fallen), 9, dt); this.raiseNow = damp(this.raiseNow, this.raise, this.raise ? 8 : 20, dt); this.swipeNow = damp(this.swipeNow, this.swipe, 20, dt);
    const st = this.stoopNow, up = this.raiseNow, sw = this.swipeNow * this.swipeSide, breath = Math.sin(t * 1.5), upright = this.free * 0.28 + up * 0.5;
    this.feet.update(dt, w, this.pos, this.yaw, this.vel, k);
    m.shift('hips', 0, breath * 0.025 - st * 0.35 - fallen * 0.7, -this.charge * 0.05);
    m.turn('hips', upright * 0.35 - st * 0.12, 0, this.drift.side * 0.02);
    m.turn('spine', upright * 0.5 - st * 0.22 + breath * 0.02, sw * 0.25, 0);
    m.turn('chest', upright * 0.45 - st * 0.2 - this.jolt * 0.06, sw * 0.5, breath * 0.015);
    m.turn('neck', 0.1 - upright * 0.7 + st * 0.2, noise1(t * 0.4) * 0.18, 0);
    m.turn('head', 0.42 - upright * 0.6 + this.charge * 0.35 + fallen * 0.4, noise1(t * 0.5 + 2) * 0.2, noise1(t * 0.35 + 6) * 0.15 + hurt * Math.sin(t * 9) * 0.1);
    const lag = -this.drift.forward * 0.12;
    m.turn('veil1', lag + Math.sin(t * 1.3) * 0.06, 0, -this.drift.side * 0.05); m.turn('veil2', lag + Math.sin(t * 1.3 - 0.8) * 0.1, 0, 0);
    m.turn('skirtF', -0.1 + Math.sin(t * 1.1) * 0.05 - Math.max(0, this.drift.forward) * 0.05, 0, 0); m.turn('skirtB', 0.12 + this.drift.forward * 0.08, 0, 0);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const place = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(this.pos.x + (cos * x + sin * z) * k, this.pos.y + y * k, this.pos.z + (-sin * x + cos * z) * k);
    for (const [i, s] of (['L', 'R'] as const).entries()) {
      const x = i ? 1 : -1, mine = this.swipeSide === x ? 1 : 0;
      this.hand.copy(this.feet.feet[2 + i].at); this.hand.y += 0.16 * k + this.body.position.y;
      this.pole.set(-sin + cos * x * 0.4, 0.1, -cos - sin * x * 0.4);
      reach(m.b[`thigh${s}`], m.b[`shin${s}`], THIGH, SHIN, this.hand, this.pole);
      settle(m.b[`foot${s}`], m.mesh);
      // Fists carry its weight until they are needed for something worse.
      this.hand.copy(this.feet.feet[i].at); this.hand.y += 0.32 * k;
      if (up > 0.01) this.hand.lerp(place(x * 0.55, 4.7, -0.7, this.want), ease(up));
      const swing = Math.abs(this.swipeNow) * mine;
      if (swing > 0.01) this.hand.lerp(place(x * (1.7 - Math.max(0, this.swipeNow) * 2.9), 1.5, -1.0 - Math.max(0, 1 - Math.abs(this.swipeNow - 0.2)) * 1.6 + Math.min(0, this.swipeNow) * -1.4, this.want), Math.min(1, swing * 1.4));
      this.pole.set(cos * x + sin * 0.8, 0.15, -sin * x + cos * 0.8);
      reach(m.b[`arm${s}`], m.b[`fore${s}`], ARM, FORE, this.hand, this.pole);
      settle(m.b[`fist${s}`], m.mesh, up * 2.4 + 0.15, x * (0.25 + swing * Math.max(0, this.swipeNow) * 0.9), 0);
    }
    this.poseBell(dt, st, fallen);
  }
  private stoopNow = 0; private raiseNow = 0; private swipeNow = 0;

  private poseBell(dt: number, stoop: number, fallen: number) {
    const m = this.m, t = this.age, mesh = m.mesh, back = _b.set(0, 0.95, 0.72), free = ease(this.free);
    m.b.chest.updateWorldMatrix(true, false); m.b.chest.localToWorld(back);
    const hang = m.b.fistR.getWorldPosition(this.want); hang.y = Math.max(this.pos.y + 0.95, hang.y - 0.9);
    hang.x += Math.cos(this.yaw) * 0.7; hang.z -= Math.sin(this.yaw) * 0.7;
    if (this.throwTo) hang.copy(this.throwTo);
    back.lerp(hang, free);
    if (free < 0.05) this.bell.copy(back); else this.bell.lerp(back, 1 - Math.exp(-(this.throwTo ? 13 : 8) * dt));
    this.bellTilt = damp(this.bellTilt, this.throwTo ? 1.2 : 0.42 * (1 - free) + stoop * 0.5 * (1 - free), 6, dt);
    const local = mesh.worldToLocal(_c.copy(this.bell));
    m.b.bell.position.copy(local); m.b.bell.position.y -= fallen * 1.2;
    m.turn('bell', this.bellTilt * (1 - fallen) + this.ring * 0.3 * (1 - free), 0, Math.sin(t * 1.1) * 0.05 + this.ring * 0.32 * (1 - free) + this.drift.side * 0.05 + fallen * 1.3);
    m.turn('clapper', Math.sin(t * 2) * 0.12, 0, -this.ring * 0.9 + Math.sin(t * 1.6) * 0.15);
    // The chain sags from the fist to the crown of the bell.
    const from = mesh.worldToLocal(m.b.fistR.getWorldPosition(_a)), to = _b.copy(m.b.bell.position); to.y += 0.8;
    const span = from.distanceTo(to), sag = Math.max(0, 2.2 - span) * 0.35;
    for (const i of LINKS) {
      const u = (i + 0.5) / LINKS.length, l = m.b[`link${i}`];
      l.position.lerpVectors(from, to, u); l.position.y -= Math.sin(u * Math.PI) * sag;
      l.scale.setScalar(free > 0.3 ? 1 : 0.001); l.scale.y *= Math.max(0.8, span / 1.9);
      _d.subVectors(to, from).normalize();
      l.quaternion.setFromUnitVectors(_y, _d).multiply(_q.setFromAxisAngle(_y, i % 2 ? 0 : Math.PI / 2));
    }
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
