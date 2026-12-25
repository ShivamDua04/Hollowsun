import * as THREE from 'three';
import { ELEMENT_COLOR, WEAPON_CLASS, type Ctx, type Damage, type Element, type Humanoid, type HumanoidAnim, type HumanoidLook, type WeaponClass, type WeaponId } from '../../core/contract';
import { HERO_LOOK } from '../../hero/look';
import { makeHumanoid } from '../../models/humanoid';
import { Boss, TAU, dirOf, v3, type Lines, type Move } from './boss';
import { arc, flare } from './kit/cloth';
import { Floater, SWORD } from './kit/figure';
import { Crystals } from './kit/props';
import { mirror, type Pose } from './kit/rig';
import { inCubic, outCubic, over, type Script } from './kit/script';
import { sunGeometry, sunMaterial } from './kit/sun';
import { Teeth } from './kit/teeth';
import { VEY_BUILD, sculptMouth, sculptVey, type VeyLook } from './looks/vey';

const BLOOD = ELEMENT_COLOR.blood;
/** One swing of a borrowed style. `wait` is the pause before it; anything of 0.5 s or more is a real wind-up. */
interface Beat { anim: HumanoidAnim; wait: number; k: number; reach: number; angle: number; step?: number; shock?: boolean }
const beat = (anim: HumanoidAnim, wait: number, k: number, reach: number, angle: number, step = 1.6, shock = false): Beat => ({ anim, wait, k, reach, angle, step, shock });
/** What Vey learned from watching each kind of weapon. */
const STYLE: Record<WeaponClass, Beat[]> = {
  katana: [beat('slash1', 0.55, 0.7, 3.3, 1.2), beat('slash2', 0.3, 0.7, 3.3, 1.2), beat('slash3', 0.3, 0.7, 3.3, 1.2), beat('slash4', 0.62, 1.15, 3.8, 1.3, 3)],
  twin: [beat('slash1', 0.5, 0.45, 2.9, 1.1), beat('slash2', 0.2, 0.45, 2.9, 1.1), beat('slash1', 0.2, 0.45, 2.9, 1.1), beat('slash2', 0.42, 0.5, 2.9, 1.1), beat('slash3', 0.2, 0.5, 2.9, 1.1), beat('slash4', 0.5, 0.9, 3.3, 1.6, 2.6)],
  greatsword: [beat('slash1', 0.85, 1.05, 4.1, 1.35, 2.2), beat('slash2', 0.7, 1.05, 4.1, 1.35, 2.2), beat('heavy', 1, 1.5, 4.3, 0.9, 2.6, true)],
  hammer: [beat('slash1', 0.9, 1.1, 3.7, 1.3, 2.2), beat('heavy', 0.95, 1.4, 3.8, 0.9, 2.4, true), beat('heavy', 0.7, 1.4, 3.8, 0.9, 2.4, true)],
  spear: [beat('dashSlash', 0.58, 0.7, 5.4, 0.3), beat('slash2', 0.28, 0.65, 5.4, 0.3), beat('slash1', 0.5, 0.8, 4.2, 1.7), beat('dashSlash', 0.65, 1.2, 6, 0.3, 4)],
  scythe: [beat('slash1', 0.75, 0.9, 4.3, 1.9), beat('slash2', 0.55, 0.9, 4.3, 1.9), beat('slash4', 0.85, 1.25, 4.6, 2.6)],
  rapier: [beat('dashSlash', 0.5, 0.5, 4.2, 0.3), beat('slash2', 0.2, 0.45, 4.2, 0.3), beat('slash1', 0.2, 0.45, 4.2, 0.3), beat('slash2', 0.2, 0.45, 4.2, 0.3), beat('dashSlash', 0.6, 1.1, 4.8, 0.3, 3.6)],
};
const KINGS: Element[] = ['cleave', 'storm', 'ember', 'frost', 'void'];
const TALL: Pose = { spine: [-10, 0, 0], chest: [-8, 0, 0], head: [16, 0, 0], armL: [8, 0, -22], foreL: [34, 0, 0], armR: [8, 0, 22], foreR: [34, 0, 0], legL: [12, 0, -4], shinL: [-20, 0, 0], legR: [-8, 0, 5], shinR: [-16, 0, 0], drop: 0.05 };
const GAPE: Pose = { spine: [16, 0, 0], chest: [20, 0, 0], head: [14, 0, 0], armL: [30, 0, -84], foreL: [40, 0, 0], armR: [30, 0, 84], foreR: [40, 0, 0], legL: [26, 0, -8], shinL: [-36, 0, 0], legR: [-14, 0, 8], shinR: [-20, 0, 0], drop: 0.1 };

/**
 * The thing in your chest, wearing you. First it fights with your weapon, then with your rites, then with
 * the five kings you fed it. At the end it stops pretending.
 */
export class Vey extends Boss {
  readonly lines: Lines = {
    intro: ['Look at you. No, really, look. I even got the scar right.', 'Everything you know, I taught you. Let us see what you kept for yourself.'],
    phases: ['Oh, I love that one. My turn.', 'Five kings you fed me. They are all still in here. Say hello.', 'Enough of your face. This is mine.'],
    ultimate: 'Open wide.',
    taunt: 'Again? Good. I was still hungry.',
    farewell: ['...Full. How strange. I have never been full.', 'Ninety-nine days you carried me around in your chest. Nobody ever carried me anywhere.', 'Give me back my face? No. Keep it. It always looked better on you.'],
  };
  readonly moves: Move[] = [
    { id: 'mirror', run: () => this.mirrorString(), far: 8, weight: 4, phases: [1, 2, 3] },
    { id: 'behind', run: () => this.behind(), weight: 2, rest: 7, phases: [1, 2, 3] },
    { id: 'plunge', run: () => this.plunge(), near: 3, weight: 2, rest: 8, phases: [1, 2, 3] },
    { id: 'guard', run: () => this.guardStance(), far: 7, weight: 1.8, rest: 12, phases: [1, 2, 3] },
    { id: 'cross', run: () => this.cross(), near: 4, weight: 2, rest: 7, phases: [1, 2] },
    { id: 'mimic', run: () => this.mimic(), weight: 4, rest: 5, phases: [2, 3] },
    { id: 'bite', run: () => this.bite(), weight: 2, rest: 8, phases: [2, 3, 4] },
    { id: 'kings', run: () => this.kings(1 + (this.phase > 3 ? 1 : 0)), weight: 4, rest: 5, phases: [3, 4] },
    { id: 'rake', run: () => this.rake(), far: 9, weight: 4, phases: [4] },
    { id: 'devour', run: () => this.devour(), near: 4, weight: 2.6, rest: 8, phases: [4] },
    { id: 'spit', run: () => this.spit(), near: 5, weight: 2.4, rest: 7, phases: [4] },
  ];
  private double: Humanoid;
  private look: VeyLook;
  private mouths: { root: THREE.Group; upper: THREE.Mesh; lower: THREE.Mesh; float: Floater; open: number }[];
  private crystals = new Crystals(90, ELEMENT_COLOR.frost, 0x2a5a94);
  private weapon: WeaponId; private guarding = false; private baited = false;
  private maw = 0; private gape = 0; private dead = 0;
  private get true() { return this.phase >= 4; }

