import * as THREE from 'three';
import type { Ctx, Element, GarbId, HeroAnim, HeroApi, HeroMotion, WeaponId } from '../core/contract';
import { itemMaterial } from '../materials';
import { Aura, chestFlame, CHEST_WOUND, handFlame, type Flames } from '../models/aura';
import { bodyModel } from '../models/body';
import { Figure } from '../models/figure';
import type { GaitInput } from '../models/gait';
import { dressed, GARB_LOOKS } from '../models/garbs';
import { garbIcon } from '../models/mannequin';
import { BONE } from '../models/skeleton';
import type { ArmId } from '../models/weapons';
import { isFlat, itemGeometry } from '../rpg/icons';
import { HERO_LOOK } from './look';
import { FirstPersonView } from './view';

const PICK = 'gravepick';
/** Moves that turn the body to where the player looks. Everything else lets it face where it runs. */
const AIMED = /^(slash|heavy|air|plunge|guard|parry|dashSlash|execute|cast|interact)/;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const _m = new THREE.Matrix4(), _velocity = new THREE.Vector3();

export class Hero implements HeroApi {
  private body = new Figure(HERO_LOOK);
  private view = new FirstPersonView();
  private aura = new Aura(this.body);
  private chest = chestFlame();
  private flames: Record<'L' | 'R', Flames> = { L: handFlame(), R: handFlame() };
  readonly root: THREE.Object3D = this.body.root;

  private first = true;
  private weapon: WeaponId | null = null;
  private enchant: Element | null = null;
  private level = 0;
  private garb: GarbId = 'grave-coat';
  /** What the garb's lights head for, and the blaze of a proud moment. */
  private lamps = 0;
  private pride = 0;
  private armed: ArmId | null = null;
  private block: number | null = null;
  private blockMaterial = itemMaterial();
  private blocks: THREE.Mesh[];

  private yaw = 0;
  private fierce = 0;
  private flash = 0;
  private glow = 0;
  private gait: GaitInput = { speed: 0, dirX: 0, dirZ: 1, vy: 0, onGround: true, sneaking: false, sprinting: false, swimming: false, flying: false, alert: false, time: 0 };
  private dir = { aim: 0, lookYaw: 0, lookPitch: 0, slouch: 0, steering: false };

  constructor(private ctx: Ctx) {
    ctx.scene.add(this.root);
    this.root.add(this.flames.L.mesh, this.flames.R.mesh, this.chest.mesh);
    this.chest.mesh.matrixAutoUpdate = false;
    this.blocks = [this.body, this.view.figure].map((f) => {
      const b = new THREE.Mesh(itemGeometry(1), this.blockMaterial);
      b.visible = false;
      f.root.add(b);
      return b;
    });
  }

  get current() { return this.body.animator.current as HeroAnim | null; }

  play(anim: HeroAnim, o: { speed?: number; onHit?: () => void } = {}) {
    this.view.play();
    if (anim === 'hurt') this.flash = 1;
    if (AIMED.test(anim) && anim !== 'interact') this.fierce = 4;
    return this.body.play(anim, o);
  }
  stop(anim?: HeroAnim) { if (!anim || anim === this.current) this.body.animator.stop(); }

  setWeapon(id: WeaponId | null, enchant: Element | null, level = 0) { this.weapon = id; this.enchant = enchant; this.level = level; this.arm(id); }
  setGarb(id: GarbId) {
    if (id === this.garb) return;
    this.garb = id;
    for (const f of [this.body, this.view.figure]) { f.dress(dressed(HERO_LOOK, id)); f.uniforms.uTint.value.set(GARB_LOOKS[id].light); }
  }
  setGarbGlow(v: number) { this.lamps = v; }

  /**
   * Builds the body, arms and picture of one owned garb that does not have them yet. Each takes 10 to 40 ms,
   * so this runs only while the game stands still (title, pause, bag), and putting a garb on later costs nothing.
   */
  prepare() {
    const owned = this.ctx.rpg.garbs;
    if (owned.size === this.tailored.size) return;
    for (const id of owned) {
      if (this.tailored.has(id)) continue;
      const look = dressed(HERO_LOOK, id), stage = this.stage++;
      if (stage === 0) bodyModel(look);
      else if (stage === 1) bodyModel(look, true);
      else { garbIcon(id); this.tailored.add(id); this.stage = 0; }
      return;
    }
  }
  private tailored = new Set<GarbId>();
  private stage = 0;
  flare() { this.pride = 1; }
  private arm(id: ArmId | null) {
    this.armed = id;
    for (const f of [this.body, this.view.figure]) f.setWeapon(id, this.enchant, this.level);
    this.carry();
  }
  setBlock(id: number | null) {
    this.block = id;
    for (const [i, f] of [this.body, this.view.figure].entries()) {
      const b = this.blocks[i];
      b.visible = id !== null;
      f.prop = id === null ? null : b;
      if (id === null) continue;
      b.geometry = itemGeometry(id);
      b.scale.setScalar(isFlat(id) ? 0.24 : 0.15);
      b.rotation.set(0.08, 0.6, 0);
    }
    this.carry();
  }
  private carry() { if (this.block !== null && !this.armed) this.body.animator.style = 'block'; else if (!this.armed) this.body.animator.style = 'unarmed'; }

