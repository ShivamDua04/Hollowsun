import * as THREE from 'three';
import * as B from '../../blocks';
import type { Ctx, Damage } from '../../core/contract';
import { Boss, TAU, v3, type Lines, type Move } from './boss';
import { arc, flare } from './kit/cloth';
import type { Pose } from './kit/rig';
import { inCubic, outCubic, over, smooth, type Script } from './kit/script';
import { GOROTH_BUILD, sculptGoroth, type GorothLook } from './looks/goroth';

const FIRE = 0xff7a1f, HOT = 0xffc060;
/** One palm raised in prayer, the bell resting on the ground beside him. */
const PRAY: Pose = { spine: [-10, 0, 0], chest: [-6, 0, 0], head: [6, 0, 0], armL: [44, 0, 4], foreL: [98, 0, 34], handL: [10, 0, 0], armR: [16, 0, 26], foreR: [22, 0, -6], legL: [14, 0, -10], shinL: [-22, 0, 0], legR: [6, 0, 12], shinR: [-14, 0, 0], drop: 0.08 };
const LOOM: Pose = { ...PRAY, spine: [-20, 0, 0], chest: [-10, 8, 0], head: [16, -8, 0], armL: [26, 0, -26], foreL: [52, 0, 10], armR: [30, 0, 22], foreR: [40, 0, 0] };
const RAISE: Pose = { spine: [14, 0, 0], chest: [16, 0, 0], head: [-14, 0, 0], armR: [168, 0, 12], foreR: [28, 0, 0], handR: [-10, 0, 0], armL: [150, 0, -14], foreL: [44, 0, 0], legL: [18, 0, -8], shinL: [-24, 0, 0], legR: [-10, 0, 8], drop: 0.04 };
const SMASH: Pose = { spine: [-42, 0, 0], chest: [-24, 0, 0], head: [30, 0, 0], armR: [66, 0, -10], foreR: [6, 0, 0], handR: [-64, 0, 0], armL: [60, 0, 12], foreL: [12, 0, 0], legL: [58, 0, -8], shinL: [-70, 0, 0], legR: [-26, 0, 8], shinR: [-34, 0, 0], drop: 0.36, lean: [0, 0.2] };
const COIL: Pose = { spine: [-12, -34, 0], chest: [-6, -40, 0], head: [6, 50, 0], armR: [62, 0, 96], foreR: [16, 0, 0], handR: [-66, 0, 0], armL: [56, 0, 40], foreL: [40, 0, 0], legL: [36, 0, -8], shinL: [-44, 0, 0], legR: [-16, 0, 16], shinR: [-20, 0, 0], drop: 0.2 };
const SWEEP: Pose = { spine: [-26, 26, 0], chest: [-12, 52, 0], head: [12, -30, 0], armR: [62, 0, -52], foreR: [6, 0, 0], handR: [-76, 0, 0], armL: [-20, 0, -50], foreL: [30, 0, 0], legL: [40, 0, -14], shinL: [-50, 0, 0], legR: [-28, 0, 14], shinR: [-18, 0, 0], drop: 0.26 };
const OPEN: Pose = { spine: [16, 0, 0], chest: [18, 0, 0], head: [-20, 0, 0], armL: [20, 0, -66], foreL: [40, 0, 0], armR: [20, 0, 66], foreR: [40, 0, 0], handR: [-30, 0, 0], legL: [20, 0, -12], shinL: [-34, 0, 0], legR: [20, 0, 12], shinR: [-34, 0, 0], drop: 0.14 };
const KNEEL: Pose = { spine: [-20, 0, 0], chest: [-6, 0, 0], head: [22, 0, 0], armL: [62, 0, 8], foreL: [80, 0, 34], armR: [62, 0, -8], foreR: [80, 0, -34], handR: [-50, 0, 0], legL: [86, 0, -12], shinL: [-104, 0, 0], legR: [2, 0, 12], shinR: [-88, 0, 0], drop: 0.46 };

/**
 * A walking furnace. The floor heats up as the fight goes on, his armour has to be broken off him piece by
 * piece, and when he prays, a small sun answers.
 */
