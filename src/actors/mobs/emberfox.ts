import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { away } from './peaceful';
import { Quadruped, beastBones, beastLegs, type BeastBone, type Build } from './quadruped';
import { Sculpt, blob, box, loft, taper, tube, type V3 } from './sculpt';

const FUR = 0xd8551c, DARK = 0x2a1216, CREAM = 0xffe2bc, FLAME = 0xffa63a;
const BUILD: Build = { y: 0.5, half: 0.2, wide: 0.085, upper: 0.2, lower: 0.21, shank: [0.09, 0.15], neck: [0.08, 0.1], head: [0.12, 0.12], tail: 0.2 };
const along = [Math.PI / 2, 0, 0] as const;

/** Small, bright and far too clever, with a shrine bell and three tails of fire. */
const print = () => blueprint('emberfox', () => {
  const s = beastBones(new Sculpt<BeastBone>(), BUILD);
  s.add('hips', loft([{ y: -0.24, rx: 0.075, rz: 0.08 }, { y: 0, rx: 0.09, rz: 0.1 }, { y: 0.13, rx: 0.04, rz: 0.05 }], 7), { c: FUR, c2: DARK, glow: 0.25, rot: along });
  s.add('chest', loft([{ y: -0.16, rx: 0.065, rz: 0.08 }, { y: 0, rx: 0.095, rz: 0.115 }, { y: 0.2, rx: 0.075, rz: 0.08 }], 7), { c: FUR, glow: 0.25, rot: along });
  s.add('chest', blob(0.07, 0.1, 0.075, { rough: 0.3 }), { c: CREAM, glow: 0.15, at: [0, -0.03, -0.11] });
  s.add('neck', tube([[0, -0.02, 0.06], [0, 0.06, -0.04], [0, 0.13, -0.12]], [0.08, 0.066, 0.055], 6), { c: FUR, glow: 0.25 });
  s.add('head', loft([{ y: -0.07, rx: 0.075, rz: 0.066 }, { y: 0.03, rx: 0.085, rz: 0.066 }, { y: 0.11, rx: 0.038, rz: 0.034, z: 0.018 }, { y: 0.2, rx: 0.014, rz: 0.014, z: 0.024 }], 7), { c: FUR, c2: CREAM, glow: 0.25, rot: [-Math.PI / 2, 0, 0] });
  s.pair('head', 'head', blob(0.024, 0.009, 0.013, { rough: 0 }), { c: 0x2a0a08, at: [0.056, 0.022, -0.076], rot: [0, 0.5, 0.45] });
  s.pair('head', 'head', blob(0.011, 0.006, 0.009, { rough: 0 }), { c: FLAME, glow: 2.4, at: [0.061, 0.023, -0.083], rot: [0, 0.5, 0.45] });
  s.add('head', blob(0.013, 0.012, 0.012, { detail: 0 }), { c: DARK, at: [0, 0.026, -0.2] });
  s.pair('earL', 'earR', taper(0.2, 0.052, 0.003, { sides: 4, flat: 0.45 }), { c: FUR, c2: DARK, glow: 0.25, at: [0, -0.05, 0], rot: [0.1, 0, -0.25] });
  s.pair('earL', 'earR', taper(0.13, 0.03, 0.003, { sides: 3, flat: 0.4 }), { c: FLAME, glow: 0.8, at: [0, -0.02, -0.02], rot: [0.1, 0, -0.25] });
  // Three tails, each a lick of flame.
  for (const [x, y] of [[0, 0.05], [-1, -0.02], [1, -0.02]] as const) {
    const p: V3[] = [[0, 0, -0.02], [x * 0.1, y + 0.04, 0.18], [x * 0.22, y + 0.02, 0.42], [x * 0.26, y + 0.12, 0.66]];
    s.soft(['tail1', 'tail2', 'tail3'], tube(p, [0.028, 0.075, 0.062, 0.003], 6), { c: FUR, c2: FLAME, glow: 0.4, glow2: 1.7 });
  }
  s.add('neck', tube([0, 1, 2, 3, 4, 5, 6].map((i): V3 => [Math.sin((i / 6) * 6.283) * 0.078, 0.04 - Math.cos((i / 6) * 6.283) * 0.03, -0.03 + Math.cos((i / 6) * 6.283) * 0.075]), 0.012, 4), { c: 0xb01028 });
  s.add('neck', blob(0.026, 0.03, 0.026, { rough: 0 }), { c: 0xe8b84a, glow: 0.5, at: [0, -0.04, -0.12] });
  for (const x of [-0.045, 0.045]) s.add('neck', box(0.035, 0.13, 0.006), { c: 0xf4ecdc, at: [x, -0.08, -0.1], rot: [0.2, 0, x * 3] });
  beastLegs(s, BUILD, { c: FUR, c2: DARK, foot: DARK, thigh: [0.05, 0.07], shin: 0.021, glow: 0.2 });
  for (const [f, y] of [['F', -0.09], ['B', -0.15]] as const) s.pair(`paw${f}L`, `paw${f}R`, blob(0.024, 0.018, 0.038, { rough: 0 }), { c: DARK, at: [0, y + 0.012, -0.016], rot: [f === 'F' ? -0.12 : -0.55, 0, 0] });
  return s.build();
});

