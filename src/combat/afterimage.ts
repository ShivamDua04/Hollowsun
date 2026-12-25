import * as THREE from 'three';

interface Ghost { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; left: number; seconds: number; strength: number; at: THREE.Vector3 }
const POOL = 5, MAX_VERTICES = 24000;

/** Fading copies of the hero's current pose. Each copy is baked into one mesh, so it costs a single draw call. */
export class Afterimages {
  private ghosts: Ghost[] = [];
  private next = 0;
  private queue = { left: 0, every: 0, clock: 0, color: 0, seconds: 0, strength: 0 };

  constructor(private scene: THREE.Scene, private source: () => THREE.Object3D, private camera: () => THREE.Camera) {}

  /** Leaves `count` copies behind, one every `every` seconds. */
  emit(count: number, every: number, color: number, o: { seconds?: number; strength?: number } = {}) {
    Object.assign(this.queue, { left: count, every, clock: 0, color, seconds: o.seconds ?? 0.32, strength: o.strength ?? 0.5 });
  }

  update(dt: number) {
    const q = this.queue;
    if (q.left > 0) {
      q.clock -= dt;
      if (q.clock <= 0) { q.clock += q.every; q.left--; this.bake(); }
    }
    for (const g of this.ghosts) {
      if (g.left <= 0) continue;
      g.left -= dt;
      g.mesh.visible = g.left > 0;
      // Copies right in front of the lens would cover the whole view.
      const near = THREE.MathUtils.clamp((g.at.distanceTo(this.camera().position) - 1.4) / 2.6, 0, 1);
      g.mesh.material.opacity = g.strength * near * Math.max(0, g.left / g.seconds) ** 1.5;
    }
  }

  private ghost(): Ghost {
    if (this.ghosts.length < POOL) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.ghosts.push({ mesh, left: 0, seconds: 1, strength: 1, at: new THREE.Vector3() });
      return this.ghosts[this.ghosts.length - 1];
    }
    return this.ghosts[this.next++ % POOL];
  }

  private bake() {
    const g = this.ghost(), out = g.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, q = this.queue;
    let n = 0;
    const root = this.source();
    root.updateWorldMatrix(true, true);
    root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      // Glows, trails and outlines are not part of the body.
      if (mat.transparent || mat.side === THREE.BackSide || !mat.colorWrite) return;
      const at = m.geometry.getAttribute('position'), index = m.geometry.index, count = index ? index.count : at.count;
      for (let i = 0; i < count && n < MAX_VERTICES; i++) {
        m.getVertexPosition(index ? index.getX(i) : i, _v).applyMatrix4(m.matrixWorld);
        out.setXYZ(n++, _v.x, _v.y, _v.z);
      }
    });
    n -= n % 3;
    out.clearUpdateRanges();
    out.addUpdateRange(0, n * 3);
    out.needsUpdate = true;
    g.mesh.geometry.setDrawRange(0, n);
    g.mesh.material.color.setHex(q.color);
    g.left = g.seconds = q.seconds;
    g.strength = q.strength;
    g.at.setFromMatrixPosition(root.matrixWorld);
    g.at.y += 1;
    g.mesh.visible = n > 0;
  }
}

const _v = new THREE.Vector3();
