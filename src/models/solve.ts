import * as THREE from 'three';
import { BONE as B, DIM as D, PoseSkeleton } from './skeleton';
import { P, type Pose } from './pose';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _root = Q(), _aim = Q(), _q = Q(), _q2 = Q(), _e = new THREE.Euler();
const _t = V(), _s = V(), _d = V(), _pole = V(), _elbow = V(), _x = V(), _y = V(), _z = V(), _o = V(), _w = V();
const _m = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Pose angles are pitch forward, yaw left, roll left. */
const turn = (out: THREE.Quaternion, pitch: number, yaw: number, roll: number) => out.setFromEuler(_e.set(-pitch, yaw, roll, 'YXZ'));

/** Points a limb bone (which hangs along -Y) down `dir`, with its back towards `back`. */
function aimBone(out: THREE.Quaternion, dir: THREE.Vector3, back: THREE.Vector3) {
  _y.copy(dir).negate();
  _z.copy(back).addScaledVector(_y, -back.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** Two-bone reach. Returns the middle joint in `_elbow` and moves `target` into range. */
function reach(from: THREE.Vector3, target: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) {
  _d.subVectors(target, from);
  let len = _d.length();
  const max = (a + b) * 0.998, min = Math.abs(a - b) + 0.03;
  if (len < 1e-4) { _d.set(0, -1, 0); len = min; } else _d.divideScalar(len);
  if (len > max || len < min) { len = Math.min(max, Math.max(min, len)); target.copy(from).addScaledVector(_d, len); }
  const c = (a * a + len * len - b * b) / (2 * a * len), s = Math.sqrt(Math.max(0, 1 - c * c));
  pole.addScaledVector(_d, -pole.dot(_d));
  if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1).addScaledVector(_d, -_d.z);
  pole.normalize();
  _elbow.copy(from).addScaledVector(_d, a * c).addScaledVector(pole, a * s);
}

export interface ArmFrame {
  /** Middle of the shoulders and the axes the hand channels are measured in. */
  origin: THREE.Vector3; axes: THREE.Quaternion;
}

/** Turns a pose into bone transforms. Holds the state that must persist: none, so it can be shared freely. */
export class Solver {
  readonly frame: ArmFrame = { origin: V(), axes: Q() };
  /** Where the held thing is, relative to the root. */
  readonly weaponP = V(); readonly weaponQ = Q();
  readonly offhandP = V(); readonly offhandQ = Q();

  constructor(private s: PoseSkeleton) {}

  /** Whole body. `aim` tilts the arms (radians, up is positive) without moving the legs. */
  body(p: Pose, aim: number) {
    const s = this.s, { q, p: at } = s;
    _root.setFromAxisAngle(Y, p[P.yaw]).multiply(_q.setFromAxisAngle(X, -p[P.flip]));
    // Flips turn around the belt, not the feet.
    const place = (x: number, y: number, z: number, out: THREE.Vector3) => { out.set(x, y - D.hip, z).applyQuaternion(_root); out.y += D.hip; return out; };
    place(p[P.hips], D.hip + 0.03 + p[P.hips + 1], p[P.hips + 2], at[B.hips]);
    q[B.hips].copy(_root).multiply(turn(_q, p[P.hipRot], p[P.hipRot + 1], p[P.hipRot + 2]));
    q[B.chest].copy(_root).multiply(turn(_q, p[P.chest] - aim * 0.25, p[P.chest + 1], p[P.chest + 2]));
    q[B.spine].slerpQuaternions(q[B.hips], q[B.chest], 0.5);
    q[B.head].copy(_root).multiply(turn(_q, p[P.head], p[P.head + 1], p[P.head + 2]));
    q[B.neck].slerpQuaternions(q[B.chest], q[B.head], 0.5);
    for (const b of [B.spine, B.chest, B.neck, B.head]) s.follow(b);

    this.frame.origin.set(0, D.shoulder - D.chest, 0).applyQuaternion(q[B.chest]).add(at[B.chest]);
    this.frame.axes.copy(_root).multiply(_aim.setFromAxisAngle(X, aim * 0.75));
    this.arms(p);

    for (const side of [1, -1]) {
      const leg = side === 1 ? B.legR : B.legL, f = side === 1 ? P.footR : P.footL;
      s.follow(leg);
      place(p[f], D.ankle + p[f + 1], p[f + 2], _t);
      const yaw = p[f + 4];
      _pole.set(-Math.sin(yaw) + side * 0.12, 0.1, -Math.cos(yaw)).applyQuaternion(_root);
      reach(at[leg], _t, D.thigh, D.shin, _pole);
      _z.copy(_pole).negate(); _w.copy(_z);
      aimBone(q[leg], _s.subVectors(_elbow, at[leg]).normalize(), _w);
      at[leg + 1].copy(_elbow);
      aimBone(q[leg + 1], _s.subVectors(_t, _elbow).normalize(), _w);
      at[leg + 2].copy(_t);
      q[leg + 2].copy(_root).multiply(turn(_q, p[f + 3], yaw, 0));
    }
  }

  /** Both arms from `frame`; the first-person view calls this alone, with shoulders it placed itself. */
  arms(p: Pose, loose = 0.05) {
    const F = this.frame;
    this.weaponP.fromArray(p, P.handR).applyQuaternion(F.axes).add(F.origin);
    this.weaponQ.fromArray(p, P.quatR).premultiply(F.axes);
    this.arm(1, this.weaponP, this.weaponQ, p[P.elbowR], loose);

    this.offhandP.fromArray(p, P.handL).applyQuaternion(F.axes).add(F.origin);
    this.offhandQ.fromArray(p, P.quatL).premultiply(F.axes);
    if (p[P.grip] > 0.001) {
      _o.set(0, -p[P.gripAt], 0).applyQuaternion(this.weaponQ).add(this.weaponP);
      this.offhandP.lerp(_o, p[P.grip]);
      this.offhandQ.slerp(this.weaponQ, p[P.grip]);
    }
    this.arm(-1, this.offhandP, this.offhandQ, p[P.elbowL], loose);
    this.weaponP.addScaledVector(_o.set(0, 1, 0).applyQuaternion(this.weaponQ), p[P.slide]);
    this.fingers(B.handR, B.fingersR, p, P.fingersR, 1);
    this.fingers(B.handL, B.fingersL, p, P.fingersL, -1);
  }

  /** Reaches the grip point; the hand turns within its grip so the wrist never bends too far. */
  private arm(side: 1 | -1, grip: THREE.Vector3, hold: THREE.Quaternion, swivel: number, loose: number) {
    const s = this.s, { q, p: at } = s, clav = side === 1 ? B.clavR : B.clavL, up = clav + 1, fore = clav + 2, hand = clav + 3;
    q[clav].copy(q[B.chest]);
    s.follow(clav);
    q[hand].copy(hold);
    // Shoulders follow far reaches.
    at[up].copy(s.rig.offset[up]).applyQuaternion(q[clav]).add(at[clav]);
    _d.subVectors(grip, at[up]);
    const stretch = Math.min(1, _d.length() / (D.upper + D.fore));
    _d.normalize().multiplyScalar(loose * stretch * stretch * (_d.y > 0 ? 1.2 : 0.8));
    at[clav].add(_d); at[up].add(_d);
    for (let pass = 0; pass < 2; pass++) {
      _t.set(D.gripX * side, 0, -D.gripZ).applyQuaternion(q[hand]).add(grip);
      _pole.set(side * 0.34, -0.75, 0.6).applyQuaternion(this.frame.axes);
      if (swivel) _pole.applyAxisAngle(_s.subVectors(_t, at[up]).normalize(), swivel * -side);
      reach(at[up], _t, D.upper, D.fore, _pole);
      _s.subVectors(_t, _elbow).normalize();
      if (pass) break;
      // Fingers want to continue the forearm. Up to 50 degrees of slack comes from the grip itself.
      _w.set(0, 0, -1).applyQuaternion(hold);
      const bend = _w.angleTo(_s);
      if (bend > 0.45) {
        _q.setFromUnitVectors(_w, _s);
        _q2.identity().slerp(_q, Math.min(0.9, bend - 0.45) / bend);
        q[hand].premultiply(_q2);
      }
    }
    _w.copy(_pole);
    aimBone(q[up], _d.subVectors(_elbow, at[up]).normalize(), _w);
    at[fore].copy(_elbow);
    aimBone(q[fore], _s, _w);
    at[hand].copy(_t);
    // Out of reach: the thing in the hand comes along with the hand.
    grip.set(-D.gripX * side, 0, D.gripZ).applyQuaternion(q[hand]).add(_t);
  }

  private fingers(hand: number, first: number, p: Pose, o: number, side: number) {
    const s = this.s, { q } = s;
    for (let f = 0; f < 3; f++) {
      const c = p[o + f], spread = (1 - Math.min(1, Math.max(0, c))) * (1 - f) * 0.12;
      q[first + f * 2].copy(q[hand]).multiply(_q.setFromAxisAngle(Y, side * c * 1.45)).multiply(_q2.setFromAxisAngle(X, spread));
      s.follow(first + f * 2);
      q[first + f * 2 + 1].copy(q[first + f * 2]).multiply(_q.setFromAxisAngle(Y, side * c * 1.7));
      s.follow(first + f * 2 + 1);
    }
    const c = p[o + 3];
    q[first + 6].copy(q[hand]).multiply(_q.setFromAxisAngle(X, 0.75 - c * 0.35)).multiply(_q2.setFromAxisAngle(Y, side * c * 1.1)).multiply(_q.setFromAxisAngle(Z, side * c * 0.3));
    s.follow(first + 6);
  }
}
