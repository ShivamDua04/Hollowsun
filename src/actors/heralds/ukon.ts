import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Zone } from '../bosses/kit/props';
import type { Script, SpawnOpts } from '../mobs/creature';
import { Model, blueprint } from '../mobs/model';
import { Drift, damp, settle } from '../mobs/motion';
import { Sculpt, blob, box, loft, taper, tube, type V3 } from '../mobs/sculpt';
import { Herald } from './herald';

type Drum = 0 | 1 | 2;
type Bone = 'frame' | `drum${Drum}` | `lit${Drum}` | 'big' | 'rod';
const LACQUER = 0x15111a, CRIMSON = 0x6a1422, HIDE = 0xd9cfbc, ROPE = 0xb8a88a, STORM = 0x6fb7ff, PALE = 0xdff0ff;
const DRUMS = [0, 1, 2] as const;
const ARC = [-0.95, 0, 0.95];

/** A drum and its skin, facing back along +Z. */
function drum(s: Sculpt<Bone>, bone: Bone, r: number, depth: number) {
  const face = Math.PI / 2;
  s.add(bone, loft([{ y: -depth / 2, rx: r * 0.9 }, { y: -depth * 0.4, rx: r }, { y: depth * 0.4, rx: r }, { y: depth / 2, rx: r * 0.9 }], 12), { c: CRIMSON, c2: 0x2a0a10, rot: [face, 0, 0] });
  for (const z of [-depth / 2, depth / 2]) s.add(bone, loft([{ y: -0.01, rx: r * 0.93 }, { y: 0.01, rx: r * 0.93 }], 12), { c: HIDE, at: [0, 0, z], rot: [face, 0, 0] });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.add(bone, blob(0.025, 0.025, 0.025, { detail: 0 }), { c: 0xc8a44a, at: [Math.sin(a) * r * 0.97, Math.cos(a) * r * 0.97, -depth * 0.42] }); }
}

/** A drummer from the wedding procession, still in his court robes, with the procession's drums on his back. */
const print = () => blueprint('herald-ukon', () => {
  const s = new Sculpt<Bone>().bone('frame', null, 0, 2.05, 0.4).bone('big', null, 0, 1.38, 0.46).bone('rod', null, 0.25, 1.3, 0.62);
  DRUMS.forEach((i) => { const a = ARC[i]; s.bone(`drum${i}`, 'frame', Math.sin(a) * 0.78, Math.cos(a) * 0.62 - 0.1, 0.02).bone(`lit${i}`, `drum${i}`, 0, 0, -0.105); });
  // The frame: a black lacquer crescent over the shoulders, tied with rope and paper.
  const arc: V3[] = Array.from({ length: 9 }, (_, i) => { const a = -1.35 + (i / 8) * 2.7; return [Math.sin(a) * 0.8, Math.cos(a) * 0.64 - 0.12, 0.06]; });
  s.add('frame', tube(arc, 0.05, 5), { c: LACQUER, c2: 0x2a2430 });
  s.add('frame', tube(arc.map(([x, y, z]): V3 => [x * 1.08, y * 1.08 + 0.01, z + 0.03]), 0.018, 4), { c: 0xc8a44a });
  for (const k of [-1, 1]) s.add('frame', tube([[k * 0.78, -0.24, 0.06], [k * 0.5, -0.62, 0.04], [k * 0.12, -0.78, 0.02]], 0.04, 5), { c: LACQUER });
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4, x = Math.sin(a) * 0.86, y = Math.cos(a) * 0.68 - 0.14;
    // Shide: folded paper lightning.
    for (let k = 0; k < 3; k++) s.add('frame', box(0.06, 0.09, 0.006), { c: k % 2 ? HIDE : 0xf2ece0, at: [x + (k % 2 ? 0.03 : 0), y - 0.08 - k * 0.085, 0.11], rot: [0, 0, k % 2 ? 0.35 : -0.35] });
  }
  for (const i of DRUMS) {
    drum(s, `drum${i}`, 0.21, 0.2);
    // The mark that lights on the beat.
    const ring: V3[] = Array.from({ length: 11 }, (_, k) => { const a = (k / 10) * Math.PI * 2; return [Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0]; });
    s.add(`lit${i}`, tube(ring, 0.022, 4), { c: PALE, c2: STORM, glow: 2.6 });
    s.add(`lit${i}`, tube([[-0.07, 0.07, 0], [0.02, 0.0, 0], [-0.03, -0.02, 0], [0.07, -0.08, 0]], [0.02, 0.025, 0.02, 0.008], 4), { c: PALE, glow: 3 });
  }
  // The great drum, slung on his back like a coffin.
  drum(s, 'big', 0.5, 0.44);
  s.add('big', tube([[-0.5, 0.18, -0.2], [-0.2, 0.45, -0.36], [0.2, 0.45, -0.36], [0.5, 0.18, -0.2]], 0.03, 4), { c: ROPE });
  s.add('big', tube([[-0.42, -0.36, -0.2], [0, -0.55, -0.34], [0.42, -0.36, -0.2]], 0.03, 4), { c: ROPE });
  s.add('big', blob(0.24, 0.24, 0.012, { rough: 0 }), { c: 0x1a0a10, at: [0, 0, 0.225] });
  s.add('big', tube([[-0.12, 0.14, 0.235], [0.1, 0.02, 0.235], [-0.06, -0.04, 0.235], [0.12, -0.16, 0.235]], [0.03, 0.035, 0.03, 0.01], 4), { c: STORM, glow: 1.6 });
  // A second spear, for the sky to find.
  s.add('rod', taper(2.9, 0.035, 0.03, { sides: 5 }), { c: LACQUER, c2: 0x2a2232, at: [0, -1.1, 0] });
  s.add('rod', loft([{ y: 0, rx: 0.06, rz: 0.015 }, { y: 0.14, rx: 0.08, rz: 0.02 }, { y: 0.5, rx: 0.005, rz: 0.004 }], 4), { c: 0xb8d8f0, c2: PALE, glow: 1.4, at: [0, 1.8, 0] });
  for (let k = 0; k < 4; k++) s.add('rod', box(0.05, 0.12, 0.006), { c: 0xf2ece0, at: [0.05, 1.72 - k * 0.11, 0], rot: [0, 0, k % 2 ? 0.4 : -0.4] });
  return s.build();
});

