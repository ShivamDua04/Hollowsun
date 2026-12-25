import * as THREE from 'three';
import type { Build, Pose } from './rig';
import { Sculpt } from './sculpt';

/** Slender anime build for a given height: long legs, small head. */
export function slender(height: number, o: { hips?: number; shoulders?: number } = {}): Build {
  const k = height / 2;
  return {
    hip: 1.0 * k, spine: 0.2 * k, chest: 0.36 * k, neck: 0.09 * k, shoulder: (o.shoulders ?? 0.21) * k, shoulderY: 0.29 * k,
    arm: 0.32 * k, fore: 0.3 * k, hipWidth: (o.hips ?? 0.09) * k, thigh: 0.47 * k, shin: 0.47 * k,
  };
}

/** Fingers curled around a grip (or open), wrist at the origin. */
export function hand(s: Sculpt, side: 1 | -1, c: number, o: { size?: number; open?: boolean; c2?: number } = {}) {
  const k = o.size ?? 1, up = (x: number, y: number, z: number): [number, number, number] => [x * k, y * k, z * k];
  s.box(0.075 * k, 0.085 * k, 0.04 * k, { c, at: up(0, -0.045, 0), taper: [0.75, 1] });
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.02, y = -0.085;
    s.tube(o.open
      ? [up(z, y, 0), up(z * 1.25, y - 0.05, 0.004), up(z * 1.35, y - 0.1 + Math.abs(i - 1.4) * 0.012, 0.018)]
      : [up(z, y, 0), up(z, y - 0.035, -0.02), up(z, y - 0.02, -0.052), up(z, y + 0.012, -0.05)], 0.011 * k, 0.007 * k, { c: o.c2 ?? c, sides: 4, steps: 4 });
  }
  s.tube([up(-side * 0.035, -0.03, 0), up(-side * 0.06, -0.06, -0.02), up(-side * 0.05, -0.085, -0.04)], 0.012 * k, 0.008 * k, { c: o.c2 ?? c, sides: 4, steps: 3 });
}

/** Basic head shape: a skull, a narrower jaw and a pointed chin. Origin at the top of the neck, face towards -Z. */
export function skull(s: Sculpt, k: number, c: number) {
  s.ball(0.105 * k, { c, at: [0, 0.135 * k, 0.005 * k], scale: [0.92, 1.06, 1.04], smooth: true, detail: 3 });
  s.cone(0.035 * k, 0.083 * k, 0.11 * k, { c, at: [0, 0.06 * k, -0.022 * k], scale: [1, 1, 0.96], sides: 10, smooth: true });
}

/** Ribcage, shoulders and the slope up to the neck in one smooth shape. `w` and `d` are half width and half depth. */
export function torso(s: Sculpt, h: number, w: number, d: number, c: number, c2: number, bust = 0) {
  s.lathe([[0, -0.03], [w * 0.74, -0.03], [w * 0.82, h * 0.2], [w, h * 0.5], [w * 1.08, h * 0.7], [w * 0.98, h * 0.82], [w * 0.52, h * 0.95], [w * 0.26, h * 1.04]], { c, c2, scale: [1, 1, d / w], sides: 20, smooth: true });
  if (bust) s.both((k) => s.ball(bust, { c, at: [k * bust * 0.72, h * 0.52, -d * 0.66], scale: [1, 0.92, 0.8], smooth: true, detail: 3 }));
}

export interface Face { brow: number; lash: number; white: number; iris: number; mouth: number; irisGlow?: number; slant?: number }
/** Painted anime features for a `skull` of the same size: narrow eyes under a hard lash line, a small nose, a flat mouth. */
export function features(s: Sculpt, k: number, f: Face) {
  const slant = f.slant ?? 0.16;
  s.both((q) => {
    const at = (x: number, y: number, z: number): [number, number, number] => [q * x * k, y * k, z * k], rot: [number, number, number] = [0, -q * 0.36, q * slant];
    s.plate([[-0.026, 0.002], [-0.012, -0.011], [0.014, -0.011], [0.03, 0.007], [0.012, 0.014], [-0.012, 0.012]], 0.003, { c: f.white, at: at(0.041, 0.12, -0.1), rot, scale: [q * k, k, 1] })
      .ball(0.0105 * k, { c: f.iris, glow: f.irisGlow ?? 0, at: at(0.039, 0.121, -0.103), scale: [0.8, 1.15, 0.35], detail: 2 })
      .plate([[-0.03, 0.004], [-0.012, 0.012], [0.014, 0.014], [0.038, 0.016], [0.03, 0.006], [0.012, 0.009], [-0.012, 0.007]], 0.005, { c: f.lash, at: at(0.041, 0.122, -0.1035), rot, scale: [q * k, k, 1] })
      .plate([[-0.026, -0.002], [0.03, 0.01], [0.034, 0.013], [-0.024, 0.006]], 0.004, { c: f.brow, at: at(0.043, 0.152, -0.101), rot: [0, -q * 0.36, q * slant * 1.3], scale: [q * k, k, 1] });
  });
  s.plate([[-0.006, -0.012], [0.006, -0.012], [0, 0.018]], 0.012, { c: f.white, at: [0, 0.088 * k, -0.112 * k] })
    .plate([[-0.018, 0.002], [0, -0.003], [0.018, 0.002], [0, 0.002]], 0.004, { c: f.mouth, at: [0, 0.055 * k, -0.1 * k] });
}