export class Goroth extends Boss {
  readonly lines: Lines = {
    intro: ['Are you cold, little one? Everyone was so cold.', 'Come here. Goroth will keep you warm.'],
    phases: ['More wood. More doors. More houses. Do not stop now.', 'I can still hear them through the wall. They say it is warm.'],
    ultimate: 'O sun that left us. Come down. Come down and stay.',
    taunt: 'There. Asleep. No one is cold any more.',
    farewell: ['The fire... is out?', 'I burned the roofs, then the beds. I only wanted them to live until morning.', 'It never came. You will tell them... I am sorry it never came.'],
  };
  readonly moves: Move[] = [
    { id: 'slam', run: () => this.slam(), far: 8, weight: 3 },
    { id: 'sweep', run: () => this.sweep(), far: 7.5, weight: 3 },
    { id: 'stomp', run: () => this.stomp(), far: 4.5, weight: 2 },
    { id: 'chain', run: () => this.chain(), near: 8, weight: 2.6, rest: 7 },
    { id: 'breath', run: () => this.breath(), far: 12, weight: 2, rest: 9 },
    { id: 'geysers', run: () => this.geysers(), near: 4, weight: 1.8, rest: 9 },
    { id: 'charge', run: () => this.charge(), near: 9, weight: 2.4, rest: 9 },
    { id: 'toll', run: () => this.toll(), weight: 2, rest: 13, phases: [2, 3] },
    { id: 'cinders', run: () => this.cinders(), near: 5, weight: 2, rest: 11, phases: [2, 3] },
  ];
  private look: GorothLook;
  /** Armour left on the current piece. It soaks half of every hit until it breaks. */
  private armour = 0; private pieces = 3;
  private doorOpen = 0; private doorWant = 0;
  private hammerFree = false;
  private smoke = 0; private step = 0;
  private heat: THREE.Vector3[] = [];

  constructor(ctx: Ctx, at: THREE.Vector3) {
    super(ctx, 'goroth', at, { hp: 3900, radius: 1.25, height: 4.9, speed: 2.7, damage: 23, poise: 260 }, { width: 7.5, height: 8.5 });
    this.range = 5.5; this.armour = this.maxHp * 0.1;
    this.makeRig(GOROTH_BUILD);
    const { rig } = this;
    this.look = sculptGoroth(rig, (p, g) => this.wear(p, g));
    this.stage.add(this.look.hammer);
    const cloth = this.skin.cloth({ top: 0x6e3a1c, hem: 0x140c0a, trim: 0xff6a18, trimGlow: 0.9, tatter: 0.35 }), legs = [{ at: rig.bone.legL, r: 0.42, y: -0.35 }, { at: rig.bone.legR, r: 0.42, y: -0.35 }, { at: rig.bone.hips, r: 0.62, y: -0.1 }];
    const front: [number, number, number][] = [-0.4, -0.2, 0, 0.2, 0.4].map((x) => [x, 0.22, -0.66 + x * x * 0.3]);
    this.drape({ anchor: rig.bone.hips, top: front, hang: [0, -1.45, -0.12], rows: 8, material: cloth, bodies: legs, gravity: 16 });
    const back = arc(0.72, 0.22, -0.9, 0.9, 9, 0.85);
    this.drape({ anchor: rig.bone.hips, top: back, hang: flare(back, 0.3, 1.5), rows: 8, material: cloth, bodies: legs, gravity: 16, behind: 0.1 });
    // The monk's stole, thrown over one shoulder.
    const stole: [number, number, number][] = [-0.32, -0.12, 0.08, 0.28].map((x) => [x + 0.42, 1.2, 0.74]);
    this.drape({ anchor: rig.bone.chest, top: stole, hang: [0.15, -2.2, 0.35], rows: 10, material: cloth, bodies: [{ at: rig.bone.chest, r: 1.05, y: 0.5 }], gravity: 14, behind: 0 });
    rig.rest(PRAY, 0.01);
    this.aura.strength = 0.12; this.skin.u.uGlow.value = 1.5;
  }

  transform(phase: number) {
    this.ctx.audio.sfx('explosion', { at: this.pos }); this.ctx.audio.sfx('fire', { at: this.pos });
    this.ctx.fx.explosion(this.centre(), { color: FIRE, radius: 5, seconds: 0.7 });
    this.rig.rest(LOOM, 0.6);
    if (phase === 2) { this.aura.strength = 0.4; this.skin.u.uGlow.value = 2.1; } else {
      // Half the saint's face falls away. There is only fire behind it.
      this.look.faceL.visible = false; this.aura.strength = 0.8; this.skin.u.uGlow.value = 2.9; this.doorWant = 1; this.stats.speed = 3.2; this.skin.u.uRimPower.value = 1.4;
    }
  }