  setAura(color: number, intensity: number) { this.aura.set(color, intensity); this.view.aura.set(color, intensity * 0.35); }
  setView(first: boolean) { this.first = first; }

  hand(side: 'L' | 'R', out: THREE.Vector3) { return this.first ? this.view.hand(side, out, this.ctx.camera) : this.body.hand(side, out); }
  blade(base: THREE.Vector3, tip: THREE.Vector3) { if (this.first) this.view.blade(base, tip, this.ctx.camera); else this.body.blade(base, tip); }

  update(dt: number, m: HeroMotion) {
    const { ctx, body, gait: g, dir: d } = this, a = body.animator;
    const holds: ArmId | null = this.weapon ?? (ctx.rpg.heldDef?.id === PICK ? PICK : null);
    if (holds !== this.armed) this.arm(holds);
    a.waiting = ctx.rites.charge > 0;
    this.fierce = Math.max(0, this.fierce - dt);

    const locked = !!ctx.combat.lockOn, moving = m.speed > 0.4, heading = m.yaw - Math.atan2(m.move.x, m.move.y), steering = moving && m.move.lengthSq() > 0;
    this.face(dt, m, locked, steering, heading);
    const relative = heading - this.yaw;
    if (steering) { g.dirX = -Math.sin(relative); g.dirZ = Math.cos(relative); } else if (!moving) { g.dirX = 0; g.dirZ = 1; }
    g.speed = m.speed; g.vy = m.vy; g.onGround = m.onGround; g.sneaking = m.sneaking; g.sprinting = m.sprinting; g.swimming = m.swimming; g.flying = m.flying;
    g.stride = m.stride; g.time = m.time; g.alert = locked || this.fierce > 0 || ctx.combat.inCombat;
    const off = wrap(m.yaw - this.yaw), seen = Math.abs(off) < 1.9 ? 1 : 0;
    d.lookYaw += (THREE.MathUtils.clamp(off, -1.1, 1.1) * seen - d.lookYaw) * (1 - Math.exp(-dt * 10));
    d.lookPitch = m.pitch * seen;
    d.aim = a.current && AIMED.test(a.current) ? m.pitch * 0.8 : 0;
    d.steering = steering;

    this.root.position.copy(m.pos);
    this.root.rotation.y = this.yaw;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.pride = Math.max(0, this.pride - dt * 0.9);
    const pride = this.pride * this.pride, tint = body.uniforms.uTintGlow, lamps = tint.value + (this.lamps + pride * 0.8 - tint.value) * (1 - Math.exp(-dt * 10));
    for (const f of [body, this.view.figure]) {
      f.uniforms.uTintGlow.value = lamps;
      if (f.weapon) f.weapon.blaze = pride * 1.6;
      f.uniforms.uLight.value.copy(m.light); f.uniforms.uFlash.value = this.flash;
    }
    (this.blockMaterial.uniforms.uLightColor.value as THREE.Color).copy(m.light);
    body.setVisible(!this.first);
    body.update(dt, g, d);
    _velocity.set(-Math.sin(heading) * m.speed * +steering, m.vy, -Math.cos(heading) * m.speed * +steering);
    this.burn(dt, _velocity);
    if (this.first) this.view.update(dt, m, a, a.style);
  }

  private face(dt: number, m: HeroMotion, locked: boolean, steering: boolean, heading: number) {
    const anim = this.current, aimed = !!anim && AIMED.test(anim), dashing = anim === 'dash';
    if (dashing && steering) { this.yaw = heading; return; }
    let want = this.yaw, speed = 11;
    if (this.first || aimed || locked) { want = m.yaw; speed = aimed ? 30 : 16; } else if (steering && anim !== 'death') want = heading;
    this.yaw = wrap(this.yaw + wrap(want - this.yaw) * (1 - Math.exp(-dt * speed)));
  }

  /** Aura, chest flame and the fire in casting hands. */
  private burn(dt: number, velocity: THREE.Vector3) {
    const a = this.body.animator, lit = a.current ? a.clip?.def.glow : undefined;
    this.glow += ((lit ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * (lit ? 14 : 7)));
    for (const side of ['L', 'R'] as const) {
      const on = lit === side || lit === 'both' ? this.glow : 0, mine = this.flames[side], near = this.view.flames[side];
      mine.power = this.first ? 0 : on; near.power = on;
      mine.color.copy(this.aura.color); near.color.copy(this.aura.color);
      if (on > 0) { this.body.hand(side, mine.mesh.position); this.root.worldToLocal(mine.mesh.position); }
    }
    this.aura.update(dt, velocity);
    this.view.aura.update(dt);
    this.chest.drift.copy(velocity).multiplyScalar(0.5);
    this.body.skeleton.matrix(BONE.chest, _m);
    this.chest.mesh.matrix.copy(_m).setPosition(_velocity.copy(CHEST_WOUND).applyMatrix4(_m));
    this.chest.power = this.first ? 0 : 1;
    if (this.first) this.aura.hide();
  }

  renderView(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) { if (this.first) this.view.render(r, camera); }
}
