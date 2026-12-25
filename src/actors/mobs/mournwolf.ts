import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Quadruped, beastBones, beastLegs, type BeastBone, type Build } from './quadruped';
import { Sculpt, blob, loft, taper, tube } from './sculpt';

const FUR = 0x24222e, INK = 0x0d0c13, BONE = 0xd8cfbe, MOON = 0x8fc6ff;
const BUILD: Build = { y: 0.86, half: 0.36, wide: 0.16, upper: 0.36, lower: 0.36, shank: [0.16, 0.26], neck: [0.1, 0.2], head: [0.12, 0.26], tail: 0.3 };
const along = [Math.PI / 2, 0, 0] as const;

/** Gaunt wolf wearing the skull of the last one that led the pack. */
const print = () => blueprint('mournwolf', () => {
  const s = beastBones(new Sculpt<BeastBone>(), BUILD);
  s.add('hips', loft([{ y: -0.42, rx: 0.13, rz: 0.13 }, { y: -0.16, rx: 0.11, rz: 0.12 }, { y: 0.06, rx: 0.17, rz: 0.18 }, { y: 0.22, rx: 0.07, rz: 0.08 }], 7, { rough: 0.2 }), { c: FUR, c2: INK, rot: along });
  s.add('chest', loft([{ y: -0.3, rx: 0.11, rz: 0.13 }, { y: -0.12, rx: 0.2, rz: 0.24, z: 0.04 }, { y: 0.1, rx: 0.2, rz: 0.25, z: 0.05 }, { y: 0.36, rx: 0.13, rz: 0.13 }], 7, { rough: 0.2 }), { c: INK, c2: FUR, rot: along });
  for (let i = 0; i < 4; i++) s.pair('chest', 'chest', tube([[0.04, 0.12, 0.1 + i * 0.09], [0.185 - i * 0.02, 0.02, 0.08 + i * 0.09], [0.16 - i * 0.02, -0.16 + i * 0.02, 0.06 + i * 0.09]], [0.018, 0.016, 0.004], 4), { c: 0x6d6780, c2: BONE });
  s.add('neck', tube([[0, 0, 0.12], [0, 0.05, -0.08], [0, 0.12, -0.26]], [0.18, 0.15, 0.1], 7), { c: FUR, c2: INK });
  // Mane of ink quills, longest over the shoulders.
  for (let i = 0; i < 26; i++) {
    const a = (i * 2.399) % (Math.PI * 2), k = i / 26, x = Math.sin(a), y = Math.cos(a) * 0.8 + 0.35;
    s.add(i % 3 ? 'neck' : 'chest', taper(0.26 + 0.2 * (1 - k) + 0.08 * Math.sin(i * 7), 0.055, 0.003, { sides: 3, flat: 0.5 }), { c: i % 4 ? INK : FUR, c2: i % 5 ? 0x35323f : MOON, glow2: i % 5 ? 0 : 0.5, at: [x * 0.12, y * 0.1 + 0.04, 0.12 - k * 0.24], rot: [1.15 + y * 0.35, 0, -x * 0.75] });
  }
  s.add('head', loft([{ y: -0.12, rx: 0.12, rz: 0.12 }, { y: 0.04, rx: 0.12, rz: 0.11 }, { y: 0.14, rx: 0.07, rz: 0.075, z: 0.02 }], 7), { c: INK, c2: FUR, rot: [-Math.PI / 2, 0, 0] });
  // Bone skull mask: a low brow, sunken eyes and a cracked muzzle.
  s.add('head', loft([{ y: -0.07, rx: 0.11, rz: 0.07, z: 0.05 }, { y: 0.02, rx: 0.13, rz: 0.1, z: 0.03 }, { y: 0.1, rx: 0.115, rz: 0.095, z: 0.02 }, { y: 0.17, rx: 0.064, rz: 0.062 }, { y: 0.29, rx: 0.052, rz: 0.05 }, { y: 0.35, rx: 0.03, rz: 0.034, z: 0.004 }], 8), { c: BONE, c2: 0xb5aa96, rot: [-Math.PI / 2, 0, 0], at: [0, 0.02, 0] });
  for (const x of [-1, 1]) {
    s.add('head', taper(0.13, 0.03, 0.006, { sides: 4, flat: 0.7 }), { c: BONE, at: [x * 0.045, 0.1, -0.135], rot: [0.5, 0, x * -1.05] });
    s.add('head', blob(0.03, 0.034, 0.04, { rough: 0 }), { c: 0x040308, at: [x * 0.088, 0.058, -0.125] });
    s.add('head', blob(0.012, 0.009, 0.026, { rough: 0 }), { c: MOON, glow: 2, at: [x * 0.112, 0.06, -0.135], rot: [0.35, x * 0.35, 0] });
    s.add('head', tube([[x * 0.1, 0.02, -0.12], [x * 0.075, -0.005, -0.17], [x * 0.06, 0.02, -0.23]], 0.0045, 3), { c: 0x241a2a });
    s.add('head', blob(0.011, 0.014, 0.013, { detail: 0, rough: 0 }), { c: 0x040308, at: [x * 0.017, 0.04, -0.352] });
    for (let i = 0; i < 4; i++) { s.add('head', taper(i === 0 ? -0.1 : -0.05, 0.013, 0.002, { sides: 3 }), { c: BONE, at: [x * (0.028 + i * 0.008), -0.01, -0.32 + i * 0.05] }); s.add('jaw', taper(i === 1 ? 0.075 : 0.045, 0.011, 0.002, { sides: 3 }), { c: BONE, at: [x * (0.024 + i * 0.008), -0.03, -0.29 + i * 0.05] }); }
  }
  s.add('jaw', loft([{ y: -0.05, rx: 0.08, rz: 0.035 }, { y: 0.12, rx: 0.05, rz: 0.026 }, { y: 0.31, rx: 0.022, rz: 0.018 }], 6), { c: 0x9d9280, c2: BONE, rot: [-Math.PI / 2, 0, 0], at: [0, -0.05, 0] });
  s.add('jaw', blob(0.034, 0.01, 0.11, { rough: 0 }), { c: MOON, glow: 0.8, at: [0, -0.024, -0.12] });
  s.pair('earL', 'earR', taper(0.24, 0.055, 0.004, { sides: 4, flat: 0.4 }), { c: INK, c2: FUR, rot: [0.45, 0, -0.25] });
  s.soft(['tail1', 'tail2', 'tail3'], tube([[0, 0, -0.04], [0, 0, 0.24], [0, 0, 0.55], [0, 0, 0.95]], [0.05, 0.1, 0.09, 0.004], 6), { c: FUR, c2: INK });
  for (let i = 0; i < 6; i++) s.add(i < 3 ? 'tail2' : 'tail3', taper(0.26, 0.04, 0.003, { sides: 3, flat: 0.5 }), { c: INK, c2: 0x3a3746, at: [0, 0, 0.02 + (i % 3) * 0.08], rot: [1.3, 0, i * 2.1] });
  beastLegs(s, BUILD, { c: FUR, c2: INK, foot: 0x1a1822, thigh: [0.1, 0.13], shin: 0.042 });
  for (const [f, y] of [['F', -0.16], ['B', -0.26]] as const) {
    s.pair(`paw${f}L`, `paw${f}R`, blob(0.048, 0.032, 0.07, { rough: 0.1 }), { c: INK, at: [0, y + 0.02, -0.035], rot: [f === 'F' ? -0.12 : -0.55, 0, 0] });
    for (const x of [-0.025, 0, 0.025]) s.pair(`paw${f}L`, `paw${f}R`, taper(0.06, 0.011, 0.002, { sides: 3 }), { c: BONE, at: [x, y + (f === 'F' ? 0.02 : 0.05), -0.09], rot: [f === 'F' ? -1.9 : -2.3, 0, 0] });
  }
  return s.build();
});

