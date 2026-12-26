import * as THREE from 'three';
import type { Ctx, Damage, HumanoidLook } from '../../core/contract';
import type { Script, SpawnOpts } from '../mobs/creature';
import { Model, blueprint } from '../mobs/model';
import { Drift } from '../mobs/motion';
import { orb } from '../mobs/shots';
import { Sculpt, blob, loft, tube, type V3 } from '../mobs/sculpt';
import { Walker } from '../mobs/walker';
import { Herald } from './herald';

type Mask = 0 | 1 | 2;
type Bone = 'choir' | `mask${Mask}` | `mouth${Mask}`;
const PORCELAIN = 0xe9e4df, INK = 0x12121a, ICE = 0xa8f0ff, BLUE = 0x69c4e4;
const MASKS = [0, 1, 2] as const;
const LOOK: HumanoidLook = {
  height: 1.95, skin: PORCELAIN, hair: 0x0c0c14, hairStyle: 'bob', eyes: ICE, eyeGlow: 1.8, outfit: 'dress', primary: INK, secondary: PORCELAIN, accent: BLUE, mask: 'blank', scarf: false,
};

/** Three small singing masks she keeps behind her head, the choir she never got to lead. */
const print = () => blueprint('herald-suzu', () => {
  const s = new Sculpt<Bone>().bone('choir', null, 0, 2.2, 0.3);
  MASKS.forEach((i) => { const a = (i - 1) * 0.95; s.bone(`mask${i}`, 'choir', Math.sin(a) * 0.55, Math.cos(a) * 0.32 - 0.12, 0).bone(`mouth${i}`, `mask${i}`, 0, -0.07, -0.06); });
  const halo: V3[] = Array.from({ length: 13 }, (_, k) => { const a = -1.5 + (k / 12) * 3; return [Math.sin(a) * 0.6, Math.cos(a) * 0.36 - 0.12, 0.05]; });
  s.add('choir', tube(halo, 0.016, 4), { c: 0xc8d8e4, c2: BLUE, glow: 0.5 });
  for (const i of MASKS) {
    s.add(`mask${i}`, loft([{ y: -0.15, rx: 0.06, rz: 0.04 }, { y: -0.08, rx: 0.1, rz: 0.06 }, { y: 0.06, rx: 0.11, rz: 0.07 }, { y: 0.15, rx: 0.07, rz: 0.05 }], 8), { c: PORCELAIN, c2: 0xb8c8d4 });
    for (const x of [-0.045, 0.045]) s.add(`mask${i}`, blob(0.025, 0.012, 0.01, { rough: 0 }), { c: 0x101828, at: [x, 0.03, -0.07], rot: [0, 0, x > 0 ? -0.3 : 0.3] });
    s.add(`mask${i}`, tube([[-0.045, -0.04, -0.07], [0, -0.06, -0.075], [0.045, -0.04, -0.07]], 0.006, 3), { c: BLUE, glow: 1 });
    s.add(`mouth${i}`, blob(0.035, 0.04, 0.012, { rough: 0 }), { c: ICE, glow: 2.6 });
  }
  return s.build();
});

/** Poses the masks: they sway, and an open mouth means that one is singing. */
function sing(m: Model<Bone>, t: number, voice: number, fallen: number) {
  m.shift('choir', 0, Math.sin(t * 1.3) * 0.03 - fallen * 1.6, 0);
  m.turn('choir', 0.05 - fallen, Math.sin(t * 0.4) * 0.1, 0);
  for (const i of MASKS) { m.turn(`mask${i}`, Math.sin(t * 2 + i * 2) * 0.12, Math.sin(t * 0.9 + i) * 0.3, Math.sin(t * 1.4 + i) * 0.15); m.b[`mouth${i}`].scale.setScalar(Math.max(0.001, voice * (0.6 + 0.4 * Math.sin(t * 9 + i * 2)))); }
}

/**
 * Shiora's understudy. She sings in threes, and when the music stops there are suddenly three of her:
 * the one still humming is real. A rehearsal of Shiora's silence, with fewer copies and more time.
 */
