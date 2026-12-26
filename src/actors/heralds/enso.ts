import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Zone } from '../bosses/kit/props';
import type { Script, SpawnOpts } from '../mobs/creature';
import { Model, blueprint } from '../mobs/model';
import { Drift, damp, ease } from '../mobs/motion';
import { orb } from '../mobs/shots';
import { Sculpt, blob, tube, type V3 } from '../mobs/sculpt';
import { Herald } from './herald';

type Stone = 0 | 1 | 2 | 3;
type Bone = 'circle' | 'seal' | `stone${Stone}`;
const INK = 0x0c0812, VIOLET = 0x9a4dff, PALE = 0xe9dcff, ROCK = 0x2a2232;
const STONES = [0, 1, 2, 3] as const;
const holeGeometry = new THREE.IcosahedronGeometry(1, 2), holeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
const rockGeometry = new THREE.DodecahedronGeometry(0.42, 0), rockMaterial = new THREE.MeshLambertMaterial({ color: ROCK, emissive: 0x2a0a50 });

/** One stroke of a brush, around and almost closed. The stones are bits of floor that stopped believing in it. */
const print = () => blueprint('herald-enso', () => {
  const s = new Sculpt<Bone>().bone('circle', null, 0, 1.75, 0.5).bone('seal', 'circle', 0, 0.98, 0);
  STONES.forEach((i) => s.bone(`stone${i}`, null, 0, 1.2, 0));
  // Thick where the brush landed, thin where it lifted. The gap is at the top.
  const n = 26, path: V3[] = [], radii: number[] = [];
  for (let k = 0; k <= n; k++) { const t = k / n, a = 0.42 + t * (Math.PI * 2 - 0.62); path.push([Math.sin(a) * 0.95, Math.cos(a) * 0.95, Math.sin(t * 9) * 0.02]); radii.push(0.02 + 0.11 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6); }
  s.add('circle', tube(path, radii, 6, 0.55), { c: INK, c2: 0x1a0e2a });
  s.add('circle', tube(path.map(([x, y, z]): V3 => [x * 1.07, y * 1.07, z - 0.02]), radii.map((r) => r * 0.18), 4), { c: VIOLET, glow: 1.4 });
  for (let k = 0; k < 9; k++) { const a = 1 + k * 0.6; s.add('circle', blob(0.03, 0.03, 0.02, { detail: 0 }), { c: INK, at: [Math.sin(a) * 1.12, Math.cos(a) * 1.12, 0] }); }
  // The last bit of the stroke: when it is drawn, down goes away.
  s.add('seal', tube([[-0.3, -0.06, 0], [0, 0.02, 0], [0.26, -0.04, 0]], [0.03, 0.08, 0.02], 6, 0.6), { c: PALE, c2: VIOLET, glow: 2.6 });
  for (const i of STONES) {
    s.add(`stone${i}`, blob(0.22 + (i % 2) * 0.06, 0.16, 0.2, { rough: 0.4, seed: i + 3 }), { c: ROCK, c2: 0x3a3048 });
    s.add(`stone${i}`, blob(0.06, 0.04, 0.06, { rough: 0.3, seed: i }), { c: VIOLET, glow: 1.2, at: [0, -0.12, 0] });
  }
  return s.build();
});

/**
 * Nihil's geometer. When his circle closes, down goes away for a while and comes back hard, and only the
 * pale islands are safe to land on: the king's own trick, slower, with bigger islands.
 */