/** Appears, looks back, and trots off towards the nearest treasure or shrine. Follow it. */
export class Emberfox extends Quadruped {
  protected accent = FLAME;
  protected sight = 0; protected riseTime = 0.01;
  protected build = BUILD;
  protected beast = new Model<BeastBone>(print(), 0xff8a3a, FLAME);
  private place: THREE.Vector3 | null = null;
  private look = 0; private wisp = 0; private bored = 0; private met = false;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'emberfox', at, { hp: 30, radius: 0.28, height: 0.7, speed: 6.2, damage: 0, poise: 8, weight: 0.2, xp: 0, ash: 0 }, o);
    this.team = 'neutral';
    this.immune = true;
    this.wear(this.beast);
    this.place = this.findPlace();
  }
  protected engage() {}

  /** Nearest unopened chest or unrested shrine around, or any place of interest. */
  private findPlace(): THREE.Vector3 | null {
    const { world, flags, sites } = this.ctx, used = [...flags];
    let best: THREE.Vector3 | null = null, near = Infinity;
    const offer = (x: number, y: number, z: number, bias = 0) => { const d = Math.hypot(x - this.pos.x, z - this.pos.z) + bias; if (d > 14 && d < near) { near = d; best = new THREE.Vector3(x + 0.5, y, z + 0.5); } };
    for (const [cx, cz] of world.loaded()) for (const k of world.gen.structures.markersIn(cx, cz)) {
      if ((k.kind === 'chest' || k.kind === 'shrine') && !used.some((f) => f.includes(k.id))) offer(k.x, k.y, k.z, k.kind === 'chest' ? 0 : 15);
    }
    if (!best) for (const s of sites(this.pos.x, this.pos.z, 180)) if (s.kind === 'shrine' || s.kind === 'landmark' || s.kind === 'dungeon') offer(s.x, s.y, s.z);
    return best;
  }

  protected wander(dt: number) {
    const p = this.target, d = this.distTo(p), goal = this.place;
    this.sit = 0; this.bow = 0;
    if ((this.wisp -= dt) <= 0) { this.wisp = 0.16; this.beast.b.tail3.getWorldPosition(_p); this.ctx.fx.burst(_p, { color: FLAME, count: 1, speed: 0.5, size: 0.07, seconds: 0.9, gravity: -1.5 }); }
    this.bored += dt;
    if (d < 16) { this.bored = 0; if (!this.met) { this.met = true; this.chime(1.5); } }
    if (this.bored > 45 || !goal) { if (d > 20 || this.bored > 60) return this.vanish(); }
    if (goal && Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 2.5) {
      this.halt(dt); this.sit = 1; this.faceTowards(p.pos, 5, dt);
      if (d < 5) { this.chime(2); this.vanish(); }
      return;
    }
    // Keeps just ahead: waits when you lag, hurries when you catch up.
    if (goal && d < 11) { this.look = 0; if (!this.go(goal, d < 5 ? this.stats.speed : this.stats.speed * 0.6, dt)) this.go(away(this, p.pos, 6, 0.8), this.stats.speed, dt); return; }
    this.halt(dt); this.sit = 1; this.faceTowards(p.pos, 5, dt);
    if ((this.look += dt) > 4) { this.look = 0; this.chime(1.7); this.vel.y = 4; }
  }
  private chime(pitch: number) { this.ctx.audio.sfx('bell', { at: this.pos, volume: 0.35, pitch }); }
  private vanish() {
    const c = this.centre(new THREE.Vector3());
    this.ctx.fx.burst(c, { color: FLAME, count: 40, speed: 4, size: 0.1, seconds: 1.2, gravity: -2 });
    this.ctx.fx.light(c, { color: FLAME, intensity: 2, radius: 6, seconds: 0.8 });
    // Leaves without a death: no kill, no loot.
    this.alive = false; this.corpseTime = 0.6;
  }
  protected *surprise(): Script { yield* this.wait(0.1); }
}
const _p = new THREE.Vector3();
