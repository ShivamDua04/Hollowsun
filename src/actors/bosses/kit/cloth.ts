import * as THREE from 'three';

export interface ClothSpec {
  /** Object the top edge is pinned to, and the pinned points in its space, left to right. */
  anchor: THREE.Object3D; top: [number, number, number][];
  /** Direction and length the cloth hangs in the anchor's space at rest, per column or shared. */
  hang: [number, number, number] | [number, number, number][];
  rows?: number; material: THREE.Material;
  gravity?: number; drag?: number; wind?: number;
  /** Bodies the cloth slides over. */
  bodies?: { at: THREE.Object3D; r: number; y?: number }[];
  /** For capes: how far a point may swing in front of where it is pinned, so it never wraps around the wearer. */
  behind?: number;
}

const _a = new THREE.Vector3(), _shift = new THREE.Vector3();
const STEP = 1 / 60;

/** Small verlet cloth simulated in world space, so capes and hair trail behind fast movement. */
export class Cloth {
  readonly mesh: THREE.Mesh;
  gravity: number; wind: number;
  /** World height the cloth lies down on. */
  floor = -Infinity;
  private readonly cols: number; private readonly rows: number;
  private p: Float32Array; private q: Float32Array; private restX: Float32Array; private restY: Float32Array;
  private spheres: Float32Array;
  private lag = 0; private time = Math.random() * 10; private fresh = true;
  private last = new THREE.Vector3();

