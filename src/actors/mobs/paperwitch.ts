import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Drift, damp, ease, floorAt } from './motion';
import { orb } from './shots';
import { Sculpt, blob, box, loft, taper, tube } from './sculpt';
import { Walker } from './walker';

type Slip = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Bone = 'canopy' | 'fringe' | 'ring' | `slip${Slip}`;
const PAPER = 0xe8dfcc, AGED = 0xa89878, SEAL = 0xff2a44, LACQUER = 0x1c1216;
const SLIPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function talisman(s: Sculpt<Bone>, bone: Bone, w: number, h: number, at: readonly [number, number, number], rot: readonly [number, number, number] = [0, 0, 0]) {
  s.add(bone, box(w, h, 0.008), { c: AGED, c2: PAPER, at, rot });
  // An eclipse over a running brush stroke.
  s.add(bone, blob(w * 0.26, w * 0.26, 0.009, { rough: 0 }), { c: SEAL, glow: 1.2, at: [at[0], at[1] + h * 0.27, at[2]], rot });
  s.add(bone, blob(w * 0.13, w * 0.13, 0.013, { rough: 0 }), { c: LACQUER, at: [at[0], at[1] + h * 0.27, at[2]], rot });
  s.add(bone, tube([[-w * 0.2, h * 0.08, 0], [w * 0.22, 0, 0], [-w * 0.16, -h * 0.12, 0], [w * 0.1, -h * 0.24, 0], [0, -h * 0.42, 0]], [0.008, 0.015, 0.01, 0.013, 0.003], 4), { c: SEAL, glow: 1.2, at, rot });
}
/** A torn parasol that floats above her by itself, hung with every charm she ever sold. */
const print = () => blueprint('paperwitch', () => {
  const s = new Sculpt<Bone>().bone('canopy', null, 0, 2.02, 0.03).bone('fringe', 'canopy', 0, 0, 0).bone('ring', null, 0, 1.05, 0);
  s.add('canopy', loft([{ y: -0.12, rx: 0.92 }, { y: 0.02, rx: 0.6 }, { y: 0.2, rx: 0.16 }, { y: 0.27, rx: 0.03 }], 11, { open: true, rough: 0.07 }), { c: 0x7c1824, c2: LACQUER });
  for (let i = 0; i < 11; i++) { const a = ((i + 0.5) / 11) * Math.PI * 2; s.add('canopy', tube([[Math.sin(a) * 0.98, -0.14, Math.cos(a) * 0.98], [Math.sin(a) * 0.6, 0.0, Math.cos(a) * 0.6], [Math.sin(a) * 0.05, 0.22, Math.cos(a) * 0.05]], 0.012, 4), { c: 0xc9b48a, c2: LACQUER }); }
  s.add('canopy', taper(0.22, 0.03, 0.012, { sides: 5 }), { c: 0xc9b48a, at: [0, 0.24, 0] }); s.add('canopy', blob(0.05, 0.06, 0.05, { rough: 0 }), { c: SEAL, glow: 1.2, at: [0, -0.02, 0] });
  // The fringe hangs all round except in front of her eyes.
  for (let i = 0; i < 14; i++) { const a = 0.75 + (i / 13) * (Math.PI * 2 - 1.5) + Math.PI, l = 0.34 + 0.2 * Math.abs(Math.sin(i * 2.7)); talisman(s, 'fringe', 0.11, l, [Math.sin(a) * 0.86, -0.13 - l / 2, Math.cos(a) * 0.86], [0, a, 0]); }
  for (const i of SLIPS) { const a = (i / 10) * Math.PI * 2; s.bone(`slip${i}`, 'ring', Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85); talisman(s, `slip${i}`, 0.13, 0.36, [0, 0, 0]); }
  return s.build();
});
const card = new THREE.BoxGeometry(0.15, 0.02, 0.4), paper = new THREE.MeshBasicMaterial({ color: 0xffd9cc }), sealed = new THREE.MeshBasicMaterial({ color: SEAL });
const stripe = new THREE.BoxGeometry(0.04, 0.03, 0.3);
function slipMesh() { return new THREE.Group().add(new THREE.Mesh(card, paper), new THREE.Mesh(stripe, sealed)); }

