import * as THREE from 'three';
import type { World } from '../../world';
import { waterLevel } from '../../blocks';

const RANGE = 15, LIMIT = 700, W = RANGE * 2 + 1;
const NEAR: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
let searches = 0;
/** Allows a couple of path searches per frame, so a crowd never causes a hitch. Called by the director. */
export const refillSearches = () => { searches = 2; };

export interface Body { pos: THREE.Vector3; radius: number; height: number }

/** Finds ways around walls, through doorways and along ledges for one walking creature. */
export class Steering {
  /** Biggest drop it will step down. */
  drop = 3;
  private path: THREE.Vector3[] = [];
  private clock = Math.random() * 0.3;
  private straight = true;
  private goal = new THREE.Vector3(Infinity, 0, 0);
  /** False when the last search could not get close to the goal. */
  reachable = true;

  constructor(private world: World, private body: Body) {}

  private get tall() { return Math.ceil(this.body.height - 0.15); }

  /** Floor height when stepping into a column from height `y`, or -1 if it is a wall, a cliff or water. */
  stand(x: number, y: number, z: number, wet = false): number {
    const w = this.world;
    for (let fy = y + 1; fy >= y - this.drop; fy--) {
      if (!w.isSolid(x, fy - 1, z)) continue;
      if (!wet && waterLevel(w.get(x, fy, z)) > 0) return -1;
      for (let k = 0; k < this.tall; k++) if (w.isSolid(x, fy + k, z)) return -1;
      if (fy > y && w.isSolid(x, fy + this.tall - 1, z)) return -1;
      if (this.body.radius > 0.75) for (let k = 0; k < 4; k++) if (w.isSolid(x + NEAR[k][0], fy + 1, z + NEAR[k][1])) return -1;
      return fy;
    }
    return -1;
  }

  /** True when walking straight there never meets a wall or a drop. */
  clear(tx: number, tz: number, limit = 9): boolean {
    const p = this.body.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), n = Math.ceil(Math.min(d, limit) / 0.6);
    let y = Math.floor(p.y + 0.3), lx = Math.floor(p.x), lz = Math.floor(p.z);
    const wet = waterLevel(this.world.get(lx, y, lz)) > 0;
    for (let i = 1; i <= n; i++) {
      const t = (i * 0.6) / Math.max(d, 0.6), x = Math.floor(p.x + dx * Math.min(1, t)), z = Math.floor(p.z + dz * Math.min(1, t));
      if (x === lx && z === lz) continue;
      const fy = this.stand(x, y, z, wet);
      if (fy < 0) return false;
      y = fy; lx = x; lz = z;
    }
    return true;
  }

  /** Writes the direction to walk in towards a point. Returns false when it should stand still. */
  towards(goal: THREE.Vector3, dt: number, out: THREE.Vector3): boolean {
    const p = this.body.pos;
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0.28;
      this.straight = this.clear(goal.x, goal.z);
      if (this.straight) { this.path.length = 0; this.reachable = true; }
      else if ((!this.path.length || this.goal.distanceToSquared(goal) > 4) && searches > 0) {
        searches--;
        this.goal.copy(goal);
        this.search(goal);
        this.clock = 0.6;
      }
    }
    while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 0.45) this.path.shift();
    const next = this.straight ? goal : this.path[0];
    if (!next) return false;
    out.set(next.x - p.x, 0, next.z - p.z);
    if (out.lengthSq() < 0.01) return false;
    out.normalize();
    return true;
  }

  private search(goal: THREE.Vector3) {
    const p = this.body.pos, ox = Math.floor(p.x) - RANGE, oz = Math.floor(p.z) - RANGE;
    const gx = Math.floor(goal.x) - ox, gz = Math.floor(goal.z) - oz;
    const from = new Int16Array(W * W).fill(-1), height = new Int16Array(W * W);
    const start = RANGE * W + RANGE, queue = [start];
    from[start] = start; height[start] = Math.floor(p.y + 0.3);
    let best = start, near = Infinity;
    for (let head = 0; head < queue.length && head < LIMIT; head++) {
      const at = queue[head], x = at % W, z = (at - x) / W, d = Math.hypot(x - gx, z - gz) + Math.abs(height[at] - goal.y) * 0.5;
      if (d < near) { near = d; best = at; if (Math.abs(x - gx) <= 1 && Math.abs(z - gz) <= 1) break; }
      for (let k = 0; k < 8; k++) {
        const nx = x + NEAR[k][0], nz = z + NEAR[k][1], n = nz * W + nx;
        if (nx < 0 || nz < 0 || nx >= W || nz >= W || from[n] >= 0) continue;
        // Cutting a corner would catch the body on it.
        if (k > 3 && (from[z * W + nx] < 0 || from[nz * W + x] < 0)) continue;
        const y = this.stand(nx + ox, height[at], nz + oz);
        if (y < 0) continue;
        from[n] = at; height[n] = y; queue.push(n);
      }
    }
    this.path = [];
    for (let at = best; at !== start; at = from[at]) this.path.push(new THREE.Vector3((at % W) + ox + 0.5, height[at], Math.floor(at / W) + oz + 0.5));
    this.path.reverse();
    this.reachable = near < 3;
  }
}