/** Hunts in packs: they ring you, howl, and spring one at a time from wherever you are not looking. */
export class Mournwolf extends Quadruped {
  protected accent = MOON;
  protected sight = 26; protected riseTime = 0.01;
  protected build = BUILD;
  protected beast = new Model<BeastBone>(print(), 0x3f6296, MOON);
  private slot = Math.random() * Math.PI * 2;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'mournwolf', at, { hp: 30, radius: 0.42, height: 1.1, speed: 6.8, damage: 9, poise: 12, weight: 0.15, xp: 11, ash: 3 }, o);
    this.team = 'beast';
    this.wear(this.beast);
    this.beast.b.head.scale.setScalar(1.24);
  }
  protected cry() { this.ctx.audio.sfx('roar', { at: this.pos, volume: 0.45, pitch: 1.7 }); }
  protected *surprise(): Script {
    // The first to see you calls the rest.
    yield* this.wait(0.8, (dt, t) => { this.faceTowards(this.target.pos, 8, dt); this.bow = t < 0.8 ? -0.75 : 0; this.jawOpen = t > 0.15 && t < 0.75 ? 0.7 : 0; });
  }
  private get mates() { let n = 0; for (const a of this.ctx.actors.list) if (a !== this && a.alive && a.kind === this.kind && a.pos.distanceTo(this.pos) < 24) n++; return n; }

  protected engage(dt: number, d: number) {
    this.bow = 0.35; this.jawOpen = 0.15; this.crouch = 0;
    if (this.hp < this.maxHp * 0.35 && this.mates === 0) return this.slink(dt, d);
    if (d > 9) { this.bow = 0.1; this.go(this.target.pos, this.stats.speed, dt); return; }
    // Prowls the ring and slides round to the target's back.
    const facing = this.ctx.player.yaw, inFront = (this.pos.x - this.target.pos.x) * -Math.sin(facing) + (this.pos.z - this.target.pos.z) * -Math.cos(facing);
    this.orbit(5 + Math.sin(this.age * 0.7 + this.slot) * 0.9, inFront > 0 ? 4.6 : 2.6, dt);
    if (this.canSee(this.target)) this.attack(() => this.spring(), 2.4);
  }
  private slink(dt: number, d: number) {
    this.mood = 'flee';
    if (d > 26) { this.aware = false; return; }
    const away = this.dirTo(this.target, _d).negate();
    this.go(_g.copy(this.pos).addScaledVector(away, 9), this.stats.speed, dt);
  }

  private *spring(): Script {
    for (let n = this.tier >= 3 ? 2 : 1; n > 0; n--) {
      this.jawOpen = 0.5; this.crouch = 1; this.bow = 0.1;
      yield* this.windup(0.55, { turn: 9, pitch: 0.8, volume: 0.6 });
      this.crouch = 0; this.jawOpen = 1; this.vel.y = 4.6;
      this.ctx.audio.sfx('swing', { at: this.pos, pitch: 0.8, volume: 0.6 });
      let bit = false;
      yield* this.dash(this.aimFlat(), 11, 0.48, () => { if (!bit && this.hit(0.9, 1, { push: 5 })) bit = true; });
      this.jawOpen = 0;
      // Skids past with its flank open.
      yield* this.dash(this.forward(new THREE.Vector3()), 3, 0.25);
      yield* this.wait(n > 1 ? 0.15 : 0.75);
    }
  }
  protected interrupted() { this.crouch = 0; this.jawOpen = 0; }
  protected wander(dt: number) { this.bow = this.mood === 'idle' ? 0.6 + Math.sin(this.age * 0.4) * 0.4 : 0.3; this.jawOpen = 0; super.wander(dt); }
}
const _d = new THREE.Vector3(), _g = new THREE.Vector3();
