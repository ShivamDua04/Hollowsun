import * as THREE from 'three';
import { rng } from '../noise';
import type { Ctx, Element, HeroAnim, HeroApi, HeroMotion, WeaponId } from '../core/contract';
import { itemGeometry, isFlat } from '../rpg/icons';
import { itemMaterial } from '../materials';

type Side = 'right' | 'left' | 'top' | 'bottom' | 'front' | 'back';
type Paint = (ctx: CanvasRenderingContext2D, side: Side, w: number, h: number) => void;

const SKIN = '#e0ac84', HAIR = '#4a2f1d', SHIRT = '#2f8fd8', TROUSERS = '#39427e', SHOES = '#33343c';
const PX = 16; // skin pixels per block, roughly

/** Box part whose origin sits at the joint, with a small pixel-art texture on every side. */
function part(w: number, h: number, d: number, paint: Paint, seed: number, pivotTop = true): THREE.Mesh {
  const sides: Side[] = ['right', 'left', 'top', 'bottom', 'front', 'back'];
  const r = rng(seed);
  const mats = sides.map((side) => {
    const horizontal = side === 'top' || side === 'bottom';
    const pw = Math.round((side === 'right' || side === 'left' ? d : w) * PX), ph = Math.round((horizontal ? d : h) * PX);
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    const ctx = c.getContext('2d')!;
    paint(ctx, side, pw, ph);
    // Slight per-pixel variation matches the look of the blocks.
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.07})`;
      ctx.fillRect(x, y, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map: t });
  });
  const g = new THREE.BoxGeometry(w, h, d);
  if (pivotTop) g.translate(0, -h / 2, 0); else g.translate(0, h / 2, 0);
  const m = new THREE.Mesh(g, mats);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const fill = (ctx: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

const paintHead: Paint = (ctx, side, w, h) => {
  fill(ctx, SKIN, 0, 0, w, h);
  if (side === 'top' || side === 'back') fill(ctx, HAIR, 0, 0, w, side === 'top' ? h : h - 2);
  else if (side === 'left' || side === 'right') {
    fill(ctx, HAIR, 0, 0, w, 3);
    fill(ctx, HAIR, side === 'right' ? 0 : w - 3, 0, 3, h - 2);
  } else if (side === 'front') {
    fill(ctx, HAIR, 0, 0, w, 2); fill(ctx, HAIR, 0, 0, 1, 4); fill(ctx, HAIR, w - 1, 0, 1, 4);
    fill(ctx, '#ffffff', 1, 4, 2, 1); fill(ctx, '#ffffff', w - 3, 4, 2, 1);
    fill(ctx, '#2c5a9c', 2, 4, 1, 1); fill(ctx, '#2c5a9c', w - 3, 4, 1, 1);
    fill(ctx, '#c98f69', 3, 5, w - 6, 1); fill(ctx, '#8f4f3c', 3, 6, w - 6, 1);
  }
};
const paintBody: Paint = (ctx, side, w, h) => {
  fill(ctx, SHIRT, 0, 0, w, h);
  if (side === 'front') { fill(ctx, SKIN, w / 2 - 1, 0, 2, 1); fill(ctx, '#f4f6f8', 0, 4, w, 2); }
  if (side === 'back' || side === 'left' || side === 'right') fill(ctx, '#f4f6f8', 0, 4, w, 2);
  if (side !== 'top') fill(ctx, '#23252d', 0, h - 1, w, 1);
};
const paintArm: Paint = (ctx, side, w, h) => {
  fill(ctx, SKIN, 0, 0, w, h);
  if (side === 'top') fill(ctx, SHIRT, 0, 0, w, h);
  else if (side !== 'bottom') { fill(ctx, SHIRT, 0, 0, w, 4); fill(ctx, '#2473b2', 0, 4, w, 1); }
};
const paintLeg: Paint = (ctx, side, w, h) => {
  fill(ctx, side === 'bottom' ? SHOES : TROUSERS, 0, 0, w, h);
  if (side !== 'top' && side !== 'bottom') fill(ctx, SHOES, 0, h - 2, w, 2);
};

/** Blocky character, 1.8 blocks tall, animated from the player's movement. */
class Avatar {
  readonly root = new THREE.Group();
  readonly hand = new THREE.Group();
  private body = part(0.5, 0.68, 0.26, paintBody, 1, false);
  private head = part(0.5, 0.5, 0.5, paintHead, 2, false);
  private armL = part(0.24, 0.68, 0.24, paintArm, 3);
  private armR = part(0.24, 0.68, 0.24, paintArm, 4);
  private legL = part(0.245, 0.7, 0.25, paintLeg, 6);
  private legR = part(0.245, 0.7, 0.25, paintLeg, 7);
  private materials: THREE.MeshLambertMaterial[] = [];
  private bodyYaw = 0;
  private air = 0;

  constructor() {
    this.legL.position.set(-0.125, 0.7, 0);
    this.legR.position.set(0.125, 0.7, 0);
    this.body.position.y = 0.68;
    this.armL.position.set(-0.375, 1.34, 0);
    this.armR.position.set(0.375, 1.34, 0);
    this.head.position.y = 1.36;
    this.hand.position.set(0, -0.68, -0.16);
    this.hand.scale.setScalar(0.32);
    this.armR.add(this.hand);
    this.root.add(this.legL, this.legR, this.body, this.armL, this.armR, this.head);
    // The model faces -Z like the camera, but box "front" is +Z.
    for (const m of [this.legL, this.legR, this.body, this.armL, this.armR, this.head]) {
      m.geometry.rotateY(Math.PI);
      this.materials.push(...(m.material as THREE.MeshLambertMaterial[]));
    }
  }

  /** In first person only the shadow stays visible. */
  setVisible(visible: boolean) {
    for (const m of this.materials) m.colorWrite = m.depthWrite = visible;
    this.hand.visible = visible;
  }

  update(dt: number, s: {
    pos: THREE.Vector3; yaw: number; pitch: number; stride: number; walk: number; onGround: boolean;
    sneaking: boolean; swimming: boolean; flying: boolean; swing: number; holding: boolean; light: number; time: number;
  }) {
    this.root.position.copy(s.pos);
    // The body lags behind the head, then catches up while walking.
    let d = s.yaw - this.bodyYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const limit = 0.7;
    if (Math.abs(d) > limit) this.bodyYaw += d - Math.sign(d) * limit;
    this.bodyYaw += d * (1 - Math.exp(-dt * (s.walk > 0.1 || s.swing > 0 ? 9 : 0.6)));
    this.root.rotation.y = this.bodyYaw;
    this.head.rotation.order = 'YXZ';
    this.head.rotation.y = Math.atan2(Math.sin(s.yaw - this.bodyYaw), Math.cos(s.yaw - this.bodyYaw));
    this.head.rotation.x = s.pitch * 0.85;

    this.air += ((s.onGround ? 0 : 1) - this.air) * (1 - Math.exp(-dt * 9));
    const paddle = s.swimming ? Math.sin(s.time * 6) * 0.6 : 0;
    const gait = Math.sin(s.stride * 2.3) * s.walk * 0.85 + paddle;
    const breathe = Math.sin(s.time * 1.7) * 0.03;
    this.legL.rotation.x = gait + this.air * 0.35;
    this.legR.rotation.x = -gait - this.air * 0.25;
    this.armL.rotation.x = -gait * 0.9 - this.air * (s.flying ? 0.2 : 0.6);
    this.armR.rotation.x = gait * 0.9 * (s.holding ? 0.5 : 1) + (s.holding ? 0.32 : 0) + this.air * (s.flying ? 0.2 : 0.5) + Math.sin(s.swing * Math.PI) * 1.5;
    this.armR.rotation.y = -Math.sin(s.swing * Math.PI) * 0.35;
    this.armL.rotation.z = -0.04 - breathe - this.air * 0.22;
    this.armR.rotation.z = 0.04 + breathe + this.air * 0.22;

    const crouch = s.sneaking ? 1 : 0;
    this.body.rotation.x = -crouch * 0.42;
    this.body.position.set(0, 0.68 - crouch * 0.08, crouch * 0.22);
    this.head.position.set(0, 1.36 - crouch * 0.2, -crouch * 0.06);
    this.armL.position.y = this.armR.position.y = 1.34 - crouch * 0.18;
    this.armL.position.z = this.armR.position.z = -crouch * 0.02;
    this.legL.position.z = this.legR.position.z = crouch * 0.2;
    for (const m of this.materials) m.color.setScalar(s.light);
  }
}

/** STUB: the old blocky character behind the HeroApi. Owned by the hero agent. */
export class Hero implements HeroApi {
  private avatar = new Avatar();
  readonly root = this.avatar.root;
  current: HeroAnim | null = null;
  private left = 0; private length = 1; private hit: (() => void) | null = null;
  private first = true;
  private block = new THREE.Mesh(itemGeometry(1), itemMaterial());
  private sword = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.12), new THREE.MeshBasicMaterial({ color: 0xd8d8e0 }));
  private overlay = new THREE.Scene();
  private overlayCam = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  private view = new THREE.Group();

  constructor(private ctx: Ctx) {
    ctx.scene.add(this.root);
    this.block.visible = false;
    this.sword.position.set(0.5, -0.2, -0.9);
    this.view.add(this.sword);
    this.overlay.add(this.view);
  }
  play(anim: HeroAnim, o: { speed?: number; onHit?: () => void } = {}) {
    this.current = anim; this.length = this.left = 0.35 / (o.speed ?? 1); this.hit = o.onHit ?? null;
    return this.length;
  }
  stop() { this.current = null; this.left = 0; }
  setWeapon(id: WeaponId | null, _e: Element | null) { this.sword.visible = !!id; }
  setBlock(id: number | null) {
    this.block.visible = id !== null;
    if (id !== null) { this.block.geometry = itemGeometry(id); this.block.scale.setScalar(isFlat(id) ? 0.38 : 0.29); this.block.position.set(0.74, -0.58, -1.2); this.block.rotation.set(0.06, 0.6, 0); this.view.add(this.block); }
  }
  setAura(_c: number, _i: number) {}
  setView(first: boolean) { this.first = first; }
  hand(side: 'L' | 'R', out: THREE.Vector3) {
    const y = this.root.rotation.y, s = side === 'R' ? 0.4 : -0.4;
    return out.set(this.root.position.x + Math.cos(y) * s - Math.sin(y) * 0.4, this.root.position.y + 1.2, this.root.position.z - Math.sin(y) * s - Math.cos(y) * 0.4);
  }
  blade(base: THREE.Vector3, tip: THREE.Vector3) { this.hand('R', base); tip.copy(base).add(new THREE.Vector3(-Math.sin(this.root.rotation.y), 0.4, -Math.cos(this.root.rotation.y))); }
  update(dt: number, m: HeroMotion) {
    if (this.left > 0) {
      const before = this.left;
      this.left -= dt;
      if (before > this.length * 0.6 && this.left <= this.length * 0.6) { this.hit?.(); this.hit = null; }
      if (this.left <= 0) this.current = null;
    }
    const swing = Math.max(0, this.left / this.length);
    this.avatar.setVisible(!this.first);
    this.avatar.update(dt, { pos: m.pos, yaw: m.yaw, pitch: m.pitch, stride: m.stride, walk: m.walk, onGround: m.onGround, sneaking: m.sneaking, swimming: m.swimming, flying: m.flying, swing, holding: true, light: Math.max(m.light.r, m.light.g), time: m.time });
    this.view.rotation.set(-Math.sin(swing * Math.PI) * 0.7, Math.sin(swing * Math.PI) * 0.4, 0);
  }
  renderView(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (!this.first) return;
    this.overlayCam.aspect = camera.aspect; this.overlayCam.updateProjectionMatrix();
    r.clearDepth();
    r.render(this.overlay, this.overlayCam);
    void this.ctx;
  }
}