export class Enso extends Herald {
  protected accent = VIOLET;
  protected readonly color = VIOLET;
  private m = new Model<Bone>(print(), 0x6a3ab0, VIOLET);
  private drift = new Drift();
  private closed = 0; private rise = 0; private whirl = 0;
  private held = 0;
  private fallAt = -99;
  private isles: Zone[] = []; private lifted = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-enso', at, { hp: 1300, radius: 0.5, height: 2.3, speed: 3.2, damage: 33, poise: 170, weight: 0.8, xp: 1, ash: 1 }, o, {
      height: 2.3, skin: 0xb8b0c4, hair: 0xe8e4f0, hairStyle: 'long', eyes: VIOLET, eyeGlow: 2.4, outfit: 'robe', primary: 0x16101e, secondary: 0x2a1a3a, accent: 0x7a3ad0, mask: 'veil', cape: true,
    }, 'nullcrown');
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('void', { at: this.pos, pitch: 1.2, volume: 0.6 }); }

  protected engage(dt: number, d: number) {
    if (this.age - this.fallAt > (this.phase === 2 ? 15 : 24) && d < 12 && this.attack(() => this.fall(), 1.4)) return;
    if (d < 3.6 && this.attack(() => this.cleave(), 1.6)) return;
    if (d > 3 && Math.random() < dt * 0.9 && this.attack(() => (Math.random() < 0.55 ? this.stones() : this.well()), 2.1)) return;
    if (d > 5) this.go(this.target.pos, this.stats.speed, dt, 3); else this.orbit(4.2, 2.2, dt);
  }
  protected turn() { this.fallAt = -99; }

  /** The circle closes and down goes away. You rise, and so does he. Drift over a pale island before down comes back. */
  private *fall(): Script {
    this.fallAt = this.age;
    const { ctx } = this, p = ctx.player, c = this.target.pos.clone(), turn = Math.random() * Math.PI * 2, size = 3;
    this.act('castRaise', { speed: 0.7 });
    ctx.audio.sfx('charge', { at: this.pos, pitch: 0.6 }); ctx.post.domain(0x5a20c0, 0.5);
    if (!ctx.flags.has('herald:isles')) { ctx.flags.add('herald:isles'); ctx.ui.subtitle('Vey', 'When it lets go, come down on the light.', 3.4); }
    const dark = this.zone(this.home.clone(), 15, 'void');
    for (let i = 0; i < 3; i++) this.isles.push(this.zone(this.floor(new THREE.Vector3(c.x + Math.sin(turn + i * 2.1) * (3.5 + i), 0, c.z + Math.cos(turn + i * 2.1) * (3.5 + i))), size, 'safe', PALE));
    try {
      yield* this.wait(1.1, (_dt, t) => { this.closed = ease(t); dark.power = 0.4 * t; for (const z of this.isles) z.power = t; if (t > 0.6 && !this.called) { this.called = true; this.warn(false); } });
      this.called = false;
      ctx.audio.sfx('void', { at: this.pos }); ctx.cam.shake(0.35);
      // Gravity belongs to the player's own body, so the lift is a speed held against it frame by frame.
      const lift = (v: number, dt: number) => { p.vel.y = v + 29 * dt; p.onGround = false; };
      yield* this.wait(0.7, (dt, t) => { lift(8 * (1 - t * 0.9), dt); this.rise = t; });
      yield* this.wait(2.2, (dt, t) => { lift(0.3 - 0.6 * t, dt); dark.power = 0.4 + 0.7 * t; });
      ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.5 });
      this.closed = 0;
      for (let t = 0; t < 1.4;) { const dt = yield; t += dt; this.rise = Math.max(0, 1 - t * 3); if (p.vel.y < -15) p.vel.y = -15; if (p.onGround) break; }
      ctx.cam.shake(0.6); ctx.audio.sfx('explosion', { at: this.pos, pitch: 0.8 }); ctx.post.flash(VIOLET, 0.4, 0.3);
      if (!this.isles.some((z) => Math.hypot(p.pos.x - z.at.x, p.pos.z - z.at.z) < z.radius + 0.3)) this.target.takeDamage({ ...this.blow({ mult: 1.1, parryable: false, element: 'void', push: 0, lift: 6 }, null), kind: 'rite', point: p.pos.clone() });
      yield* this.wait(0.4, (_dt, t) => { dark.power = 1.1 * (1 - t); for (const z of this.isles) z.power = 1 - t; });
    } finally { ctx.post.domain(null); this.unzone(dark); this.dropIsles(); this.closed = 0; this.rise = 0; }
    yield* this.wait(0.9);
  }
  private dropIsles() { for (const z of this.isles) this.unzone(z); this.isles = []; }

  /** A hole in the air. It breathes in, so walk away; then it breathes out. */
  private *well(): Script {
    const { ctx } = this, at = this.floor(this.target.pos.clone().lerp(this.pos, 0.3)), core = at.clone().setY(at.y + 1.5), hole = new THREE.Mesh(holeGeometry, holeMaterial);
    this.act('castPalm', { speed: 0.6 });
    ctx.fx.telegraph(at, { color: VIOLET, radius: 4.2, seconds: 2.9 }); ctx.audio.sfx('void', { at, pitch: 0.5 });
    hole.position.copy(core); ctx.scene.add(hole); this.hole = hole;
    try {
      yield* this.wait(2.6, (dt, t) => {
        hole.scale.setScalar(0.3 + t * 0.9 + Math.sin(t * 30) * 0.05);
        const d = _a.set(core.x - this.target.pos.x, 0, core.z - this.target.pos.z), l = d.length();
        // Weaker than a walk, so walking away always works, only slowly.
        if (l > 0.6 && l < 10) { d.normalize().multiplyScalar(20 * dt * Math.min(1, t * 2)); this.target.vel.x += d.x; this.target.vel.z += d.z; }
        if (Math.random() < dt * 30) { const a = Math.random() * 6.28, q = _b.set(core.x + Math.sin(a) * 5, at.y + Math.random() * 3, core.z + Math.cos(a) * 5); ctx.fx.burst(q, { color: VIOLET, count: 1, speed: 8, size: 0.1, seconds: 0.55, dir: _c.subVectors(core, q).normalize(), spread: 0.05 }); }
        if (t > 0.85 && !this.called) { this.called = true; this.warn(false, core); }
      });
      this.called = false;
      ctx.audio.sfx('explosion', { at: core }); ctx.cam.shake(0.5);
      ctx.fx.explosion(core, { color: VIOLET, radius: 4.2, seconds: 0.5 });
      this.burstHit(core.setY(at.y + 0.8), 4.2, { mult: 1.2, element: 'void', push: 12, lift: 6 });
    } finally { hole.removeFromParent(); this.hole = null; }
    yield* this.wait(0.9);
  }
  private hole: THREE.Mesh | null = null;

  /** The stones leave their orbit two at a time. */
  private *stones(): Script {
    this.act('castPoint', { speed: 0.7 });
    const pairs = this.phase === 2 ? 2 : 1;
    for (let k = 0; k < pairs; k++) {
      yield* this.windup(0.65, { turn: 6, pitch: 0.8, each: (_dt, t) => { this.held = t; if (t > 0.55 && !this.called) { this.called = true; this.warn(false, this.m.b[`stone${(k * 2) as Stone}`].getWorldPosition(_a)); } } });
      this.called = false;
      for (let j = 0; j < 2; j++) {
        const from = this.m.b[`stone${(k * 2 + j) as Stone}`].getWorldPosition(new THREE.Vector3()), to = this.target.pos.clone().addScaledVector(this.target.vel, 0.3 * j).setY(this.target.pos.y + 0.9), vel = to.sub(from).normalize().multiplyScalar(17);
        const mesh = new THREE.Mesh(rockGeometry, rockMaterial);
        this.ctx.audio.sfx('swingHeavy', { at: from, pitch: 0.7 });
        orb(this.ctx, { from, vel, color: VIOLET, size: 0.42, life: 2.4, team: this.team, mesh, damage: { ...this.blow({ mult: 0.8, parryable: false, element: 'void', push: 8 }, vel.clone().normalize()), kind: 'projectile' }, onUpdate: () => { mesh.rotation.x += 0.15; mesh.rotation.y += 0.1; } });
        yield* this.wait(0.22);
      }
      this.held = 0;
    }
    yield* this.wait(0.8);
  }

  /** The honest attack, with the great blade. It can be turned aside. */
  private *cleave(): Script {
    this.act('heavyCharge', { loop: true, speed: 0.6 });
    yield* this.windup(0.7, { turn: 6, creep: 2.2, pitch: 0.7, each: (_dt, t) => { if (t > 0.55 && !this.called) { this.called = true; this.warn(true); } } });
    this.called = false;
    this.act('heavy', { speed: 1.2 });
    yield* this.wait(0.14);
    this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: VIOLET, size: 3.4, roll: 1.2, seconds: 0.24 });
    this.hit(3.4, 1, { mult: 1.15, push: 9, poise: 30, element: 'void' });
    yield* this.wait(0.9);
  }
  private called = false;

  protected reset() {
    this.called = false; this.closed = 0; this.rise = 0; this.held = 0; this.charge = 0;
    this.dropIsles();
    this.hole?.removeFromParent(); this.hole = null;
  }

  protected gear(dt: number, fallen: number) {
    const m = this.m, t = this.age;
    this.drift.update(dt, this.vel, this.yaw);
    this.whirl += dt * (0.3 + this.closed * 3);
    m.shift('circle', 0, Math.sin(t * 1.1) * 0.05 - fallen * 1.4 + this.rise * 0.4, 0);
    m.turn('circle', 0.06 - this.drift.forward * 0.02 - fallen * 0.9, 0, this.whirl * 0.2 + Math.sin(t * 0.7) * 0.1);
    m.b.seal.scale.setScalar(Math.max(0.001, this.closed));
    this.lifted = damp(this.lifted, this.rise * 3, 4, dt); this.body.position.y += this.lifted;
    for (const i of STONES) {
      const a = t * 0.8 + (i / 4) * Math.PI * 2, r = 1.25 - this.held * (i < 2 ? 0.4 : 0), h = 1.1 + Math.sin(t * 1.3 + i * 1.7) * 0.25 + this.held * (i < 2 ? 0.9 : 0);
      m.shift(`stone${i}`, Math.sin(a) * r, h - 1.2 - fallen * 1.1, Math.cos(a) * r);
      m.turn(`stone${i}`, t * 0.6 + i, t * 0.4, 0);
    }
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
