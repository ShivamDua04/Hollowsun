import * as THREE from 'three';
import { rng } from './noise';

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
export class Avatar {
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
