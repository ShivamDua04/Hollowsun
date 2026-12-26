import * as THREE from 'three';
import type { Ctx, Damage } from '../../core/contract';
import type { Script, SpawnOpts } from '../mobs/creature';
import { Model, blueprint } from '../mobs/model';
import { Drift } from '../mobs/motion';
import { Sculpt, blob, box, loft, taper, tube, type V3 } from '../mobs/sculpt';
import { Herald } from './herald';

type Plate = 'plateL' | 'plateR' | 'plateC';
type Bone = Plate | 'kiln' | 'door' | 'kettle';
const BRICK = 0x5a3a30, SOOT = 0x1a1414, IRON = 0x34343a, FIRE = 0xff7a1f, HOT = 0xffd080;
const PLATES: Plate[] = ['plateC', 'plateL', 'plateR'];

/** Kiln bricks bound with iron straps: one layer of a furnace wall, worn like a breastplate. */
function bricks(s: Sculpt<Bone>, bone: Bone, w: number, h: number, curve: number, rot: V3 = [0, 0, 0]) {
  const rows = Math.round(h / 0.13), cols = Math.round(w / 0.17);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c + (r % 2 ? 0.5 : 0.25)) * (w / cols), y = -h / 2 + (r + 0.5) * (h / rows), z = -curve * (1 - (2 * x / w) ** 2);
    s.add(bone, box(w / cols - 0.015, h / rows - 0.015, 0.09), { c: (r + c) % 3 ? BRICK : 0x6e4636, c2: SOOT, at: [x, y, z], rot });
  }
  for (const y of [-h * 0.3, h * 0.3]) s.add(bone, tube([[-w / 2 - 0.02, y, 0.01], [0, y, -curve - 0.06], [w / 2 + 0.02, y, 0.01]], 0.022, 4), { c: IRON });
  // Heat gets out between the bricks.
  s.add(bone, tube([[-w * 0.3, -h * 0.4, -curve * 0.4 - 0.05], [-w * 0.05, 0, -curve - 0.05], [w * 0.2, h * 0.35, -curve * 0.6 - 0.05]], [0.008, 0.016, 0.006], 4), { c: FIRE, glow: 1.6 });
}

