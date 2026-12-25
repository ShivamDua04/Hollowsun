import { AIR, BLOCKS } from '../blocks';
import { CH, CS, cellIndex } from './grid';

/** A block id, or a function of world coordinates that returns one. A negative id leaves the cell alone. */
export type Paint = number | ((x: number, y: number, z: number) => number);
const pick = (p: Paint, x: number, y: number, z: number) => (typeof p === 'number' ? p : p(x, y, z));

/**
 * Draws into one chunk using world coordinates. Everything outside the chunk is ignored, so a
 * structure is drawn in full by every chunk it touches and always lines up.
 */
export class Brush {
  constructor(readonly out: Uint8Array, readonly ox: number, readonly oz: number) {}

  touches(x0: number, z0: number, x1: number, z1: number) {
    return x1 >= this.ox && x0 < this.ox + CS && z1 >= this.oz && z0 < this.oz + CS;
  }
  near(x: number, z: number, r: number) { return this.touches(x - r, z - r, x + r, z + r); }

  /** Only meaningful inside the chunk: returns -1 elsewhere. */
  get(x: number, y: number, z: number): number {
    const lx = x - this.ox, lz = z - this.oz;
    if (lx < 0 || lz < 0 || lx >= CS || lz >= CS || y < 0 || y >= CH) return -1;
    return this.out[cellIndex(lx, y, lz)];
  }

  set(x: number, y: number, z: number, id: number) {
    const lx = x - this.ox, lz = z - this.oz;
    if (id < 0 || lx < 0 || lz < 0 || lx >= CS || lz >= CS || y < 1 || y >= CH) return;
    this.out[cellIndex(lx, y, lz)] = id;
  }

  /** Only fills air, for leaves, plants and dressing. */
  soft(x: number, y: number, z: number, id: number) {
    const cur = this.get(x, y, z);
    if (cur === AIR || (cur > 0 && BLOCKS[cur].shape === 'plant')) this.set(x, y, z, id);
  }

  /** Inclusive box. */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    x0 = Math.max(Math.ceil(x0), this.ox); x1 = Math.min(Math.floor(x1), this.ox + CS - 1);
    z0 = Math.max(Math.ceil(z0), this.oz); z1 = Math.min(Math.floor(z1), this.oz + CS - 1);
    y0 = Math.max(Math.ceil(y0), 1); y1 = Math.min(Math.floor(y1), CH - 1);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const id = pick(paint, x, y, z);
      if (id >= 0) this.out[cellIndex(x - this.ox, y, z - this.oz)] = id;
    }
  }

  /** Every column of the chunk within `r` of a point, with its polar coordinates. */
  polar(cx: number, cz: number, r: number, fn: (x: number, z: number, d: number, a: number) => void) {
    if (!this.near(cx, cz, r)) return;
    for (let z = Math.max(this.oz, Math.floor(cz - r)); z <= Math.min(this.oz + CS - 1, cz + r); z++) {
      for (let x = Math.max(this.ox, Math.floor(cx - r)); x <= Math.min(this.ox + CS - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d <= r) fn(x, z, d, Math.atan2(z - cz, x - cx));
      }
    }
  }

  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint, soft = false) {
    if (!this.touches(cx - rx, cz - rz, cx + rx, cz + rz)) return;
    this.fill(cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz, (x, y, z) => {
      const u = (x - cx) / rx, v = (y - cy) / ry, w = (z - cz) / rz;
      if (u * u + v * v + w * w > 1 || (soft && this.get(x, y, z) !== AIR)) return -1;
      return pick(paint, x, y, z);
    });
  }

  /** Tapered capsule between two points: limbs, ribs, roots, beams. */
  tube(a: Vec, b: Vec, ra: number, rb: number, paint: Paint) {
    const m = Math.max(ra, rb);
    const x0 = Math.min(a[0], b[0]) - m, x1 = Math.max(a[0], b[0]) + m, z0 = Math.min(a[2], b[2]) - m, z1 = Math.max(a[2], b[2]) + m;
    if (!this.touches(x0, z0, x1, z1)) return;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len2 = dx * dx + dy * dy + dz * dz || 1;
    this.fill(x0, Math.min(a[1], b[1]) - m, z0, x1, Math.max(a[1], b[1]) + m, z1, (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / len2)), r = ra + (rb - ra) * t;
      const ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t;
      return ex * ex + ey * ey + ez * ez <= r * r ? pick(paint, x, y, z) : -1;
    });
  }

  /** Tubes through a list of points, tapering from `ra` to `rb`. */
  curve(points: Vec[], ra: number, rb: number, paint: Paint) {
    const n = points.length - 1;
    for (let i = 0; i < n; i++) this.tube(points[i], points[i + 1], ra + ((rb - ra) * i) / n, ra + ((rb - ra) * (i + 1)) / n, paint);
  }

  /**
   * Rotated box. `fn` receives local coordinates (u right, v up, w forward) measured from the
   * pivot, and returns a block id or -1. `yaw` turns around Y, then `lean` tips the top towards
   * the forward direction and `roll` tips it sideways.
   */
  oriented(pivot: Vec, rot: { yaw: number; lean?: number; roll?: number }, box: [u0: number, v0: number, w0: number, u1: number, v1: number, w1: number], fn: (u: number, v: number, w: number) => number) {
    const { yaw, lean = 0, roll = 0 } = rot;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cl = Math.cos(lean), sl = Math.sin(lean), cr = Math.cos(roll), sr = Math.sin(roll);
    // Columns of the rotation matrix: images of the local axes.
    const turn = (x: number, y: number, z: number): Vec => {
      const x1 = x * cr + y * sr, y1 = -x * sr + y * cr;
      const y2 = y1 * cl - z * sl, z2 = y1 * sl + z * cl;
      return [x1 * cy + z2 * sy, y2, -x1 * sy + z2 * cy];
    };
    const U = turn(1, 0, 0), V = turn(0, 1, 0), W = turn(0, 0, 1);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const u = box[i & 1 ? 3 : 0], v = box[i & 2 ? 4 : 1], w = box[i & 4 ? 5 : 2];
      for (let k = 0; k < 3; k++) { const p = pivot[k] + U[k] * u + V[k] * v + W[k] * w; lo[k] = Math.min(lo[k], p); hi[k] = Math.max(hi[k], p); }
    }
    if (!this.touches(lo[0], lo[2], hi[0], hi[2])) return;
    this.fill(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], (x, y, z) => {
      const px = x - pivot[0], py = y - pivot[1], pz = z - pivot[2];
      const u = px * U[0] + py * U[1] + pz * U[2], v = px * V[0] + py * V[1] + pz * V[2], w = px * W[0] + py * W[1] + pz * W[2];
      return u < box[0] || u > box[3] || v < box[1] || v > box[4] || w < box[2] || w > box[5] ? -1 : fn(u, v, w);
    });
  }

  /** A frame turned by quarter turns: local +z points to world +z, -x, -z, +x for rot 0..3. */
  turned(x: number, y: number, z: number, rot: number) { return new Turned(this, x, y, z, rot & 3); }
}

