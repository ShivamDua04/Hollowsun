import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Damage, type Element } from '../../core/contract';
import type { Script, SpawnOpts } from '../mobs/creature';
import { Model, blueprint } from '../mobs/model';
import { Drift } from '../mobs/motion';
import { orb } from '../mobs/shots';
import { Sculpt, box, tube, type V3 } from '../mobs/sculpt';
import { Herald } from './herald';

type Bone = 'bar' | 'cross';
const BLOOD = 0xff2e3c, INK = 0x120c10, BONE = 0xd9d0c6;
/** Where the strings meet the body, in its own space. */
const TIES: V3[] = [[-0.3, 1.62, 0.05], [0.3, 1.62, 0.05], [0, 1.88, 0.02], [-0.5, 1.05, 0.02], [0.5, 1.05, 0.02]];
const BAR_Y = 3.5;

/** Strings run up from its shoulders, its head and its wrists to a little cross of wood in the dark. Someone is still holding it up. */
const print = () => blueprint('herald-borrowed', () => {
  const s = new Sculpt<Bone>().bone('bar', null, 0, BAR_Y, 0).bone('cross', 'bar', 0, 0, 0);
  s.add('cross', box(1.1, 0.06, 0.06), { c: 0x3a2622, c2: INK });
  s.add('cross', box(0.06, 0.06, 0.7), { c: 0x3a2622, c2: INK });
  s.add('cross', box(0.08, 0.3, 0.08), { c: 0x2a1a18, at: [0, 0.12, 0] });
  for (const [x, y, z] of TIES) {
    const top: V3 = [x * 0.9, -0.02, z > 0.03 ? 0.3 : -0.3];
    s.add('bar', tube([top, [x * 0.95, (y - BAR_Y) * 0.5, (top[2] + z) / 2], [x, y - BAR_Y, z]], [0.006, 0.008, 0.004], 3), { c: BLOOD, glow: 1.6 });
  }
  return s.build();
});

/**
 * What Vey made of you while you were still in the ground, and left on the road when it did not take. It
 * guards like you, dodges like you and casts what you carry: Vey's mirror, with the cracks showing.
 */
export class Borrowed extends Herald {
  protected accent = BLOOD;
  protected readonly color = BLOOD;
  private m = new Model<Bone>(print(), 0xa0202c, BLOOD);
  private drift = new Drift();
  private guarding = false; private baited = false; private open = 0;

  constructor(ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) {
    super(ctx, 'herald-borrowed', at, { hp: 1350, radius: 0.4, height: 1.9, speed: 4.8, damage: 23, poise: 160, weight: 0.5, xp: 1, ash: 1 }, o, {
      height: 1.86, skin: 0xcfc4bc, hair: 0x16101a, hairStyle: 'spiky', eyes: BLOOD, eyeGlow: 2.4, outfit: 'coat', primary: 0x16121a, secondary: BONE, accent: 0xc4002f, mask: 'half', scarf: true,
    }, 'gravebrand');
    this.wear(this.m);
  }
  protected cry() { this.ctx.audio.sfx('whisper', { at: this.pos, pitch: 0.7 }); }

  protected engage(dt: number, d: number) {
    if (d < 6 && Math.random() < dt * 0.7 && this.attack(() => this.guard(), 1)) return;
    if (d < 3.4 && this.attack(() => this.cuts(), 1.7)) return;
    if (d > 3 && d < 12 && Math.random() < dt * 0.6 && this.attack(() => this.behind(), 1.8)) return;
    if (d > 6 && Math.random() < dt * 0.5 && this.attack(() => this.echo(), 2.2)) return;
    if (d > 4) this.go(this.target.pos, this.stats.speed * 0.9, dt, 5); else this.orbit(3.2, 2.6, dt);
  }

  /** Your guard. Cut into it and it answers at once; leave it be and it gets bored and careless. */
  private *guard(): Script {
    this.guarding = true; this.baited = false;
    this.act('guard', { loop: true });
    this.ctx.audio.sfx('equip', { at: this.pos });
    for (let t = 0; t < 2.2 * this.ctx.stakes.rules.recovery && !this.baited;) { const dt = yield; t += dt; this.faceTowards(this.target.pos, 8, dt); const d = this.dirTo(this.target, _a); this.walk(d.x, d.z, this.distTo(this.target) > 2.5 ? 1.8 : 0, dt); }
    this.guarding = false;
    if (this.baited) {
      this.act('parry'); this.ctx.audio.sfx('parry', { at: this.pos }); this.ctx.hitstop(0.06);
      yield* this.wait(0.18);
      this.warn(true);
      yield* this.wait(0.3, (dt) => this.faceTowards(this.target.pos, 10, dt));
      yield* this.cut('dashSlash', 1.2, 8);
      yield* this.wait(0.8);
      return;
    }
    // Bored: a shrug, and a long moment with nothing in the way.
    this.act('taunt');
    this.open = 1.6;
    yield* this.wait(1.6, (dt) => { this.open = Math.max(0, this.open - dt); });
    this.open = 0;
  }

