import * as THREE from 'three';
import type { Ctx } from '../../core/contract';

type Cell = [x: number, y: number, z: number, id: number];

/** The round stage of a duel: floor lookups, bounds, and block changes that heal when it ends. */
export class Arena {
  private scars = new Map<string, Cell>();
  constructor(private ctx: Ctx, readonly centre: THREE.Vector3, readonly radius: number) {}

  /** Height of the floor nearest to the arena's own level, so roofs and pits are ignored. */
  floor(x: number, z: number): number {
    const w = this.ctx.world, bx = Math.floor(x), bz = Math.floor(z), cy = Math.round(this.centre.y);
    for (let d = 0; d <= 9; d++) for (const y of d ? [cy - d, cy + d] : [cy]) if (!w.isSolid(bx, y, bz) && !w.isSolid(bx, y + 1, bz) && w.isSolid(bx, y - 1, bz)) return y;
    return cy;
  }
  /** Same point on the floor. */
  ground(p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 { return out.set(p.x, this.floor(p.x, p.z), p.z); }
  at(angle: number, r: number): THREE.Vector3 { const x = this.centre.x + Math.sin(angle) * r, z = this.centre.z + Math.cos(angle) * r; return new THREE.Vector3(x, this.floor(x, z), z); }
  random(rMax = this.radius - 3): THREE.Vector3 { return this.at(Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * rMax); }
  distance(p: THREE.Vector3): number { return Math.hypot(p.x - this.centre.x, p.z - this.centre.z); }
  /** Pulls a point inside the ring. Returns true if it had left. */
  clamp(p: THREE.Vector3, margin = 1.5): boolean {
    const d = this.distance(p), r = this.radius - margin;
    if (d <= r) return false;
    p.x = this.centre.x + ((p.x - this.centre.x) / d) * r; p.z = this.centre.z + ((p.z - this.centre.z) / d) * r;
    return true;
  }
  /** Room for a body of this size to stand. */
  free(p: THREE.Vector3, height: number, r: number): boolean {
    for (let y = 0; y < height; y++) for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (this.ctx.world.isSolid(Math.floor(p.x + dx), Math.floor(p.y + y + 0.1), Math.floor(p.z + dz))) return false;
    return true;
  }

  /** Changes blocks until `heal` is called. Only existing solid blocks are replaced. */
  scar(cells: Iterable<Cell>) {
    const w = this.ctx.world, out: Cell[] = [];
    for (const [x, y, z, id] of cells) {
      const old = w.get(x, y, z), key = `${x},${y},${z}`;
      if (old < 0 || old === id) continue;
      if (!this.scars.has(key)) this.scars.set(key, [x, y, z, old]);
      out.push([x, y, z, id]);
    }
    if (out.length) w.setMany(out);
  }
  heal() { if (this.scars.size) this.ctx.world.setMany([...this.scars.values()]); this.scars.clear(); }
}