export type Vec = [x: number, y: number, z: number];

export class Turned {
  private c: number; private s: number;
  constructor(readonly brush: Brush, readonly x: number, readonly y: number, readonly z: number, readonly rot: number) {
    this.c = [1, 0, -1, 0][rot]; this.s = [0, 1, 0, -1][rot];
  }
  wx(lx: number, lz: number) { return this.x + lx * this.c - lz * this.s; }
  wz(lx: number, lz: number) { return this.z + lx * this.s + lz * this.c; }
  at(lx: number, ly: number, lz: number): Vec { return [this.wx(lx, lz), this.y + ly, this.wz(lx, lz)]; }
  set(lx: number, ly: number, lz: number, id: number) { this.brush.set(this.wx(lx, lz), this.y + ly, this.wz(lx, lz), id); }
  soft(lx: number, ly: number, lz: number, id: number) { this.brush.soft(this.wx(lx, lz), this.y + ly, this.wz(lx, lz), id); }
  /** `paint` functions receive local coordinates. */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint) {
    const local: Paint = typeof paint === 'number' ? paint : (x, y, z) => {
      const dx = x - this.x, dz = z - this.z;
      return paint(dx * this.c + dz * this.s, y - this.y, -dx * this.s + dz * this.c);
    };
    this.brush.fill(this.wx(x0, z0), this.y + y0, this.wz(x0, z0), this.wx(x1, z1), this.y + y1, this.wz(x1, z1), local);
  }
  tube(a: Vec, b: Vec, ra: number, rb: number, paint: Paint) { this.brush.tube(this.at(...a), this.at(...b), ra, rb, paint); }
  curve(points: Vec[], ra: number, rb: number, paint: Paint) { this.brush.curve(points.map((p) => this.at(...p)), ra, rb, paint); }
  ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: Paint) { const [wx, wy, wz] = this.at(x, y, z); this.brush.ellipsoid(wx, wy, wz, this.rot & 1 ? rz : rx, ry, this.rot & 1 ? rx : rz, paint); }
  /** World yaw for a marker that should face local direction (lx, lz). Models face -Z at yaw 0. */
  yaw(lx: number, lz: number) { return Math.atan2(-(lx * this.c - lz * this.s), -(lx * this.s + lz * this.c)); }
}