  constructor(private spec: ClothSpec) {
    const cols = (this.cols = spec.top.length), rows = (this.rows = spec.rows ?? 7), n = cols * rows;
    this.gravity = spec.gravity ?? 14; this.wind = spec.wind ?? 1;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3);
    this.restX = new Float32Array(n); this.restY = new Float32Array(n);
    this.spheres = new Float32Array((spec.bodies?.length ?? 0) * 4);
    const g = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), idx: number[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      uv[i * 2] = c / (cols - 1); uv[i * 2 + 1] = r / (rows - 1);
      const [x, y, z] = this.rest(c, r), left = c ? this.rest(c - 1, r) : null, up = r ? this.rest(c, r - 1) : null;
      if (left) this.restX[i] = Math.hypot(x - left[0], y - left[1], z - left[2]);
      if (up) this.restY[i] = Math.hypot(x - up[0], y - up[1], z - up[2]);
      if (r < rows - 1 && c < cols - 1) idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, spec.material);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    // Vertices are already in world space, wherever the mesh sits in the scene graph.
    this.mesh.matrixAutoUpdate = this.mesh.matrixWorldAutoUpdate = false;
  }

  private rest(c: number, r: number): [number, number, number] {
    const t = this.spec.top[c], h = this.spec.hang, d = (Array.isArray(h[0]) ? h[c] : h) as [number, number, number], k = r / (this.rows - 1);
    return [t[0] + d[0] * k, t[1] + d[1] * k, t[2] + d[2] * k];
  }

  /** Call after the anchor's world matrix is up to date. */
  update(dt: number) {
    if (dt <= 0 && !this.fresh) return;
    const { p, q, cols, rows, spec } = this, m = spec.anchor.matrixWorld, n = cols * rows;
    _a.setFromMatrixPosition(m);
    if (this.fresh) {
      for (let i = 0; i < n; i++) { _a.set(...this.rest(i % cols, Math.floor(i / cols))).applyMatrix4(m).toArray(p, i * 3); }
      q.set(p); this.fresh = false; this.last.setFromMatrixPosition(m);
    } else if (_a.distanceTo(this.last) > 2.5) {
      // Teleports carry the cloth along instead of stretching it across the arena.
      _shift.copy(_a).sub(this.last);
      for (let i = 0; i < n * 3; i += 3) for (let k = 0; k < 3; k++) { const s = _shift.getComponent(k); p[i + k] += s; q[i + k] += s; }
    }
    this.last.copy(_a);
    spec.bodies?.forEach((b, i) => {
      _a.set(0, b.y ?? 0, 0).applyMatrix4(b.at.matrixWorld).toArray(this.spheres, i * 4);
      this.spheres[i * 4 + 3] = b.r;
    });
    this.lag = Math.min(this.lag + dt, STEP * 3);
    while (this.lag >= STEP) { this.lag -= STEP; this.step(m); }
    this.pin(m);
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
  }

  private pin(m: THREE.Matrix4) {
    const { p, q, cols, spec } = this;
    for (let c = 0; c < cols; c++) { const t = spec.top[c]; _a.set(t[0], t[1], t[2]).applyMatrix4(m).toArray(p, c * 3); q[c * 3] = p[c * 3]; q[c * 3 + 1] = p[c * 3 + 1]; q[c * 3 + 2] = p[c * 3 + 2]; }
  }

  private step(m: THREE.Matrix4) {
    const { p, q, cols, rows, restX, restY } = this, n = cols * rows, keep = 1 - (this.spec.drag ?? 0.035);
    this.time += STEP;
    const gust = Math.sin(this.time * 1.3) * 0.6 + Math.sin(this.time * 2.9) * 0.4, g = this.gravity * STEP * STEP;
    this.pin(m);
    for (let i = cols; i < n; i++) {
      const o = i * 3, w = this.wind * STEP * STEP * (1.6 + 1.6 * Math.sin(this.time * 3.1 + i * 0.7));
      const vx = (p[o] - q[o]) * keep, vy = (p[o + 1] - q[o + 1]) * keep, vz = (p[o + 2] - q[o + 2]) * keep;
      q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2];
      p[o] += vx + w * (0.8 + gust); p[o + 1] += vy - g; p[o + 2] += vz + w * (0.5 - gust);
    }
    for (let k = 0; k < 4; k++) {
      for (let i = cols; i < n; i++) {
        this.link(i - cols, i, restY[i], i < cols * 2);
        if (i % cols) this.link(i - 1, i, restX[i], false);
      }
    }
    const s = this.spheres;
    for (let b = 0; b < s.length; b += 4) for (let i = cols; i < n; i++) {
      const o = i * 3, dx = p[o] - s[b], dy = p[o + 1] - s[b + 1], dz = p[o + 2] - s[b + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = s[b + 3];
      if (d < r && d > 1e-4) { const f = (r - d) / d; p[o] += dx * f; p[o + 1] += dy * f; p[o + 2] += dz * f; }
    }
    const { behind } = this.spec;
    if (behind !== undefined) {
      const e = m.elements, l = Math.hypot(e[8], e[10]) || 1, zx = e[8] / l, zz = e[10] / l;
      for (let i = cols; i < n; i++) {
        const o = i * 3, c = (i % cols) * 3, d = (p[o] - p[c]) * zx + (p[o + 2] - p[c + 2]) * zz + behind;
        if (d < 0) { p[o] -= zx * d; p[o + 2] -= zz * d; }
      }
    }
    if (this.floor > -Infinity) for (let i = cols; i < n; i++) {
      const o = i * 3;
      if (p[o + 1] < this.floor) { p[o + 1] = this.floor; q[o] += (p[o] - q[o]) * 0.5; q[o + 2] += (p[o + 2] - q[o + 2]) * 0.5; }
    }
  }

  private link(a: number, b: number, rest: number, pinned: boolean) {
    const p = this.p, i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, f = (d - rest) / d;
    const ka = pinned ? 0 : 0.5 * f, kb = pinned ? f : 0.5 * f;
    p[i] += dx * ka; p[i + 1] += dy * ka; p[i + 2] += dz * ka;
    p[j] -= dx * kb; p[j + 1] -= dy * kb; p[j + 2] -= dz * kb;
  }

  dispose() { this.mesh.geometry.dispose(); }
}

/** Evenly spaced points on an arc around the y axis, for pinning skirts and capes. Angle 0 is behind (+Z). */
export function arc(r: number, y: number, from: number, to: number, n: number, zScale = 1): [number, number, number][] {
  return Array.from({ length: n }, (_, i) => { const a = from + ((to - from) * i) / (n - 1); return [Math.sin(a) * r, y, Math.cos(a) * r * zScale]; });
}
/** Outward and down from each pinned point, for flared skirts. */
export function flare(points: [number, number, number][], out: number, down: number): [number, number, number][] {
  return points.map(([x, , z]) => { const l = Math.hypot(x, z) || 1; return [(x / l) * out, -down, (z / l) * out]; });
}
