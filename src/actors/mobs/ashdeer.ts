import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { away, teamOf } from './peaceful';
import { Quadruped, beastBones, beastLegs, type BeastBone, type Build } from './quadruped';
import { Sculpt, blob, loft, taper, tube, type V3 } from './sculpt';

const COAT = 0x3a3436, INK = 0x17141a, ASH = 0xbdb3ab, EMBER = 0xff7a2a;
const BUILD: Build = { y: 1.12, half: 0.38, wide: 0.14, upper: 0.44, lower: 0.48, shank: [0.24, 0.34], neck: [0.12, 0.16], head: [0.52, 0.24], tail: 0.08 };
const along = [Math.PI / 2, 0, 0] as const;

/** A stag burnt down to charcoal whose antlers are still alight. */
const print = () => blueprint('ashdeer', () => {
  const s = beastBones(new Sculpt<BeastBone>(), BUILD);
  s.add('hips', loft([{ y: -0.44, rx: 0.15, rz: 0.17 }, { y: -0.12, rx: 0.15, rz: 0.16 }, { y: 0.1, rx: 0.17, rz: 0.19 }, { y: 0.25, rx: 0.06, rz: 0.08 }], 8, { rough: 0.1 }), { c: COAT, c2: INK, rot: along });
  s.add('chest', loft([{ y: -0.26, rx: 0.12, rz: 0.15 }, { y: -0.04, rx: 0.17, rz: 0.22, z: 0.02 }, { y: 0.2, rx: 0.17, rz: 0.2 }, { y: 0.4, rx: 0.14, rz: 0.16 }], 8, { rough: 0.1 }), { c: INK, c2: COAT, rot: along });
  for (let i = 0; i < 12; i++) s.add(i < 6 ? 'neck' : 'chest', taper(-0.2 - 0.05 * Math.sin(i * 4), 0.05, 0.003, { sides: 4, flat: 0.5 }), { c: 0x6b625e, c2: ASH, at: [Math.sin(i * 2.4) * 0.07, i < 6 ? 0.22 - i * 0.05 : 0.06 - (i - 6) * 0.025, i < 6 ? -0.17 + i * 0.012 : -0.2], rot: [-0.35, 0, Math.sin(i * 2.4) * 0.3] });
  s.add('neck', tube([[0, -0.1, 0.1], [0, 0.12, -0.05], [0, 0.34, -0.14], [0, 0.54, -0.22]], [0.15, 0.115, 0.08, 0.065], 7), { c: COAT, c2: INK });
  s.add('head', loft([{ y: -0.08, rx: 0.075, rz: 0.08 }, { y: 0.06, rx: 0.08, rz: 0.08 }, { y: 0.2, rx: 0.05, rz: 0.052, z: 0.02 }, { y: 0.33, rx: 0.034, rz: 0.036, z: 0.03 }], 7), { c: INK, c2: ASH, rot: [-Math.PI / 2 - 0.25, 0, 0] });
  s.pair('head', 'head', blob(0.017, 0.02, 0.022, { rough: 0 }), { c: EMBER, glow: 1.8, at: [0.073, 0.03, -0.09] });
  s.pair('earL', 'earR', taper(0.2, 0.045, 0.004, { sides: 4, flat: 0.35 }), { c: COAT, c2: INK, rot: [0.5, 0, -1.15] });
  // Antlers branch like dry lightning, brightest at the tips.
  const beam: V3[] = [[0.04, 0.08, 0.02], [0.2, 0.28, 0.12], [0.34, 0.54, 0.1], [0.32, 0.84, -0.02], [0.2, 1.08, -0.14]];
  s.pair('head', 'head', tube(beam, [0.03, 0.028, 0.022, 0.015, 0.003], 5), { c: 0x2a1c18, c2: EMBER, glow: 0.2, glow2: 2 });
  for (const [i, tip] of [[1, [0.16, 0.44, -0.16]], [1, [0.36, 0.4, 0.3]], [2, [0.54, 0.72, 0.18]], [2, [0.3, 0.74, -0.24]], [3, [0.48, 1.06, 0.04]], [3, [0.2, 0.98, 0.14]]] as [number, V3][]) {
    const a = beam[i], mid: V3 = [(a[0] + tip[0]) / 2 + 0.03, (a[1] + tip[1]) / 2 - 0.03, (a[2] + tip[2]) / 2];
    s.pair('head', 'head', tube([a, mid, tip], [0.018, 0.014, 0.002], 4), { c: 0x5a2410, c2: EMBER, glow: 0.7, glow2: 2.2 });
  }
  // Cinders still glow in the cracks along its back.
  for (let i = 0; i < 9; i++) s.add(i < 5 ? 'hips' : 'chest', blob(0.018, 0.012, 0.03, { detail: 0 }), { c: EMBER, glow: 1.2, at: [Math.sin(i * 2.7) * 0.11, 0.135 + Math.cos(i * 2.7) * 0.02, (i < 5 ? -0.32 + i * 0.11 : -0.1 + (i - 5) * 0.12)] });
  s.soft(['tail1', 'tail2'], tube([[0, 0.04, 0], [0, 0.02, 0.08], [0, -0.04, 0.16]], [0.05, 0.05, 0.004], 5), { c: ASH });
  beastLegs(s, BUILD, { c: COAT, c2: INK, foot: 0x2b2628, thigh: [0.085, 0.12], shin: 0.034 });
  for (const [f, y] of [['F', -0.24], ['B', -0.34]] as const) s.pair(`paw${f}L`, `paw${f}R`, taper(-0.08, 0.024, 0.036, { sides: 5 }), { c: ASH, c2: INK, at: [0, y + 0.07, 0], rot: [f === 'F' ? -0.12 : -0.55, 0, 0] });
  return s.build();
});

