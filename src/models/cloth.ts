import * as THREE from 'three';
import { BONE as B, type PoseSkeleton } from './skeleton';

const V = () => new THREE.Vector3();
const _rest = V(), _want = V(), _o = V(), _pivot = V(), _thigh = V(), _rootP = V(), _scale = V();
const _base = new THREE.Quaternion(), _rootQ = new THREE.Quaternion(), _inv = new THREE.Quaternion();

/**
 * Swings hair, coat tails, scarves and capes. Each segment is a direction in the world that a spring pulls
 * towards its rest pose, gravity and the wind of moving, so turns and stops make it lag and overshoot.
 */
export class Cloth {
  private dir: THREE.Vector3[] = [];
  private vel: THREE.Vector3[] = [];
  private pivot: THREE.Vector3[] = [];
  private last = V();
  private started = false;
  /** Extra upward pull, 0..1, while an aura burns. */
  lift = 0;

  constructor(private s: PoseSkeleton) {
    for (const c of s.rig.chains) for (let i = 0; i < c.count; i++) { this.dir[c.first + i] = V(); this.vel[c.first + i] = V(); this.pivot[c.first + i] = V(); }
  }

  /** `root` is the character's transform in the world. Bones before the strands must be posed already. */
  update(dt: number, root: THREE.Matrix4, time: number) {
    const s = this.s;
    root.decompose(_rootP, _rootQ, _scale);
    const scale = _scale.x, jumped = !this.started || _rootP.distanceToSquared(this.last) > 36;
    this.last.copy(_rootP);
    _inv.copy(_rootQ).invert();
    const h = Math.min(dt, 1 / 30);
    for (const c of s.rig.chains) {
      for (let i = 0; i < c.count; i++) {
        const b = c.first + i, d = this.dir[b], v = this.vel[b];
        s.follow(b);
        const parent = s.rig.parent[b];
        _rest.subVectors(c.points[i + 1], c.points[i]).normalize();
        // Rest direction in the world, following the bone before.
        _base.copy(s.q[parent]).multiply(bindInverse(s, parent));
        _rest.applyQuaternion(_base);
        _want.copy(_rest).applyQuaternion(_rootQ);
        _pivot.copy(s.p[b]).multiplyScalar(scale).applyQuaternion(_rootQ).add(_rootP);
        if (jumped) { d.copy(_want); v.set(0, 0, 0); this.pivot[b].copy(_pivot); }
        if (h > 0) {
          _o.subVectors(_pivot, this.pivot[b]).divideScalar(h * scale).clampLength(0, 9);
          this.pivot[b].copy(_pivot);
          const flutter = 0.05 + Math.min(0.3, _o.length() * 0.035), ph = time * (2.2 + Math.min(9, _o.length() * 1.3)) - i * 1.1 + c.first * 0.7;
          _want.multiplyScalar(1 - c.soft * 0.8);
          _want.y -= c.soft * (1 - this.lift * 1.25);
          _want.addScaledVector(_o, -c.drag * 0.16);
          _want.x += Math.sin(ph) * flutter * c.soft; _want.z += Math.cos(ph * 0.83) * flutter * c.soft; _want.y += Math.sin(ph * 1.3) * flutter * 0.4 * c.soft;
          _want.normalize();
          const k = c.k / (1 + i * 0.35), damp = 2 * Math.sqrt(k) * 0.42;
          v.addScaledVector(_want.sub(d), k * h).multiplyScalar(Math.exp(-damp * h));
          d.addScaledVector(v, h).normalize();
        }
        // Back into the root's space for collisions with the legs and to pose the bone.
        _want.copy(d).applyQuaternion(_inv);
        if (c.skirt) this.collide(_want, c.skirt, i, d, _o.subVectors(c.points[i + 1], c.points[i]).normalize().dot(c.skirt));
        s.q[b].setFromUnitVectors(_rest, _want).multiply(_base);
      }
    }
    this.started = true;
  }

  private collide(dir: THREE.Vector3, outward: THREE.Vector3, segment: number, world: THREE.Vector3, rest: number) {
    const s = this.s;
    _o.copy(outward).applyQuaternion(s.q[B.hips]);
    let need = rest * 0.6;
    for (const [leg, side] of [[B.legR, 1], [B.legL, -1]] as const) {
      const near = 0.55 + 0.45 * Math.sign(outward.x * side) * Math.min(1, Math.abs(outward.x) * 2.5);
      if (near <= 0.12) continue;
      _thigh.set(0, -1, 0).applyQuaternion(s.q[segment ? leg + 1 : leg]);
      need = Math.max(need, _thigh.dot(_o) * near + 0.09);
    }
    const out = dir.dot(_o);
    if (out < need) { dir.addScaledVector(_o, need - out).normalize(); world.copy(dir).applyQuaternion(_rootQ); }
  }
}

const inverses = new WeakMap<object, THREE.Quaternion[]>();
/** Hands are not upright in the bind pose, so strands hanging from them must undo that turn. */
function bindInverse(s: PoseSkeleton, bone: number): THREE.Quaternion {
  let list = inverses.get(s.rig);
  if (!list) { list = s.rig.binds.map((m) => new THREE.Quaternion().setFromRotationMatrix(m).invert()); inverses.set(s.rig, list); }
  return list[bone];
}
