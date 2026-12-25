import * as THREE from 'three';
import type { World } from '../../world';

const _inv = new THREE.Matrix4(), _basis = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _t = new THREE.Vector3(), _p = new THREE.Vector3(), _perp = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

const limbBasis = (dir: THREE.Vector3, out: THREE.Quaternion) => {
  _y.copy(dir).negate();
  _z.copy(_perp).addScaledVector(dir, -_perp.dot(dir)).negate();
  if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(dir, -dir.z);
  _z.normalize(); _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_basis.makeBasis(_x, _y, _z));
};

/**
 * Two-bone reach: turns `upper` and `lower` (both modelled hanging down -Y) so the limb's end
 * touches a world position, with the joint bending towards `pole`.
 */
export function reach(upper: THREE.Bone, lower: THREE.Bone, l1: number, l2: number, target: THREE.Vector3, pole: THREE.Vector3) {
  const parent = upper.parent!;
  parent.updateWorldMatrix(true, false);
  _inv.copy(parent.matrixWorld).invert();
  _t.copy(target).applyMatrix4(_inv).sub(upper.position);
  _p.copy(pole).transformDirection(_inv);
  const d = THREE.MathUtils.clamp(_t.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
  _t.normalize();
  _perp.copy(_p).addScaledVector(_t, -_p.dot(_t));
  if (_perp.lengthSq() < 1e-6) _perp.set(1, 0, 0);
  _perp.normalize();
  const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  _u.copy(_t).multiplyScalar(Math.cos(a)).addScaledVector(_perp, Math.sin(a));
  _l.copy(_t).multiplyScalar(d).addScaledVector(_u, -l1).normalize();
  limbBasis(_u, upper.quaternion);
  limbBasis(_l, _q);
  lower.quaternion.copy(upper.quaternion).invert().multiply(_q);
}

const _settle = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _angles = new THREE.Euler(0, 0, 0, 'YXZ');
/** Turns a joint to an angle measured in the body's frame, whatever its parents are doing: level feet, forward fists. */
export function settle(bone: THREE.Bone, body: THREE.Object3D, x = 0, y = 0, z = 0) {
  _settle.identity();
  for (let p = bone.parent; p && p !== body; p = p.parent) _settle.premultiply(p.quaternion);
  bone.quaternion.copy(_settle.invert()).multiply(_turn.setFromEuler(_angles.set(x, y, z)));
}

/** Height of the floor near `y`, or `y` itself when there is none close by. */
export function floorAt(w: World, x: number, y: number, z: number): number {
  const bx = Math.floor(x), bz = Math.floor(z);
  for (let by = Math.floor(y + 1.1); by >= Math.floor(y - 2); by--) if (w.isSolid(bx, by, bz)) return by + 1;
  return y;
}

interface Foot { x: number; z: number; group: number; at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number }
/** Feet that stay where they were planted and step only when the body has moved on. */
export class Feet {
  readonly feet: Foot[];
  private placed = false;
  /** `spots` are resting places in the body's own frame, `group` legs step together. */
  constructor(spots: { x: number; z: number; group: number }[], private o: { stride: number; seconds: number; lift: number; onStep?: (at: THREE.Vector3) => void }) {
    this.feet = spots.map((s) => ({ ...s, at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 }));
  }
  private want(f: Foot, w: World, pos: THREE.Vector3, yaw: number, vel: THREE.Vector3, scale: number, lead: number, out: THREE.Vector3) {
    const s = Math.sin(yaw), c = Math.cos(yaw), x = f.x * scale, z = f.z * scale;
    out.set(pos.x + c * x + s * z + vel.x * lead, pos.y, pos.z - s * x + c * z + vel.z * lead);
    out.y = floorAt(w, out.x, pos.y, out.z);
    return out;
  }
  update(dt: number, w: World, pos: THREE.Vector3, yaw: number, vel: THREE.Vector3, scale = 1) {
    if (!this.placed) { this.placed = true; for (const f of this.feet) this.want(f, w, pos, yaw, vel, scale, 0, f.at); }
    const speed = Math.hypot(vel.x, vel.z), seconds = Math.min(this.o.seconds, (this.o.stride * 0.8) / Math.max(0.1, speed));
    for (const f of this.feet) {
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / seconds);
        const k = f.t * f.t * (3 - 2 * f.t);
        f.at.lerpVectors(f.from, f.to, k); f.at.y += Math.sin(f.t * Math.PI) * this.o.lift * scale;
        if (f.t === 1) this.o.onStep?.(f.at);
        continue;
      }
      this.want(f, w, pos, yaw, vel, scale, 0, _t);
      const off = _t.distanceTo(f.at), busy = this.feet.some((g) => g.t < 1 && g.group !== f.group);
      if (off > this.o.stride * scale * 3) f.at.copy(_t);
      else if (off > this.o.stride * scale * (speed > 0.3 ? 0.55 : 0.3) && !busy) {
        f.t = 0; f.from.copy(f.at);
        this.want(f, w, pos, yaw, vel, scale, seconds + (this.o.stride * 0.4) / Math.max(1, speed), f.to);
      }
    }
  }
}

/** Damped spring used for lag in necks, tails, robes and hair. */
export class Spring {
  v = 0; private speed = 0;
  constructor(private stiff = 60, private damp = 9) {}
  to(target: number, dt: number) {
    // Small steps keep it stable when a frame runs long.
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.02) {
      const h = Math.min(0.02, left);
      this.speed += ((target - this.v) * this.stiff - this.speed * this.damp) * h;
      this.v += this.speed * h;
    }
    return this.v;
  }
  kick(v: number) { this.speed += v; }
}

/** How a body trails behind its own movement, in its own frame. */
export class Drift {
  private fx = new Spring(30, 7); private sx = new Spring(30, 7);
  forward = 0; side = 0;
  update(dt: number, vel: THREE.Vector3, yaw: number) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    this.forward = this.fx.to(-vel.x * s - vel.z * c, dt);
    this.side = this.sx.to(vel.x * c - vel.z * s, dt);
  }
}

export const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Smooth 0..1 ramp between two times. */
export const ease = (t: number, a = 0, b = 1) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
export const noise1 = (t: number) => Math.sin(t * 1.7) * 0.5 + Math.sin(t * 2.9 + 1.3) * 0.3 + Math.sin(t * 5.3 + 4.1) * 0.2;
