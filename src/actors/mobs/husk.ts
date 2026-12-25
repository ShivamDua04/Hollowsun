import * as THREE from 'three';
import type { Ctx, WeaponId } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Drift, Spring, noise1 } from './motion';
import { Sculpt, blob, box, loft, tube, type V3 } from './sculpt';
import { Walker } from './walker';

type Bone = 'marker' | 'rope';
const WOOD = 0x2c211d, EDGE = 0x5a4636, NAME = 0xff2030;

/** The grave marker each of them still drags along, its name scratched out. */
const print = (kind: number) => blueprint(`husk${kind}`, () => {
  const s = new Sculpt<Bone>().bone('marker', null, 0, 1.12, 0.24).bone('rope', 'marker', 0, 0, 0);
  if (kind === 0) {
    s.add('marker', box(0.3, 1.5, 0.055, 0.92), { c: WOOD, c2: EDGE, at: [0, 0.22, 0] });
    s.add('marker', box(0.3, 0.2, 0.055, 0.25), { c: EDGE, at: [0, 1.06, 0] });
  } else if (kind === 1) {
    // A headstone, torn out of the ground with the roots still on it.
    s.add('marker', loft([{ y: -0.62, rx: 0.27, rz: 0.06 }, { y: 0.55, rx: 0.33, rz: 0.075 }, { y: 0.82, rx: 0.27, rz: 0.07 }, { y: 0.95, rx: 0.12, rz: 0.05 }], 8, { rough: 0.1 }), { c: 0x2b2a30, c2: 0x5b5860 });
    for (let i = -2; i <= 2; i++) s.add('marker', tube([[i * 0.1, -0.55, 0], [i * 0.13, -0.75, 0.04], [i * 0.11 + 0.04, -0.98 - (i % 2) * 0.1, 0]], [0.028, 0.02, 0.003], 4), { c: WOOD });
  } else for (const [x, l, r] of [[-0.2, 1.35, 0.22], [0, 1.7, -0.04], [0.19, 1.2, -0.27]] as const) {
    s.add('marker', box(0.15, l, 0.035, 0.85), { c: WOOD, c2: EDGE, at: [x * 1.5, l / 2 - 0.6, Math.abs(x) * 0.2], rot: [0, 0, r] });
  }
  const stroke = (p: V3[], w = 0.013) => { for (const side of [1, -1]) s.add('marker', tube(p.map(([x, y, z]): V3 => [x, y, z * side]), [w, w * 1.6, w * 0.4], 4), { c: NAME, glow: 1.4 }); };
  const front = kind === 1 ? 0.07 : 0.045;
  stroke([[-0.05, 0.84, front], [0.02, 0.62, front], [-0.03, 0.44, front]]); stroke([[0.05, 0.76, front], [-0.03, 0.66, front], [-0.07, 0.6, front]]); stroke([[-0.07, 0.36, front], [0.02, 0.33, front], [0.07, 0.38, front]]); stroke([[0.0, 0.26, front], [0.03, 0.08, front], [-0.02, -0.08, front]]);
  // Rope and nails across the shoulders.
  for (const y of [0.1, 0.26]) s.add('rope', tube([[-0.24, y - 0.05, -0.16], [-0.17, y, 0.02], [0.17, y + 0.02, 0.02], [0.24, y - 0.03, -0.16]], 0.022, 5), { c: 0x4a3d33 });
  for (const [x, y] of [[-0.09, 0.5], [0.1, 0.18], [0.02, -0.2]] as const) s.add('marker', blob(0.02, 0.02, 0.03, { detail: 0 }), { c: 0x6b6058, at: [x, y, 0.05] });
  return s.build();
});

/** What it carries decides how it fights: a slow chop, a quick pair of cuts, or a long thrust. */
const ARMS: { weapon: WeaponId; reach: number }[] = [{ weapon: 'gravebrand', reach: 2.1 }, { weapon: 'twinfangs', reach: 1.8 }, { weapon: 'widowpike', reach: 3 }];
const SKINS = [0x4f4a55, 0x5b4d4d, 0x434650], RAGS = [0x2a2029, 0x1f232b, 0x2e2422];

