import * as THREE from 'three';
import type { Ctx, Damage } from '../../core/contract';
import type { Script, SpawnOpts } from './creature';
import { Model, blueprint } from './model';
import { Drift, damp, ease } from './motion';
import { Sculpt, blob, taper, tube, type V3 } from './sculpt';
import { Walker } from './walker';

type Side = 'L' | 'R';
type Bone = 'crest' | `wing${Side}1` | `wing${Side}2` | `wing${Side}3` | 'crown';
const INK = 0x16131a, BONE = 0xe0d6c2, SOUL = 0x5dffae;

/** Ribs opened outwards into something like wings, and a crown of antler that hovers where a halo would. */
const print = () => blueprint('boneknight', () => {
  const s = new Sculpt<Bone>().bone('crest', null, 0, 1.42, 0.26).bone('crown', null, 0, 2.12, 0.1);
  for (let i = 0; i < 6; i++) s.add('crest', blob(0.055, 0.05, 0.06, { rough: 0.2, seed: i }), { c: BONE, at: [0, 0.3 - i * 0.11, i * 0.012] });
  s.add('crest', blob(0.06, 0.09, 0.05, { rough: 0.2 }), { c: SOUL, glow: 1.3, at: [0, 0.12, 0.05] });
  for (const [i, [y, l, up]] of ([[0.2, 1.15, 0.75], [0.02, 1.0, 0.25], [-0.17, 0.78, -0.2]] as const).entries()) {
    const n = (i + 1) as 1 | 2 | 3, p: V3[] = [[0, 0, 0], [l * 0.3, up * 0.25 + 0.05, 0.16], [l * 0.72, up * 0.75, 0.2], [l, up * 1.25, 0.02], [l * 0.98, up * 1.5, -0.16]];
    s.bone(`wingL${n}`, 'crest', -0.05, y, 0.02).bone(`wingR${n}`, 'crest', 0.05, y, 0.02);
    s.pair(`wingL${n}`, `wingR${n}`, tube(p, [0.05, 0.048, 0.036, 0.022, 0.003], 5, 0.7), { c: 0x9a8f7c, c2: BONE });
    s.pair(`wingL${n}`, `wingR${n}`, tube(p.slice(1, 4).map(([x, a, z]): V3 => [x, a - 0.045, z]), [0.004, 0.011, 0.003], 4), { c: SOUL, glow: 1.1 });
  }
  const beam: V3[] = [[0.08, -0.02, 0], [0.22, 0.12, 0.08], [0.3, 0.36, 0.06], [0.22, 0.6, -0.04]];
  s.pair('crown', 'crown', tube(beam, [0.026, 0.03, 0.02, 0.003], 5), { c: INK, c2: BONE });
  for (const [i, t] of [[1, [0.36, 0.2, -0.1]], [1, [0.3, 0.16, 0.26]], [2, [0.46, 0.5, 0.1]], [2, [0.24, 0.48, -0.16]]] as [number, V3][]) s.pair('crown', 'crown', tube([beam[i], [(beam[i][0] + t[0]) / 2 + 0.02, (beam[i][1] + t[1]) / 2 - 0.02, (beam[i][2] + t[2]) / 2], t], [0.018, 0.014, 0.002], 4), { c: 0x9a8f7c, c2: BONE });
  s.add('crown', tube([[-0.13, 0, -0.05], [-0.07, -0.01, -0.14], [0.07, -0.01, -0.14], [0.13, 0, -0.05]], 0.016, 4), { c: BONE }); s.add('crown', taper(0.17, 0.025, 0.003, { sides: 4 }), { c: SOUL, glow: 1.4, at: [0, 0.0, -0.14] });
  return s.build();
});

/**
 * A duel in miniature. It turns light cuts aside and answers them, so tire its guard with a heavy blow
 * or a rite, or wait for its own attack and parry.
 */
