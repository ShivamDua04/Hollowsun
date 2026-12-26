import * as THREE from 'three';
import { WEAPON_CLASS, type Element, type HumanoidAnim, type WeaponId } from '../core/contract';
import { Animator } from './animator';
import { bodyModel } from './body';
import { Cloth } from './cloth';
import { faceTexture } from './face';
import type { GaitInput } from './gait';
import type { HeroLook } from './parts';
import { P, type Pose } from './pose';
import { BONE, DIM, PoseSkeleton } from './skeleton';
import { Solver } from './solve';
import { bodyMaterial, inkMaterial, toonUniforms, type ToonUniforms } from './toon';
import { makeWeapon, type ArmId, type WeaponModel } from './weapons';

/** Height the shared rig is modelled at. */
export const RIG_HEIGHT = 1.8;
const _s = new THREE.Vector3(), _tip = new THREE.Vector3();

export interface Direction { aim: number; lookYaw: number; lookPitch: number; slouch: number; steering: boolean }

/**
 * A complete anime figure: one skinned body mesh, its ink line, a weapon, cloth and animation.
 * Two draw calls for the body and two for a weapon, whatever it wears.
 */
export class Figure {
  readonly root = new THREE.Group();
  readonly uniforms: ToonUniforms;
  skeleton!: PoseSkeleton;
  readonly animator = new Animator();
  cloth!: Cloth;
  solver!: Solver;
  weapon: WeaponModel | null = null;
  /** Something else held in the right hand, such as a block. */
  prop: THREE.Object3D | null = null;
  /** 1..1.2, blades lengthen while they move fast. */
  smear = 1;
  readonly body: THREE.SkinnedMesh;
  private ink: THREE.SkinnedMesh;
  /** Everything that moves with the skeleton, so new clothes can be put on all of it. */
  private worn: THREE.SkinnedMesh[] = [];
  private materials: THREE.ShaderMaterial[];
  private blinkAt = Math.random() * 4;
  private lastTip = new THREE.Vector3();
  private visible = true;

  /** `armsOnly` builds just the sleeves and hands, for the first-person view. */
  constructor(public look: HeroLook, private armsOnly = false) {
    const model = this.fit(look);
    this.uniforms = toonUniforms(faceTexture(look, look.chosen), look.chosen ? 0xd8b4c4 : 0xb9a8c8);
    this.materials = [bodyMaterial(this.uniforms), inkMaterial(this.uniforms)];
    [this.body, this.ink] = this.materials.map((m) => this.skinned(model.geometry, m));
    this.body.castShadow = true;
    this.root.add(this.body, this.ink);
    this.root.scale.setScalar(look.height / RIG_HEIGHT);
  }

  private fit(look: HeroLook) {
    const model = bodyModel(look, this.armsOnly);
    this.skeleton = new PoseSkeleton(model.rig);
    this.solver = new Solver(this.skeleton);
    this.cloth = new Cloth(this.skeleton);
    return model;
  }

  /** Changes clothes on the spot. Pose, weapon and light carry on as they were. */
  dress(look: HeroLook) {
    const old = this.skeleton, { geometry } = this.fit(look);
    this.look = look;
    for (const m of this.worn) { m.geometry = geometry; m.bind(this.skeleton, m.bindMatrix); }
    old.dispose();
    // The game may be paused behind a panel, so the new clothes take the old pose at once.
    this.skeleton.copyPose(old);
    this.root.updateWorldMatrix(true, false);
    this.cloth.update(0, this.root.matrixWorld, 0);
    this.skeleton.flush();
  }