export class Suzu extends Herald {
  protected accent = ICE;
  protected readonly color = ICE;
  private m = new Model<Bone>(print(), 0x7aa8c8, ICE);
  private drift = new Drift();
  private voice = 0;
  /** True while there are several of her and only one is real. */
  private hushed = false; private found = false;
  private cast: Chorister[] = [];
  private silenceAt = -99;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-suzu', at, { hp: 1450, radius: 0.42, height: 2, speed: 4.2, damage: 34, poise: 210, weight: 0.6, xp: 1, ash: 1 }, o, LOOK, 'choirglass');
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('whisper', { at: this.pos, pitch: 1.3 }); }

  protected engage(dt: number, d: number) {
    if (this.phase === 2 && this.age - this.silenceAt > 18 && this.attack(() => this.silence(), 1.2)) return;
    if (d < 3.6 && this.attack(() => this.waltz(), 1.7)) return;
    if (d > 4 && Math.random() < dt * 1.1 && this.attack(() => (Math.random() < 0.6 ? this.triplet() : this.stave()), 2)) return;
    this.orbit(d > 9 ? 6 : 4.5, this.stats.speed * 0.7, dt);
  }
  protected turn() { this.silenceAt = -99; }

  /** Quick, quick, and the long one she was saving. Parry the quick ones, dodge the long. */
  private *triplet(): Script {
    this.act('castPoint', { speed: 0.8 });
    for (const [i, lead] of [0.55, 0.32, 0.9].entries()) {
      const long = i === 2;
      yield* this.windup(lead, { turn: 8, pitch: 1.2 + i * 0.2, each: (_dt, t) => { this.voice = long ? t : 0.6; if (t > 1 - 0.3 / lead && !this.called) { this.called = true; this.warn(!long, this.mouth()); } } });
      this.called = false;
      const from = this.mouth(), to = this.target.pos.clone().setY(this.target.pos.y + 1).addScaledVector(this.target.vel, long ? 0.12 : 0), vel = to.sub(from).normalize().multiplyScalar(long ? 30 : 20);
      this.ctx.audio.sfx('ice', { at: from, pitch: long ? 0.8 : 1.5, volume: long ? 1 : 0.6 });
      orb(this.ctx, { from, vel, color: ICE, size: long ? 0.2 : 0.12, shape: 'dart', life: 2, team: this.team, damage: { ...this.blow({ mult: long ? 1.3 : 0.6, parryable: !long, push: long ? 8 : 3, element: 'frost', status: long ? { kind: 'chill', seconds: 2 } : undefined }, vel.clone().normalize()), kind: 'projectile' } });
      this.voice = 0;
    }
    yield* this.wait(0.8);
  }
  private mouth() { return this.m.b.mouth1.getWorldPosition(new THREE.Vector3()); }

  /** Staves of ice run along the floor towards you, line after line. */
  private *stave(): Script {
    this.act('castSweep', { speed: 0.7 });
    yield* this.windup(0.6, { turn: 5, pitch: 0.9, each: (_dt, t) => { if (t > 0.5 && !this.called) { this.called = true; this.warn(false); } } });
    this.called = false;
    const d = this.aimFlat(), side = new THREE.Vector3(-d.z, 0, d.x);
    for (const off of this.phase === 2 ? [-1.6, 1.6, 0] : [0]) for (let i = 1; i <= 6; i++) this.mark(this.floor(new THREE.Vector3(this.pos.x + d.x * i * 1.6 + side.x * off, 0, this.pos.z + d.z * i * 1.6 + side.z * off)), 0.95, 0.5 + i * 0.1, 0.55);
    this.ctx.audio.sfx('ice', { at: this.pos });
    yield* this.wait(1.2);
  }

  /** One-two-three: she turns as she comes. */
  private *waltz(): Script {
    for (const [i, anim] of (['slash1', 'slash2', 'spin'] as const).entries()) {
      this.act('heavyCharge', { loop: true, speed: 0.8 });
      yield* this.windup(i === 2 ? 0.55 : 0.38, { turn: 9, creep: 2, pitch: 1.3 + i * 0.1, each: (_dt, t) => { if (t > 0.35 && !this.called) { this.called = true; this.warn(true); } } });
      this.called = false;
      this.act(anim, { speed: 1.4 });
      this.vel.addScaledVector(this.forward(_a), 5);
      yield* this.wait(0.1);
      this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: ICE, size: 2.6, roll: i === 1 ? -0.5 : 0.5, seconds: 0.2 });
      this.hit(2.8, 1.3, { mult: i === 2 ? 1 : 0.6, push: 6, poise: 20, element: 'frost' });
      yield* this.wait(0.12);
    }
    yield* this.wait(0.9);
  }

  /** The music stops. There are three of her, then four. Only the one who still hums is real. */
  private *silence(): Script {
    this.silenceAt = this.age;
    const { ctx } = this, n = this.tier >= 5 ? 4 : 3, real = Math.floor(Math.random() * n), stage = this.stage;
    stage.n = n; stage.turn = Math.random() * Math.PI * 2; stage.centre.copy(this.home);
    this.act('idle');
    ctx.audio.intensity(0); ctx.post.flash(0xe8f4ff, 0.45, 0.4); ctx.audio.sfx('shatter', { at: this.pos, pitch: 1.4, volume: 0.6 });
    if (!ctx.flags.has('herald:hum')) { ctx.flags.add('herald:hum'); ctx.ui.subtitle('Vey', 'Hush. One of them is still humming. Listen.', 3.4); }
    this.hushed = true; this.found = false;
    try {
      for (let i = 0; i < n; i++) {
        if (i === real) { this.pos.copy(this.spot(i, 0, new THREE.Vector3())); this.vel.set(0, 0, 0); continue; }
        const c = ctx.actors.spawn('herald-suzu-copy', this.spot(i, 0, new THREE.Vector3()), { tier: this.tier }) as Chorister | null;
        if (c) { c.owner = this; c.slot = i; this.cast.push(c); }
      }
      for (const c of [this, ...this.cast]) ctx.fx.smoke(c.pos, { color: 0xdff0ff, count: 8, size: 0.8, seconds: 0.7, rise: 0.4 });
      let hum = 0, t = 0;
      for (; t < 8 && !this.found && this.alive;) {
        const dt = yield; t += dt; hum -= dt;
        this.glide(this, real, t, dt);
        for (const c of this.cast) this.glide(c, c.slot, t, dt);
        if (hum <= 0) { hum = 0.5; ctx.audio.sfx('whisper', { at: this.pos, pitch: 1.6, volume: 0.45 }); ctx.fx.burst(this.mouth(), { color: ICE, count: 3, speed: 0.6, size: 0.06, seconds: 0.8, gravity: -1.5 }); }
        this.voice = 0.4 + 0.3 * Math.sin(t * 6);
      }
      this.voice = 0;
      if (this.found) {
        ctx.ui.damage(this.centre(_a).setY(this.pos.y + this.height), 0, { text: 'FOUND', crit: true }); ctx.audio.sfx('shatter', { at: this.pos });
        this.poiseLeft = 1;
        return;
      }
      // Not found: everyone sings the last chord.
      this.warn(false);
      yield* this.wait(0.45);
      for (const c of [this as Walker, ...this.cast]) this.ring(this.floor(c.pos.clone()), 10, 8, 0.7);
      ctx.audio.sfx('ice', { at: this.pos, pitch: 0.7 });
      yield* this.wait(1);
    } finally { this.hushed = false; this.dismiss(); ctx.audio.intensity(0.3); }
  }
  private stage = { n: 3, turn: 0, centre: new THREE.Vector3() };
  private spot(i: number, t: number, out: THREE.Vector3) { const s = this.stage, a = s.turn + (i / s.n) * Math.PI * 2 + t * 0.22; return this.floor(out.set(s.centre.x + Math.sin(a) * 6, 0, s.centre.z + Math.cos(a) * 6)); }
  private glide(c: Walker, slot: number, t: number, dt: number) { const want = this.spot(slot, t, _a); c.vel.x = (want.x - c.pos.x) * 2; c.vel.z = (want.z - c.pos.z) * 2; c.faceTowards(this.target.pos, 4, dt); }
  /** A copy was struck. It bursts into ice, and the real one carries on humming. */
  popped(c: Chorister) {
    const at = this.floor(c.pos.clone());
    this.cast = this.cast.filter((x) => x !== c);
    this.ctx.audio.sfx('denied', { at }); this.ctx.audio.sfx('shatter', { at, pitch: 1.2 });
    this.ctx.fx.burst(at.clone().setY(at.y + 1), { color: ICE, count: 30, speed: 6, size: 0.1, seconds: 0.6 });
    this.burstHit(at.setY(at.y + 0.8), 2.4, { mult: 0.5, element: 'frost', status: { kind: 'chill', seconds: 2 } });
  }
  private dismiss() { for (const c of this.cast) if (c.alive) c.crumble(); this.cast = []; }

  takeDamage(d: Damage): number {
    if (this.hushed && d.source?.team === 'player' && this.alive) { this.found = true; return super.takeDamage({ ...d, poise: (d.poise ?? 10) + 60 }); }
    return super.takeDamage(d);
  }

  private called = false;
  protected reset() { this.called = false; this.voice = 0; this.charge = 0; if (!this.hushed) this.dismiss(); }

  protected gear(dt: number, fallen: number) {
    this.drift.update(dt, this.vel, this.yaw);
    sing(this.m, this.age, this.voice, fallen);
  }
  protected onDeath() { this.dismiss(); super.onDeath(); }
}

/** One of the copies in the silence. It does nothing but stand in the right place and look like her. */
export class Chorister extends Walker {
  owner: Suzu | null = null;
  /** Its place in the ring. */
  slot = 0;
  protected accent = ICE;
  private m = new Model<Bone>(print(), 0x7aa8c8, ICE);
  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-suzu-copy', at, { hp: 1, radius: 0.42, height: 2, speed: 0, damage: 0, poise: 999, weight: 0.6, xp: 0, ash: 0 }, o, LOOK, 'choirglass');
    this.riseTime = 0.01; this.act('idle');
    this.wear(this.m);
  }
  protected think() {}
  protected engage() {}
  takeDamage(d: Damage): number {
    if (!this.alive || d.source?.team !== 'player') return 0;
    this.owner?.popped(this);
    this.crumble();
    return 1;
  }
  protected gear(_dt: number, fallen: number) { sing(this.m, this.age, 0, fallen); }
}
const _a = new THREE.Vector3();