/**
 * Raijuna's drummer. He counts every attack on the drums at his back, and the third count is always late,
 * so a player who guards on the light instead of the rhythm learns what her own drums want.
 */
export class Ukon extends Herald {
  protected accent = STORM;
  protected readonly color = STORM;
  private m = new Model<Bone>(print(), 0x4a7ab0, STORM);
  private drift = new Drift();
  /** How brightly each drum is lit, 0..1. */
  private lit = [0, 0, 0];
  /** Which count the thrust in flight is on, 0 when none. */
  private beat = 0;
  /** Where the spare spear stands, while it does. */
  private planted: THREE.Vector3 | null = null;
  private shelter: Zone | null = null; private storm: Zone | null = null;
  private rodAt = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-ukon', at, { hp: 850, radius: 0.5, height: 2.5, speed: 3.4, damage: 24, poise: 150, weight: 0.9, xp: 1, ash: 1 }, o, {
      height: 2.45, skin: 0x8c8a98, hair: 0x101626, hairStyle: 'wild', eyes: STORM, eyeGlow: 2.2, outfit: 'kimono', primary: 0x1b2038, secondary: 0xd9d2c3, accent: 0x3a6aa0, mask: 'oni', scarf: true,
    }, 'widowpike');
    this.wear(this.m);
  }
  protected cry() { this.drumNote(1, 0.7); }

  protected engage(dt: number, d: number) {
    if (this.phase === 2 && this.age - this.rodAt > 16 && this.attack(() => this.thunder(), 1.6)) return;
    if (d < 7 && this.attack(() => this.beats(), 2.2)) return;
    if (d < 4.5 && Math.random() < dt * 0.8 && this.attack(() => this.sweep(), 1.5)) return;
    if (d > 6 && Math.random() < dt * 0.6 && this.attack(() => this.drumRing(), 1.8)) return;
    if (d > 3.2) this.go(this.target.pos, this.stats.speed, dt, 4); else this.orbit(3.4, 2.2, dt);
  }
  protected turn() { this.rodAt = -99; }

  private drumNote(i: number, volume = 1) {
    const at = this.m.b[`drum${i as Drum}`].getWorldPosition(_a);
    this.ctx.audio.sfx('hitHeavy', { at, pitch: 0.42 + i * 0.06, volume: 0.8 * volume });
    this.ctx.fx.ring(at, { color: STORM, radius: 0.9, seconds: 0.25, width: 0.15 });
    this.ctx.fx.light(at, { color: STORM, intensity: 2, radius: 4, seconds: 0.3 });
  }

  /** Don, don ... don. Each drum lights and a thrust follows; the third drum lights slowly and the thrust waits for it. */
  private *beats(): Script {
    this.parriedThird = false;
    const counts = this.phase === 2 ? [0.5, 0.42, 1.05] : [0.6, 0.5, 1.2];
    for (const [i, lead] of counts.entries()) {
      this.beat = i + 1;
      this.act('heavyCharge', { loop: true, speed: 0.5 });
      const slow = i === 2;
      // The light comes up over the whole wait, so its last moment is the cue.
      yield* this.windup(lead, { turn: 6, creep: 2.6, pitch: 1.1 + i * 0.15, each: (_dt, t) => {
        this.lit[i] = slow ? t * t : Math.min(1, t * 3);
        if (t >= 1 - 0.32 / lead && !this.called) { this.called = true; this.warn(true, this.m.b[`lit${i as Drum}`].getWorldPosition(_a)); }
      } });
      this.called = false;
      this.drumNote(i);
      yield* this.thrust(i === 2 ? 1.35 : 0.8);
      yield* this.wait(i === 2 ? 0.2 : 0.12);
    }
    this.beat = 0;
    yield* this.wait(this.parriedThird ? 0.4 : 0.9);
  }
  private called = false; private parriedThird = false;

  private *thrust(mult: number): Script {
    const f = this.forward(new THREE.Vector3());
    this.act('dashSlash', { speed: 1.5 });
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.1 });
    yield* this.dash(f, 9, 0.13);
    const a = this.centre(new THREE.Vector3()), b = a.clone().addScaledVector(f, 3.1);
    this.ctx.fx.beam(a, b, { color: PALE, width: 0.1, seconds: 0.14 });
    this.ctx.actors.damageLine(this.team, a, b, 0.6, this.blow({ mult, push: 7, poise: 25, element: 'storm' }, f));
    this.charge = 0;
  }

  /** A turn with the spear held out. Close quarters only. */
  private *sweep(): Script {
    this.act('heavyCharge', { loop: true, speed: 0.6 });
    yield* this.windup(0.55, { turn: 7, pitch: 0.9, each: (_dt, t) => { if (t > 0.42 && !this.called) { this.called = true; this.warn(true); } } });
    this.called = false;
    this.act('spin', { speed: 1.1 });
    yield* this.wait(0.16);
    this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: STORM, size: 3, roll: 0.1, seconds: 0.25 });
    this.hit(3.4, 2.4, { mult: 0.9, push: 9, poise: 25, element: 'storm' });
    yield* this.wait(0.9);
  }

  /** He strikes the great drum, and the sound runs along the ground. Jump on the beat. */
  private *drumRing(): Script {
    this.act('castSlam', { speed: 0.7 });
    const n = this.phase === 2 ? 2 : 1;
    yield* this.windup(0.75, { turn: 3, pitch: 0.6, each: (_dt, t) => { if (t > 0.6 && !this.called) { this.called = true; this.warn(false); } } });
    this.called = false;
    for (let i = 0; i < n; i++) {
      const at = this.ahead(0.2);
      this.ctx.audio.sfx('thunder', { at, volume: 0.5, pitch: 1.4 }); this.ctx.audio.sfx('hitHeavy', { at, pitch: 0.35 });
      this.ring(at, 14, 9, 0.75);
      yield* this.wait(0.55);
    }
    yield* this.wait(0.7);
  }

  /** The spare spear goes into the ground and the sky turns white. Only the spear is safe. */
  private *thunder(): Script {
    this.rodAt = this.age;
    this.act('castRaise', { speed: 0.8 });
    const side = Math.random() < 0.5 ? 1 : -1, d = this.aimFlat(), spot = this.floor(new THREE.Vector3(this.pos.x + (d.x * 0.6 - d.z * side) * 6, 0, this.pos.z + (d.z * 0.6 + d.x * side) * 6));
    yield* this.windup(0.5, { turn: 4, pitch: 0.8 });
    this.planted = spot;
    this.ctx.audio.sfx('zap', { at: spot }); this.ctx.fx.burst(spot, { color: STORM, count: 20, speed: 5, size: 0.08, seconds: 0.4 });
    const storm = (this.storm = this.zone(this.home.clone(), 15, 'storm')), shelter = (this.shelter = this.zone(spot, 2.6, 'safe', PALE));
    if (!this.ctx.flags.has('herald:shelter')) { this.ctx.flags.add('herald:shelter'); this.ctx.ui.subtitle('Vey', 'The spear. Stand by the spear.', 3); }
    const hold = 3.2;
    yield* this.wait(hold, (dt, t) => {
      storm.power = Math.min(0.85, t * 1.6); shelter.power = Math.min(1, t * 3);
      if (t > 1 - 0.5 / hold && !this.called) { this.called = true; this.warn(false, spot); }
      if (Math.random() < dt * 8) { const a = Math.random() * 6.28, r = Math.random() * 13, p = _a.set(this.home.x + Math.sin(a) * r, 0, this.home.z + Math.cos(a) * r); this.floor(p); this.ctx.fx.lightning(_b.set(p.x, p.y + 14, p.z), p, { color: STORM, width: 0.05, seconds: 0.08 }); }
    });
    this.called = false;
    // Knocked out of it: the sky clears without a strike.
    if (this.storm !== storm) return;
    const p = this.target.pos, safe = Math.hypot(p.x - spot.x, p.z - spot.z) < 2.6;
    this.ctx.post.flash(0xe8f4ff, 0.6, 0.3); this.ctx.audio.sfx('thunder', { at: safe ? spot : p }); this.ctx.cam.shake(0.5, 0.4);
    this.ctx.fx.lightning(_b.set((safe ? spot : p).x, (safe ? spot : p).y + 18, (safe ? spot : p).z), safe ? _a.set(spot.x, spot.y + 1.6, spot.z) : _a.copy(p), { color: PALE, width: 0.35, seconds: 0.3, branches: 4 });
    if (!safe) this.target.takeDamage({ ...this.blow({ mult: 1.3, parryable: false, element: 'storm', status: { kind: 'shock', seconds: 2, power: 2 }, push: 0, lift: 5 }, null), kind: 'rite', point: p.clone() });
    yield* this.wait(0.6, (_dt, t) => { storm.power = 0.85 * (1 - t); shelter.power = 1 - t; });
    this.reset();
    yield* this.wait(0.5);
  }

  parried() {
    if (this.beat === 3) { this.parriedThird = true; this.ctx.ui.damage(this.centre(_a).setY(this.pos.y + this.height), 0, { text: 'ON THE BEAT', crit: true }); super.parried(); this.staggered = Math.max(this.staggered, 2.4); this.poiseLeft = Math.min(this.poiseLeft, this.stats.poise * 0.3); return; }
    super.parried();
  }

  protected reset() {
    this.beat = 0; this.called = false; this.planted = null; this.charge = 0;
    if (this.storm) this.unzone(this.storm); if (this.shelter) this.unzone(this.shelter);
    this.storm = this.shelter = null;
  }

  protected gear(dt: number, fallen: number) {
    const m = this.m, t = this.age;
    this.drift.update(dt, this.vel, this.yaw);
    for (const i of DRUMS) {
      if (!this.beat) this.lit[i] = damp(this.lit[i], 0, 4, dt);
      m.b[`lit${i}`].scale.setScalar(Math.max(0.001, this.lit[i]) * (1 - fallen));
      m.turn(`drum${i}`, Math.sin(t * 2 + i) * 0.04, 0, -ARC[i] * 0.4);
    }
    m.shift('frame', 0, Math.sin(t * 1.6) * 0.02 - fallen * 1.2 - this.charge * 0.05, 0);
    m.turn('frame', 0.08 - this.drift.forward * 0.03 - fallen * 0.6, 0, -this.drift.side * 0.03);
    m.shift('big', 0, -fallen * 0.9, 0); m.turn('big', 0.1 - this.drift.forward * 0.02 - fallen * 0.5, 0, Math.sin(t * 1.2) * 0.02);
    const rod = m.b.rod;
    if (this.planted) {
      rod.parent!.updateWorldMatrix(true, false);
      rod.position.copy(rod.parent!.worldToLocal(_a.set(this.planted.x, this.planted.y + 1.1, this.planted.z)));
      settle(rod, m.mesh, 0, 0, 0);
    } else { m.shift('rod', 0, -fallen * 0.8, 0); m.turn('rod', 0.15, 0, 0.55 + fallen); }
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
