import * as THREE from 'three';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _yaw = new THREE.Quaternion(), _d = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const geometry = fang();

/** A curved tooth of unit height, bending towards -z. */
function fang(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.5, 1, 7, 5).translate(0, 0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), fat = 1 + 0.55 * Math.sin(y * Math.PI); p.setXYZ(i, p.getX(i) * fat, y, p.getZ(i) * fat - 0.9 * y * y); }
  g.computeVertexNormals();
  return g;
}
const material = new THREE.MeshLambertMaterial({ color: 0xe6dcc8, emissive: 0x5a0a14 });

/** A ring of teeth standing in the ground. One draw call. */
export class Teeth {
  readonly mesh: THREE.InstancedMesh;
  constructor(private count: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /**
   * `up` 0..1 is how far they stand out of the ground, `lean` how far they bend towards the middle in radians.
   * Teeth within `gap` radians of `at` are missing.
   */
  set(c: THREE.Vector3, radius: number, height: number, up: number, lean: number, at = 0, gap = 0) {
    for (let i = 0; i < this.count; i++) {
      const a = (i / this.count) * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at))), h = off < gap ? 0 : height * (i % 2 ? 0.72 : 1);
      _d.set(Math.sin(a), 0, Math.cos(a));
      _q.setFromAxisAngle(_p.crossVectors(UP, _d).normalize(), -lean * (i % 2 ? 0.7 : 1)).multiply(_yaw.setFromAxisAngle(UP, a));
      _p.copy(c).addScaledVector(_d, radius); _p.y -= h * (1 - up) + 0.05;
      const w = h ? Math.min(height * 0.34, ((radius * Math.PI * 2) / this.count) * 0.5) : 0;
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(w, h, w)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}