export class Husk extends Walker {
  protected accent = NAME;
  private arm: (typeof ARMS)[number];
  private m: Model<Bone>;
  private drift = new Drift(); private sway = new Spring(70, 7);

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    const roll = Math.random(), i = roll < 0.55 ? 0 : roll < 0.8 ? 1 : 2, v = Math.floor(Math.random() * 3);
    super(ctx, 'husk', at, { hp: 38, radius: 0.4, height: 1.8, speed: 3.7, damage: 9, poise: 16, weight: 0.1, xp: 9, ash: 4 }, o, {
      height: 1.72 + Math.random() * 0.16, skin: SKINS[v], hair: 0x100d14, hairStyle: Math.random() < 0.7 ? 'wild' : 'bald', eyes: NAME, eyeGlow: 2,
      outfit: 'rags', primary: RAGS[v], secondary: 0x15121a, accent: 0x7a1020, mask: Math.random() < 0.25 ? 'half' : 'none',
    }, ARMS[i].weapon);
    this.arm = ARMS[i];
    this.pace = 0.9;
    this.m = new Model<Bone>(print(v), 0x6a2430, NAME);
    this.wear(this.m);
  }

  protected engage(dt: number, d: number) {
    const { reach } = this.arm;
    if (this.tier >= 3 && d > 4.5 && d < 7.5 && Math.random() < dt * 0.6 && this.attack(() => this.leap(), 2)) return;
    if (d < reach + 0.6 && this.canSee(this.target) && this.attack(() => (this.arm.weapon === 'twinfangs' ? this.flurry() : this.arm.weapon === 'widowpike' ? this.lunge() : this.chop()), 1.5)) return;
    // Waiting its turn, it shuffles around you just out of reach.
    if (this.ready > 0.3 || d > reach + 0.3) { if (d > 5 || this.ready <= 0.3) this.go(this.target.pos, this.stats.speed * (d > 9 ? 1.2 : 0.85), dt); else this.orbit(3.6, 1.7, dt); } else this.orbit(reach + 0.8, 1.4, dt);
  }

  private swing(reach: number, mult = 1) { return () => { this.ctx.fx.slash(this.centre(_v), this.forward(_f), { color: NAME, size: reach, roll: this.spin * 0.5, seconds: 0.16 }); this.landed = this.hit(reach, 0.85, { mult }); }; }
  private landed = false;
  private *chop(): Script {
    yield* this.strike('slash1', 0.6, this.swing(2.1, 1.1), { step: 2.5 });
    if (this.tier >= 2 && Math.random() < 0.5) yield* this.strike('slash2', 0.45, this.swing(2.1), { step: 2, pitch: 1.1 });
    yield* this.stumble();
  }
  private *flurry(): Script {
    yield* this.strike('slash2', 0.5, this.swing(1.8, 0.7), { step: 3, pitch: 1.25, speed: 1.6 });
    yield* this.strike('slash3', 0.45, this.swing(1.8, 0.7), { step: 3, pitch: 1.4, speed: 1.6 });
    yield* this.stumble();
  }
  private *lunge(): Script {
    yield* this.strike('dashSlash', 0.7, () => { const f = this.forward(new THREE.Vector3()), a = this.centre(new THREE.Vector3()), b = a.clone().addScaledVector(f, 3); this.ctx.fx.beam(a, b, { color: NAME, width: 0.08, seconds: 0.12 }); this.landed = this.ctx.actors.damageLine(this.team, a, b, 0.4, this.blow({ mult: 1.1 }, f)).length > 0; }, { ready: 'castDraw', step: 5, pitch: 0.75, turn: 5 });
    yield* this.stumble();
  }
  private *leap(): Script {
    this.act('heavyCharge', { loop: true }); this.glint();
    yield* this.windup(0.6, { pitch: 0.7 });
    this.vel.y = 7;
    this.act('plunge');
    yield* this.dash(this.aimFlat(), 7.5, 0.5);
    this.charge = 0;
    this.ctx.fx.ring(this.pos, { color: NAME, radius: 2, seconds: 0.25 });
    this.landed = this.burstHit(this.pos, 1.5, { mult: 1.2, parryable: true });
    yield* this.stumble();
  }
  /** Overbalances after a miss, which is when to punish it. */
  private *stumble(): Script { if (!this.landed) this.act('kneel'); yield* this.wait(this.landed ? 0.4 : 0.85); this.landed = false; this.act('idle', { loop: true }); }

  protected gear(dt: number, fallen: number) {
    this.drift.update(dt, this.vel, this.yaw);
    const t = this.age, lag = this.sway.to(-this.drift.side * 0.09 + this.jolt * 0.35, dt);
    this.m.turn('marker', 0.14 - this.drift.forward * 0.035 + this.charge * 0.2 - fallen * 1.2, 0, lag + noise1(t * 0.9 + this.id) * 0.06);
  }
}
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
