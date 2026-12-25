import * as THREE from 'three';

/**
 * A pose is a flat array of numbers, so blending is one loop.
 *
 * Conventions: the figure faces -Z, +X is its right. Angles: yaw + turns left, pitch + bows forward,
 * roll + leans left. Hands are measured from the middle of the shoulders, along the figure's own upright axes.
 * A hand's rotation is the frame of the thing it holds: +Y runs along the handle to the tip, -Z is the cutting edge.
 */
export type Pose = Float32Array;
export const P = {
  yaw: 0, flip: 1, hips: 2, hipRot: 5, chest: 8, head: 11,
  handR: 14, quatR: 17, handL: 21, quatL: 24,
  /** 1 locks the left hand onto the handle, `gripAt` blocks below the right hand. */
  grip: 28, gripAt: 29, slide: 30, elbowR: 31, elbowL: 32,
  /** x, y, z, pitch, yaw */
  footL: 33, footR: 38,
  fingersR: 43, fingersL: 47,
} as const;
export const POSE_SIZE = 51;
const QUATS = [P.quatR, P.quatL];
const ANGLES = [P.yaw, P.flip];

export function newPose(): Pose {
  const p = new Float32Array(POSE_SIZE);
  p[P.quatR + 3] = p[P.quatL + 3] = 1;
  return p;
}

/** out = a + (b - a) * w. `out` may be `a` or `b`. */
export function blend(out: Pose, a: Pose, b: Pose, w: number, from = 0, to = POSE_SIZE) {
  if (w <= 0) { if (out !== a) for (let i = from; i < to; i++) out[i] = a[i]; return; }
  if (w >= 1) { if (out !== b) for (let i = from; i < to; i++) out[i] = b[i]; return; }
  for (const o of QUATS) {
    if (o < from || o >= to) continue;
    const s = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    let n = 0;
    for (let i = o; i < o + 4; i++) { _q[i - o] = a[i] + (b[i] * s - a[i]) * w; n += _q[i - o] ** 2; }
    n = 1 / Math.sqrt(n || 1);
    for (let i = 0; i < 4; i++) _q[i] *= n;
    if (o === P.quatR) _r.set(_q); else _l.set(_q);
  }
  for (let i = from; i < to; i++) out[i] = a[i] + (b[i] - a[i]) * w;
  if (P.quatR >= from && P.quatR < to) out.set(_r, P.quatR);
  if (P.quatL >= from && P.quatL < to) out.set(_l, P.quatL);
}
const _q = new Float32Array(4), _r = new Float32Array(4), _l = new Float32Array(4);

/** Whole turns made by a spin are dropped, so blending out never unwinds them. */
export function unwind(p: Pose) { for (const i of ANGLES) p[i] = Math.atan2(Math.sin(p[i]), Math.cos(p[i])); }

/** Frame whose +Y is `d` and whose -Z is as close to `e` as possible. */
export function frame(d: THREE.Vector3, e: THREE.Vector3, out: THREE.Quaternion) {
  _y.copy(d).normalize();
  _z.copy(e).addScaledVector(_y, -e.dot(_y));
  if (_z.lengthSq() < 1e-5) _z.set(0, _y.z, -_y.y).lengthSq() < 1e-5 && _z.set(0, 0, -1);
  _z.normalize().negate();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

export const FINGERS = {
  grip: [1, 1, 1, 1], relax: [0.32, 0.42, 0.5, 0.35], open: [-0.06, -0.04, -0.02, 0], fist: [1.08, 1.08, 1.08, 1],
  point: [0, 1, 1.05, 1], sign: [0, 0, 1.05, 1], claw: [0.34, 0.38, 0.42, 0.15], cup: [0.62, 0.66, 0.7, 0.4],
} as const;
export type FingerPose = keyof typeof FINGERS;