  readonly faceAt = 0.52;

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'vey', at, { hp: 12500, radius: 0.4, height: 1.85, speed: 5, damage: 25, poise: 280 }, { width: 2.8, height: 3.2 });
    this.phases = 4; this.gates = [0.76, 0.52, 0.28]; this.range = 5; this.pauses = [0.95, 0.75, 0.65, 0.6];
    const held = ctx.rpg.held?.id ?? '';
    this.weapon = held in WEAPON_CLASS ? (held as WeaponId) : 'gravebrand';
    // The hero in negative: same cut, same wound, white where the hero is black.
    this.double = makeHumanoid({ ...HERO_LOOK, height: 1.85, skin: 0xd8cdd2, hair: 0xf0e8e2, primary: 0xcfc3bc, secondary: 0x2a1418 } as HumanoidLook);
    this.double.setWeapon(this.weapon, null);
    this.body.add(this.double.root);
    this.makeRig(VEY_BUILD);
    const wear = (p: THREE.Object3D, g: THREE.BufferGeometry) => this.wear(p, g);
    this.look = sculptVey(this.rig, wear, this.stage);
    this.mouths = KINGS.map((e) => { const m = sculptMouth(wear, ELEMENT_COLOR[e]); m.root.visible = false; this.stage.add(m.root); return { ...m, float: new Floater(m.root), open: 0 }; });
    this.stage.add(this.crystals.mesh);
    this.rig.root.visible = false; this.look.halo.visible = false;
    this.rig.rest(TALL, 0.01);
    this.aura.strength = 0.35;
  }
  dispose() {
    this.crystals.dispose(); this.double.dispose();
    for (const o of [this.look.halo, ...this.mouths.map((m) => m.root)]) o.traverse((m) => { if (m instanceof THREE.Mesh) (m.geometry as THREE.BufferGeometry).dispose(); });
    super.dispose();
  }
  protected handAt() { return this.true ? super.handAt() : this.double.hand('R', v3()); }
  protected onInterrupt() { this.guarding = false; this.maw = 0; for (const m of this.mouths) m.float.busy = false; }
  protected onStagger() { super.onStagger(); this.double.play('stagger', { speed: 0.4 }); }

  transform(phase: number) {
    const { ctx } = this;
    if (phase === 2) { this.aura.strength = 0.65; this.double.setWeapon(this.weapon, 'blood'); this.double.play('castRaise', { speed: 0.6 }); } else if (phase === 3) {
      this.aura.strength = 0.85; this.double.play('castSign', { speed: 0.5 });
      ctx.post.flash(BLOOD, 0.8, 0.8); ctx.audio.sfx('domain', { at: this.pos });
      this.mouths.forEach((m) => { m.root.visible = true; m.open = 1.4; m.root.position.copy(this.centre()); });
    } else {
      // The face comes off.
      ctx.fx.explosion(this.centre(), { color: BLOOD, radius: 5, seconds: 0.8 }); ctx.audio.sfx('blood', { at: this.pos }); ctx.audio.sfx('nuke', { at: this.pos, volume: 0.6, pitch: 1.2 });
      this.double.root.visible = false; this.rig.root.visible = true; this.look.halo.visible = true;
      this.height = 3.5; this.radius = 0.55; this.stats.speed = 6; this.stats.damage = 28; this.range = 6;
      this.skin.u.uGlow.value = 2.4; this.skin.u.uRimPower.value = 2.1; this.skin.u.uRim.value.set(0xffb8a4); this.skin.u.uTint.value.setScalar(1.25); this.aura.strength = 1;
      const { bone } = this.rig, bodies = [{ at: bone.hips, r: 0.2 }, { at: bone.chest, r: 0.32, y: 0.2 }, { at: bone.legL, r: 0.12, y: -0.4 }, { at: bone.legR, r: 0.12, y: -0.4 }];
      const cape = arc(0.38, 0.5, -1.35, 1.35, 13, 0.7), skirt = arc(0.19, -0.04, -2.3, 2.3, 15, 0.8);
      this.drape({ anchor: bone.chest, top: cape, hang: flare(cape, 0.5, 2.3), rows: 13, material: this.skin.cloth({ top: 0x14080c, hem: 0x4a000e, trim: BLOOD, trimGlow: 0.7, tatter: 0.45 }), bodies, behind: 0.05, gravity: 6, wind: 1.1 });
      this.drape({ anchor: bone.hips, top: skirt, hang: flare(skirt, 0.24, 1.15), rows: 8, material: this.skin.cloth({ top: 0x0a0406, hem: 0x30000a, tatter: 0.5 }), bodies, gravity: 8, wind: 0.8 });
      this.rig.rest(TALL, 0.01); this.rig.pose(GAPE, 0.25, outCubic); this.maw = 1.3;
    }
  }

  engage(phase = 1) { super.engage(phase); this.maw = 0; }

  *entrance(): Script {
    this.double.play('rise', { speed: 0.6 });
    yield 1.5;
    this.double.play('taunt', { speed: 0.8 }); this.ctx.audio.sfx('whisper', { at: this.pos });
    yield 1;
  }
  *farewell(): Script {
    this.maw = 0; this.dead = 1; this.aura.strength = 0.2;
    this.rig.pose(this.staggerPose, 0.4);
    // The kings leave first. Each says nothing.
    for (const m of this.mouths) { m.float.busy = true; m.float.goal.copy(m.root.position).setY(m.root.position.y + 14); m.open = 0; this.ctx.audio.sfx('bell', { at: m.root.position, pitch: 0.7 }); yield 0.24; }
    this.rig.pose({ ...this.staggerPose, spine: [-44, 0, 0], drop: 0.62 }, 0.9);
    yield* this.dissolve(1, 1.5);
    // Under the fire there is only you, sitting down.
    this.rig.root.visible = false; this.look.halo.visible = false; for (const c of this.cloths) c.mesh.removeFromParent();
    this.height = 1.85; this.double.root.visible = true; this.double.setWeapon(null); this.double.play('kneel', { loop: true });
    this.ctx.fx.burst(this.centre(), { color: BLOOD, count: 50, speed: 3, size: 0.1, gravity: -1, seconds: 1.8 });
    this.aura.strength = 0.5;
    yield 2.8;
    this.aura.strength = 0;
    yield 0.9;
    this.double.root.visible = false;
    this.ctx.fx.burst(this.centre(), { color: 0x2a0008, count: 60, speed: 1.6, size: 0.14, gravity: -2, seconds: 2.4 }); this.ctx.fx.smoke(this.centre(), { color: 0x0a0204, count: 14, size: 0.9, seconds: 2 });
  }

  protected soak(d: Damage) {
    if (!this.guarding || d.kind === 'dot') return 1;
    if (d.kind === 'melee') this.baited = true;
    this.ctx.audio.sfx('guard', { at: this.pos }); this.ctx.fx.burst(this.centre().addScaledVector(this.forward(), 0.6), { color: 0xffffff, count: 10, speed: 6, size: 0.08, seconds: 0.25 });
    return 0.15;
  }

  // --- With your face -----------------------------------------------------

  /** Plays a swing and waits for its impact frame. */
  private *swing(anim: HumanoidAnim, step: number, speed = 1.25): Script {
    let hit = false, moved = 0;
    this.double.play(anim, { speed, onHit: () => { hit = true; } });
    const dir = this.forward(), until = this.ctx.time + 0.35;
    this.ctx.fx.trail((a, b) => this.double.blade(a, b), { color: this.phase > 1 ? BLOOD : 0xffffff, seconds: 0.2, alive: () => this.ctx.time < until && this.alive });
    for (let t = 0; !hit && t < 0.6;) { const dt = yield; t += dt; if (moved < step) { const v = Math.min(16, step / 0.16); moved += v * dt; this.vel.x = dir.x * v; this.vel.z = dir.z * v; } else this.halt(dt); }
  }
  private *mirrorString(): Script {
    const held = this.ctx.rpg.heldDef?.weapon?.class ?? WEAPON_CLASS[this.weapon], style = STYLE[held], id = this.ctx.rpg.held?.id ?? '';
    // It copies whatever is in your hand right now.
    if (id in WEAPON_CLASS && id !== this.weapon) { this.weapon = id as WeaponId; this.double.setWeapon(this.weapon, this.phase > 1 ? 'blood' : null); this.ctx.audio.sfx('equip', { at: this.pos }); }
    this.parried = false;
    for (let t = 0; this.distTo(this.target) > 3.4 && t < 0.9;) { const dt = yield; t += dt; const d = this.dirTo(this.target); this.walk(d.x, d.z, 9, dt); }
    const beats = this.phase === 3 ? [...style, style[style.length - 1]] : style;
    for (const b of beats) {
      this.track = 8;
      if (b.wait >= 0.6) this.double.play('heavyCharge', { speed: 0.6 / b.wait });
      yield* this.hold(Math.max(0, b.wait - 0.26)); this.glint(); yield* this.hold(Math.min(b.wait, 0.26)); this.track = 1.5;
      yield* this.swing(b.anim, Math.min(b.step ?? 1.6, Math.max(0, this.distTo(this.target) - 1.3)));
      this.track = 0;
      this.ctx.audio.sfx(b.k >= 1 ? 'swingHeavy' : 'swing', { at: this.pos }); this.arcFx(b.reach * 0.8, b.anim === 'slash2' ? -0.5 : b.anim === 'heavy' ? 1.5 : 0.4, { color: this.phase > 1 ? BLOOD : 0xffffff });
      this.cut(b.k, { reach: b.reach, angle: b.angle, push: b.k > 1 ? 9 : 3 });
      if (this.phase > 1 && b === beats[beats.length - 1]) this.crescents(1);
      if (b.shock) { const at = this.arena.ground(this.feet().addScaledVector(this.forward(), 2.4)); this.ctx.cam.shake(0.35); this.ctx.audio.sfx('explosion', { at, volume: 0.6 }); this.hazard(this.wave(at, { radius: 7, speed: 11, k: 0.6, color: BLOOD })); }
      yield* this.hold(0.1);
    }
    yield* this.hold(this.parried ? 1.3 : 0.75);
  }

  /** Your dodge, used on you. It always comes out behind you, and always after a breath. */
  private *behind(): Script {
    const n = this.phase;
    for (let i = 0; i < Math.min(2, n); i++) {
      this.double.play('dash'); this.ctx.audio.sfx('dash', { at: this.pos }); this.ctx.fx.smoke(this.centre(), { color: 0x14040a, count: 8, size: 0.8, seconds: 0.5 });
      yield* this.rush(this.side(this.facing(this.target.pos)).multiplyScalar(i % 2 ? 1 : -1), 3.4, 0.16);
      this.root.visible = false; this.immune = true; yield 0.22;
      this.warp(this.around(0.4 - Math.random() * 0.8, 2.6)); this.root.visible = true; this.immune = false;
      this.ctx.audio.sfx('whisper', { at: this.pos }); this.ctx.fx.burst(this.centre(), { color: BLOOD, count: 14, speed: 4, size: 0.1, seconds: 0.35 });
      this.track = 6; this.double.play('heavyCharge', { speed: 1.1 }); yield* this.hold(0.34); this.glint(); yield* this.hold(0.26); this.track = 0;
      yield* this.swing('heavy', 1.6, 1.4); this.ctx.audio.sfx('swingHeavy', { at: this.pos }); this.arcFx(3, 0.2, { color: BLOOD }); this.cut(1.1, { reach: 3.6, angle: 1.3, push: 8 });
      yield* this.hold(0.3);
    }
    yield* this.hold(0.8);
  }

  private *plunge(): Script {
    this.double.play('castRaise', { speed: 1.2 }); yield* this.hold(0.3); this.ctx.audio.sfx('jump', { at: this.pos });
    this.vel.y = 17; yield 0.42; this.vel.set(0, 0, 0); this.flying = true; this.hover = this.pos.y - this.arena.floor(this.pos.x, this.pos.z);
    try {
      const at = v3();
      yield* over(0.35, () => { at.copy(this.target.pos).addScaledVector(this.target.vel, 0.12); this.arena.clamp(at, 1.5); this.arena.ground(at, at); this.vel.x = (at.x - this.pos.x) * 5; this.vel.z = (at.z - this.pos.z) * 5; });
      this.vel.set(0, 0, 0); this.warnCircle(at, 3, 0.55); this.glint(false); yield 0.45; this.double.play('plunge', { speed: 1.6 }); yield 0.1;
      this.pos.set(at.x, at.y + 0.3, at.z); this.flying = false; this.vel.set(0, -8, 0);
      this.ctx.cam.shake(0.5); this.ctx.audio.sfx('explosion', { at }); this.ctx.fx.ring(at, { color: BLOOD, radius: 5, seconds: 0.4 }); this.ctx.fx.burst(at, { color: BLOOD, count: 30, speed: 9, size: 0.12, gravity: 12, seconds: 0.6 });
      this.blast(v3(at.x, at.y + 0.6, at.z), 3, 1.2, { lift: 7 }); this.hazard(this.wave(at, { radius: 10, speed: 11, k: 0.6 }));
    } finally { this.flying = false; this.hover = 0; }
    yield* this.hold(1.15);
  }

  /** It raises your guard. Hit it and it answers; leave it alone and it gets bored, and careless. */
  private *guardStance(): Script {
    this.track = 7; this.double.play('guard', { loop: true }); this.guarding = true; this.baited = false; this.steady = true; this.ctx.audio.sfx('equip', { at: this.pos });
    for (let t = 0; t < 1.7 && !this.baited;) { const dt = yield; t += dt; const d = this.dirTo(this.target); this.walk(d.x, d.z, this.distTo(this.target) > 2.5 ? 2 : 0, dt); }
    this.guarding = false;
    if (this.baited) {
      this.double.play('parry'); this.ctx.audio.sfx('parry', { at: this.pos }); this.ctx.hitstop(0.08); this.ctx.fx.ring(this.centre(), { color: 0xffffff, radius: 2.5, seconds: 0.25 });
      yield* this.hold(0.26); this.glint(); yield* this.hold(0.27); this.track = 0;
      yield* this.swing('dashSlash', 2.6, 1.4); this.ctx.audio.sfx('swingHeavy', { at: this.pos }); this.arcFx(3.4, 0.1, { color: BLOOD }); this.cut(1.35, { reach: 4, angle: 1.1, push: 11 });
      this.steady = false; yield* this.hold(0.9);
    } else { this.steady = false; this.double.play('taunt'); this.track = 0; yield* this.hold(1.4); }
  }

  /** Two crossing cuts sent along the ground, the second a beat late. */
  private *cross(): Script {
    this.track = 6;
    for (let i = 0; i < 3; i++) {
      this.double.play('castSweep', { speed: 1.1 }); this.warnLine(this.feet(), this.facing(this.target.pos), 16, 1.1, 0.5, 0xffffff); yield* this.hold(i === 2 ? 0.66 : 0.3); this.glint(); yield* this.hold(0.22);
      this.crescents(i === 2 ? 3 : 1); yield* this.hold(0.16);
    }
    yield* this.hold(0.9);
  }
  private crescents(n: number, from = this.centre(), color = BLOOD, k = 0.75) {
    const d = v3(this.target.pos.x - from.x, 0, this.target.pos.z - from.z).normalize(), a0 = Math.atan2(d.x, d.z);
    this.ctx.audio.sfx('cleave', { at: from });
    for (let i = 0; i < n; i++) {
      const dir = dirOf(a0 + (i - (n - 1) / 2) * 0.42), at = v3(from.x, this.arena.floor(this.target.pos.x, this.target.pos.z) + 1, from.z); let puff = 0;
      this.fire({ pos: at, vel: dir.clone().multiplyScalar(19), radius: 0.55, life: 1.6, k, hit: { push: 5 }, onUpdate: (p, dt) => { if ((puff -= dt) <= 0) { puff = 0.05; this.ctx.fx.slash(p.pos, dir, { color, size: 1.3, roll: 0.3, seconds: 0.12 }); } } });
    }
  }

  // --- With your rites ----------------------------------------------------

  /** Casts what the player has equipped, one after another, in the player's own order. */
  private *mimic(): Script {
    const { equipped, defs } = this.ctx.rites, mine = equipped.map((id) => defs.find((d) => d.id === id)).filter((d) => d !== undefined);
    const list = mine.length ? mine : [{ name: 'Hunger', school: 'blood' as Element }], n = Math.min(this.phase, 3), start = Math.floor(Math.random() * list.length);
    for (let i = 0; i < n; i++) {
      const rite = list[(start + i) % list.length];
      if (i === 0) this.say(`${rite.name}. Did I say that right?`, 1.8);
      this.double.play('castSign', { speed: 1.3 }); this.glint(false, this.double.hand('L', v3())); this.ctx.fx.light(this.centre(), { color: ELEMENT_COLOR[rite.school], intensity: 5, radius: 7, seconds: 0.5 });
      yield* this.hold(0.45); this.double.play(rite.school === 'ember' || rite.school === 'frost' ? 'castSlam' : rite.school === 'storm' ? 'castRaise' : 'castPalm');
      yield* this.cast(rite.school, this.centre(), 1);
      yield* this.hold(0.35);
    }
    yield* this.hold(0.9);
  }

  /** One attack in the language of a school. `size` 2 is how a king would do it. */
  private *cast(school: Element, from: THREE.Vector3, size: 1 | 2): Script {
    const { ctx, arena, target } = this, color = ELEMENT_COLOR[school], floor = () => arena.ground(target.pos), d = v3(target.pos.x - from.x, 0, target.pos.z - from.z).normalize();
    if (school === 'cleave' || school === 'steel') {
      if (size === 1) { this.crescents(3, from, color); yield 0.3; return; }
      const n = 6, a0 = Math.random() * TAU;
      for (let i = 0; i < n; i++) { const c = floor().addScaledVector(target.vel, 0.15), a = dirOf(a0 + i * 1.1); this.hazard(this.slit(c.clone().addScaledVector(a, -9), c.clone().addScaledVector(a, 9), 0.95, 0.8, { color, high: 0.9 })); yield 0.17; }
      yield 0.8;
    } else if (school === 'storm') {
      for (let i = 0; i < 3 * size; i++) {
        const at = floor().addScaledVector(target.vel, 0.25); arena.clamp(at, 1);
        this.hazard(this.mine(arena.ground(at), 1.9, 0.62, 0.8, { color, hit: { status: { kind: 'shock', seconds: 2 } }, boom: (p) => { ctx.fx.lightning(v3(p.x, p.y + 16, p.z), p, { color, width: 0.22, seconds: 0.3, branches: 4 }); ctx.audio.sfx('zap', { at: p }); ctx.fx.ring(p, { color, radius: 2.2, seconds: 0.25 }); } }));
        yield 0.3;
      }
      yield 0.4;
    } else if (school === 'ember') {
      if (size === 1) { const o = arena.ground(from); this.warnLine(o, d, 17, 1.3, 0.7, color); yield 0.55; for (let r = 2; r < 18; r += 2.3) { const at = arena.ground(o.clone().addScaledVector(d, r)); if (arena.distance(at) > arena.radius) break; this.hazard(this.mine(at, 1.6, 0.12, 0.85, { color, hit: { lift: 7, status: { kind: 'burn', seconds: 2, power: 3 } } })); yield 0.07; } yield 0.4; return; }
      // Goroth's little sun.
      const at = floor(); arena.clamp(at, 3); arena.ground(at, at); const sun = new THREE.Mesh(sunGeometry, sunMaterial); this.stage.add(sun); this.warnCircle(at, 5.5, 1.7, color); ctx.audio.sfx('charge', { at });
      try { yield* over(1.7, (k) => { sun.position.set(at.x, at.y + 15 * (1 - inCubic(k)) + 1, at.z); sun.scale.setScalar(0.4 + 1.1 * Math.min(1, k * 2)); sunMaterial.uniforms.uTime.value = ctx.time; sun.rotation.y = k * 5; }); } finally { sun.removeFromParent(); }
      ctx.fx.explosion(v3(at.x, at.y + 1, at.z), { color, radius: 5.5, seconds: 0.7 }); ctx.audio.sfx('nuke', { at, volume: 0.7 }); ctx.cam.shake(0.7); this.blast(v3(at.x, at.y + 0.8, at.z), 5.5, 1.3, { lift: 8, status: { kind: 'burn', seconds: 3, power: 3 } });
      yield 0.4;
    } else if (school === 'frost') {
      const o = arena.ground(from), s = this.side(d), rows = size === 1 ? [0] : [-3, 0, 3];
      if (size === 2) o.copy(arena.ground(target.pos.clone().addScaledVector(d, -9)));
      for (const r of rows) this.warnLine(o.clone().addScaledVector(s, r), d, 18, 0.9, 0.65, color); yield 0.6; ctx.audio.sfx('ice', { at: o });
      let hit = false;
      for (let r = 1.2; r < 18; r += 1.2) {
        for (const w of rows) { const at = arena.ground(o.clone().addScaledVector(s, w).addScaledVector(d, r)); if (arena.distance(at) > arena.radius) continue; this.crystals.clump(at, 0.5, 4, 1.7, 0.8); if (!hit && Math.hypot(target.pos.x - at.x, target.pos.z - at.z) < 1.1 && target.pos.y - at.y < 1.5) { hit = true; this.blast(at.setY(at.y + 0.5), 1.2, 0.9, { lift: 7, status: { kind: 'chill', seconds: 2 } }); } }
        yield 0.035;
      }
      yield 0.3;
    } else if (school === 'void') {
      for (let i = 0; i < 2 + size * 2; i++) {
        const a = dirOf(Math.atan2(d.x, d.z) + (i % 2 ? 1 : -1) * (0.5 + 0.2 * i)), up = from.clone(); up.y = Math.max(up.y, floor().y + 1.4); ctx.audio.sfx('void', { at: up, volume: 0.5, pitch: 1.4 });
        this.fire({ pos: up, vel: a.multiplyScalar(9), radius: 0.4, life: 2.8, k: 0.7, mesh: new THREE.Mesh(orbGeometry, orbMaterial), hit: { push: 6 },
          // Curves towards the player for a second, then gives up.
          onUpdate: (p, dt) => { if (p.life > 1.4) { _t.set(target.pos.x - p.pos.x, target.pos.y + 0.9 - p.pos.y, target.pos.z - p.pos.z).normalize().multiplyScalar(13); p.vel.lerp(_t, 1 - Math.exp(-3 * dt)); } }, onHit: (p) => { ctx.fx.explosion(p.pos, { color, radius: 1.1, seconds: 0.25 }); } });
        yield 0.2;
      }
      yield 0.5;
    } else {
      // Blood: spears rise around the player and look inwards.
      const c = floor(), n = 5, a0 = Math.random() * TAU;
      for (let i = 0; i < n; i++) { const a = dirOf(a0 + (i / n) * TAU); this.hazard(this.slit(c.clone().addScaledVector(a, 6), c.clone().addScaledVector(a, -4), 0.75 + i * 0.16, 0.75, { color })); }
      ctx.audio.sfx('blood', { at: c }); yield 0.75 + n * 0.16;
    }
  }

  /** The five eaten kings speak. In its own shape Vey lets two talk at once. */
  private *kings(n: number): Script {
    if (this.true) this.rig.pose(GAPE, 0.35); else this.double.play('castRaise', { speed: 0.8 });
    const pick = [...this.mouths.keys()].sort(() => Math.random() - 0.5).slice(0, n + (this.hp < this.maxHp * 0.12 ? 1 : 0)), rounds = this.phase === 3 ? 2 : 1;
    for (let r = 0; r < rounds; r++) {
      for (const [j, i] of pick.entries()) {
        const m = this.mouths[(i + r * 2) % 5], school = KINGS[(i + r * 2) % 5], d = this.facing(this.target.pos);
        m.float.busy = true; m.float.goal.copy(this.target.pos).addScaledVector(d, -7).addScaledVector(this.side(d), (j - (pick.length - 1) / 2) * 7).setY(this.arena.floor(this.target.pos.x, this.target.pos.z) + 3.2);
        m.float.dir.subVectors(this.target.pos, m.float.goal).normalize(); m.open = 1.5;
        this.ctx.audio.sfx('roar', { at: m.root.position, pitch: 0.7 + i * 0.12, volume: 0.6 }); this.ctx.fx.light(m.float.goal, { color: ELEMENT_COLOR[school], intensity: 6, radius: 8, seconds: 0.7 });
      }
      yield* this.hold(0.65);
      for (const i of pick) { const at = (i + r * 2) % 5, m = this.mouths[at]; this.hazard(this.speak(m, KINGS[at])); if (pick.length > 1) yield* this.hold(0.8); }
      yield* this.hold(2.1);
    }
    yield* this.hold(0.5);
  }
  private *speak(m: Vey['mouths'][number], school: Element): Script { try { yield* this.cast(school, m.root.position.clone(), 2); } finally { m.float.busy = false; m.open = 0; } }

  /** The ground under the player turns out to be a tongue. */
  private *bite(): Script {
    const n = this.true ? 3 : this.phase - 1;
    if (this.true) this.rig.pose(GAPE, 0.3); else this.double.play('castSlam', { speed: 0.8 });
    yield* this.hold(0.3);
    for (let i = 0; i < n; i++) { const at = this.target.pos.clone().addScaledVector(this.target.vel, 0.3); this.arena.clamp(at, 2); this.hazard(this.snap(this.arena.ground(at), this.true ? 3.4 : 2.7, 0.85, 1.15)); yield* this.hold(0.62); }
    yield* this.hold(1.2);
  }
  private *snap(at: THREE.Vector3, radius: number, delay: number, k: number): Script {
    const t = new Teeth(14), dark = this.zone(at, radius, 'blood'); this.stage.add(t.mesh); this.warnCircle(at, radius, delay); this.ctx.audio.sfx('telegraph', { at, pitch: 0.6 });
    try {
      yield* over(delay - 0.1, (q) => { t.set(at, radius, 2.4, 0.12 + 0.5 * q, -0.35 * q); dark.power = 0.5 + 0.5 * q; });
      yield* over(0.1, (q) => t.set(at, radius * (1 - 0.35 * q), 2.4, 0.62 + 0.38 * q, -0.35 + 1.15 * q));
      this.ctx.audio.sfx('hitHeavy', { at, pitch: 0.7 }); this.ctx.audio.sfx('blood', { at }); this.ctx.cam.shake(0.35); this.ctx.fx.burst(v3(at.x, at.y + 1.2, at.z), { color: BLOOD, count: 26, speed: 8, size: 0.14, gravity: 12, seconds: 0.6 });
      this.blast(v3(at.x, at.y + 0.8, at.z), radius, k, { lift: 6, status: { kind: 'bleed', seconds: 3, power: 3 } });
      yield 0.18; yield* over(0.3, (q) => { t.set(at, radius * 0.65, 2.4, 1 - q, 0.8); dark.power = 1 - q; });
    } finally { t.dispose(); this.drop(dark); }
  }

  // --- With its own mouth -------------------------------------------------

  /** Claws: left, right, a hesitation, then both. */
  private *rake(): Script {
    this.parried = false;
    for (let t = 0; this.distTo(this.target) > 4.2 && t < 0.8;) { const dt = yield; t += dt; const d = this.dirTo(this.target); this.walk(d.x, d.z, 12, dt); }
    const swings: [Pose, Pose, number, number][] = [[SWORD.sideWind, SWORD.sideCut, 0.5, 0.75], [mirror(SWORD.sideWind), mirror(SWORD.sideCut), 0.34, 0.75], [SWORD.lowWind, SWORD.lowCut, 0.34, 0.8], [SWORD.highWind, SWORD.highCut, 0.78, 1.4]];
    for (const [i, [wind, cut, wait, k]] of swings.entries()) {
      const last = i === 3, at = () => (i === 1 ? this.rig.bone.handL : this.rig.bone.handR).getWorldPosition(v3());
      this.track = 7; this.rig.pose(wind, wait * 0.75); this.maw = last ? 1 : 0.4; yield* this.hold(wait - 0.24); this.glint(true, at()); yield* this.hold(0.24); this.track = 0;
      this.rig.pose(cut, 0.09, outCubic); if (i !== 1) this.smear(this.look.wrist, this.look.claw, 0.3); this.ctx.audio.sfx(last ? 'swingHeavy' : 'swing', { at: this.pos, pitch: 0.75 });
      yield* this.rush(this.forward(), Math.min(last ? 4 : 2, Math.max(0, this.distTo(this.target) - 1.6)), 0.09);
      for (let c = -1; c <= 1; c++) this.arcFx(4.2 + c * 0.5, [0.25, -0.35, 1.1, 1.5][i], { h: 1.3 + c * 0.32, seconds: 0.22 });
      this.cut(k, { reach: 4.8, angle: last ? 0.9 : 1.35, push: last ? 11 : 4, status: { kind: 'bleed', seconds: 2, power: 2 } });
      if (last) { const c = this.arena.ground(this.feet().addScaledVector(this.forward(), 2.5)); this.ctx.cam.shake(0.45); this.ctx.audio.sfx('explosion', { at: c, volume: 0.7 }); this.hazard(this.wave(c, { radius: 9, speed: 12, k: 0.6 })); }
      yield* this.hold(0.16);
    }
    this.maw = 0; yield* this.hold(this.parried ? 1.5 : 0.95);
  }

  /** The whole body becomes a mouth and goes through the player. */
  private *devour(): Script {
    for (let i = 0; i < 2; i++) {
      this.track = 6; this.maw = 1.6; this.rig.pose(GAPE, 0.4); this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.6 });
      const len = Math.min(20, this.distTo(this.target) + 7); yield* this.hold(0.42);
      this.track = 0; const d = this.facing(this.target.pos), from = this.feet(); this.yaw = Math.atan2(-d.x, -d.z); this.warnLine(from, d, len, 1.7, 0.55); this.glint(false, this.centre()); yield* this.hold(0.55);
      this.rig.pose({ ...SWORD.thrust, armL: [100, 0, -30], armR: [100, 0, 30] }, 0.08); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.5 }); let hit = false;
      yield* this.rush(d, len, 0.34, () => {
        this.ctx.fx.smoke(this.centre(), { color: 0x1a0208, count: 2, size: 1.2, seconds: 0.6 });
        if (!hit && this.distTo(this.target) < 1.9) { hit = true; this.maw = 0; this.ctx.actors.damageArea(this.team, this.centre(), 2.4, { ...this.blow(1.35, { parry: false, push: 9, lift: 5 }, d), kind: 'rite' }); }
      });
      this.maw = 0; this.ctx.audio.sfx('hitHeavy', { at: this.pos, pitch: 0.6 }); this.ctx.cam.shake(0.3); this.rig.pose(SWORD.lowWind, 0.2); yield* this.hold(0.35);
    }
    this.rig.pose({}, 0.4); yield* this.hold(1);
  }

  /** Black suns, spat high, that burst into smaller ones where they land. */
  private *spit(): Script {
    this.track = 4; this.maw = 1.3;
    for (let i = 0; i < 4; i++) {
      this.rig.pose({ ...GAPE, chest: [28, 0, 0] }, 0.2); yield* this.hold(0.34); this.rig.pose({ ...TALL, chest: [-26, 0, 0] }, 0.1, outCubic);
      const from = this.centre().addScaledVector(this.forward(), 0.5), to = this.arena.ground(this.target.pos.clone().addScaledVector(this.target.vel, 0.4)); this.arena.clamp(to, 1.5); const T = 0.95, g = 20;
      this.warnCircle(to, 2.3, T); this.ctx.audio.sfx('blood', { at: from, pitch: 0.8 });
      this.fire({ pos: from, vel: v3((to.x - from.x) / T, (to.y + 0.3 - from.y) / T + (g * T) / 2, (to.z - from.z) / T), gravity: g, radius: 0.4, life: T + 0.3, k: 0.6, mesh: new THREE.Mesh(orbGeometry, clotMaterial), hit: { parry: false } });
      this.hazard(this.mine(to, 2.3, T, 0.9, { boom: (at) => {
        this.ctx.fx.explosion(v3(at.x, at.y + 0.6, at.z), { color: BLOOD, radius: 2.4, seconds: 0.4 }); this.ctx.audio.sfx('explosion', { at, volume: 0.6 });
        const a0 = Math.random() * TAU; for (let s = 0; s < 5; s++) this.fire({ pos: v3(at.x, at.y + 0.8, at.z).addScaledVector(dirOf(a0 + (s / 5) * TAU), 2.4), vel: dirOf(a0 + (s / 5) * TAU).multiplyScalar(9), radius: 0.25, life: 1.2, k: 0.45, mesh: new THREE.Mesh(shardGeometry, clotMaterial), hit: { push: 2 } });
      } }));
      yield* this.hold(0.3);
    }
    this.maw = 0; yield* this.hold(1.1);
  }

  protected *surge(phase: number): Script {
    if (phase === 2) { yield* this.mimic(); return; }
    if (phase === 3) { yield* this.kings(1); return; }
    this.rig.pose(GAPE, 0.3); this.maw = 1.4; yield* this.hold(0.4);
    for (let i = 0; i < 2; i++) { this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.6 }); this.hazard(this.wave(this.feet(), { radius: this.arena.radius, speed: 12, k: 0.9 })); yield* this.hold(0.85); }
    this.maw = 0; yield* this.rake();
  }

  /**
   * Bite the Sun. Vey drinks the light and the arena becomes its jaw: rings of teeth close on the middle,
   * each with one tooth missing. Find the gap, or roll through as they pass. Then it bites down in person.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, c = arena.centre, sun = new THREE.Mesh(sunGeometry, sunMaterial), rings: Teeth[] = []; this.warp(c.clone());
    this.rig.pose(GAPE, 0.5); this.maw = 1.6; this.flying = true; this.hover = 5.5; ctx.post.domain(0x2a0008, 1.2); ctx.audio.sfx('domain', { at: this.pos }); this.stage.add(sun);
    const place = (k: number) => { sun.position.set(c.x, c.y + 13 - k * 3, c.z); sun.scale.setScalar(3.4 - k * 1.7); sun.rotation.y = ctx.time * 0.4; sunMaterial.uniforms.uTime.value = ctx.time; };
    try {
      yield* over(1.7, (k, dt) => { this.halt(dt); place(k * 0.2); if (Math.random() < dt * 40) { const p = arena.random(); ctx.fx.burst(v3(p.x, p.y + 0.4, p.z), { color: BLOOD, count: 1, speed: 6, size: 0.12, seconds: 1, dir: _up, spread: 0.1, gravity: -3 }); } });
      let gapAt = Math.atan2(this.target.pos.x - c.x, this.target.pos.z - c.z); const rounds = 6;
      for (let i = 0; i < rounds; i++) {
        gapAt += (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.7); const t = new Teeth(54); rings.push(t); this.stage.add(t.mesh);
        this.hazard(this.closing(t, gapAt, 0.42 - i * 0.02, 7.5 + i * 0.35)); ctx.audio.sfx('telegraph', { at: arena.at(gapAt, arena.radius * 0.7), pitch: 0.7 });
        yield* over(i === rounds - 1 ? 3.6 : 1.75, (k, dt) => { this.halt(dt); place(0.2 + ((i + k) / rounds) * 0.6); });
      }
      // Down it comes, with the sun in its teeth.
      this.say('MINE.', 1.6); this.warnCircle(c, 12, 1.5); this.glint(false, sun.position.clone()); ctx.audio.sfx('charge', { at: c, pitch: 0.6 });
      yield* over(1.5, (k, dt) => { this.halt(dt); sun.position.y = c.y + 11.2 - inCubic(k) * 6; sun.scale.setScalar(2.1 * (1 - k * 0.7)); });
      this.hover = 0; this.flying = false; this.maw = 0; this.pos.y = arena.floor(c.x, c.z) + 0.2; sun.visible = false; this.rig.pose(SWORD.highCut, 0.08);
      ctx.post.impact(1); ctx.post.flash(0xffffff, 0.9, 0.4); ctx.cam.shake(1); ctx.audio.sfx('nuke', { at: c }); ctx.fx.explosion(v3(c.x, c.y + 1.5, c.z), { color: BLOOD, radius: 12, seconds: 1 });
      this.blast(v3(c.x, c.y + 1, c.z), 12, 1.7, { lift: 9, push: 14 }); this.hazard(this.wave(c, { radius: arena.radius, speed: 14, k: 0.9 }));
      yield 0.3; this.steady = false; this.rig.pose(this.staggerPose, 0.6); ctx.post.domain(null); yield* this.hold(3);
    } finally { ctx.post.domain(null); sun.removeFromParent(); for (const t of rings) t.dispose(); this.flying = false; this.hover = 0; this.maw = 0; }
  }
  private *closing(t: Teeth, at: number, gap: number, speed: number): Script {
    const { arena, target } = this, c = arena.centre; let r = arena.radius - 0.5, passed = false;
    yield* over(0.7, (k) => t.set(c, r, 2.6, k, -0.2, at, gap));
    while (r > 1.2) {
      const dt = yield, was = r, d = Math.hypot(target.pos.x - c.x, target.pos.z - c.z); r -= speed * dt;
      t.set(c, r, 2.6, Math.min(1, (r - 1) / 2), 0.25, at, gap);
      if (!passed && was >= d && r < d) {
        passed = true; const a = Math.atan2(target.pos.x - c.x, target.pos.z - c.z), off = Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at)));
        // Close to the middle a small angle is no space at all, so the gap never gets narrower than a body.
        if (off > Math.max(gap, 1.1 / Math.max(0.5, d)) && target.pos.y - arena.floor(target.pos.x, target.pos.z) < 2.3) target.takeDamage({ ...this.blow(1, { parry: false, push: 4, lift: 4, status: { kind: 'bleed', seconds: 3, power: 3 } }, dirOf(a)), kind: 'rite' });
      }
    }
    t.dispose();
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const t = this.ctx.time, f = this.forward(_f), chest = this.rig.bone.chest.getWorldPosition(_c); _s.crossVectors(f, _up);
    if (!this.true || this.dead) { this.double.update(dt, { speed: this.staggered > 0 ? 0 : Math.hypot(this.vel.x, this.vel.z), onGround: this.onGround || !this.alive, light: this.light, time: t }); this.double.setFlash(this.flash); }
    if (this.true) {
      const { lips, jaws, halo } = this.look; this.gape += (this.maw + Math.sin(t * 2.3) * 0.06 + 0.12 - this.gape) * (1 - Math.exp(-14 * dt));
      lips.forEach((l, i) => { const s = i ? -1 : 1; l.position.x = s * this.gape * 0.085; l.rotation.y = -s * this.gape * 0.12; }); jaws.forEach((j, i) => { j.rotation.z = (i ? 1 : -1) * this.gape * 0.26; });
      halo.position.copy(chest).addScaledVector(f, -0.42); halo.position.y += 0.95; halo.rotation.set(0, this.yaw, t * 0.12, 'YXZ'); halo.scale.setScalar((1 + this.gape * 0.12) * (1 - this.skin.u.uDissolve.value));
    } else chest.set(this.pos.x, this.pos.y + 1.3, this.pos.z);
    if (this.phase >= 3) this.mouths.forEach((m, i) => {
      if (!m.float.busy) { const a = t * 0.55 + (i / 5) * TAU, r = this.true ? 2.1 : 1.6; m.float.goal.set(chest.x + Math.sin(a) * r, chest.y + 0.9 + Math.sin(t * 1.3 + i * 2) * 0.22, chest.z + Math.cos(a) * r); m.float.dir.subVectors(this.target.pos, m.float.goal).setY(this.target.pos.y + 1.2 - m.float.goal.y).normalize(); }
      m.float.update(dt, this.dead ? 1.2 : 7);
      // They mutter to themselves while they wait.
      const want = Math.max(m.open, 0.25 + 0.25 * Math.max(0, Math.sin(t * 5 + i * 1.9))), y = m.upper.position.y + (want * 0.1 - 0.05 - m.upper.position.y) * (1 - Math.exp(-14 * dt)); m.upper.position.y = y; m.lower.position.y = -y;
    });
    this.crystals.update(dt);
    if (this.alive && dt && Math.random() < dt * (2 + this.phase * 2)) this.ctx.fx.burst(v3(chest.x + (Math.random() - 0.5) * 0.6, chest.y, chest.z + (Math.random() - 0.5) * 0.6), { color: Math.random() < 0.6 ? 0x3a000a : BLOOD, count: 1, speed: 0.8, size: 0.12, gravity: -3, seconds: 0.9 });
  }
}
const _f = v3(), _c = v3(), _s = v3(), _t = v3(), _up = v3(0, 1, 0);
const orbGeometry = new THREE.IcosahedronGeometry(0.5, 2), shardGeometry = new THREE.TetrahedronGeometry(0.28);
const orbMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(ELEMENT_COLOR.void).multiplyScalar(0.8) }), clotMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(BLOOD).multiplyScalar(0.9) });