  /** Another mesh that moves with the body, such as an aura shell. */
  skinned(g: THREE.BufferGeometry, m: THREE.Material): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(g, m);
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.9);
    this.worn.push(mesh);
    return mesh;
  }

  setWeapon(id: ArmId | null, enchant: Element | null, level = 0) {
    this.weapon?.dispose();
    this.weapon = id ? makeWeapon(id, enchant, this.uniforms, level) : null;
    this.animator.style = id === null ? 'unarmed' : id === 'gravepick' ? 'katana' : WEAPON_CLASS[id as WeaponId];
    if (!this.weapon) return;
    for (const o of [this.weapon.root, this.weapon.offhand]) if (o) { o.matrixAutoUpdate = false; this.root.add(o); }
  }

  play(anim: HumanoidAnim, o?: { speed?: number; loop?: boolean; onHit?: () => void }) { return this.animator.play(anim, o); }

  /** Hides everything but the shadow, for first person. */
  setVisible(v: boolean) {
    if (v === this.visible) return;
    this.visible = v;
    this.applyVisible();
  }
  private applyVisible() {
    this.materials[0].colorWrite = this.materials[0].depthWrite = this.visible;
    this.ink.visible = this.visible;
    for (const o of [this.weapon?.root, this.weapon?.offhand]) if (o) for (const c of o.children) { const m = (c as THREE.Mesh).material as THREE.Material; if (c.castShadow) m.colorWrite = m.depthWrite = this.visible; else c.visible = this.visible; }
    if (this.prop) this.prop.visible = this.visible;
  }

  update(dt: number, g: GaitInput, d: Direction) {
    const a = this.animator, p = a.pose;
    a.update(dt, g, d.slouch, d.steering);
    p[P.head] -= d.lookPitch * 0.7; p[P.head + 1] += d.lookYaw;
    // Nothing sinks through the floor.
    if (g.onGround) for (const f of [P.footL, P.footR]) p[f + 1] = Math.max(-0.03, p[f + 1]);
    this.solver.body(p, d.aim);
    this.root.updateWorldMatrix(true, false);
    this.cloth.update(dt, this.root.matrixWorld, g.time);
    this.skeleton.flush();
    this.hold(dt, a.stowed);

    this.blinkAt -= dt;
    if (this.blinkAt < -0.13) this.blinkAt = 1.8 + Math.random() * 3.6;
    this.uniforms.uBlink.value = this.look.blind || this.blinkAt < 0 || (a.current === 'death' && a.u > 0.6) ? 1 : 0;
  }

  /** First person: only the arms, hanging from shoulders the caller placed through the chest bone and `solver.frame`. */
  updateArms(dt: number, p: Pose, time: number, stowed: boolean) {
    this.solver.arms(p, 0.12);
    this.root.updateWorldMatrix(true, false);
    this.cloth.update(dt, this.root.matrixWorld, time);
    this.skeleton.flush();
    this.hold(dt, stowed);
  }

  /** Puts the weapon in the hands; quick swings stretch it a little, like a smear frame. */
  private hold(dt: number, stowed: boolean) {
    const s = this.solver, w = this.weapon;
    if (w) {
      _tip.set(0, w.tip, 0).applyQuaternion(s.weaponQ).add(s.weaponP);
      if (dt > 0) {
        const speed = Math.min(60, _tip.distanceTo(this.lastTip) / dt);
        const want = 1 + Math.max(0, Math.min(0.2, (speed - 14) * 0.008));
        this.smear += (want - this.smear) * (1 - Math.exp(-dt * 40));
        this.lastTip.copy(_tip);
      }
      w.root.matrix.compose(s.weaponP, s.weaponQ, _s.set(1, this.smear, 1));
      w.root.visible = !stowed;
      if (w.offhand) { w.offhand.matrix.compose(s.offhandP, s.offhandQ, _s.set(1, this.smear, 1)); w.offhand.visible = !stowed; }
      if (!this.visible) this.applyVisible();
    }
    if (this.prop) {
      // Floats just above the open palm.
      this.prop.position.set(0, 0.15, 0).add(s.weaponP);
      this.prop.position.z -= 0.05;
    }
  }

  /** World position of the middle of a fist. */
  hand(side: 'L' | 'R', out: THREE.Vector3) {
    const h = side === 'R' ? BONE.handR : BONE.handL;
    out.set(side === 'R' ? -DIM.gripX : DIM.gripX, 0, DIM.gripZ).applyQuaternion(this.skeleton.q[h]).add(this.skeleton.p[h]);
    return out.applyMatrix4(this.root.matrixWorld);
  }
  /** World segment of the cutting part; without a weapon it runs along the clawed hand. */
  blade(base: THREE.Vector3, tip: THREE.Vector3) {
    const s = this.solver, w = this.weapon;
    if (w) {
      base.set(0, w.base, 0).applyQuaternion(s.weaponQ).add(s.weaponP); tip.set(0, w.tip * this.smear, 0).applyQuaternion(s.weaponQ).add(s.weaponP);
    } else {
      const lead = this.animator.current === 'slash2' ? BONE.handL : BONE.handR, q = this.skeleton.q[lead], p = this.skeleton.p[lead];
      base.set(0, 0, -0.03).applyQuaternion(q).add(p); tip.set(0, 0, -0.3).applyQuaternion(q).add(p);
    }
    base.applyMatrix4(this.root.matrixWorld); tip.applyMatrix4(this.root.matrixWorld);
  }
  /** World transform of a bone, for things worn on the body. */
  bone(i: number, out: THREE.Matrix4) { return this.skeleton.matrix(i, out).premultiply(this.root.matrixWorld); }

  dispose() {
    this.weapon?.dispose();
    for (const m of this.materials) m.dispose();
    this.skeleton.dispose();
    this.root.removeFromParent();
  }
}
