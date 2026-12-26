import type * as THREE from 'three';
import * as B from '../../blocks';
import type { World } from '../../world';

const WIDE = 0.29, TALL = 1.7;

/** Whether a person fits at a point with something to stand on. Ground that is not loaded counts as fine. */
export function hasRoom(world: World, p: THREE.Vector3): boolean {
  const solid = (x: number, y: number, z: number) => { const id = world.get(Math.floor(x), Math.floor(y), Math.floor(z)); return id < 0 ? -1 : B.SOLID[id]; };
  let floor = false;
  for (let i = 0; i < 4; i++) {
    const x = p.x + (i & 1 ? WIDE : -WIDE), z = p.z + (i & 2 ? WIDE : -WIDE);
    if (solid(x, p.y + 0.05, z) === 1 || solid(x, p.y + 0.9, z) === 1 || solid(x, p.y + TALL, z) === 1) return false;
    if (solid(x, p.y - 0.1, z)) floor = true;
  }
  return floor && !B.waterLevel(Math.max(0, world.get(Math.floor(p.x), Math.floor(p.y + 0.9), Math.floor(p.z))));
}

/** Finds the closest standing room around a cell and writes it to `out`. In a sealed cell that is the cell itself. */
export function roomNear(world: World, at: { x: number; y: number; z: number }, out: THREE.Vector3) {
  for (let r = 1; r <= 4; r++) for (const dy of [0, 1, -1, 2, -2]) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    if (hasRoom(world, out.set(at.x + dx + 0.5, at.y + dy, at.z + dz + 0.5)) && !B.isFurniture(world.get(at.x + dx, at.y + dy, at.z + dz))) return;
  }
  out.set(at.x + 0.5, at.y, at.z + 0.5);
}
