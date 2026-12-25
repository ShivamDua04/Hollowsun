import type { World } from '../world';

/** Standing height near `y`: under roofs rather than on them, and out of pits. Null if there is no room. */
export function floorNear(world: World, x: number, z: number, y: number, up = 5, down = 7): number | null {
  const bx = Math.floor(x), bz = Math.floor(z), top = Math.floor(y);
  for (let h = top + up; h > top - down; h--) if (world.isSolid(bx, h - 1, bz) && !world.isSolid(bx, h, bz) && !world.isSolid(bx, h + 1, bz)) return h;
  return null;
}
