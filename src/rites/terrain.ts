import * as THREE from 'three';
import * as B from '../blocks';
import type { World } from '../world';
import { fxOf } from '../fx/fx';
import type { Ctx } from '../core/contract';

type Cell = [x: number, y: number, z: number, id: number];

/** Terrain that powers may change: loaded, breakable, dry and not part of a protected place. */
export function breakable(world: World, x: number, y: number, z: number): boolean {
  const id = world.get(x, y, z);
  return id > 0 && id !== B.BEDROCK && !B.isFurniture(id) && !B.waterLevel(id) && !world.gen.structures.isProtected(x, y, z);
}
/** Air or plants, where a power may build. */
export function vacant(world: World, x: number, y: number, z: number): boolean {
  const id = world.get(x, y, z);
  return id >= 0 && !B.SOLID[id] && !B.isFurniture(id) && !B.waterLevel(id) && !world.gen.structures.isProtected(x, y, z);
}

const isWood = (id: number) => { const n = B.BLOCKS[id]; return !!n && (n.shape === 'leaves' || (n.sound === 'wood' && n.category === 'Nature')); };

/**
 * Collects cuts from a power and applies them in batches, so one flying slash costs a few mesh rebuilds, not hundreds.
 * Trees that lose their trunk come down with it.
 */
export class Carver {
  private cells = new Map<string, Cell>();
  private felled = 0;
  constructor(private ctx: Ctx) {}

  /** Queues a block to become `to` (air by default). Returns the old block id, or 0 if it cannot be cut. */
  cut(x: number, y: number, z: number, to = B.AIR): number {
    const key = `${x},${y},${z}`, w = this.ctx.world;
    if (this.cells.has(key) || !breakable(w, x, y, z)) return 0;
    const id = w.get(x, y, z);
    if (id === to) return 0;
    this.cells.set(key, [x, y, z, to]);
    if (to === B.AIR && isWood(id) && B.OPAQUE[id]) this.fell(x, y, z);
    return id;
  }

  /** Removes everything of a tree above a cut, with falling pieces. */
  private fell(x: number, y: number, z: number) {
    const w = this.ctx.world, fx = fxOf(this.ctx), open: [number, number, number][] = [[x, y, z]];
    let logs = 0, shown = 0;
    while (open.length && this.felled < 900 && logs < 260) {
      const [cx, cy, cz] = open.pop()!;
      for (let dy = 0; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, nz = cz + dz, key = `${nx},${ny},${nz}`, id = w.get(nx, ny, nz);
        if (id <= 0 || !isWood(id) || this.cells.has(key) || Math.hypot(nx - x, nz - z) > 6 || !breakable(w, nx, ny, nz)) continue;
        this.cells.set(key, [nx, ny, nz, B.AIR]);
        this.felled++; logs++;
        open.push([nx, ny, nz]);
        if (B.OPAQUE[id] ? shown < 26 : shown < 16 && Math.random() < 0.15) { shown++; fx.rubble(_p.set(nx + 0.5, ny + 0.5, nz + 0.5), { block: id, count: 1, speed: 3, size: B.OPAQUE[id] ? 0.8 : 0.55, seconds: 2.2, gravity: 16 }); }
      }
    }
  }

  /** Queues a filled ball of blocks. */
  sphere(at: THREE.Vector3, r: number, to = B.AIR, each?: (x: number, y: number, z: number, id: number) => void) {
    for (let y = Math.floor(at.y - r); y <= at.y + r; y++) for (let z = Math.floor(at.z - r); z <= at.z + r; z++) for (let x = Math.floor(at.x - r); x <= at.x + r; x++) {
      if (Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y, z + 0.5 - at.z) > r) continue;
      const id = this.cut(x, y, z, to);
      if (id) each?.(x, y, z, id);
    }
  }

  /** Queues a new block where there is room. */
  build(x: number, y: number, z: number, id: number): boolean {
    if (!vacant(this.ctx.world, x, y, z)) return false;
    this.cells.set(`${x},${y},${z}`, [x, y, z, id]);
    return true;
  }

  flush() {
    if (this.cells.size) this.ctx.world.setMany(this.cells.values());
    this.cells.clear();
  }
}
const _p = new THREE.Vector3();
