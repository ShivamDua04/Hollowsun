import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { DungeonBoss } from './dungeonboss';
import { Model, blueprint } from './model';
import { Feet, damp, floorAt, noise1, reach, settle } from './motion';
import { Sculpt, blob, loft, taper, tube, type Solid } from './sculpt';

type Walk = 0 | 1 | 2 | 3 | 4 | 5;
type Side = 'L' | 'R';
type Limb = `w${Walk}` | `g${Side}` | `p${Side}`;
type Bone = 'core' | 'bust' | 'neck' | 'head' | 'eye' | 'crown0' | 'crown1' | 'crown2' | 'crown3' | 'crown4' | 'crown5' | `${Limb}up` | `${Limb}low` | `${Limb}palm` | `${Limb}fin` | 'lidL' | 'lidR';
const FLESH = 0x3a3040, INK = 0x15101c, PALE = 0xc9b8b4, EYE = 0xff3f8e;
const WALK = [0, 1, 2, 3, 4, 5] as const;
const UP = 1.35, LOW = 1.6, GUP = 1.45, GLOW = 1.5, PUP = 0.5, PLOW = 0.52;

/** One hand: palm on `palm`, four jointed fingers on `fin`, thumb and an eye in the middle. */
function hand(s: Sculpt<Bone>, limb: Limb, size: number, o: { eye?: boolean; mirror?: boolean; c?: number }) {
  const k = size, x = o.mirror ? -1 : 1, c = o.c ?? PALE;
  s.add(`${limb}palm`, loft([{ y: 0.05 * k, rx: 0.09 * k, rz: 0.075 * k }, { y: -0.12 * k, rx: 0.2 * k, rz: 0.09 * k }, { y: -0.36 * k, rx: 0.23 * k, rz: 0.08 * k }, { y: -0.44 * k, rx: 0.2 * k, rz: 0.06 * k }], 8, { rough: 0.12 }), { c: FLESH, c2: c });
  s.add(`${limb}palm`, tube([[x * 0.17 * k, -0.12 * k, 0], [x * 0.33 * k, -0.26 * k, -0.05 * k], [x * 0.37 * k, -0.44 * k, -0.13 * k]], [0.075 * k, 0.06 * k, 0.012 * k], 5), { c, c2: INK });
  for (let i = 0; i < 4; i++) {
    const fx = (i - 1.5) * 0.115 * k, l = (0.46 - Math.abs(i - 1.4) * 0.05) * k;
    s.add(`${limb}fin`, tube([[fx, 0.03 * k, 0], [fx * 1.12, -l * 0.5, 0.045 * k], [fx * 1.18, -l * 0.95, -0.02 * k], [fx * 1.12, -l * 1.3, -0.1 * k]], [0.055 * k, 0.05 * k, 0.038 * k, 0.004], 5), { c, c2: INK });
    s.add(`${limb}fin`, blob(0.056 * k, 0.05 * k, 0.05 * k, { detail: 0 }), { c: FLESH, at: [fx * 1.12, -l * 0.5, 0.05 * k] });
  }
  if (!o.eye) return;
  s.add(`${limb}palm`, blob(0.105 * k, 0.085 * k, 0.045 * k, { rough: 0.1 }), { c: 0x090409, at: [0, -0.24 * k, -0.075 * k] });
  s.add(`${limb}palm`, blob(0.062 * k, 0.062 * k, 0.04 * k, { rough: 0 }), { c: EYE, glow: 1.9, at: [0, -0.24 * k, -0.1 * k] });
  s.add(`${limb}palm`, blob(0.014 * k, 0.05 * k, 0.03 * k, { rough: 0 }), { c: 0x050005, at: [0, -0.24 * k, -0.122 * k] });
}
const bone = (len: number, a: number, b: number): Solid => taper(-len - a * 0.2, a, b, { sides: 7, bulge: a * 0.18 });

