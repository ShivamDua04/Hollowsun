import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { Creature, type Script, type SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Drift, damp, ease, floorAt, noise1, reach } from './motion';
import { orb } from './shots';
import { Sculpt, blob, box, loft, sheet, taper, tube } from './sculpt';

type Side = 'L' | 'R';
type Strip = 0 | 1 | 2 | 3 | 4 | 5 | 6;
type Bone = 'core' | 'chest' | 'neck' | 'head' | 'jaw' | 'halo' | `arm${Side}` | `fore${Side}` | `hand${Side}` | `f${Side}` | `robe${Strip}a` | `robe${Strip}b` | `robe${Strip}c` | 'hair1' | 'hair2' | 'hair3';
const INK = 0x14121c, SHROUD = 0x2a2838, SHROUD_END = 0x08070c, BONE = 0xe4dcc8, GRIEF = 0x9fe8ff;
const ARM = 0.62, FORE = 0.66;
const STRIPS = [0, 1, 2, 3, 4, 5, 6] as const;

/** A mourner who screamed until nothing was left but the scream. */
const print = () => blueprint('wailer', () => {
  const s = new Sculpt<Bone>().bone('core', null, 0, 1.25, 0).bone('chest', 'core', 0, 0.35, 0).bone('neck', 'chest', 0, 0.42, -0.05).bone('head', 'neck', 0, 0.2, -0.08)
    .bone('jaw', 'head', 0, -0.02, -0.02).bone('halo', 'chest', 0, 0.75, 0.2)
    .bone('hair1', 'head', 0, 0.3, 0.12).bone('hair2', 'hair1', 0, 0.12, 0.28).bone('hair3', 'hair2', 0, 0.02, 0.36);
  for (const [side, x] of [['L', -1], ['R', 1]] as const) {
    s.bone(`arm${side}`, 'chest', x * 0.24, 0.3, -0.02).bone(`fore${side}`, `arm${side}`, 0, -ARM, 0).bone(`hand${side}`, `fore${side}`, 0, -FORE, 0).bone(`f${side}`, `hand${side}`, 0, -0.13, 0);
  }
  s.add('chest', loft([{ y: -0.4, rx: 0.12, rz: 0.1 }, { y: -0.1, rx: 0.17, rz: 0.12 }, { y: 0.2, rx: 0.26, rz: 0.15 }, { y: 0.36, rx: 0.2, rz: 0.13 }, { y: 0.44, rx: 0.07 }], 7, { rough: 0.15 }), { c: INK, c2: SHROUD });
  for (let i = 0; i < 4; i++) s.add('chest', tube([[-0.17 + i * 0.012, 0.16 - i * 0.1, 0.02], [-0.13, 0.13 - i * 0.1, -0.13], [0, 0.09 - i * 0.1, -0.17], [0.13, 0.13 - i * 0.1, -0.13], [0.17 - i * 0.012, 0.16 - i * 0.1, 0.02]], 0.017, 4), { c: 0x9a927e, c2: BONE });
  s.add('chest', blob(0.075, 0.1, 0.06, { rough: 0.2 }), { c: GRIEF, glow: 1.3, at: [0, 0.02, -0.08] });
  s.add('neck', taper(0.24, 0.055, 0.045, { sides: 6 }), { c: SHROUD });
  // The face: a long porcelain mourner with the mouth torn down to the chest.
  s.add('head', loft([{ y: 0.02, rx: 0.075, rz: 0.06, z: -0.07 }, { y: 0.09, rx: 0.12, rz: 0.09, z: -0.06 }, { y: 0.19, rx: 0.145, rz: 0.12, z: -0.04 }, { y: 0.3, rx: 0.14, rz: 0.13, z: -0.01 }, { y: 0.38, rx: 0.07, rz: 0.08, z: 0.02 }], 9), { c: BONE, c2: 0xcfc6b2 });
  s.add('jaw', loft([{ y: -0.2, rx: 0.035, rz: 0.03, z: -0.09 }, { y: -0.13, rx: 0.075, rz: 0.055, z: -0.07 }, { y: 0.03, rx: 0.1, rz: 0.075, z: -0.05 }], 8, { open: true }), { c: 0xb9af9a, c2: BONE });
  s.add('head', blob(0.062, 0.12, 0.05, { rough: 0 }), { c: 0x030206, at: [0, -0.03, -0.115] });
  s.add('jaw', blob(0.05, 0.1, 0.035, { rough: 0 }), { c: GRIEF, glow: 0.9, at: [0, -0.04, -0.108] });
  for (const x of [-1, 1]) {
    s.add('head', blob(0.05, 0.062, 0.034, { rough: 0.25, seed: x + 3 }), { c: 0x020104, at: [x * 0.064, 0.2, -0.14], rot: [0, 0, x * 0.5] });
    for (const [dx, l] of [[-0.018, 0.17], [0.006, 0.26], [0.026, 0.12]] as const) s.add('head', tube([[x * 0.062 + dx, 0.175, -0.166], [x * 0.068 + dx, 0.175 - l * 0.4, -0.156], [x * 0.062 + dx * 0.7, 0.175 - l * 0.75, -0.146], [x * 0.055 + dx * 0.5, 0.175 - l, -0.128]], [0.009, 0.008, 0.006, 0.002], 4), { c: GRIEF, glow: 1.5 });
  }
  // Hood and long hair, drifting as if under water.
  s.add('head', loft([{ y: -0.06, rx: 0.21, rz: 0.17, z: 0.08 }, { y: 0.14, rx: 0.215, rz: 0.19, z: 0.07 }, { y: 0.33, rx: 0.19, rz: 0.19, z: 0.06 }, { y: 0.47, rx: 0.09, rz: 0.13, z: 0.12 }, { y: 0.54, rx: 0.01, z: 0.24 }], 8, { open: true, rough: 0.1 }), { c: SHROUD, c2: INK });
  // Funeral pins fan out from the hood.
  for (let i = -3; i <= 3; i++) { const a = i * 0.36, l = 0.62 - Math.abs(i) * 0.07; s.add('head', taper(l, 0.017, 0.006, { sides: 4 }), { c: INK, c2: BONE, at: [Math.sin(a) * 0.1, 0.3 + Math.cos(a) * 0.06, 0.12], rot: [0.25, 0, -a] }); s.add('head', blob(0.026, 0.04, 0.02, { detail: 0, rough: 0 }), { c: GRIEF, glow: 1.3, at: [Math.sin(a) * (0.1 + l), 0.3 + Math.cos(a) * (0.06 + l * 0.97), 0.12 + l * 0.25] }); }
  for (const [x, y, l, r] of [[0, 0, 0.95, 0.09], [0.11, -0.05, 0.8, 0.07], [-0.11, -0.04, 0.85, 0.07], [0.05, 0.08, 0.7, 0.05], [-0.06, 0.07, 0.75, 0.05]] as const) s.soft(['hair1', 'hair2', 'hair3'], tube([[x, y, -0.08], [x * 1.2, y + 0.1, l * 0.3], [x * 1.6, y + 0.06, l * 0.65], [x * 1.9, y + 0.16, l]], [r, r * 0.9, r * 0.6, 0.004], 4, 0.45), { c: INK, c2: 0x3b4a5e });
  s.add('chest', loft([{ y: 0.02, rx: 0.33, rz: 0.24 }, { y: 0.22, rx: 0.31, rz: 0.22 }, { y: 0.4, rx: 0.19, rz: 0.17 }, { y: 0.48, rx: 0.1, rz: 0.1 }], 8, { open: true, rough: 0.2, seed: 4 }), { c: SHROUD_END, c2: SHROUD });
  for (const i of STRIPS) {
    const a = (i / 7) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), long = 1.35 + (i % 3) * 0.22;
    s.bone(`robe${i}a`, 'core', x * 0.13, 0.14, z * 0.11).bone(`robe${i}b`, `robe${i}a`, x * 0.06, -long * 0.36, z * 0.06).bone(`robe${i}c`, `robe${i}b`, x * 0.02, -long * 0.32, z * 0.02);
    s.soft([`robe${i}a`, `robe${i}b`, `robe${i}c`], sheet(0.24, 0.36, long, { cols: 3, rows: 6, torn: 0.28, curve: 0.05, seed: i + 2 }), { c: SHROUD, c2: SHROUD_END, rot: [-0.12, a, 0] });
  }
  s.add('core', loft([{ y: -0.95, rx: 0.24, rz: 0.2 }, { y: -0.4, rx: 0.2, rz: 0.16 }, { y: 0.12, rx: 0.13, rz: 0.1 }], 7, { open: true, rough: 0.2 }), { c: 0x050408, c2: INK });
  s.add('core', loft([{ y: -0.5, rx: 0.03 }, { y: -0.2, rx: 0.1 }, { y: 0.12, rx: 0.14, rz: 0.11 }], 6), { c: 0x050408, c2: INK });
  s.pair('armL', 'armR', taper(-ARM, 0.06, 0.03, { sides: 5, bulge: 0.012 }), { c: SHROUD, c2: 0x5a5866 });
  s.pair('foreL', 'foreR', taper(-FORE, 0.034, 0.022, { sides: 5, bulge: 0.01 }), { c: 0x5a5866, c2: BONE });
  s.pair('foreL', 'foreR', sheet(0.3, 0.12, 0.62, { cols: 2, rows: 3, torn: 0.5 }), { c: SHROUD, c2: SHROUD_END, at: [0, -0.04, 0.03], rot: [0.12, 0, 0] });
  s.pair('handL', 'handR', loft([{ y: 0, rx: 0.026, rz: 0.02 }, { y: -0.08, rx: 0.055, rz: 0.02 }, { y: -0.14, rx: 0.05, rz: 0.018 }], 6), { c: BONE });
  for (const [x, l, r] of [[-0.042, 0.2, -0.12], [-0.014, 0.25, -0.03], [0.014, 0.24, 0.05], [0.042, 0.19, 0.15]] as const) s.pair('fL', 'fR', taper(-l, 0.013, 0.003, { sides: 4, bulge: 0.004 }), { c: BONE, c2: 0x2a2230, at: [x, 0, 0], rot: [0, 0, r] });
  s.pair('handL', 'handR', taper(-0.15, 0.014, 0.003, { sides: 4 }), { c: BONE, c2: 0x2a2230, at: [-0.045, -0.04, 0], rot: [0.3, 0, -0.8] });
  // Grave tablets orbit its shoulders like a broken halo.
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, k = 0.62; s.add('halo', box(0.1, 0.3, 0.035, 0.7), { c: 0x3c3a48, c2: BONE, at: [Math.sin(a) * k, Math.cos(a) * k, 0.05], rot: [0.2, 0, -a] }); s.add('halo', box(0.016, 0.17, 0.04), { c: GRIEF, glow: 1.5, at: [Math.sin(a) * k, Math.cos(a) * k, 0.047], rot: [0.2, 0, -a] }); }
  return s.build();
});