/** A monk of the furnace with his abbey's kiln on his back, and the kettle he kept warm for ninety-nine days. */
const print = () => blueprint('herald-tetsubin', () => {
  const s = new Sculpt<Bone>().bone('kiln', null, 0, 1.75, 0.52).bone('door', 'kiln', 0, -0.2, 0.42).bone('kettle', null, -0.62, 1.15, 0.22)
    .bone('plateC', null, 0, 1.92, -0.3).bone('plateL', null, -0.58, 2.42, 0.02).bone('plateR', null, 0.58, 2.42, 0.02);
  // The kiln: a squat dome of brick with a chimney, its mouth facing behind him.
  s.add('kiln', loft([{ y: -0.62, rx: 0.42, rz: 0.36 }, { y: -0.2, rx: 0.5, rz: 0.42 }, { y: 0.25, rx: 0.44, rz: 0.38 }, { y: 0.5, rx: 0.22, rz: 0.2 }], 9, { rough: 0.08 }), { c: BRICK, c2: SOOT });
  s.add('kiln', taper(0.7, 0.12, 0.09, { sides: 6 }), { c: SOOT, c2: IRON, at: [0.12, 0.45, 0.05] });
  s.add('kiln', loft([{ y: 0, rx: 0.12 }, { y: 0.05, rx: 0.16 }, { y: 0.08, rx: 0.12 }], 6), { c: IRON, at: [0.12, 1.13, 0.05] });
  for (const y of [-0.45, -0.05, 0.3]) s.add('kiln', tube(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI * 2; return [Math.sin(a) * 0.5 * (1 - Math.abs(y) * 0.35), y, Math.cos(a) * 0.43 * (1 - Math.abs(y) * 0.35)]; }), 0.025, 4), { c: IRON });
  s.add('door', loft([{ y: -0.2, rx: 0.22, rz: 0.02 }, { y: 0.2, rx: 0.18, rz: 0.02 }], 6), { c: HOT, c2: FIRE, glow: 2.2, rot: [Math.PI / 2, 0, 0] });
  for (let i = -2; i <= 2; i++) s.add('door', box(0.025, 0.36, 0.04), { c: IRON, at: [i * 0.07, 0, 0.03] });
  // Straps over the shoulders hold it on.
  for (const k of [-1, 1]) s.add('kiln', tube([[k * 0.3, 0.25, -0.3], [k * 0.28, 0.42, -0.55], [k * 0.26, 0.1, -0.85], [k * 0.24, -0.4, -0.86]], 0.035, 4), { c: 0x3a2a22 });
  // Armour: a breastplate and two pauldrons of kiln wall.
  bricks(s, 'plateC', 0.82, 0.78, 0.1);
  s.add('plateC', blob(0.14, 0.14, 0.03, { rough: 0 }), { c: IRON, at: [0, 0.05, -0.16] });
  s.add('plateC', tube([[-0.07, 0.1, -0.19], [0.06, 0.02, -0.19], [-0.04, -0.04, -0.19], [0.07, -0.12, -0.19]], [0.016, 0.02, 0.016, 0.006], 4), { c: FIRE, glow: 1.8 });
  for (const p of ['plateL', 'plateR'] as const) {
    const k = p === 'plateL' ? -1 : 1;
    s.add(p, loft([{ y: -0.28, rx: 0.36, rz: 0.32 }, { y: -0.05, rx: 0.33, rz: 0.3 }, { y: 0.12, rx: 0.2, rz: 0.2 }], 8, { open: true, rough: 0.1 }), { c: BRICK, c2: SOOT, rot: [0, 0, k * 0.35] });
    s.add(p, tube([[-0.3, -0.2, 0], [0, -0.32, -0.3], [0.3, -0.2, 0]].map(([x, y, z]): V3 => [x, y, z]), 0.03, 4), { c: IRON, rot: [0, 0, k * 0.35] });
    s.add(p, taper(0.3, 0.05, 0.004, { sides: 4 }), { c: IRON, c2: HOT, at: [k * 0.12, 0.1, 0], rot: [0, 0, -k * 0.6] });
  }
  // The kettle, iron and dented, on a chain at his hip.
  s.add('kettle', tube([[0, 0.35, 0], [0.02, 0.18, 0], [0, 0.0, 0]], 0.02, 4), { c: IRON });
  s.add('kettle', loft([{ y: -0.42, rx: 0.12 }, { y: -0.33, rx: 0.24 }, { y: -0.16, rx: 0.26 }, { y: -0.05, rx: 0.16 }, { y: 0, rx: 0.07 }], 9, { rough: 0.05 }), { c: IRON, c2: SOOT });
  s.add('kettle', tube([[0.22, -0.24, 0], [0.38, -0.12, 0], [0.44, 0.02, 0]], [0.06, 0.04, 0.025], 5), { c: IRON });
  s.add('kettle', tube([[-0.14, -0.04, 0], [0, 0.12, 0], [0.14, -0.04, 0]], 0.02, 4), { c: 0x6a4a2a });
  s.add('kettle', blob(0.04, 0.03, 0.04, { rough: 0 }), { c: HOT, glow: 2, at: [0.44, 0.03, 0] });
  return s.build();
});

/**
 * Goroth's kettle-monk. Bricks from the abbey kiln cover him and soak a light cut almost whole. A heavy cut
 * cracks them, each plate that falls leaves him reeling, and without them he is soft: Goroth in small.
 */
