import * as THREE from 'three';

/** Every humanoid shares these bones. Lengths are for a figure 1.8 blocks tall. */
export const BONE = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  clavR: 5, armR: 6, foreR: 7, handR: 8, clavL: 9, armL: 10, foreL: 11, handL: 12,
  legR: 13, shinR: 14, footR: 15, legL: 16, shinL: 17, footL: 18,
  // Two joints for index, middle and the last two fingers together, one for the thumb.
  fingersR: 19, fingersL: 26,
} as const;
const CORE = 33;

export const DIM = {
  hip: 0.93, thigh: 0.43, shin: 0.41, ankle: 0.09, hipX: 0.092,
  chest: 1.24, shoulder: 1.44, shoulderX: 0.182, upper: 0.295, fore: 0.275,
  neck: 1.47, head: 1.555,
  /** From the wrist to the middle of the fist, in hand space (palm side is mirrored). */
  gripX: 0.032, gripZ: -0.072,
} as const;

/** A cloth or hair strand simulated as a row of springy segments. */
export interface ChainDef {
  parent: number;
  /** Joint positions in model space, first one is the root. The last one is only an end point. */
  points: THREE.Vector3[];
  /** 0..1: how much it hangs and drags instead of keeping its shape. */
  soft: number;
  /** Spring strength, higher settles faster. */
  k: number;
  drag: number;
  /** Pushed outwards by the legs: skirt and coat tails. The vector is the outward direction. */
  skirt?: THREE.Vector3;
}
export interface Chain extends ChainDef { first: number; count: number }

/** The bone layout of one look: the core skeleton plus its cloth and hair strands. */
export class Rig {
  readonly parent: number[] = [];
  /** Position relative to the parent in the bind pose, in the parent's space. */
  readonly offset: THREE.Vector3[] = [];
  readonly binds: THREE.Matrix4[] = [];
  readonly inverse: Float32Array[] = [];
  readonly bindPos: THREE.Vector3[] = [];
  readonly chains: Chain[] = [];

  constructor() {
    const D = DIM, B = BONE, add = (i: number, parent: number, x: number, y: number, z: number, q?: THREE.Quaternion) => this.add(i, parent, new THREE.Vector3(x, y, z), q);
    add(B.hips, -1, 0, D.hip + 0.03, 0);
    add(B.spine, B.hips, 0, 1.07, 0);
    add(B.chest, B.spine, 0, D.chest, 0);
    add(B.neck, B.chest, 0, D.neck, 0.012);
    add(B.head, B.neck, 0, D.head, 0);
    // Fingers point along -Z and the thumb along +Y in hand space; arms hang in the bind pose.
    const hang = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    for (const s of [1, -1]) {
      const R = s === 1, clav = R ? B.clavR : B.clavL, x = D.shoulderX * s;
      add(clav, B.chest, 0.03 * s, D.shoulder, 0);
      add(clav + 1, clav, x, D.shoulder, 0);
      add(clav + 2, clav + 1, x, D.shoulder - D.upper, 0);
      add(clav + 3, clav + 2, x, D.shoulder - D.upper - D.fore, 0, hang);
      const leg = R ? B.legR : B.legL, lx = D.hipX * s;
      add(leg, B.hips, lx, D.hip, 0);
      add(leg + 1, leg, lx, D.hip - D.thigh, 0);
      add(leg + 2, leg + 1, lx, D.ankle, 0);
    }
    for (const s of [1, -1]) {
      const hand = s === 1 ? B.handR : B.handL, first = s === 1 ? B.fingersR : B.fingersL, m = this.binds[hand];
      const at = (x: number, y: number, z: number) => new THREE.Vector3(x * s, y, z).applyMatrix4(m);
      const put = (i: number, parent: number, p: THREE.Vector3) => this.add(i, parent, p, hang);
      [0.027, 0.006, -0.02].forEach((y, f) => {
        put(first + f * 2, hand, at(0, y, -0.088));
        put(first + f * 2 + 1, first + f * 2, at(0, y, -0.088 - (f === 2 ? 0.036 : 0.042)));
      });
      put(first + 6, hand, at(-0.006, 0.032, -0.03));
    }
  }

  private add(i: number, parent: number, at: THREE.Vector3, q = new THREE.Quaternion()) {
    this.parent[i] = parent;
    this.bindPos[i] = at.clone();
    this.offset[i] = parent < 0 ? at.clone() : at.clone().applyMatrix4(this.binds[parent].clone().invert());
    this.binds[i] = new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1));
    this.inverse[i] = new Float32Array(this.binds[i].clone().invert().elements);
  }

  get size() { return this.parent.length; }

  /** Adds a strand and returns it; its bones start at `first`. */
  chain(d: ChainDef): Chain {
    const c: Chain = { ...d, first: Math.max(CORE, this.size), count: d.points.length - 1 };
    for (let i = 0; i < c.count; i++) this.add(c.first + i, i ? c.first + i - 1 : d.parent, d.points[i]);
    this.chains.push(c);
    return c;
  }
}

/** Per-character bone matrices, relative to the character's root. */
export class PoseSkeleton extends THREE.Skeleton {
  readonly q: THREE.Quaternion[];
  readonly p: THREE.Vector3[];
  constructor(readonly rig: Rig) {
    super([], []);
    this.boneMatrices = new Float32Array(rig.size * 16);
    this.q = Array.from({ length: rig.size }, () => new THREE.Quaternion());
    this.p = rig.bindPos.map((v) => v.clone());
    let side = Math.max(4, Math.ceil(Math.sqrt(rig.size * 4) / 4) * 4);
    side = Math.min(side, 64);
    this.boneMatrices = new Float32Array(side * side * 4);
    this.boneTexture = new THREE.DataTexture(this.boneMatrices, side, side, THREE.RGBAFormat, THREE.FloatType);
    this.flush();
  }
  override init() {}
  override update() {}

  /** Takes over the body's pose from another set of clothes. Strands are left to the cloth. */
  copyPose(from: PoseSkeleton) { for (let i = 0; i < CORE; i++) { this.q[i].copy(from.q[i]); this.p[i].copy(from.p[i]); } }

  /** Places a bone from its parent, with a rotation relative to the model. */
  follow(i: number) {
    const parent = this.rig.parent[i];
    this.p[i].copy(this.rig.offset[i]).applyQuaternion(this.q[parent]).add(this.p[parent]);
  }

  /** Writes bone transform x inverse bind into the texture. */
  flush() {
    const out = this.boneMatrices as Float32Array, inv = this.rig.inverse;
    for (let i = 0, o = 0; i < this.q.length; i++, o += 16) {
      const { x, y, z, w } = this.q[i], p = this.p[i], m = inv[i];
      const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const a = 1 - (yy + zz), b = xy + wz, c = xz - wy, d = xy - wz, e = 1 - (xx + zz), f = yz + wx, g = xz + wy, h = yz - wx, k = 1 - (xx + yy);
      for (let j = 0; j < 16; j += 4) {
        const u = m[j], v = m[j + 1], t = m[j + 2], s = m[j + 3];
        out[o + j] = a * u + d * v + g * t + p.x * s;
        out[o + j + 1] = b * u + e * v + h * t + p.y * s;
        out[o + j + 2] = c * u + f * v + k * t + p.z * s;
        out[o + j + 3] = s;
      }
    }
    this.boneTexture!.needsUpdate = true;
  }

  /** Bone transform relative to the character root. */
  matrix(i: number, out: THREE.Matrix4) { return out.compose(this.p[i], this.q[i], ONE); }
}
const ONE = new THREE.Vector3(1, 1, 1);