/** Keeps her distance, throws fans of charms, seals the ground under your feet, and falls apart into paper when cornered. */
export class Paperwitch extends Walker {
  protected accent = SEAL;
  sight = 25;
  private m = new Model<Bone>(print(), 0x8a3a44, SEAL);
  private drift = new Drift();
  private turn = 0; private ringOut = 1; private escape = 2; private spent = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'paperwitch', at, { hp: 36, radius: 0.4, height: 1.8, speed: 3.6, damage: 9, poise: 14, weight: 0.05, xp: 20, ash: 8 }, o, {
      height: 1.76, skin: 0xd9cfc4, hair: 0x0e0b12, hairStyle: 'long', eyes: SEAL, eyeGlow: 1.6, outfit: 'kimono', primary: 0xb9ac94, secondary: 0x241a20, accent: 0xa3182c, mask: 'veil',
    }, null);
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('whisper', { at: this.pos, pitch: 0.9 }); }

  protected engage(dt: number, d: number) {
    this.escape -= dt;
    if (d < 3.4 && this.escape <= 0 && this.ready < 1.6) { this.escape = 6.5; this.run(this.scatter()); return; }
    this.orbit(8.5, d < 5.5 ? this.stats.speed : this.stats.speed * 0.6, dt);
    if (d > 18 || !this.canSee(this.target)) return;
    const r = Math.random();
    this.attack(() => (r < 0.45 ? this.fan() : r < 0.8 || this.tier < 3 ? this.seals() : this.storm()), 2.2, true);
  }

  private *fan(): Script {
    this.act('castSweep', { speed: 0.7 });
    yield* this.windup(0.65, { pitch: 1.3, turn: 8 });
    const n = this.tier >= 4 ? 7 : 5;
    this.volley(n, 0.17, 12.5);
    yield* this.wait(0.35);
    if (this.tier >= 2) { this.act('castSweep'); yield* this.windup(0.45, { pitch: 1.5 }); this.volley(n - 1, 0.17, 12.5); }
    yield* this.tired(1);
  }
  private volley(n: number, gap: number, speed: number) {
    this.man.hand('R', _a);
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.8 });
    const t = this.target, dir = new THREE.Vector3(t.pos.x - _a.x, t.pos.y + 1 - _a.y, t.pos.z - _a.z).normalize();
    for (let i = 0; i < n; i++) this.slip(_a, dir.clone().applyAxisAngle(UP, (i - (n - 1) / 2) * gap).multiplyScalar(speed));
  }
  private slip(from: THREE.Vector3, vel: THREE.Vector3, homing = 0) {
    orb(this.ctx, { from, vel, color: SEAL, size: 0.2, life: 2, mesh: slipMesh(), team: this.team, damage: { ...this.blow({ mult: homing ? 0.35 : 0.75, push: 3, poise: 8 }, vel.clone().normalize()), kind: 'projectile' }, homing: homing ? { target: this.target, rate: homing } : undefined });
  }
  /** Seals appear under you, one after another, then burn. */
  private *seals(): Script {
    this.act('castSign', { loop: true });
    yield* this.windup(0.55, { pitch: 0.9 });
    for (let i = 0; i < (this.tier >= 4 ? 5 : 3); i++) {
      const t = this.target, at = new THREE.Vector3(t.pos.x + t.vel.x * 0.3 * i, 0, t.pos.z + t.vel.z * 0.3 * i);
      at.y = floorAt(this.ctx.world, at.x, t.pos.y, at.z);
      this.ctx.fx.telegraph(at, { color: SEAL, radius: 1.7, seconds: 0.85 });
      this.burns.push({ at, left: 0.85 });
      yield* this.wait(0.38, (dt) => this.faceTowards(this.target.pos, 6, dt));
    }
    yield* this.tired(1.3);
  }
  private burns: { at: THREE.Vector3; left: number }[] = [];
  /** Her whole ring of charms leaves her, one slip at a time, each one hunting. */
  private *storm(): Script {
    this.act('castRaise', { loop: true });
    yield* this.windup(0.85, { pitch: 0.7 });
    for (const i of SLIPS) {
      this.m.b[`slip${i}`].getWorldPosition(_a);
      const v = new THREE.Vector3(_a.x - this.pos.x, 1.5, _a.z - this.pos.z).normalize().multiplyScalar(8.5);
      this.spentSlips = i + 1; this.slip(_a, v, 3.2);
      yield* this.wait(0.13);
    }
    yield* this.tired(1.9);
    this.spentSlips = 0;
  }
  private spentSlips = 0;
  private *tired(seconds: number): Script { this.act('kneel', { loop: true }); this.spent = 1; yield* this.wait(seconds); this.spent = 0; this.act('idle', { loop: true }); }
  /** Bursts into paper and gathers again some way off. */
  private *scatter(): Script {
    const { fx, audio } = this.ctx, puff = () => fx.burst(this.centre(_a), { color: 0xffe2cf, count: 30, speed: 5, size: 0.14, seconds: 0.9, gravity: 3 });
    audio.sfx('dash', { at: this.pos, pitch: 1.5 }); puff();
    this.immune = true; this.body.visible = false;
    yield* this.wait(0.45);
    const away = this.aimFlat().negate();
    for (let i = 0; i < 8; i++) {
      const v = away.clone().applyAxisAngle(UP, (Math.random() - 0.5) * (0.6 + i * 0.6)).multiplyScalar(9 - i * 0.5), y = this.steer.stand(Math.floor(this.pos.x + v.x), Math.floor(this.pos.y + 0.2), Math.floor(this.pos.z + v.z));
      if (y >= 0) { this.pos.set(this.pos.x + v.x, y, this.pos.z + v.z); break; }
    }
    this.immune = false; this.body.visible = true; puff();
    yield* this.wait(0.35);
  }
  protected interrupted() { this.immune = false; this.body.visible = true; this.spent = this.spentSlips = 0; }

  protected gear(dt: number, fallen: number) {
    for (const b of this.burns) {
      if ((b.left -= dt) > 0) continue;
      this.ctx.fx.explosion(b.at, { color: SEAL, radius: 1.7, seconds: 0.4 }); this.ctx.audio.sfx('fire', { at: b.at, volume: 0.6, pitch: 1.3 });
      this.burstHit(b.at, 1.6, { element: 'ember', status: { kind: 'burn', seconds: 2, power: 2 } });
    }
    this.burns = this.alive ? this.burns.filter((b) => b.left > 0) : [];
    this.drift.update(dt, this.vel, this.yaw);
    const m = this.m, t = this.age;
    this.turn += dt * (0.6 + this.charge * 9); this.ringOut = damp(this.ringOut, 1 + this.charge * 0.55 - this.spent * 0.35, 8, dt);
    m.shift('canopy', this.drift.side * -0.012, Math.sin(t * 1.6) * 0.035 - this.spent * 0.35 - fallen * 1.6 + this.charge * 0.12, 0);
    m.turn('canopy', -this.drift.forward * 0.05 - 0.06, t * 0.25, -this.drift.side * 0.05 + fallen * 0.9); m.turn('fringe', 0, -t * 0.25, 0);
    m.turn('ring', 0, this.turn, 0); m.shift('ring', 0, -this.spent * 0.45 - fallen * 0.8, 0);
    for (const i of SLIPS) {
      const a = (i / 10) * Math.PI * 2, b = m.b[`slip${i}`], gone = i < this.spentSlips;
      b.position.set(Math.sin(a) * 0.85 * this.ringOut, Math.sin(t * 2 + i * 1.9) * 0.14 + ((i % 3) - 1) * 0.3, Math.cos(a) * 0.85 * this.ringOut);
      b.rotation.set(0.12 + ease(this.charge) * 1.2, a, Math.sin(t * 1.3 + i) * 0.2); b.scale.setScalar(gone ? 0.001 : 1);
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3();