/** A saint's statue that prayed for hands to help it. They came, and kept coming. */
const print = () => blueprint('manyhands', () => {
  const s = new Sculpt<Bone>().bone('core', null, 0, 1.85, 0).bone('bust', 'core', 0, 0.5, 0).bone('neck', 'bust', 0, 0.98, -0.04).bone('head', 'neck', 0, 0.2, -0.05).bone('eye', 'head', 0, 0.26, -0.06).bone('lidL', 'head', 0, 0.05, 0.02).bone('lidR', 'head', 0, 0.05, 0.02);
  for (const i of WALK) {
    const a = ((i + 0.5) / 6) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
    s.bone(`w${i}up`, 'core', x * 0.42, -0.02, z * 0.42).bone(`w${i}low`, `w${i}up`, 0, -UP, 0).bone(`w${i}palm`, `w${i}low`, 0, -LOW, 0).bone(`w${i}fin`, `w${i}palm`, 0, -0.42 * 0.95, 0);
    s.bone(`crown${i}`, 'head', Math.sin((i / 6) * 6.2832) * 0.17, 0.3, Math.cos((i / 6) * 6.2832) * 0.17 + 0.03);
  }
  for (const [k, x] of [['L', -1], ['R', 1]] as const) {
    s.bone(`g${k}up`, 'bust', x * 0.56, 0.72, 0.05).bone(`g${k}low`, `g${k}up`, 0, -GUP, 0).bone(`g${k}palm`, `g${k}low`, 0, -GLOW, 0).bone(`g${k}fin`, `g${k}palm`, 0, -0.42 * 1.75, 0);
    s.bone(`p${k}up`, 'bust', x * 0.36, 0.56, -0.12).bone(`p${k}low`, `p${k}up`, 0, -PUP, 0).bone(`p${k}palm`, `p${k}low`, 0, -PLOW, 0).bone(`p${k}fin`, `p${k}palm`, 0, -0.42 * 0.5, 0);
  }
  // A knot of forearms for a pelvis, a porcelain saint for a torso.
  s.add('core', blob(0.62, 0.42, 0.6, { rough: 0.35, detail: 2, seed: 7 }), { c: INK, c2: FLESH });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 * 2, y = Math.sin(i * 1.7) * 0.18; s.add('core', tube([[Math.sin(a) * 0.5, y, Math.cos(a) * 0.5], [Math.sin(a + 0.6) * 0.66, y + 0.12, Math.cos(a + 0.6) * 0.64], [Math.sin(a + 1.2) * 0.5, y + 0.32, Math.cos(a + 1.2) * 0.48]], [0.12, 0.1, 0.06], 5), { c: FLESH, c2: i % 3 ? INK : PALE }); }
  s.add('bust', loft([{ y: -0.3, rx: 0.3, rz: 0.26 }, { y: 0.02, rx: 0.26, rz: 0.2 }, { y: 0.4, rx: 0.42, rz: 0.27 }, { y: 0.74, rx: 0.55, rz: 0.27 }, { y: 0.92, rx: 0.3, rz: 0.2 }, { y: 1.02, rx: 0.12 }], 9, { rough: 0.05 }), { c: 0x8f8078, c2: PALE });
  for (const p of [[[0.1, 0.9, -0.2], [0.04, 0.66, -0.29], [0.14, 0.42, -0.29], [0.02, 0.16, -0.24]], [[-0.3, 0.8, -0.22], [-0.2, 0.62, -0.28], [-0.3, 0.44, -0.26]], [[0.38, 0.72, -0.2], [0.3, 0.5, -0.25]]] as [number, number, number][][]) s.add('bust', tube(p, [0.012, 0.02, 0.016, 0.005], 4), { c: EYE, glow: 1.2 });
  // Small hands climb the statue from below.
  for (let i = 0; i < 7; i++) { const a = i * 2.1 + 0.4, y = 0.02 + (i % 4) * 0.17, r = 0.3 + y * 0.24; for (let f = -1; f <= 1; f++) s.add('bust', tube([[Math.sin(a) * r * 1.02, y - 0.12, Math.cos(a) * r * 0.76], [Math.sin(a + f * 0.12) * (r + 0.05), y + 0.04, Math.cos(a + f * 0.12) * (r * 0.72 + 0.05)], [Math.sin(a + f * 0.18) * r, y + 0.19 - Math.abs(f) * 0.04, Math.cos(a + f * 0.18) * r * 0.74]], [0.04, 0.026, 0.004], 4), { c: FLESH, c2: INK }); }
  s.add('neck', taper(0.32, 0.1, 0.09, { sides: 8 }), { c: PALE, at: [0, -0.04, 0] });
  // The face is a door: smooth porcelain that splits to show the eye.
  s.add('head', blob(0.19, 0.25, 0.2, { rough: 0.1 }), { c: INK, at: [0, 0.18, 0.05] });
  s.pair('lidL', 'lidR', loftHalf(), { c: 0xb8a8a0, c2: PALE });
  s.pair('lidL', 'lidR', tube([[0.1, 0.2, -0.235], [0.055, 0.17, -0.26], [0.015, 0.2, -0.265]], [0.004, 0.009, 0.003], 3), { c: 0x2a1822 });
  s.pair('lidL', 'lidR', tube([[0.08, 0.165, -0.245], [0.085, 0.08, -0.235], [0.075, 0.0, -0.21]], [0.006, 0.009, 0.002], 4), { c: EYE, glow: 1.5 });
  s.add('eye', blob(0.13, 0.13, 0.12, { rough: 0, detail: 2 }), { c: 0xff9ac2, c2: EYE, glow: 1.4 }); s.add('eye', blob(0.026, 0.1, 0.05, { rough: 0 }), { c: 0x040004, at: [0, 0, -0.09] });
  // Crown of fingers.
  for (const i of WALK) { const a = (i / 6) * 6.2832, x = Math.sin(a), z = Math.cos(a), l = 0.62 + (i % 2) * 0.16; s.add(`crown${i}`, tube([[0, -0.08, 0], [x * 0.1, l * 0.36, z * 0.1], [x * 0.13, l * 0.7, z * 0.13], [x * 0.03, l, z * 0.03]], [0.06, 0.055, 0.04, 0.005], 6), { c: PALE, c2: INK }); s.add(`crown${i}`, blob(0.06, 0.05, 0.06, { detail: 0 }), { c: FLESH, at: [x * 0.105, l * 0.36, z * 0.105] }); }
  for (const i of WALK) { s.add(`w${i}up`, bone(UP, 0.2, 0.12), { c: INK, c2: FLESH }); s.add(`w${i}low`, bone(LOW, 0.13, 0.085), { c: FLESH, c2: PALE }); s.add(`w${i}low`, blob(0.15, 0.14, 0.16, { rough: 0.2 }), { c: FLESH }); hand(s, `w${i}`, 0.95, { mirror: i > 2 }); }
  for (const [k, m] of [['L', true], ['R', false]] as const) {
    s.add(`g${k}up`, blob(0.28, 0.28, 0.28, { rough: 0.25 }), { c: FLESH, c2: PALE }); s.add(`g${k}up`, bone(GUP, 0.21, 0.14), { c: PALE, c2: FLESH }); s.add(`g${k}low`, bone(GLOW, 0.16, 0.13), { c: FLESH, c2: PALE }); hand(s, `g${k}`, 1.75, { eye: true, mirror: m });
    s.add(`p${k}up`, bone(PUP, 0.085, 0.055), { c: PALE }); s.add(`p${k}low`, bone(PLOW, 0.06, 0.04), { c: PALE }); hand(s, `p${k}`, 0.5, { mirror: m });
  }
  return s.build();
});
/** Right half of the porcelain face, cut down the middle. */
function loftHalf(): Solid {
  const full = loft([{ y: -0.16, rx: 0.05, rz: 0.06, z: -0.12 }, { y: -0.03, rx: 0.15, rz: 0.17, z: -0.04 }, { y: 0.14, rx: 0.21, rz: 0.23 }, { y: 0.32, rx: 0.2, rz: 0.23, z: 0.02 }, { y: 0.46, rx: 0.1, rz: 0.14, z: 0.05 }], 16), out: Solid = { pos: [], along: [] };
  for (let i = 0; i < full.along.length; i += 3) {
    const p = full.pos.slice(i * 3, i * 3 + 9), mid = (p[0] + p[3] + p[6]) / 3;
    if (mid < 0) continue;
    for (const j of [0, 3, 6]) p[j] = Math.max(0.002, p[j]);
    out.pos.push(...p); out.along.push(...full.along.slice(i, i + 3));
  }
  return out;
}