export class Boneknight extends Walker {
  protected accent = SOUL;
  private m = new Model<Bone>(print(), 0x3f9a72, SOUL);
  private drift = new Drift();
  private guard = false; private turned = 0; private spread = 0; private bored = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'boneknight', at, { hp: 105, radius: 0.45, height: 2.05, speed: 4.6, damage: 14, poise: 42, weight: 0.5, xp: 48, ash: 24 }, o, {
      height: 2.02, skin: 0xe0d6c2, hair: 0xb8b2a8, hairStyle: 'ponytail', eyes: SOUL, eyeGlow: 2.2, outfit: 'armor', primary: 0x1c1a22, secondary: 0xb9ad98, accent: 0x2e7d58, mask: 'oni', cape: true,
    }, 'gravebrand');
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('equip', { at: this.pos, pitch: 0.7 }); }
  protected *surprise(): Script { this.act('taunt'); yield* this.wait(0.9, (dt) => this.faceTowards(this.target.pos, 9, dt)); }

  takeDamage(d: Damage): number {
    const from = d.source?.pos, front = from && this.forward(_f).dot(_v.set(from.x - this.pos.x, 0, from.z - this.pos.z).normalize()) > 0.2;
    if (!this.alive || !this.guard || !front || this.staggered > 0 || d.kind !== 'melee' || (d.poise ?? 10) >= 30) {
      if (this.guard && front && d.kind === 'melee') { this.guard = false; this.ctx.audio.sfx('shatter', { at: this.pos, pitch: 1.2, volume: 0.6 }); return super.takeDamage({ ...d, poise: (d.poise ?? 30) * 1.7 }); }
      return super.takeDamage(d);
    }
    this.ctx.audio.sfx('parry', { at: this.pos, pitch: 0.85, volume: 0.8 });
    this.ctx.fx.burst(d.point ?? this.centre(_v), { color: SOUL, count: 14, speed: 6, size: 0.07, seconds: 0.25 });
    this.act('parry', { speed: 1.4 });
    if (++this.turned >= 2 && !this.acting) { this.turned = 0; this.ready = 1.4; this.run(this.riposte()); }
    return 0;
  }

  protected engage(dt: number, d: number) {
    this.bored = d < 5 ? this.bored + dt : 0;
    if (!this.guard && this.ready > 0.25 && d < 6) { this.guard = true; this.act('guard', { loop: true }); }
    if (d < 6.5 && d > 3.4 && this.tier >= 2 && Math.random() < dt * 0.5 && this.attack(() => this.plunge(), 2.2)) return;
    if (d < 3.1 && this.attack(() => (Math.random() < 0.6 ? this.dance() : this.feint()), 2.1)) return;
    if (d > 6) { this.guard = false; this.go(this.target.pos, this.stats.speed, dt); return; }
    // Closes the ring step by step, like someone in no hurry.
    this.orbit(this.ready <= 0 ? 2.3 : Math.max(2.8, 4 - this.bored * 0.25), 2.1, dt);
  }

  private cut(size: number, roll: number, mult = 1) { return () => { this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: SOUL, size, roll, seconds: 0.18 }); this.hit(size, 0.9, { mult }); }; }
  private *riposte(): Script {
    this.guard = false;
    yield* this.strike('slash4', 0.46, this.cut(2.5, 0.2, 1.1), { ready: 'castDraw', turn: 12, pitch: 1.5, step: 6, speed: 1.6 });
    yield* this.wait(0.7);
  }
  /** Three cuts. The pause before the last one is the trap. */
  private *dance(): Script {
    this.guard = false;
    yield* this.strike('slash1', 0.5, this.cut(2.4, 0.5, 0.8), { step: 4, pitch: 1.1 });
    yield* this.strike('slash2', 0.45, this.cut(2.4, -0.5, 0.8), { step: 4, pitch: 1.25 });
    if (this.tier >= 2) yield* this.strike('slash4', 0.8, this.cut(2.8, 0, 1.3), { step: 6, pitch: 0.8, turn: 9 });
    yield* this.wait(1);
  }
  /** Draws back a step, then thrusts through the space it left. */
  private *feint(): Script {
    this.guard = false;
    this.act('dash'); this.ctx.audio.sfx('dash', { at: this.pos, volume: 0.5 });
    yield* this.dash(this.aimFlat().negate(), 9, 0.22);
    yield* this.strike('dashSlash', 0.55, () => { const f = this.forward(new THREE.Vector3()), a = this.centre(new THREE.Vector3()), b = a.clone().addScaledVector(f, 2.6); this.ctx.fx.beam(a, b, { color: SOUL, width: 0.1, seconds: 0.15 }); this.ctx.actors.damageLine(this.team, a, b, 0.45, this.blow({ mult: 1.2, push: 8 }, f)); }, { ready: 'castDraw', turn: 8, step: 13, pitch: 1.35, speed: 1.4 });
    yield* this.wait(1);
  }
  private *plunge(): Script {
    this.guard = false;
    const at = this.target.pos.clone();
    this.act('heavyCharge', { loop: true }); this.glint();
    this.ctx.fx.telegraph(at, { color: SOUL, radius: 1.8, seconds: 0.95 });
    yield* this.windup(0.45, { pitch: 0.9 });
    this.act('plunge'); this.vel.y = 9.5;
    const d = at.clone().sub(this.pos).setY(0), len = d.length();
    yield* this.dash(d.normalize(), len / 0.5, 0.5);
    this.vel.y = Math.min(this.vel.y, -14);
    for (let t = 0; t < 0.4 && !this.onGround;) { t += yield; this.vel.x = this.vel.z = 0; }
    this.charge = 0;
    this.ctx.fx.ring(this.pos, { color: SOUL, radius: 2.4, seconds: 0.3 }); this.ctx.audio.sfx('hitHeavy', { at: this.pos }); this.ctx.cam.shake(0.18, 0.2);
    this.burstHit(this.pos, 1.8, { mult: 1.25, poise: 30 });
    yield* this.wait(1.1);
  }
  protected onStagger() { super.onStagger(); this.guard = false; this.turned = 0; }

  protected gear(dt: number, fallen: number) {
    this.drift.update(dt, this.vel, this.yaw);
    const m = this.m, t = this.age;
    this.spread = damp(this.spread, this.charge > 0 ? 1 : this.guard ? 0.15 : 0.45, 9, dt);
    m.shift('crest', 0, Math.sin(t * 1.5) * 0.01 - fallen * 0.9, 0); m.turn('crest', 0.08 - this.drift.forward * 0.03 - fallen * 0.8, 0, -this.drift.side * 0.02);
    for (const n of [1, 2, 3] as const) for (const [k, x] of [['L', -1], ['R', 1]] as const) {
      const flex = (1 - this.spread) * (0.75 + n * 0.12) + Math.sin(t * 1.5 - n * 0.6) * 0.04 + fallen;
      m.turn(`wing${k}${n}`, 0, x * -flex * 0.95, x * (this.spread * 0.18 - flex * 0.12));
    }
    m.shift('crown', 0, Math.sin(t * 1.3) * 0.02 - ease(fallen, 0, 0.5) * 1.95, 0); m.turn('crown', -0.05, Math.sin(t * 0.5) * 0.05, fallen * 1.2);
  }
}
const _f = new THREE.Vector3(), _v = new THREE.Vector3();