/** Floats out of reach and weeps homing cries. Every scream leaves it spent and hanging low. */
export class Wailer extends Creature {
  protected accent = GRIEF;
  protected sight = 26;
  private m = new Model<Bone>(print(), 0x4a86a8, GRIEF);
  private drift = new Drift();
  private hover = 1.5; private open = 0; private cover = 1; private halo = 0; private sag = 0;
  private hand = new THREE.Vector3(); private pole = new THREE.Vector3();

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'wailer', at, { hp: 34, radius: 0.45, height: 2.3, speed: 3.4, damage: 8, poise: 14, weight: 0.1, xp: 16, ash: 6 }, o);
    this.flying = true;
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('whisper', { at: this.pos, volume: 0.9, pitch: 1.3 }); }

  protected think(dt: number) {
    const floor = floorAt(this.ctx.world, this.pos.x, this.pos.y, this.pos.z);
    // Holding its height above the ground, not above its last position, keeps it out of ravines.
    this.vel.y = THREE.MathUtils.clamp((floor + this.hover * (1 - this.sag) + Math.sin(this.age * 1.4) * 0.18 - this.pos.y) * 2.4, -5, 4);
    super.think(dt);
  }

  protected engage(dt: number, d: number) {
    this.sag = damp(this.sag, 0, 3, dt);
    this.orbit(9.5, d < 6 ? this.stats.speed * 1.25 : this.stats.speed * 0.7, dt);
    if (d < 4.2 && this.attack(() => this.shriek(), 2.6)) return;
    if (d < 17 && this.canSee(this.target)) this.attack(() => (this.tier >= 3 && Math.random() < 0.45 ? this.dirge() : this.weep()), 2.4, true);
  }

  /** Three cries, one after another, that curve towards the listener. */
  private *weep(): Script {
    yield* this.windup(0.75, { pitch: 0.7 });
    for (let i = 0; i < (this.tier >= 5 ? 4 : 3); i++) { this.cast((i - 1) * 0.5); yield* this.wait(0.24, (dt) => this.faceTowards(this.target.pos, 6, dt)); }
    yield* this.spent(1.5);
  }
  /** Rings of tears thrown out in a fan. */
  private *dirge(): Script {
    yield* this.windup(0.95, { pitch: 0.5 });
    for (let i = -3; i <= 3; i++) this.cast(i * 0.3, 0);
    yield* this.spent(1.9);
  }
  private *shriek(): Script {
    const { fx, audio } = this.ctx, at = new THREE.Vector3();
    fx.telegraph(at.set(this.pos.x, floorAt(this.ctx.world, this.pos.x, this.pos.y, this.pos.z), this.pos.z), { color: GRIEF, radius: 4.2, seconds: 0.7 });
    yield* this.windup(0.7, { pitch: 1.2 });
    audio.sfx('roar', { at: this.pos, pitch: 2.2, volume: 0.7 });
    fx.ring(at, { color: GRIEF, radius: 5, seconds: 0.4 });
    this.burstHit(this.centre(new THREE.Vector3()), 3.8, { mult: 0.9 });
    yield* this.spent(1.4);
  }
  private *spent(seconds: number): Script { yield* this.wait(seconds, (dt, t) => { this.sag = damp(this.sag, t < 0.8 ? 1 : 0, 5, dt); }); }

  private cast(angle: number, homing = 1.5) {
    const from = this.m.b.jaw.getWorldPosition(new THREE.Vector3()), t = this.target;
    const v = new THREE.Vector3(t.pos.x - from.x, t.pos.y + 1 - from.y, t.pos.z - from.z).normalize().applyAxisAngle(UP, angle).multiplyScalar(homing ? 8 : 9.5);
    this.ctx.audio.sfx('ice', { at: this.pos, pitch: 1.4, volume: 0.35 });
    this.ctx.fx.burst(from, { color: GRIEF, count: 6, speed: 2, size: 0.08, seconds: 0.3 });
    orb(this.ctx, { from, vel: v, color: GRIEF, size: 0.24, life: 3.4, damage: { ...this.blow({ push: 3, element: 'frost', status: { kind: 'chill', seconds: 1.2 } }, v.clone().normalize()), kind: 'projectile' }, team: this.team, homing: homing ? { target: t, rate: homing } : undefined });
  }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, talking = this.acting && !this.charge && this.sag < 0.3 && this.aware;
    this.drift.update(dt, this.vel, this.yaw);
    const lean = this.drift.forward * 0.07, side = this.drift.side * 0.06, limp = Math.max(this.sag, this.staggered > 0 ? 1 : 0, fallen);
    this.open = damp(this.open, !this.alive ? 1.3 : this.charge > 0 ? 0.25 + this.charge * 1.1 : talking ? 1.35 : 0.12 + limp * 0.3, 14, dt);
    this.cover = damp(this.cover, this.charge > 0 || talking || limp > 0.4 ? 0 : 1, 9, dt);
    this.halo += dt * (0.35 + this.charge * 5);
    m.shift('core', this.charge * Math.sin(t * 50) * 0.012, 0, 0);
    m.turn('core', -lean - this.jolt * 0.25 + this.charge * 0.2, 0, -side);
    m.turn('chest', -limp * 0.6 + this.charge * 0.35, noise1(t * 0.6) * 0.1, 0);
    m.turn('neck', -limp * 0.4 + this.charge * 0.25, 0, noise1(t * 0.5 + 3) * 0.18 * (1 - this.charge));
    m.turn('head', lean * 0.7 + this.charge * 0.35 - limp * 0.35, noise1(t * 0.7) * 0.12, Math.sin(t * 0.9) * 0.12 + this.charge * Math.sin(t * 44) * 0.05);
    m.shift('jaw', 0, 0.055 - this.open * 0.17, 0); m.turn('jaw', -this.open * 0.3, 0, 0);
    m.b.jaw.scale.set(1, 1 + this.open * 0.9, 1);
    m.turn('halo', 0, 0, this.halo); m.b.halo.scale.setScalar(1 + this.charge * 0.4 - fallen * 0.8);
    m.turn('hair1', 0.2 - lean, side + Math.sin(t * 1.1) * 0.15, 0); m.turn('hair2', Math.sin(t * 1.5) * 0.18, Math.sin(t * 1.2 - 1) * 0.25, 0); m.turn('hair3', Math.sin(t * 1.5 - 1) * 0.3, Math.sin(t * 1.2 - 2) * 0.35, 0);
    for (const i of STRIPS) {
      const a = (i / 7) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), w = Math.sin(t * 1.9 + i * 1.7), flare = this.charge * 0.35;
      const rx = -lean * 1.6 + w * 0.06 - z * (0.08 + flare), rz = -side * 1.6 + x * (0.08 + flare);
      m.turn(`robe${i}a`, rx, 0, rz); m.turn(`robe${i}b`, -lean * 1.3 + Math.sin(t * 1.9 + i * 1.7 - 0.9) * 0.14 - z * flare, 0, x * flare + w * 0.05); m.turn(`robe${i}c`, -lean + Math.sin(t * 1.9 + i * 1.7 - 1.8) * 0.24, 0, 0);
    }
    // Hands cover the eyes until the scream, then claw outwards.
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    for (const [s, k] of [['L', -1], ['R', 1]] as const) {
      this.hand.set(k * 0.19, 0.12, -0.2);
      m.b.head.updateWorldMatrix(true, false); m.b.head.localToWorld(this.hand);
      const wide = _wide.set(this.pos.x + cos * k * 0.85 - sin * 0.45, this.pos.y + 1.55 + this.charge * 0.35 - limp * 1.1, this.pos.z - sin * k * 0.85 - cos * 0.45);
      this.hand.lerp(wide, 1 - ease(this.cover));
      this.pole.set(cos * k * 0.9 + sin * 0.3, -0.8, -sin * k * 0.9 + cos * 0.3);
      reach(m.b[`arm${s}`], m.b[`fore${s}`], ARM, FORE, this.hand, this.pole);
      m.turn(`hand${s}`, 0.3 * (1 - this.cover), 0, 0); m.turn(`f${s}`, -0.12 * this.cover - this.charge * 0.6 + limp * 0.4, 0, 0);
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0), _wide = new THREE.Vector3();