/** Peaceful. Lifts its head, then runs, trailing cinders. */
export class Ashdeer extends Quadruped {
  protected accent = EMBER;
  protected sight = 13; protected riseTime = 0.01;
  protected build = BUILD;
  protected beast = new Model<BeastBone>(print(), 0x8a4a34, EMBER);
  private bend = (Math.random() - 0.5) * 1.1; private cinder = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'ashdeer', at, { hp: 22, radius: 0.42, height: 1.5, speed: 8.2, damage: 0, poise: 8, weight: 0.1, xp: 3, ash: 1 }, o);
    this.team = 'neutral';
    this.wear(this.beast);
  }
  protected cry() {}
  protected *surprise(): Script { this.bow = 0; yield* this.wait(0.25 + Math.random() * 0.3, (dt) => this.faceTowards(this.target.pos, 5, dt)); }
  protected think(dt: number) { this.team = teamOf(this.distTo(this.target), this.hp < this.maxHp); super.think(dt); }
  protected engage(dt: number, d: number) {
    this.mood = 'flee'; this.bow = 0;
    if (d > 24) { this.aware = false; this.home.copy(this.pos); this.mood = 'idle'; return; }
    if (!this.go(away(this, this.target.pos, 10, this.bend), this.stats.speed, dt, 5)) this.bend = -this.bend + (Math.random() - 0.5) * 2;
    if (this.onGround && Math.random() < dt * 1.3) this.vel.y = 6.2;
    if ((this.cinder -= dt) <= 0) { this.cinder = 0.12; this.beast.b.head.getWorldPosition(_p); _p.y += 0.6; this.ctx.fx.burst(_p, { color: EMBER, count: 1, speed: 0.6, size: 0.06, seconds: 1, gravity: 1 }); }
  }
  protected wander(dt: number) { this.bow = this.mood === 'idle' && Math.sin(this.age * 0.35 + this.id) > -0.2 ? 1.25 : 0; super.wander(dt); }
}
const _p = new THREE.Vector3();