  *entrance(): Script {
    this.rig.pose(KNEEL, 0.01);
    yield 1;
    this.rig.pose(PRAY, 1.1); this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.5 }); this.ctx.cam.shake(0.3, 1);
    yield 1;
    this.doorWant = 1; this.ctx.audio.sfx('fire', { at: this.pos }); this.belch(24);
    yield 1.1;
    this.doorWant = 0;
  }
  *farewell(): Script {
    this.doorWant = 1; this.aura.strength = 0;
    this.rig.pose(this.staggerPose, 0.4);
    yield 1;
    this.rig.pose(KNEEL, 1); this.ctx.cam.shake(0.5);
    const glow = this.skin.u.uGlow, from = glow.value;
    yield* over(2.4, (k) => { glow.value = from * (1 - k * 0.97); });
    this.rig.look = 0; this.rig.pose({ ...KNEEL, head: [-20, 0, 0], armL: [50, 0, -10], foreL: [50, 0, 0], armR: [50, 0, 10], foreR: [50, 0, 0] }, 1.2);
    yield 1.2;
    this.skin.u.uRimPower.value = 0.4;
    yield* this.dissolve(1, 2.2);
    this.root.visible = false;
  }
  protected onInterrupt() { this.doorWant = this.phase === 3 ? 1 : 0; this.hammerFree = false; }

  // --- Armour and heat ----------------------------------------------------

  protected soak(d: Damage): number {
    if (!this.pieces) return 1.1;
    this.armour -= d.amount * (0.5 + (d.poise ?? 10) / 60);
    if (this.armour <= 0) this.breakArmour();
    else if (d.kind !== 'dot') this.ctx.audio.sfx('guard', { at: this.pos, pitch: 0.5, volume: 0.5 });
    return 0.55;
  }
  private breakArmour() {
    const piece = this.look.plates[3 - this.pieces--], at = piece.getWorldPosition(v3());
    piece.visible = false; this.armour = this.maxHp * 0.12;
    this.ctx.fx.explosion(at, { color: FIRE, radius: 2.4, seconds: 0.4 }); this.ctx.fx.burst(at, { color: 0x6a5a48, count: 40, speed: 9, size: 0.26, gravity: 18, seconds: 1.2 });
    this.ctx.audio.sfx('shatter', { at, pitch: 0.6 }); this.ctx.cam.shake(0.5);
    this.ctx.ui.damage(at, 0, { text: 'ARMOUR BROKEN', crit: true });
    // The next solid hit staggers him.
    this.poiseLeft = Math.min(this.poiseLeft, 1);
  }
  private belch(n = 6) { for (const v of this.look.vents) { const p = v.getWorldPosition(v3()); this.ctx.fx.smoke(p, { color: 0x1a1210, count: Math.ceil(n / 3), size: 1.2, seconds: 1.8, rise: 3 }); this.ctx.fx.burst(p, { color: FIRE, count: n, speed: 5, size: 0.12, seconds: 0.9, dir: v3(0, 1, 0), spread: 0.4, gravity: 3 }); } }
  /** Leaves a pool that burns for a while. Pools add up, so the safe floor shrinks and moves. */
  private pool(at: THREE.Vector3, radius: number, seconds = 7 + this.phase * 2) {
    if (this.heat.length <= 5 + this.phase * 2) this.hazard(this.molten(at.clone(), radius, seconds));
  }
  private *molten(at: THREE.Vector3, radius: number, seconds: number): Script {
    this.heat.push(at);
    try { yield* this.burning(at, radius, seconds, 0.35, { style: 'molten', warn: 0.8, hit: { status: { kind: 'burn', seconds: 1.5, power: 2 } } }); } finally { this.heat = this.heat.filter((h) => h !== at); }
  }
  private scorch(at: THREE.Vector3, r: number, id: number) {
    const cells: [number, number, number, number][] = [], w = this.ctx.world, y = Math.round(at.y) - 1;
    for (let x = Math.floor(at.x - r); x <= at.x + r; x++) for (let z = Math.floor(at.z - r); z <= at.z + r; z++) if (Math.hypot(x + 0.5 - at.x, z + 0.5 - at.z) < r * (0.75 + Math.random() * 0.3) && B.OPAQUE[Math.max(0, w.get(x, y, z))] && this.arena.distance(v3(x, 0, z)) < this.arena.radius) cells.push([x, y, z, id]);
    this.arena.scar(cells);
  }
  private quake(at: THREE.Vector3, size = 1) {
    const { ctx } = this;
    ctx.audio.sfx('explosion', { at, volume: 0.8 * size }); ctx.cam.shake(0.55 * size); ctx.post.impact(0.3 * size);
    ctx.fx.ring(v3(at.x, at.y + 0.1, at.z), { color: FIRE, radius: 5 * size, seconds: 0.4 }); ctx.fx.burst(at, { color: HOT, count: Math.round(34 * size), speed: 10, size: 0.16, gravity: 14, seconds: 0.8 }); ctx.fx.smoke(at, { color: 0x3a2c26, count: 10, size: 1.5, seconds: 1.1 });
    ctx.fx.light(v3(at.x, at.y + 1, at.z), { color: FIRE, intensity: 7, radius: 12, seconds: 0.35 });
  }

  // --- Attacks ------------------------------------------------------------

  /** Overhead bell. The strike is slow, the ring it sends out is not. */
  private *slam(): Script {
    const times = this.phase === 1 ? 1 : 2;
    for (let i = 0; i < times; i++) {
      this.track = 2.4; this.rig.pose(RAISE, i ? 0.55 : 0.75);
      this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.6 });
      yield* this.hold(i ? 0.42 : 0.62);
      this.track = 0;
      const wait = 0.5 + (this.phase === 3 && i ? 0.35 : 0), at = this.arena.ground(this.pos.clone().addScaledVector(this.forward(), 4));
      this.warnCircle(at, 3, wait + 0.13); this.glint(false, this.look.hammerTop.getWorldPosition(v3()));
      yield* this.hold(wait);
      this.rig.pose(SMASH, 0.14, inCubic); this.smear(this.look.hammerBase, this.look.hammerTop, 0.3); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.6 });
      yield 0.13;
      this.quake(at, 1.1); this.blast(v3(at.x, at.y + 0.8, at.z), 3, 1.5, { lift: 6, push: 9 });
      this.hazard(this.wave(at, { radius: 15, speed: 11, k: 0.75 }));
      this.pool(at, 2.6);
      yield* this.hold(0.5);
    }
    yield* this.hold(1.15);
  }

  /** Wide and low, then back again. Inside his reach there is room to breathe. */
  private *sweep(): Script {
    this.parried = false;
    const back: Pose = { ...COIL, chest: [-6, 54, 0], spine: [-12, 30, 0], head: [6, -50, 0], armR: [66, 0, -60] }, far: Pose = { ...SWEEP, chest: [-12, -46, 0], spine: [-24, -26, 0], head: [12, 34, 0], armR: [60, 0, 86] };
    for (let i = 0; i < (this.phase === 1 ? 2 : 3); i++) {
      const wait = [0.95, 0.66, 0.9][i];
      this.track = 2.6; this.rig.pose(i % 2 ? back : COIL, wait * 0.7);
      yield* this.hold(wait - 0.55); this.warnCone(7, 1.35, 0.55); this.glint(true, this.look.hammerTop.getWorldPosition(v3())); yield* this.hold(0.43);
      this.track = 0; yield 0.12;
      this.rig.pose(i % 2 ? far : SWEEP, 0.2, outCubic); this.smear(this.look.hammerBase, this.look.hammerTop, 0.35); this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.7 });
      yield* this.rush(this.forward(), 1.4, 0.1);
      this.arcFx(6.4, i % 2 ? Math.PI : 0, { h: 1, seconds: 0.32 });
      if (this.distTo(this.target) > 2.1) this.cut(1.1, { reach: 6.8, angle: 1.35, push: 12, lift: 4 });
      const tip = this.arena.ground(this.look.hammerTop.getWorldPosition(v3())); this.ctx.fx.burst(tip, { color: FIRE, count: 20, speed: 8, seconds: 0.5, gravity: 8 });
      yield* this.hold(0.22);
    }
    yield* this.hold(this.parried ? 1.4 : 1);
  }

  /** For anyone hugging his knees. */
  private *stomp(): Script {
    for (let i = 0; i < 2 + (this.phase > 1 ? 1 : 0); i++) {
      const left = i % 2 === 0;
      this.rig.pose({ spine: [6, 0, left ? -8 : 8], chest: [6, 0, 0], [left ? 'legL' : 'legR']: [74, 0, 0], [left ? 'shinL' : 'shinR']: [-84, 0, 0], armL: [30, 0, -40], armR: [30, 0, 40] }, 0.4);
      const at = this.feet(); this.warnCircle(at, 4.2, 0.6); if (!i) this.glint(false, at);
      yield* this.hold(0.52);
      this.rig.pose({ spine: [-14, 0, 0], drop: 0.2, legL: [24, 0, -10], shinL: [-44, 0, 0], legR: [24, 0, 10], shinR: [-44, 0, 0] }, 0.08, outCubic); yield 0.08;
      this.quake(at, 0.7); this.blast(v3(at.x, at.y + 0.5, at.z), 4.2, 0.9, { push: 11, lift: 5 });
      yield* this.hold(0.22);
    }
    yield* this.hold(0.9);
  }

  /** The bell leaves his hand on its chain, and brings back whoever it touched. */
  private *chain(): Script {
    this.track = 4; this.rig.pose({ ...RAISE, chest: [10, -30, 0], armL: [70, 0, 10] }, 0.5);
    yield* this.hold(0.45);
    const d = this.facing(this.target.pos), len = 20, from = this.feet(); this.track = 0; this.yaw = Math.atan2(-d.x, -d.z);
    this.warnLine(from, d, len, 0.9, 0.65); this.glint(false, this.look.hammerTop.getWorldPosition(v3()));
    yield* this.hold(0.62);
    this.rig.pose({ ...SWEEP, armR: [88, 0, 0], foreR: [2, 0, 0], handR: [-80, 0, 0], chest: [-10, 24, 0] }, 0.14, outCubic);
    this.ctx.audio.sfx('swingHeavy', { at: this.pos, pitch: 0.8 });
    const { hammer } = this.look, start = v3(from.x, from.y + 1.4, from.z).addScaledVector(d, 2); let caught = false;
    this.hammerFree = true; hammer.quaternion.setFromUnitVectors(_y, d);
    const links = [0, 1, 2].map(() => this.threads.take()), fist = v3();
    const sag = (k: number) => fist.clone().lerp(hammer.position, k).setY(THREE.MathUtils.lerp(fist.y, hammer.position.y, k) - Math.sin(k * Math.PI) * 0.5);
    const draw = () => { this.rig.bone.handR.getWorldPosition(fist); links.forEach((id, i) => this.threads.set(id, sag(i / 3), sag((i + 1) / 3), 0.09, 0.35)); };
    try {
      yield* over(0.38, (k) => {
        hammer.position.copy(start).addScaledVector(d, (len - 3) * k); draw();
        const head = hammer.position.clone().addScaledVector(d, 1.6);
        if (Math.random() < 0.6) this.ctx.fx.burst(head, { color: FIRE, count: 3, speed: 3, seconds: 0.4 });
        if (!caught && Math.hypot(this.target.pos.x - head.x, this.target.pos.z - head.z) < 1.5 && Math.abs(this.target.pos.y - from.y) < 2.2) {
          const before = this.ctx.combat.hp; this.target.takeDamage({ ...this.blow(0.9, { parry: false }, d.clone().multiplyScalar(-1)), kind: 'projectile' });
          caught = this.ctx.combat.hp < before;
        }
      });
      this.quake(this.arena.ground(hammer.position.clone().addScaledVector(d, 1.6)), 0.5);
      yield 0.1;
      if (caught) { const pull = v3().subVectors(this.pos, this.target.pos).setY(0), l = pull.length(); this.ctx.player.impulse(pull.normalize().multiplyScalar(Math.min(26, l * 1.7)).setY(5), 0.5); this.ctx.audio.sfx('dash', { at: this.pos, pitch: 0.6 }); }
      const out = hammer.position.clone();
      yield* over(0.4, (k) => { hammer.position.lerpVectors(out, start, smooth(k)); draw(); });
    } finally { for (const id of links) this.threads.free(id); this.hammerFree = false; }
    if (caught) yield* this.slam(); else yield* this.hold(0.9);
  }

  /** The grate swings open and the furnace breathes out. */
  private *breath(): Script {
    this.track = 2.2; this.doorWant = 1; this.rig.pose(OPEN, 0.5);
    this.ctx.audio.sfx('charge', { at: this.pos, pitch: 0.5 }); this.warnCone(11, 0.42, 1);
    const mouth = this.look.core;
    yield* over(1, (_k, dt) => {
      this.halt(dt);
      if (Math.random() > dt * 36) return;
      const c = mouth.getWorldPosition(v3()), from = c.clone().addScaledVector(this.forward(), 3).add(v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3));
      this.ctx.fx.burst(from, { color: HOT, count: 1, speed: 6, size: 0.14, seconds: 0.45, dir: c.sub(from).normalize(), spread: 0.05 });
    });
    this.rig.pose({ ...OPEN, spine: [-26, 0, 0], chest: [-8, 0, 0], head: [8, 0, 0] }, 0.16); this.ctx.audio.sfx('fire', { at: this.pos });
    const turn = (Math.random() < 0.5 ? -1 : 1) * (0.35 + this.phase * 0.12);
    let puff = 0, bite = 0;
    this.track = 0;
    for (let t = 0; t < 1.9;) {
      const dt = yield; t += dt; this.halt(dt);
      // It sweeps steadily one way, so the way out is to run with it or cut behind it.
      this.yaw += turn * dt; this.faceTowards(this.target.pos, 0.45, dt);
      const at = mouth.getWorldPosition(v3()), d = this.forward();
      if ((puff -= dt) <= 0) {
        puff = 0.045;
        const aim = d.clone().setY(-0.13).add(v3((Math.random() - 0.5) * 0.34, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.34)).normalize();
        this.ctx.fx.burst(at, { color: Math.random() < 0.4 ? HOT : FIRE, count: 7, speed: 19, size: 0.34, seconds: 0.55, dir: aim, spread: 0.16, gravity: 0 });
        this.ctx.fx.smoke(at.clone().addScaledVector(aim, 7), { color: 0x4a1c08, count: 1, size: 1.6, seconds: 0.7, rise: 1.5 });
      }
      if ((bite -= dt) <= 0) { bite = 0.28; const o = this.feet(); o.y += 1; this.ctx.actors.damageCone(this.team, o, d, 11, 0.36, { ...this.blow(0.5, { parry: false, push: 3, lift: 0, status: { kind: 'burn', seconds: 2, power: 3 } }, d), kind: 'rite' }); this.ctx.cam.shake(0.08); }
    }
    this.onInterrupt(); this.pool(this.arena.ground(this.pos.clone().addScaledVector(this.forward(), 6)), 2.8);
    yield* this.hold(1.1);
  }

  /** He knocks on the ground and it answers under the player's feet. */
  private *geysers(): Script {
    this.rig.pose({ ...KNEEL, armR: [70, 0, 10], foreR: [10, 0, 0] }, 0.45); yield* this.hold(0.5);
    const n = 4 + this.phase * 2;
    for (let i = 0; i < n; i++) {
      const t = this.target, p = i % 3 === 2 ? v3(t.pos.x + (Math.random() - 0.5) * 9, 0, t.pos.z + (Math.random() - 0.5) * 9) : v3(t.pos.x + t.vel.x * 0.4, 0, t.pos.z + t.vel.z * 0.4);
      this.arena.clamp(p, 1.5);
      this.hazard(this.mine(this.arena.ground(p), 1.9, 0.9, 0.95, { hit: { push: 3, lift: 9 }, boom: (at) => {
        this.ctx.fx.beam(at, v3(at.x, at.y + 7, at.z), { color: FIRE, width: 1.3, seconds: 0.35 }); this.ctx.fx.burst(at, { color: HOT, count: 24, speed: 12, size: 0.2, dir: v3(0, 1, 0), spread: 0.35, gravity: 16, seconds: 0.9 });
        this.ctx.audio.sfx('fire', { at }); this.ctx.cam.shake(0.18); if (Math.random() < 0.4) this.pool(at, 1.8);
      } }));
      this.ctx.audio.sfx('hit', { at: this.pos, pitch: 0.4 }); yield* this.hold(0.3);
    }
    yield* this.hold(1.1);
  }

  /** Head down. He does not turn well, and walls stop him. */
  private *charge(): Script {
    this.track = 3; this.rig.pose({ ...COIL, spine: [-34, 0, 0], chest: [-16, 0, 0], head: [30, 0, 0] }, 0.5);
    this.ctx.audio.sfx('roar', { at: this.pos, pitch: 0.6 }); this.belch(18);
    yield* this.hold(0.55);
    const d = this.facing(this.target.pos); this.yaw = Math.atan2(-d.x, -d.z); this.track = 0;
    this.warnLine(this.feet(), d, 21, 1.9, 0.6); this.glint(false, this.centre());
    yield* this.hold(0.6);
    let hit = false, foot = 0;
    for (let t = 0; t < 1.35;) {
      const dt = yield; t += dt;
      // Slight steering, much less than a sidestep.
      d.lerp(this.facing(this.target.pos), 0.35 * dt).normalize(); this.yaw = Math.atan2(-d.x, -d.z);
      this.vel.x = d.x * 15; this.vel.z = d.z * 15;
      if ((foot -= dt) <= 0) { foot = 0.2; const at = this.feet(); this.ctx.audio.sfx('hitHeavy', { at, pitch: 0.4 }); this.ctx.cam.shake(0.2); this.ctx.fx.burst(at, { color: FIRE, count: 12, speed: 6, seconds: 0.5, gravity: 10 }); if (this.phase > 1) this.pool(at, 1.5, 4); }
      if (!hit && this.distTo(this.target) < 2.4) { hit = true; this.blast(this.centre(), 2.8, 1.4, { push: 16, lift: 8 }); }
      if (this.arena.distance(this.pos) > this.arena.radius - 2.5) { this.quake(this.feet(), 0.8); this.rig.pose(this.staggerPose, 0.2); yield* this.hold(1); break; }
    }
    yield* this.hold(0.9);
  }

  /** Strikes his own bell. The rings are never evenly spaced. */
  private *toll(): Script {
    const song = [[0.75, 0.75, 0.5], [0.55, 0.95, 0.55], [0.8, 0.5, 0.8]][Math.floor(Math.random() * 3)];
    this.steady = true;
    this.rig.pose(RAISE, 0.5); yield* this.hold(0.7);
    for (const [i, wait] of [...song, 0.5].slice(0, this.phase + 1).entries()) {
      this.rig.pose(SMASH, 0.12, inCubic); yield 0.12;
      const at = this.arena.ground(this.pos.clone().addScaledVector(this.forward(), 3));
      this.ctx.audio.sfx('bell', { at, pitch: 0.55 + i * 0.04 }); this.quake(at, 0.7);
      this.hazard(this.wave(at, { radius: 24, speed: 10.5, k: 0.85, color: i % 2 ? HOT : FIRE }));
      this.blast(at, 2.6, 0.9);
      this.rig.pose({ ...RAISE, spine: [0, 0, 0] }, wait * 0.8); yield* this.hold(wait);
    }
    this.steady = false;
    yield* this.hold(1.1);
  }

  /** The chimneys cough up slag. */
  private *cinders(): Script {
    this.rig.pose({ ...OPEN, spine: [-30, 0, 0] }, 0.4); yield* this.hold(0.45);
    const n = 9 + this.phase * 3;
    for (let i = 0; i < n; i++) {
      const from = this.look.vents[i % 3].getWorldPosition(v3()), t = this.target, p = i % 3 === 0 ? t.pos.clone() : v3(t.pos.x + (Math.random() - 0.5) * 13, 0, t.pos.z + (Math.random() - 0.5) * 13);
      this.arena.clamp(p, 1.5); this.arena.ground(p, p);
      const air = 1.15, g = 20, vel = v3((p.x - from.x) / air, (p.y - from.y) / air + (g * air) / 2, (p.z - from.z) / air);
      this.warnCircle(p, 1.7, air); if (i % 3 === 0) this.belch(3); this.ctx.audio.sfx('fire', { at: from, volume: 0.4, pitch: 1.3 });
      this.fire({ pos: from, vel, gravity: g, radius: 0.35, life: 2.5, k: 0.6, hit: { parry: false }, mesh: new THREE.Mesh(slagGeometry, slagMaterial),
        onUpdate: (q) => { if (Math.random() < 0.35) this.ctx.fx.burst(q.pos, { color: FIRE, count: 1, speed: 1, size: 0.16, seconds: 0.4 }); },
        onHit: (q) => { this.ctx.fx.explosion(q.pos, { color: FIRE, radius: 1.7, seconds: 0.35 }); this.ctx.audio.sfx('explosion', { at: q.pos, volume: 0.35, pitch: 1.4 }); this.blast(q.pos, 1.6, 0.6); if (Math.random() < 0.3) this.pool(this.arena.ground(q.pos), 1.5, 5); } });
      yield* this.hold(0.14);
    }
    yield* this.hold(1.2);
  }

  protected *surge(phase: number): Script {
    // The floor splits into slices of heat. Half of it stays safe, then the other half.
    const c = this.arena.centre, n = 6, turn = Math.random() * TAU;
    this.rig.pose(RAISE, 0.5); yield* this.hold(0.7); this.rig.pose(SMASH, 0.14, inCubic); yield 0.13;
    this.quake(this.feet(), 1.3);
    for (let round = 0; round < phase; round++) {
      for (let i = 0; i < n; i++) if ((i + round) % 2) for (const r of [6, 12.5, 19.5]) { if (r < this.arena.radius - 1) this.hazard(this.mine(this.arena.at(turn + (i / n) * TAU, r), r * 0.26 + 0.9, 1.3, 1, { boom: (p) => { this.ctx.fx.explosion(v3(p.x, p.y + 0.8, p.z), { color: FIRE, radius: r * 0.26 + 1, seconds: 0.5 }); this.ctx.audio.sfx('explosion', { at: p, volume: 0.4 }); } })); }
      yield* this.hold(1.55);
    }
    this.scorch(c, 6 + phase * 2, B.EMBER_ROCK);
  }

  /**
   * Come Down And Stay. He kneels and a sun forms over the arena. Hurting him while he prays shrinks it. When
   * it falls, the middle of the arena is gone: be at the edge, and jump the fire that follows.
   */
  protected *ultimate(): Script {
    const { ctx, arena } = this, c = arena.centre.clone(), pray = 7, start = this.hp;
    this.warp(c.clone()); this.rig.pose(KNEEL, 0.8); this.doorWant = 1; this.track = 1; this.aura.strength = 1.4;
    ctx.post.domain(0xff5a10, 0.8); ctx.audio.sfx('domain', { at: this.pos });
    const sun = new THREE.Mesh(sunGeometry, sunMaterial); sun.position.set(c.x, c.y + 19, c.z); sun.scale.setScalar(0.01); this.stage.add(sun);
    const full = arena.radius * 0.76, mark = this.zone(c, full, 'molten');
    let size = 1;
    try {
      yield* this.hold(0.6);
      for (let t = 0; t < pray;) {
        const dt = yield; t += dt; this.halt(dt);
        const hurt = Math.min(1, (start - this.hp) / (this.maxHp * 0.07)); size = 1 - hurt * 0.45;
        sun.scale.setScalar(5.2 * size * smooth(Math.min(1, t / 3.5))); sun.position.y = c.y + 19 + Math.sin(t * 2) * 0.3; sun.rotation.y += dt * 0.5;
        mark.radius = full * size; mark.power = 0.25 + 0.35 * (t / pray);
        sunMaterial.uniforms.uTime.value = ctx.time;
        if (Math.random() < dt * 14) { const p = arena.random(); ctx.fx.burst(v3(p.x, p.y + 0.4, p.z), { color: HOT, count: 2, speed: 7, size: 0.12, seconds: 1.4, dir: v3((c.x - p.x) * 0.04, 1, (c.z - p.z) * 0.04).normalize(), spread: 0.1, gravity: -3 }); }
        if (Math.random() < dt * 3) ctx.cam.shake(0.1);
      }
      this.rig.pose({ ...KNEEL, spine: [18, 0, 0], head: [-34, 0, 0], armL: [140, 0, -30], armR: [140, 0, 30], foreL: [20, 0, 0], foreR: [20, 0, 0] }, 0.4);
      ctx.audio.sfx('charge', { at: this.pos, pitch: 0.4 }); this.warnCircle(c, full * size, 1.5);
      yield* over(1.5, (k) => { sun.position.y = c.y + 19 * (1 - inCubic(k)) + 1; mark.power = 0.6 + 0.6 * k; sunMaterial.uniforms.uTime.value = ctx.time; });
      ctx.audio.sfx('nuke', { at: c }); ctx.post.flash(0xffe0a0, 1, 0.8); ctx.post.impact(1); ctx.cam.shake(1.4, 1.2); ctx.hitstop(0.1);
      ctx.fx.explosion(v3(c.x, c.y + 2, c.z), { color: FIRE, radius: full * size, seconds: 1.1 }); ctx.fx.explosion(v3(c.x, c.y + 2, c.z), { color: 0xfff0c0, radius: full * size * 0.6, seconds: 0.7 }); ctx.fx.smoke(c, { color: 0x3a1c10, count: 40, size: 4, seconds: 3, rise: 5 });
      sun.visible = false;
      if (arena.distance(this.target.pos) < mark.radius) this.target.takeDamage({ ...this.blow(2.3, { parry: false, push: 16, lift: 9, status: { kind: 'burn', seconds: 3, power: 4 } }, this.facing(this.target.pos)), kind: 'rite' });
      this.scorch(c, full * size, B.EMBER_ROCK); this.drop(mark);
      for (const wait of [0.3, 0.7, 0]) { this.hazard(this.wave(c, { radius: arena.radius, speed: 13, k: 0.9 })); yield* this.hold(wait); }
      this.steady = false; this.rig.pose(this.staggerPose, 0.6); ctx.post.domain(null);
      yield* this.hold(3.2);
    } finally { sun.removeFromParent(); ctx.post.domain(null); this.aura.strength = 0.8; this.onInterrupt(); }
  }

  // --- Look ---------------------------------------------------------------

  protected dress(dt: number) {
    const { door, hammer } = this.look, t = this.ctx.time;
    this.doorOpen += (this.doorWant - this.doorOpen) * (1 - Math.exp(-7 * dt)); door.rotation.y = this.doorOpen * 2.1;
    this.look.halo.rotation.z = Math.sin(t * 0.2) * 0.1;
    if (!this.hammerFree) {
      const h = this.rig.bone.handR; h.getWorldPosition(_a); _b.set(0, 0, -1).transformDirection(h.matrixWorld);
      // Held a third of the way up the shaft, with the bell never sinking through the floor.
      hammer.position.copy(_a).addScaledVector(_b, 0.35); hammer.quaternion.setFromUnitVectors(_y, _b);
      const low = this.arena.floor(this.pos.x, this.pos.z) + 0.55, top = hammer.position.y + _b.y * 1.62;
      if (top < low && this.alive) { _b.y += (low - top) / 1.62; hammer.quaternion.setFromUnitVectors(_y, _b.normalize()); }
    }
    hammer.visible = this.root.visible && this.skin.u.uDissolve.value < 0.5;
    hammer.updateMatrixWorld(true);
    if (!this.alive || !dt) return;
    if ((this.smoke -= dt) <= 0) { this.smoke = 0.16; const v = this.look.vents[Math.floor(Math.random() * 3)].getWorldPosition(_a); this.ctx.fx.smoke(v, { color: 0x181214, count: 1, size: 1, seconds: 2, rise: 2.4 }); if (Math.random() < 0.3 * this.phase) this.ctx.fx.burst(v, { color: FIRE, count: 2, speed: 2.4, size: 0.09, seconds: 1.3, gravity: -1 }); }
    // Every footfall is felt.
    this.step += Math.hypot(this.vel.x, this.vel.z) * dt;
    if (this.step > 2.1 && this.onGround) { this.step = 0; this.ctx.audio.sfx('hitHeavy', { at: this.pos, pitch: 0.4, volume: 0.35 }); this.ctx.cam.shake(0.07); }
  }
}
const _a = v3(), _b = v3(), _y = v3(0, 1, 0);
const slagGeometry = new THREE.IcosahedronGeometry(0.34, 0), slagMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(FIRE).multiplyScalar(1.6) });
const sunGeometry = new THREE.IcosahedronGeometry(1, 5);
/** The sun he asked for: an eaten one, black veins over boiling gold. */
const sunMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vV; uniform float uTime;
    float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main() {
      float n = n3(vP * 3.0 + uTime * 0.4) * 0.6 + n3(vP * 7.0 - uTime * 0.7) * 0.4, v = smoothstep(0.03, 0.12, abs(n - 0.5));
      float rim = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
      vec3 c = mix(vec3(0.05, 0.0, 0.0), vec3(1.9, 0.9, 0.2), v * (0.35 + n)) + vec3(1.6, 0.5, 0.1) * pow(rim, 2.0);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
