import * as THREE from 'three';
import type { Ctx, Damage } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { damp, ease, floorAt, settle } from './motion';
import { Sculpt, blob, box, loft, taper, tube } from './sculpt';
import { Walker } from './walker';

type Bone = 'shield' | 'fence' | 'lamp' | 'flame';
const WOOD = 0x231a1b, IRON = 0x44444c, BONE = 0xc9bda6, WAX = 0xd8c9a4, FLAME = 0xffa63d;

/** His own coffin lid for a shield, and the railings of the graveyard on his back. */
const print = () => blueprint('gravewarden', () => {
  const s = new Sculpt<Bone>().bone('shield', null, -0.6, 1.2, -0.3).bone('fence', null, 0, 1.62, 0.34).bone('lamp', 'fence', 0.62, 0.72, 0).bone('flame', 'shield', 0, 0, 0);
  s.add('shield', loft([{ y: -1.15, rx: 0.3, rz: 0.055 }, { y: 0.4, rx: 0.56, rz: 0.075 }, { y: 0.95, rx: 0.34, rz: 0.055 }], 4), { c: WOOD, c2: 0x3a2a26 });
  s.add('shield', tube([[-0.22, -1.12, -0.05], [-0.41, 0.38, -0.06], [-0.25, 0.93, -0.05], [0.25, 0.93, -0.05], [0.41, 0.38, -0.06], [0.22, -1.12, -0.05], [-0.22, -1.12, -0.05]], 0.035, 4), { c: IRON });
  // A carved skull with a candle in its mouth.
  s.add('shield', loft([{ y: -0.2, rx: 0.1, rz: 0.08 }, { y: -0.05, rx: 0.17, rz: 0.12 }, { y: 0.14, rx: 0.21, rz: 0.15 }, { y: 0.3, rx: 0.1, rz: 0.08 }], 8), { c: BONE, at: [0, 0.34, -0.1] });
  for (const x of [-0.08, 0.08]) s.add('shield', blob(0.05, 0.055, 0.04, { rough: 0.1 }), { c: 0x050304, at: [x, 0.42, -0.23] });
  s.add('flame', blob(0.04, 0.035, 0.03, { rough: 0 }), { c: FLAME, glow: 1.7, at: [-0.08, 0.42, -0.255] }); s.add('flame', blob(0.04, 0.035, 0.03, { rough: 0 }), { c: FLAME, glow: 1.7, at: [0.08, 0.42, -0.255] });
  for (let i = -2; i <= 2; i++) s.add('shield', box(0.03, 0.08, 0.03), { c: BONE, at: [i * 0.038, 0.16, -0.2] });
  for (const [y, w] of [[-0.75, 0.62], [-0.28, 0.78]] as const) s.add('shield', box(w, 0.07, 0.04), { c: IRON, at: [0, y, -0.065] });
  s.add('shield', tube([[-0.1, 0.02, -0.08], [0.04, -0.2, -0.08], [-0.06, -0.45, -0.08], [0.08, -0.7, -0.08], [0, -1.0, -0.06]], [0.008, 0.016, 0.02, 0.014, 0.004], 4), { c: FLAME, glow: 1.3 });
  // Railings fan out like the back of a throne.
  s.add('fence', tube([[-0.78, 0.05, 0.05], [0, -0.05, 0], [0.78, 0.05, 0.05]], 0.032, 5), { c: IRON }); s.add('fence', tube([[-0.88, 0.42, 0.06], [0, 0.34, 0], [0.88, 0.42, 0.06]], 0.028, 5), { c: IRON });
  for (let i = -4; i <= 4; i++) { const x = i * 0.19, l = 1.25 - Math.abs(i) * 0.1; s.add('fence', taper(l, 0.022, 0.018, { sides: 4 }), { c: IRON, at: [x, -0.45, 0.02], rot: [0, 0, -i * 0.05] }); s.add('fence', taper(0.2, 0.05, 0.003, { sides: 4 }), { c: IRON, c2: BONE, at: [x + Math.sin(i * 0.05) * l, -0.45 + l * Math.cos(i * 0.05), 0.02], rot: [0, 0, -i * 0.05] }); }
  for (const [x, h] of [[-0.68, 0.2], [-0.5, 0.13], [0.3, 0.17], [0.45, 0.1]] as const) { s.add('fence', taper(h, 0.045, 0.036, { sides: 6 }), { c: WAX, at: [x, 0.4, 0.04] }); s.add('fence', taper(0.1, 0.024, 0.002, { sides: 4 }), { c: 0xff8a2a, c2: 0xffd070, glow: 1.8, at: [x, 0.4 + h, 0.04] }); }
  s.add('lamp', tube([[0, 0, 0], [0.02, -0.14, 0], [0, -0.26, 0]], 0.012, 4), { c: IRON }); s.add('lamp', loft([{ y: -0.52, rx: 0.09 }, { y: -0.45, rx: 0.11 }, { y: -0.3, rx: 0.08 }, { y: -0.24, rx: 0.02 }], 6), { c: 0xb8651a, c2: FLAME, glow: 1.5 });
  return s.build();
});