  /** Your dodge. It always comes out behind you, after a breath. */
  private *behind(): Script {
    this.act('dash'); this.ctx.audio.sfx('dash', { at: this.pos });
    this.ctx.fx.smoke(this.centre(_a), { color: 0x0a0408, count: 10, size: 0.7, seconds: 0.6 });
    this.root.visible = false; this.immune = true;
    yield* this.wait(0.45);
    const t = this.target, back = this.ctx.player.yaw;
    const spot = this.floor(new THREE.Vector3(t.pos.x + Math.sin(back) * 2.4, 0, t.pos.z + Math.cos(back) * 2.4));
    if (this.ctx.world.isSolid(Math.floor(spot.x), Math.floor(spot.y + 0.5), Math.floor(spot.z))) spot.copy(this.pos);
    this.pos.copy(spot); this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(-(t.pos.x - spot.x), -(t.pos.z - spot.z));
    this.root.visible = true; this.immune = false;
    this.ctx.fx.smoke(this.centre(_a), { color: 0x0a0408, count: 10, size: 0.7, seconds: 0.6 });
    this.ctx.audio.sfx('whisper', { at: spot, pitch: 1.2 });
    this.act('heavyCharge', { loop: true, speed: 0.8 });
    yield* this.windup(0.5, { turn: 5, pitch: 1.2, each: (_dt, k) => { if (k > 0.4 && !this.called) { this.called = true; this.warn(true); } } });
    this.called = false;
    yield* this.cut('slash4', 1, 5);
    yield* this.wait(0.9);
  }

  /** Three cuts, the last one late. */
  private *cuts(): Script {
    for (const [i, [anim, lead]] of ([['slash1', 0.4], ['slash2', 0.34], ['slash4', 0.7]] as const).entries()) {
      this.act('heavyCharge', { loop: true, speed: 0.9 });
      yield* this.windup(lead, { turn: 9, creep: 2, pitch: 1.2 + i * 0.1, each: (_dt, k) => { if (k > 1 - 0.3 / lead && !this.called) { this.called = true; this.warn(true); } } });
      this.called = false;
      yield* this.cut(anim, i === 2 ? 1.2 : 0.65, 4);
    }
    yield* this.wait(0.9);
  }
  private *cut(anim: 'slash1' | 'slash2' | 'slash4' | 'dashSlash', mult: number, step: number): Script {
    this.act(anim, { speed: 1.4 });
    this.vel.addScaledVector(this.forward(_a), step);
    yield* this.wait(0.1);
    this.ctx.audio.sfx('swing', { at: this.pos, pitch: 1.1 });
    this.ctx.fx.slash(this.centre(new THREE.Vector3()), this.forward(new THREE.Vector3()), { color: BLOOD, size: 2.6, roll: anim === 'slash2' ? -0.5 : 0.4, seconds: 0.2 });
    this.hit(2.9, 1.1, { mult, push: 7, poise: 25, element: 'blood' });
  }

  /** It casts what you carry, in your colour. */
  private *echo(): Script {
    const school = this.school(), color = ELEMENT_COLOR[school];
    this.act('castPoint', { speed: 0.7 });
    yield* this.windup(0.7, { turn: 6, pitch: 0.9, each: (_dt, k) => { if (k > 0.55 && !this.called) { this.called = true; this.warn(false); } } });
    this.called = false;
    const n = this.phase === 2 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const from = this.centre(new THREE.Vector3()).setY(this.pos.y + 1.4), aim = this.target.pos.clone().setY(this.target.pos.y + 1).sub(from).normalize(), side = (i - (n - 1) / 2) * 0.18;
      const vel = new THREE.Vector3(aim.x * Math.cos(side) - aim.z * Math.sin(side), aim.y, aim.x * Math.sin(side) + aim.z * Math.cos(side)).multiplyScalar(16);
      orb(this.ctx, { from, vel, color, size: 0.2, life: 2, team: this.team, damage: { ...this.blow({ mult: 0.7, parryable: false, element: school, push: 5 }, vel.clone().normalize()), kind: 'projectile' } });
    }
    this.ctx.audio.sfx(school === 'storm' ? 'zap' : school === 'ember' ? 'fire' : school === 'frost' ? 'ice' : school === 'void' ? 'void' : 'blood', { at: this.pos });
    yield* this.wait(1);
  }
  /** The school of the first rite the player has ready, or its own. */
  private school(): Element {
    const id = this.ctx.rites.equipped.find((r) => r), def = id ? this.ctx.rites.defs.find((d) => d.id === id) : null;
    return def && def.school !== 'steel' ? def.school : 'blood';
  }
  private called = false;

  takeDamage(d: Damage): number {
    if (this.guarding && d.kind === 'melee' && d.source?.team === 'player' && this.alive) {
      this.baited = true;
      this.ctx.fx.burst(d.point ?? this.centre(_a), { color: 0xffffff, count: 10, speed: 6, size: 0.08, seconds: 0.25 });
      this.ctx.audio.sfx('guard', { at: this.pos });
      return super.takeDamage({ ...d, amount: d.amount * 0.1, poise: 0 });
    }
    return super.takeDamage(this.open > 0 ? { ...d, amount: d.amount * 1.35, poise: (d.poise ?? 10) * 1.5 } : d);
  }

  protected reset() { this.guarding = false; this.baited = false; this.open = 0; this.called = false; this.charge = 0; this.root.visible = true; this.immune = false; }

  protected gear(dt: number, fallen: number) {
    const m = this.m, t = this.age;
    this.drift.update(dt, this.vel, this.yaw);
    // The hand that holds the strings is tired. It drops them when the body falls.
    m.shift('bar', Math.sin(t * 0.7) * 0.06 - this.drift.side * 0.04, Math.sin(t * 1.3) * 0.05 + fallen * 2.5, this.drift.forward * 0.05);
    m.turn('bar', Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.5) * 0.08, Math.sin(t * 1.1) * 0.05 + fallen * 0.8);
    m.mesh.visible = fallen < 0.6;
  }
}
const _a = new THREE.Vector3();