/** Sword poses shared by everyone who holds a weapon in the right hand. */
export const SWORD = {
  sideWind: { chest: [0, -42, 0], spine: [-6, -14, 0], armR: [85, 0, 78], foreR: [28, 0, 0], handR: [-55, 0, 0], armL: [40, 0, 10], foreL: [60, 0, 0], legL: [28, 0, 0], shinL: [-34, 0, 0], legR: [-22, 0, 0], shinR: [-12, 0, 0], drop: 0.12 },
  sideCut: { chest: [0, 48, 0], spine: [-14, 16, 0], armR: [82, 0, -48], foreR: [6, 0, 0], handR: [-74, 0, 0], armL: [-34, 0, -34], foreL: [30, 0, 0], legL: [44, 0, 0], shinL: [-46, 0, 0], legR: [-38, 0, 0], shinR: [-8, 0, 0], drop: 0.2, lean: [0, 0.16] },
  backWind: { chest: [0, 52, 0], spine: [-6, 12, 0], armR: [88, 0, -62], foreR: [42, 0, 0], handR: [-55, 0, 0], armL: [30, 0, 0], foreL: [70, 0, 0], legL: [30, 0, 0], shinL: [-30, 0, 0], legR: [-20, 0, 0], shinR: [-14, 0, 0], drop: 0.12 },
  backCut: { chest: [0, -48, 0], spine: [-10, -16, 0], armR: [84, 0, 74], foreR: [4, 0, 0], handR: [-78, 0, 0], armL: [-20, 0, -44], foreL: [24, 0, 0], legR: [42, 0, 0], shinR: [-44, 0, 0], legL: [-36, 0, 0], shinL: [-8, 0, 0], drop: 0.2, lean: [0, 0.14] },
  highWind: { chest: [14, -10, 0], spine: [12, 0, 0], armR: [172, 0, 14], foreR: [46, 0, 0], handR: [10, 0, 0], armL: [165, 0, 6], foreL: [50, 0, 0], legL: [22, 0, 0], shinL: [-24, 0, 0], legR: [-14, 0, 0], drop: 0.04 },
  highCut: { chest: [-16, 10, 0], spine: [-30, 0, 0], armR: [44, 0, -12], foreR: [8, 0, 0], handR: [-62, 0, 0], armL: [40, 0, 16], foreL: [22, 0, 0], legL: [60, 0, 0], shinL: [-66, 0, 0], legR: [-40, 0, 0], shinR: [-20, 0, 0], drop: 0.34, lean: [0, 0.2] },
  lowWind: { chest: [-6, -34, 0], spine: [-22, -10, 0], armR: [-36, 0, 34], foreR: [20, 0, 0], handR: [-64, 0, 0], armL: [30, 0, -20], foreL: [50, 0, 0], legL: [58, 0, 0], shinL: [-70, 0, 0], legR: [-28, 0, 0], shinR: [-30, 0, 0], drop: 0.34 },
  lowCut: { chest: [14, 30, 0], spine: [10, 8, 0], armR: [152, 0, -18], foreR: [10, 0, 0], handR: [-44, 0, 0], armL: [-30, 0, -40], foreL: [20, 0, 0], legL: [20, 0, 0], legR: [-24, 0, 0], drop: 0.02 },
  thrustWind: { chest: [0, -50, 0], spine: [-10, -10, 0], armR: [-30, 0, 24], foreR: [118, 0, 0], handR: [-82, 0, 0], armL: [78, 0, 14], foreL: [10, 0, 0], legL: [40, 0, 0], shinL: [-44, 0, 0], legR: [-30, 0, 0], shinR: [-22, 0, 0], drop: 0.2, lean: [0, -0.1] },
  thrust: { chest: [0, 38, 0], spine: [-26, 14, 0], armR: [104, 0, -4], foreR: [2, 0, 0], handR: [-88, 0, 0], armL: [-46, 0, -20], foreL: [20, 0, 0], legL: [66, 0, 0], shinL: [-58, 0, 0], legR: [-52, 0, 0], shinR: [-4, 0, 0], drop: 0.32, lean: [0, 0.34] },
  /** Low, hand on the hilt at the left hip. */
  draw: { chest: [-8, 46, 0], spine: [-34, 12, 0], head: [28, -40, 0], armR: [34, 0, -58], foreR: [64, 0, 0], handR: [-20, 0, 0], armL: [-8, 0, -14], foreL: [52, 0, 0], legL: [-34, 0, 0], shinL: [-44, 0, 0], legR: [76, 0, 0], shinR: [-84, 0, 0], drop: 0.42 },
} satisfies Record<string, Pose>;

const _z = new THREE.Vector3(0, 0, -1);
/** Something that floats near its owner and drifts towards wherever it is told to be. */
export class Floater {
  readonly goal = new THREE.Vector3(); readonly dir = new THREE.Vector3(0, 1, 0);
  /** Seconds for which a script steers it instead of the formation. */
  busy = false;
  private quat = new THREE.Quaternion();
  constructor(readonly obj: THREE.Object3D) {}
  /** `stiff` is how eagerly it follows, per second. */
  update(dt: number, stiff = 9) {
    const k = 1 - Math.exp(-stiff * dt);
    if (this.obj.position.distanceToSquared(this.goal) > 900) this.obj.position.copy(this.goal);
    this.obj.position.lerp(this.goal, k);
    this.obj.quaternion.slerp(this.quat.setFromUnitVectors(_z, this.dir), 1 - Math.exp(-stiff * 1.4 * dt));
  }
  snap() { this.obj.position.copy(this.goal); this.obj.quaternion.setFromUnitVectors(_z, this.dir); }
}
