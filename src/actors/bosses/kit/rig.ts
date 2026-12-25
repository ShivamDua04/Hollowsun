import * as THREE from 'three';
import { smooth, type Ease } from './script';

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
export type Bone = (typeof BONES)[number];
type Angles = [x: number, y: number, z: number];
/**
 * Bone angles in degrees. Limbs hang down at zero. Positive x raises an arm or thigh forward, bends an
 * elbow, leans the back backwards. Knees bend with negative x. Positive z moves a limb to the right.
 * `drop` lowers the hips, `lean` moves them [right, forward], both in units of leg length.
 */
export type Pose = { [B in Bone]?: Angles } & { drop?: number; lean?: [number, number] };

export interface Build {
  /** Heights and lengths in blocks. */
  hip: number; spine: number; chest: number; neck: number; shoulder: number; shoulderY: number; arm: number; fore: number; hipWidth: number; thigh: number; shin: number;
}

const D = Math.PI / 180, _e = new THREE.Euler(), _q = new THREE.Quaternion();

/** Swaps left and right, so every one-sided pose is written once. */
export function mirror(p: Pose): Pose {
  const out: Pose = { drop: p.drop, lean: p.lean && [-p.lean[0], p.lean[1]] };
  for (const b of BONES) {
    const v = p[b];
    if (v) out[(b.endsWith('L') ? b.slice(0, -1) + 'R' : b.endsWith('R') ? b.slice(0, -1) + 'L' : b) as Bone] = [v[0], -v[1], -v[2]];
  }
  return out;
}

/** Skeleton of plain objects with pose tweening, a walk cycle, breathing and head tracking on top. */
export class Rig {
  readonly root = new THREE.Group();
  readonly bone = {} as Record<Bone, THREE.Object3D>;
  /** 0..1, strength of idle breathing. */
  breath = 1;
  /** Extra head turn towards the target, radians. */
  look = 0; lookUp = 0;
  private from = {} as Record<Bone, THREE.Quaternion>; private to = {} as Record<Bone, THREE.Quaternion>; private now = {} as Record<Bone, THREE.Quaternion>;
  private drop = [0, 0, 0]; private lean = [0, 0, 0, 0, 0, 0];
  private t = 1; private length = 1; private ease: Ease = smooth;
  private stride = 0; private walk = 0;
  private stance: Pose = {};

  constructor(readonly build: Build) {
    for (const b of BONES) { this.bone[b] = new THREE.Object3D(); this.bone[b].name = b; this.from[b] = new THREE.Quaternion(); this.to[b] = new THREE.Quaternion(); this.now[b] = new THREE.Quaternion(); }
    const { bone: o, build: k } = this, put = (b: Bone, parent: THREE.Object3D, x: number, y: number) => { parent.add(o[b]); o[b].position.set(x, y, 0); };
    put('hips', this.root, 0, k.hip); put('spine', o.hips, 0, 0); put('chest', o.spine, 0, k.spine); put('neck', o.chest, 0, k.chest); put('head', o.neck, 0, k.neck);
    for (const [s, x] of [['L', -1], ['R', 1]] as const) {
      put(`arm${s}`, o.chest, x * k.shoulder, k.shoulderY); put(`fore${s}`, o[`arm${s}`], 0, -k.arm); put(`hand${s}`, o[`fore${s}`], 0, -k.fore);
      put(`leg${s}`, o.hips, x * k.hipWidth, 0); put(`shin${s}`, o[`leg${s}`], 0, -k.thigh); put(`foot${s}`, o[`shin${s}`], 0, -k.shin);
    }
  }

  /** The pose everything returns to. */
  rest(p: Pose, seconds = 0.4) { this.stance = p; this.pose({}, seconds); }
  /** Tweens to a pose. Bones it does not mention go to the stance. */
  pose(p: Pose, seconds = 0.25, ease: Ease = smooth) {
    for (const b of BONES) {
      const v = p[b] ?? this.stance[b] ?? [0, 0, 0];
      this.from[b].copy(this.now[b]);
      this.to[b].setFromEuler(_e.set(v[0] * D, v[1] * D, v[2] * D));
    }
    this.drop = [this.drop[2], p.drop ?? this.stance.drop ?? 0, this.drop[2]];
    const l = p.lean ?? this.stance.lean ?? [0, 0];
    this.lean = [this.lean[4], this.lean[5], l[0], l[1], this.lean[4], this.lean[5]];
    this.t = 0; this.length = Math.max(0.001, seconds); this.ease = ease;
  }

  /** `speed` is ground speed in blocks per second. */
  update(dt: number, time: number, speed: number) {
    const o = this.bone, k = this.build;
    this.t = Math.min(1, this.t + dt / this.length);
    const e = this.ease(this.t);
    for (const b of BONES) { this.now[b].slerpQuaternions(this.from[b], this.to[b], e); o[b].quaternion.copy(this.now[b]); }
    this.drop[2] = THREE.MathUtils.lerp(this.drop[0], this.drop[1], e);
    this.lean[4] = THREE.MathUtils.lerp(this.lean[0], this.lean[2], e); this.lean[5] = THREE.MathUtils.lerp(this.lean[1], this.lean[3], e);

    const leg = k.thigh + k.shin;
    this.walk += (Math.min(1, speed / 3.5) - this.walk) * (1 - Math.exp(-10 * dt));
    this.stride += (speed * dt * 2.1) / leg;
    const s = Math.sin(this.stride), c = Math.cos(this.stride), w = this.walk;
    if (w > 0.01) {
      this.turn('legL', s * 34 * w, 0, 0); this.turn('legR', -s * 34 * w, 0, 0);
      this.turn('shinL', -Math.max(0, c) * 46 * w, 0, 0); this.turn('shinR', -Math.max(0, -c) * 46 * w, 0, 0);
      this.turn('spine', -5 * w, s * 5 * w, 0); this.turn('armL', -s * 16 * w, 0, 0); this.turn('armR', s * 10 * w, 0, 0);
    }
    const b = Math.sin(time * 1.7) * this.breath;
    this.turn('chest', b * 1.6, 0, 0); this.turn('armL', 0, 0, -b * 1.4); this.turn('armR', 0, 0, b * 1.4); this.turn('head', -b * 1.2, 0, 0);
    _q.setFromEuler(_e.set(THREE.MathUtils.clamp(this.lookUp, -0.6, 0.6), THREE.MathUtils.clamp(this.look, -1.1, 1.1), 0, 'YXZ'));
    o.head.quaternion.premultiply(_q);
    o.hips.position.set(this.lean[4] * leg, k.hip - this.drop[2] * leg + b * 0.008 * leg - Math.abs(c) * 0.03 * w * leg, -this.lean[5] * leg);
  }
  private turn(b: Bone, x: number, y: number, z: number) { this.bone[b].quaternion.multiply(_q.setFromEuler(_e.set(x * D, y * D, z * D))); }
}
