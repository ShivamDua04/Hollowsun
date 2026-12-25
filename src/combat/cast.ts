import type * as THREE from 'three';
import { SOLID } from '../blocks';
import type { World } from '../world';

/** Distance along a unit ray to the first solid block, or `reach`. Allocates nothing; unloaded terrain counts as empty. */
export function castSolid(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach: number): number {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz), t = 0;
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const ex = dx ? Math.abs(1 / dx) : Infinity, ey = dy ? Math.abs(1 / dy) : Infinity, ez = dz ? Math.abs(1 / dz) : Infinity;
  let nx = dx ? ((dx > 0 ? x + 1 : x) - ox) / dx : Infinity;
  let ny = dy ? ((dy > 0 ? y + 1 : y) - oy) / dy : Infinity;
  let nz = dz ? ((dz > 0 ? z + 1 : z) - oz) / dz : Infinity;
  while (t <= reach) {
    const id = w.get(x, y, z);
    if (id > 0 && SOLID[id]) return t;
    if (nx < ny && nx < nz) { t = nx; nx += ex; x += sx; } else if (ny < nz) { t = ny; ny += ey; y += sy; } else { t = nz; nz += ez; z += sz; }
  }
  return reach;
}

/** True if no solid block stands between two points. */
export function clearLine(w: World, a: THREE.Vector3, bx: number, by: number, bz: number): boolean {
  const dx = bx - a.x, dy = by - a.y, dz = bz - a.z, d = Math.hypot(dx, dy, dz);
  return d < 0.01 || castSolid(w, a.x, a.y, a.z, dx / d, dy / d, dz / d, d) >= d;
}