/** Walks on its palms, prays while it kills. When its face opens the hands stop asking and come out of the floor. */
export class Manyhands extends DungeonBoss {
  protected readonly title = { name: 'Many-Hands', title: 'The Answered Prayer' };
  protected accent = EYE;
  private m = new Model<Bone>(print(), 0x8a3a62, EYE);
  private feet = new Feet(WALK.map((i) => { const a = ((i + 0.5) / 6) * Math.PI * 2; return { x: Math.sin(a) * 1.9, z: Math.cos(a) * 1.9, group: i % 2 }; }), { stride: 1.15, seconds: 0.3, lift: 0.55, onStep: (at) => { this.ctx.audio.sfx('hit', { at, volume: 0.14, pitch: 0.7 }); } });
  /** Where each great hand is trying to be, in the body's frame; `world` overrides it for slams. */
  private grab = (['L', 'R'] as const).map((_, i) => ({ x: i ? 1.7 : -1.7, y: 2.5, z: -1.2, world: null as THREE.Vector3 | null, at: new THREE.Vector3(), rate: 6, palm: 0 }));
  private open = 0; private low = 0; private pray = 0; private curl = 0;
  private hand = new THREE.Vector3(); private pole = new THREE.Vector3(); private started = false;
  private erupt: { at: THREE.Vector3; left: number }[] = [];

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'manyhands', at, { hp: 560, radius: 1.05, height: 3.5, speed: 3.3, damage: 19, poise: 140, weight: 1, xp: 240, ash: 130 }, o);
    this.wear(this.m);
  }
  private set(i: number, x: number, y: number, z: number, rate: number, palm = 0) { Object.assign(this.grab[i], { x, y, z, rate, palm, world: null }); }
  private restHands() { this.set(0, -1.7, 2.5, -1.2, 5); this.set(1, 1.7, 2.5, -1.2, 5); }

  protected moves(d: number) {
    const two = this.phase === 2;
    return [
      { id: 'clap', weight: d < 5 ? 3 : 0, make: () => this.clap() },
      { id: 'palms', weight: d < 9 ? 3 : 0, make: () => this.palms() },
      { id: 'gaze', weight: d > 3 && d < 15 ? 2.2 : 0, make: () => this.gaze(), rest: 1.3 },
      { id: 'graves', weight: d > 4 ? 2.5 : 0, make: () => this.graves(), rest: 1 },
      { id: 'scuttle', weight: d > 7 ? 2.5 : 0, make: () => this.scuttle() },
      { id: 'bloom', weight: two && d < 9 ? 3 : 0, make: () => this.bloom(), rest: 1.4 },
    ];
  }

  private *clap(): Script {
    this.set(0, -2.6, 2.2, -1.2, 8, 1); this.set(1, 2.6, 2.2, -1.2, 8, 1);
    this.ctx.fx.telegraph(this.ground(2.4), { color: EYE, radius: 1.9, seconds: 0.8 });
    yield* this.windup(0.8, { turn: 4, pitch: 0.8 });
    this.set(0, -0.2, 1.1, -2.7, 24, 1); this.set(1, 0.2, 1.1, -2.7, 24, 1);
    this.ctx.audio.sfx('swingHeavy', { at: this.pos });
    yield* this.wait(0.1);
    this.impact(this.ground(2.4), 1.9, 0, 0.5);
    this.hit(3.6, 0.7, { mult: 1.2, push: 9, lift: 5, poise: 45 });
    yield* this.wait(0.85);
    this.restHands();
  }
  /** Left, right, then both. Each lands where you stood a moment ago. */
  private *palms(): Script {
    this.ctx.audio.sfx('telegraph', { at: this.pos, pitch: 0.7 });
    for (let n = 0; n < (this.phase === 2 ? 4 : 3); n++) {
      const both = n === 2, sides = both ? [0, 1] : [n % 2], secs = n ? 0.62 : 0.8;
      for (const i of sides) this.set(i, i ? 1 : -1, 4.3, -1.5, 9);
      const aim = this.target.pos.clone();
      this.mark(this.reachable(aim), both ? 2.5 : 1.9, secs, both ? 1.2 : 0.95);
      yield* this.wait(secs - 0.12, (dt, t) => { this.charge = t; this.faceTowards(this.target.pos, 3, dt); });
      for (const i of sides) { const g = this.grab[i]; g.world = this.reachable(aim).add(new THREE.Vector3(Math.cos(this.yaw) * (both ? (i ? 0.5 : -0.5) : 0), 0.35, 0)); g.rate = 26; }
      yield* this.wait(0.2);
      this.charge = 0;
    }
    yield* this.wait(0.95);
    this.restHands();
  }
  private reachable(p: THREE.Vector3) {
    const d = _a.subVectors(p, this.pos).setY(0), l = Math.min(6.2, d.length());
    const out = this.pos.clone().addScaledVector(d.normalize(), l);
    out.y = floorAt(this.ctx.world, out.x, p.y, out.z);
    return out;
  }
  /** Both palms open their eyes and sweep the room. Slip through the beam or stay behind it. */
  private *gaze(): Script {
    this.set(0, -1.5, 2.7, -1.5, 7, 2); this.set(1, 1.5, 2.7, -1.5, 7, 2);
    const side = this.spin, start = Math.atan2(-(this.target.pos.x - this.pos.x), -(this.target.pos.z - this.pos.z)) + side * 0.95;
    this.ctx.fx.telegraph(this.ground(), { color: EYE, radius: 0.8, seconds: 0.95, dir: new THREE.Vector3(-Math.sin(start), 0, -Math.cos(start)), length: 13 });
    yield* this.windup(0.95, { turn: 0, pitch: 1.2, each: (dt) => { this.faceTowards(_a.set(this.pos.x - Math.sin(start), 0, this.pos.z - Math.cos(start)), 4, dt); } });
    this.yaw = start;
    this.ctx.audio.sfx('void', { at: this.pos, pitch: 1.2 });
    let cool = 0, draw = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    yield* this.wait(1.35, (dt) => {
      this.yaw -= side * 1.45 * dt; this.charge = 1;
      if ((draw -= dt) <= 0) {
        draw = 0.045;
        for (const s of ['L', 'R'] as const) { this.m.b[`g${s}palm`].getWorldPosition(a); this.forward(b).multiplyScalar(13).add(this.pos); b.y = this.pos.y + 0.9; this.ctx.fx.beam(a, b, { color: EYE, width: 0.22, seconds: 0.09 }); }
        this.ctx.fx.burst(b, { color: EYE, count: 2, speed: 4, size: 0.1, seconds: 0.3 });
      }
      if ((cool -= dt) > 0) return;
      a.copy(this.pos).setY(this.pos.y + 1); this.forward(b).multiplyScalar(13).add(a);
      if (this.ctx.actors.damageLine(this.team, a, b, 0.4, this.blow({ mult: 0.85, element: 'void', parryable: false, push: 5 }, this.forward(new THREE.Vector3()))).length) cool = 0.8;
    });
    this.charge = 0;
    yield* this.wait(1, () => { this.low = 0.5; });
    this.low = 0; this.spin = -side as 1 | -1; this.restHands();
  }
  /** Hands push up through the floor, following your steps. */
  private *graves(): Script {
    yield* this.windup(0.6, { turn: 3, pitch: 0.6, each: () => { this.low = 0.6; } });
    for (let i = 0; i < (this.phase === 2 ? 7 : 5); i++) {
      const t = this.target, lead = 0.28 * (i % 3), at = new THREE.Vector3(t.pos.x + t.vel.x * lead, 0, t.pos.z + t.vel.z * lead);
      at.y = floorAt(this.ctx.world, at.x, t.pos.y, at.z);
      this.reach(at, 0.72);
      yield* this.wait(0.33);
    }
    yield* this.wait(0.9); this.low = 0;
  }
  private reach(at: THREE.Vector3, secs: number) { this.mark(at, 1.35, secs, 0.75, () => this.erupt.push({ at: at.clone(), left: 0.7 })); }
  private *bloom(): Script {
    this.pray = 1;
    yield* this.windup(0.9, { turn: 1, pitch: 0.5, each: () => { this.low = 0.7; } });
    for (const [ring, n] of [[2.6, 6], [5, 10], [7.4, 14]] as const) {
      for (let i = 0; i < n; i++) { const a = ((i + (ring > 4 ? 0.5 : 0)) / n) * Math.PI * 2, x = this.pos.x + Math.sin(a) * ring, z = this.pos.z + Math.cos(a) * ring; this.reach(new THREE.Vector3(x, floorAt(this.ctx.world, x, this.pos.y, z), z), 0.75); }
      yield* this.wait(0.62);
    }
    yield* this.wait(1.2);
    this.low = this.pray = 0;
  }
  private *scuttle(): Script {
    this.set(0, -1.2, 2.9, -0.4, 8, 1); this.set(1, 1.2, 2.9, -0.4, 8, 1);
    yield* this.windup(0.65, { turn: 5, pitch: 1, each: () => { this.low = 0.8; } });
    let hit = false;
    yield* this.dash(this.aimFlat(), 9.5, 0.95, (dt) => { this.faceTowards(this.target.pos, 1.2, dt); if (!hit) hit = this.hit(1.9, 1.1, { push: 10, lift: 5 }); return this.distTo(this.target) < 1.6; });
    this.low = 0;
    if (!hit && this.distTo(this.target) < 5.5) yield* this.clap(); else yield* this.wait(0.7);
    this.restHands();
  }
  protected *transform(): Script {
    this.pray = 1; this.low = 0.8; this.set(0, -0.5, 3.4, -0.7, 5, 1); this.set(1, 0.5, 3.4, -0.7, 5, 1);
    yield* this.wait(1.3, (_dt, t) => { this.charge = t; });
    this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 0.9 }); this.ctx.post.flash(EYE, 0.25, 0.4);
    this.set(0, -2.8, 3.2, -0.6, 12, 2); this.set(1, 2.8, 3.2, -0.6, 12, 2);
    this.wave(this.ground(), 12, 9, 0.6);
    yield* this.wait(1, (dt) => { this.open = damp(this.open, 1, 8, dt); });
    this.pray = this.low = 0; this.restHands();
  }
  protected calmDown() { super.calmDown(); this.open = 0; }
  protected interrupted() { super.interrupted(); this.low = this.pray = 0; this.restHands(); }

  protected animate(dt: number) {
    super.animate(dt);
    for (const e of this.erupt) { if (e.left === 0.7) this.claw(e.at); e.left -= dt; }
    this.erupt = this.erupt.filter((e) => e.left > 0);
  }
  /** Spikes of ink fingers, drawn as short-lived beams so dozens cost nothing. */
  private claw(at: THREE.Vector3) {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + at.x; this.ctx.fx.beam(_a.set(at.x + Math.sin(a) * 0.7, at.y, at.z + Math.cos(a) * 0.7), _b.set(at.x + Math.sin(a) * 0.2, at.y + 1.9, at.z + Math.cos(a) * 0.2), { color: EYE, width: 0.13, seconds: 0.45 }); }
  }

  protected pose(dt: number, fallen: number) {
    const m = this.m, t = this.age, k = this.scale, hurt = this.staggered > 0 ? 1 : 0;
    this.lowNow = damp(this.lowNow, Math.max(this.low, hurt, fallen * 1.4), 6, dt); this.prayNow = damp(this.prayNow, Math.max(this.pray, this.acting ? 0.2 : 0.85), 5, dt); this.curl = damp(this.curl, this.charge, 9, dt);
    if (this.phase === 1) this.open = damp(this.open, 0, 6, dt);
    const lo = this.lowNow, sway = noise1(t * 0.6) * 0.06, open = Math.min(1.15, this.open + fallen);
    this.feet.update(dt, this.ctx.world, this.pos, this.yaw, this.vel, k);
    m.shift('core', sway * 0.4, -lo * 0.75 + Math.sin(t * 1.7) * 0.04, 0); m.turn('core', this.jolt * 0.05, Math.sin(t * 0.7) * 0.05, sway * 0.5);
    m.turn('bust', -lo * 0.4 + this.charge * 0.14, sway, hurt * Math.sin(t * 7) * 0.08); m.turn('neck', -lo * 0.2, 0, 0); m.turn('head', -0.08 + lo * 0.35, noise1(t * 0.5) * 0.25, noise1(t * 0.35 + 2) * 0.3);
    m.turn('lidL', 0, open * 0.95, open * 0.12); m.turn('lidR', 0, -open * 0.95, -open * 0.12); m.shift('lidL', -open * 0.07, 0, 0); m.shift('lidR', open * 0.07, 0, 0);
    m.b.eye.scale.setScalar(0.35 + open * 0.95); m.turn('eye', 0, noise1(t * 3) * 0.3 * open, 0);
    for (const i of WALK) { const a = (i / 6) * 6.2832, bend = open * 0.65 + Math.sin(t * 2 + i) * 0.07 + this.curl * 0.2; m.turn(`crown${i}`, Math.cos(a) * bend, 0, -Math.sin(a) * bend); }

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const place = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(this.pos.x + (cos * x + sin * z) * k, this.pos.y + y * k, this.pos.z + (-sin * x + cos * z) * k);
    for (const i of WALK) {
      const f = this.feet.feet[i].at, a = ((i + 0.5) / 6) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), lift = this.feet.feet[i].t < 1 ? 1 : 0;
      this.hand.copy(f); this.hand.y += (0.2 + lift * 0.15) * k;
      this.pole.set(cos * x + sin * z, 1.5, -sin * x + cos * z);
      reach(m.b[`w${i}up`], m.b[`w${i}low`], UP, LOW, this.hand, this.pole);
      // Palms flat, fingers splayed outwards.
      settle(m.b[`w${i}palm`], m.mesh, -Math.PI / 2 + 0.25 + lift * -0.7, a + Math.PI, 0); m.turn(`w${i}fin`, 0.12 + lift * 0.5, 0, 0);
    }
    for (const [i, s] of (['L', 'R'] as const).entries()) {
      const g = this.grab[i], x = i ? 1 : -1;
      if (g.world) this.hand.copy(g.world); else place(g.x + Math.sin(t * 0.9 + i * 2) * 0.12, g.y - lo * 0.4 + Math.sin(t * 1.2 + i) * 0.12, g.z, this.hand);
      if (!this.started) g.at.copy(this.hand); else g.at.lerp(this.hand, 1 - Math.exp(-g.rate * dt));
      this.pole.set(cos * x * 1.2 + sin * 0.5, 0.9, -sin * x * 1.2 + cos * 0.5);
      reach(m.b[`g${s}up`], m.b[`g${s}low`], GUP, GLOW, g.at, this.pole);
      // 0 hangs loose, 1 turns the palms together, 2 shows the eyes.
      if (g.world) settle(m.b[`g${s}palm`], m.mesh, -Math.PI / 2, 0, 0); else if (g.palm === 1) settle(m.b[`g${s}palm`], m.mesh, Math.PI * 0.9, x * -Math.PI / 2, 0); else if (g.palm === 2) settle(m.b[`g${s}palm`], m.mesh, Math.PI, Math.PI, 0); else settle(m.b[`g${s}palm`], m.mesh, 0.35 + noise1(t + i) * 0.1, x * -0.5, x * 0.15);
      m.turn(`g${s}fin`, g.palm === 2 ? 0.1 : g.world ? 0.1 : -0.3 - this.curl * 0.5 + Math.sin(t * 1.5 + i) * 0.1, 0, 0);
      // The small pair never stops praying.
      m.b.bust.updateWorldMatrix(true, false); m.b.bust.localToWorld(this.hand.set(x * (0.035 + (1 - this.prayNow) * 0.35), 0.42, -0.52 - (1 - this.prayNow) * 0.1));
      this.pole.set(cos * x, -0.8, -sin * x);
      reach(m.b[`p${s}up`], m.b[`p${s}low`], PUP, PLOW, this.hand, this.pole); settle(m.b[`p${s}palm`], m.mesh, Math.PI * 0.92, x * -Math.PI / 2, 0); m.turn(`p${s}fin`, 0.1, 0, 0);
    }
    this.started = true;
  }
  private lowNow = 0; private prayNow = 0;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