/** A walking wall. Steel rings off the coffin lid: get behind it, break it with heavy blows, or parry the maul. */
export class Gravewarden extends Walker {
  protected accent = FLAME;
  protected leash = 24;
  private m = new Model<Bone>(print(), 0x7d5a30, FLAME);
  /** 0 lowered, 1 raised in front. */
  private cover = 0; private coverNow = 0; private bash = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'gravewarden', at, { hp: 150, radius: 0.6, height: 2.45, speed: 2.5, damage: 16, poise: 62, weight: 0.85, xp: 45, ash: 22 }, o, {
      height: 2.4, skin: 0x3a3740, hair: 0x100d14, hairStyle: 'hood', eyes: FLAME, eyeGlow: 2, outfit: 'armor', primary: 0x2b2a31, secondary: 0x18161c, accent: 0x6a5230, mask: 'blank',
    }, 'mournweight');
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.8, volume: 0.7 }); }

  takeDamage(d: Damage): number {
    const from = d.source?.pos, front = from && this.forward(_f).dot(_v.set(from.x - this.pos.x, 0, from.z - this.pos.z).normalize()) > 0.3;
    if (!this.alive || this.cover < 0.5 || !front || this.staggered > 0 || d.kind === 'dot') return super.takeDamage(d);
    const heavy = (d.poise ?? 10) >= 30, at = d.point ?? this.centre(_v);
    this.ctx.fx.burst(at, { color: FLAME, count: heavy ? 18 : 8, speed: 5, size: 0.07, seconds: 0.3 });
    this.ctx.audio.sfx('guard', { at: this.pos, pitch: heavy ? 0.6 : 0.8 });
    // The lid takes the wound but not the weight: heavy blows still wear his balance down.
    return super.takeDamage({ ...d, amount: d.amount * (d.kind === 'rite' ? 0.45 : 0.12), knockback: undefined, poise: (d.poise ?? 10) * (heavy ? 1.6 : 0.5) });
  }
  protected onStagger() { super.onStagger(); this.cover = 0; this.staggered = Math.max(this.staggered, 1.7); }

  protected engage(dt: number, d: number) {
    this.cover = 1;
    if (d < 3.4) {
      const r = Math.random();
      if (this.attack(() => (r < 0.35 ? this.shove() : r < 0.75 ? this.crush() : this.reap()), 1.7)) return;
    } else if (d < 11 && this.tier >= 2 && Math.random() < dt * 0.5 && this.attack(() => this.furrow(), 2.6)) return;
    if (d > 2.7) this.go(this.target.pos, this.stats.speed, dt, 3.2); else { this.halt(dt); this.faceTowards(this.target.pos, 2.8, dt); }
  }

  private *shove(): Script {
    this.act('guard', { loop: true });
    yield* this.windup(0.55, { turn: 4, pitch: 0.9 });
    this.bash = 1; this.ctx.audio.sfx('swingHeavy', { at: this.pos });
    let hit = false;
    yield* this.dash(this.forward(new THREE.Vector3()), 7, 0.28, () => { if (!hit) hit = this.hit(1.6, 0.9, { mult: 0.7, push: 13, lift: 4, poise: 30 }); });
    this.bash = 0;
    if (hit || this.tier >= 3) yield* this.crush(); else yield* this.wait(0.5);
  }
  private *crush(): Script {
    this.cover = 0;
    this.ctx.fx.telegraph(_v.copy(this.pos).addScaledVector(this.forward(_f), 2.1), { color: FLAME, radius: 1.9, seconds: 0.95 });
    yield* this.strike('heavy', 0.95, () => {
      const at = this.forward(new THREE.Vector3()).multiplyScalar(2.1).add(this.pos);
      this.ctx.fx.ring(at, { color: FLAME, radius: 2.6, seconds: 0.35 }); this.ctx.fx.smoke(at, { color: 0x2a2426, count: 10, size: 0.8 });
      this.ctx.audio.sfx('hitHeavy', { at, pitch: 0.7 }); this.ctx.cam.shake(0.25, 0.25);
      this.burstHit(at, 1.9, { mult: 1.35, parryable: true, poise: 40 });
    }, { turn: 3, pitch: 0.6, speed: 0.95 });
    yield* this.wait(1.1);
  }
  private *reap(): Script {
    this.cover = 0;
    yield* this.strike('slash3', 0.75, () => { this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: FLAME, size: 3.2, seconds: 0.22 }); this.hit(2.9, 1.5, { push: 10, poise: 30 }); }, { turn: 4, pitch: 0.7, step: 2 });
    yield* this.wait(0.85);
  }
  /** Drives the maul into the soil. Graves open in a line towards you. */
  private *furrow(): Script {
    this.cover = 0;
    this.act('castSlam', { speed: 0.6 });
    const dir = this.aimFlat();
    yield* this.windup(0.8, { turn: 3, pitch: 0.55 });
    dir.copy(this.forward(_f));
    this.ctx.audio.sfx('hitHeavy', { at: this.pos, pitch: 0.5 });
    for (let i = 1; i <= 6; i++) {
      const at = new THREE.Vector3(this.pos.x + dir.x * i * 1.7, 0, this.pos.z + dir.z * i * 1.7);
      at.y = floorAt(this.ctx.world, at.x, this.pos.y, at.z);
      this.ctx.fx.telegraph(at, { color: FLAME, radius: 1.1, seconds: 0.5 });
      this.graves.push({ at, left: 0.5 });
      yield* this.wait(0.11);
    }
    yield* this.wait(1.1);
  }
  private graves: { at: THREE.Vector3; left: number }[] = [];
  protected interrupted() { this.cover = 0; this.bash = 0; }

  protected gear(dt: number, fallen: number) {
    for (const g of this.graves) {
      if ((g.left -= dt) > 0) continue;
      this.ctx.fx.burst(g.at, { color: FLAME, count: 14, speed: 7, size: 0.1, seconds: 0.5, gravity: 14, dir: UP, spread: 0.5 }); this.ctx.fx.smoke(g.at, { color: 0x1c1618, count: 6, size: 0.7 });
      this.burstHit(g.at, 1.1, { mult: 0.8 });
    }
    this.graves = this.alive ? this.graves.filter((g) => g.left > 0) : [];
    const m = this.m, t = this.age;
    this.coverNow = damp(this.coverNow, this.cover, 9, dt);
    const c = ease(this.coverNow), b = m.b.shield;
    this.toHand(b, 'L');
    // Raised, the lid sits square in front of him rather than wherever the arm swings.
    b.position.lerp(_v.set(-0.12, 1.22 + Math.sin(t * 2) * 0.015, -0.78 - this.bash * 0.55), c * 0.85);
    settle(b, m.mesh, (1 - c) * 0.25 - this.bash * 0.2 - fallen * 1.3, (1 - c) * 0.9, (1 - c) * 0.12);
    m.turn('fence', 0.1 + this.charge * 0.12 - fallen, 0, Math.sin(t * 1.1) * 0.015); m.turn('lamp', Math.sin(t * 1.9) * 0.12, 0, Math.sin(t * 1.4) * 0.14 + this.jolt * 0.4);
  }
}
const UP = new THREE.Vector3(0, 1, 0), _f = new THREE.Vector3(), _v = new THREE.Vector3();