export class Tetsubin extends Herald {
  protected accent = FIRE;
  protected readonly color = FIRE;
  private m = new Model<Bone>(print(), 0x9a5a30, FIRE);
  private drift = new Drift();
  /** Plates still on, and what is left of the one being cracked. */
  private plates = 3; private armour = 0;
  private lean = 0; private tip = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-tetsubin', at, { hp: 1200, radius: 0.75, height: 2.9, speed: 2.6, damage: 23, poise: 190, weight: 1, xp: 1, ash: 1 }, o, {
      height: 2.85, skin: 0x6a5048, hair: 0x120c0c, hairStyle: 'bald', eyes: HOT, eyeGlow: 2, outfit: 'robe', primary: 0x3a2018, secondary: 0x1a1210, accent: 0xa04a1a, mask: 'none', scarf: true,
    }, 'furnacemaul');
    this.armour = this.plateHp;
    this.wear(this.m);
  }
  private get plateHp() { return this.maxHp * 0.16; }
  protected cry() { this.ctx.audio.sfx('fire', { at: this.pos, pitch: 0.6 }); }

  takeDamage(d: Damage): number {
    if (!this.alive || this.plates <= 0 || d.kind === 'dot' || this.immune) return super.takeDamage(this.plates <= 0 && d.kind !== 'dot' ? { ...d, amount: d.amount * 1.15 } : d);
    const heavy = !!d.heavy;
    // Light cuts wear a plate thin but never finish it. Only weight breaks brick.
    this.armour = heavy ? this.armour - d.amount * 2.6 : Math.max(1, this.armour - d.amount * 0.35);
    const at = d.point ?? this.centre(_a);
    if (this.armour <= 0) this.crack(); else {
      this.ctx.audio.sfx('guard', { at: this.pos, pitch: heavy ? 0.45 : 0.6, volume: 0.6 });
      this.ctx.fx.burst(at, { color: heavy ? HOT : 0x8a6a5a, count: heavy ? 14 : 6, speed: 5, size: 0.07, seconds: 0.3 });
    }
    return super.takeDamage({ ...d, amount: d.amount * (heavy ? 0.6 : 0.22), knockback: undefined });
  }
  private crack() {
    const p = PLATES[3 - this.plates], at = this.m.b[p].getWorldPosition(_a);
    this.plates--; this.armour = this.plateHp;
    this.ctx.fx.explosion(at, { color: FIRE, radius: 1.6, seconds: 0.35 }); this.ctx.fx.burst(at, { color: 0x6e4636, count: 30, speed: 8, size: 0.2, gravity: 18, seconds: 1 });
    this.ctx.audio.sfx('shatter', { at, pitch: 0.6 }); this.ctx.cam.shake(0.35);
    this.ctx.ui.damage(at, 0, { text: this.plates ? 'PLATE BROKEN' : 'ARMOUR GONE', crit: true });
    this.cancel(); this.staggered = Math.max(this.staggered, this.plates ? 1 : 2); this.act('stagger');
  }

  protected engage(dt: number, d: number) {
    if (d < 4 && this.attack(() => (Math.random() < 0.6 ? this.bless() : this.sweep()), 1.8)) return;
    if (d > 4 && d < 13 && Math.random() < dt * 0.9 && this.attack(() => this.pour(), 2.4)) return;
    if (this.phase === 2 && d > 6 && Math.random() < dt * 0.6 && this.attack(() => this.ram(), 2.2)) return;
    if (d > 3) this.go(this.target.pos, this.stats.speed * (this.phase === 2 ? 1.2 : 1), dt, 3); else { this.halt(dt); this.faceTowards(this.target.pos, 2.6, dt); }
  }

  /** The overhead blessing with the maul. Slow, and it can be turned aside. */
  private *bless(): Script {
    const at = this.ahead(2);
    this.ctx.fx.telegraph(at, { color: FIRE, radius: 1.8, seconds: 0.95 });
    this.act('heavyCharge', { loop: true, speed: 0.55 });
    yield* this.windup(0.95, { turn: 3, pitch: 0.6, each: (_dt, t) => { if (t > 0.66 && !this.called) { this.called = true; this.warn(true); } } });
    this.called = false;
    this.act('heavy', { speed: 1.2 });
    yield* this.wait(0.12);
    const hit = this.ahead(2);
    this.boom(hit, 0, 0);
    this.burstHit(hit.setY(hit.y + 0.6), 1.8, { mult: 1.3, parryable: true, poise: 40, element: 'ember', push: 8 });
    if (this.phase === 2) this.pool(this.ahead(2), 1.6, 4, 0.35, 'molten', { status: { kind: 'burn', seconds: 2, power: 2 } });
    yield* this.wait(1.05);
  }
  private *sweep(): Script {
    this.act('heavyCharge', { loop: true, speed: 0.7 });
    yield* this.windup(0.6, { turn: 5, pitch: 0.8, each: (_dt, t) => { if (t > 0.5 && !this.called) { this.called = true; this.warn(true); } } });
    this.called = false;
    this.act('slash3', { speed: 1 });
    yield* this.wait(0.14);
    this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: FIRE, size: 3.4, seconds: 0.22 });
    this.hit(3.2, 1.6, { mult: 1, push: 10, poise: 30, element: 'ember' });
    yield* this.wait(0.85);
  }
  /** He tips the kiln. Slag lands where you stand and where you were going, and stays there. */
  private *pour(): Script {
    this.act('castSlam', { speed: 0.6 });
    yield* this.windup(0.7, { turn: 4, pitch: 0.5, each: (_dt, t) => { this.tip = t; if (t > 0.55 && !this.called) { this.called = true; this.warn(false); } } });
    this.called = false;
    this.ctx.audio.sfx('fire', { at: this.pos }); this.ctx.audio.sfx('explosion', { at: this.pos, pitch: 1.5, volume: 0.4 });
    const t = this.target, n = this.phase === 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const lead = i * 0.6, at = this.floor(new THREE.Vector3(t.pos.x + t.vel.x * lead + (i ? (Math.random() - 0.5) * 3 : 0), 0, t.pos.z + t.vel.z * lead + (i ? (Math.random() - 0.5) * 3 : 0)));
      this.ctx.fx.burst(this.m.b.door.getWorldPosition(_a), { color: FIRE, count: 10, speed: 9, size: 0.14, seconds: 0.6, gravity: 10, dir: _b.subVectors(at, _a).normalize(), spread: 0.2 });
      this.pool(at, 2.2, 6.5, 0.4, 'molten', { warn: 0.7, status: { kind: 'burn', seconds: 2, power: 2 } });
      yield* this.wait(0.25);
    }
    this.tip = 0;
    yield* this.wait(0.8);
  }
  /** Head down, straight at you. Walls stop him. */
  private *ram(): Script {
    const dir = this.aimFlat();
    this.ctx.fx.telegraph(this.ahead(), { color: FIRE, radius: 1.2, seconds: 0.8, dir, length: 12 });
    yield* this.windup(0.8, { turn: 2, pitch: 0.5, each: (_dt, t) => { this.lean = t; if (t > 0.6 && !this.called) { this.called = true; this.warn(false); } } });
    this.called = false;
    dir.copy(this.forward(_a));
    this.act('dash'); this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.6 });
    let hit = false;
    yield* this.dash(dir, 12, 0.85, () => { if (!hit) hit = this.hit(1.8, 0.9, { mult: 1.2, push: 14, lift: 5, parryable: false, element: 'ember' }); return hit; });
    this.lean = 0;
    yield* this.wait(1.1);
  }
  private called = false;

  protected reset() { this.called = false; this.lean = 0; this.tip = 0; this.charge = 0; }
  protected turn() { this.ctx.ui.subtitle(this.def.name, 'Hotter, then. Hotter is kinder.', 3); }

  protected gear(dt: number, fallen: number) {
    const m = this.m, t = this.age;
    this.drift.update(dt, this.vel, this.yaw);
    PLATES.forEach((p, i) => m.b[p].scale.setScalar(i < 3 - this.plates ? 0.001 : 1));
    m.shift('plateC', 0, Math.sin(t * 1.7) * 0.015 - fallen * 1.1 - this.lean * 0.15, -this.lean * 0.25);
    m.turn('plateC', this.lean * 0.5 + fallen * 1.2, 0, 0);
    for (const [p, k] of [['plateL', -1], ['plateR', 1]] as const) { m.shift(p, 0, Math.sin(t * 1.7 + k) * 0.015 - fallen * 1.6, -this.lean * 0.2); m.turn(p, this.lean * 0.3, 0, k * fallen); }
    m.shift('kiln', 0, -fallen * 1.2 - this.lean * 0.1, this.lean * 0.15); m.turn('kiln', 0.1 + this.tip * 0.6 + this.lean * 0.4 - this.drift.forward * 0.02 - fallen * 0.8, 0, -this.drift.side * 0.03);
    m.b.door.scale.setScalar(1 + this.tip * 0.4 + Math.sin(t * 9) * 0.04);
    m.turn('kettle', Math.sin(t * 2.2) * 0.25 - this.drift.forward * 0.05, 0, Math.sin(t * 1.7) * 0.2 + this.drift.side * 0.05);
    m.shift('kettle', 0, -fallen * 0.9, 0);
    if (this.alive && Math.random() < dt * 3) this.ctx.fx.smoke(m.b.kiln.getWorldPosition(_a).setY(_a.y + this.height * 0.45), { color: 0x1a1210, count: 1, size: 0.6, seconds: 1.6, rise: 2 });
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
