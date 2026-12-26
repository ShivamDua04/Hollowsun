import * as B from './blocks';
import type { World } from './world';

const O = 1 << 20, S = 1 << 21;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Block behaviour over time: flowing water, falling sand, and plants that need support. */
export class Simulation {
  private water = new Set<number>();
  private falling = new Set<number>();
  private clock = 0;
  private tick = 0;
  /** A plant or torch lost its support. */
  onPop: (x: number, y: number, z: number, id: number) => void = () => {};

  constructor(private world: World) {}

  private key(x: number, y: number, z: number) { return ((x + O) * S + (z + O)) * 128 + y; }
  private unkey(k: number): [number, number, number] {
    const y = k % 128, r = (k - y) / 128, z = r % S;
    return [(r - z) / S - O, y, z - O];
  }

  notify(x: number, y: number, z: number) {
    for (const [dx, dy, dz] of [[0, 0, 0], [0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (ny < 0 || ny > 127) continue;
      const id = this.world.get(nx, ny, nz);
      if (id < 0) continue;
      if (B.BLOCKS[id].gravity) this.falling.add(this.key(nx, ny, nz));
      if (!B.SOLID[id]) this.water.add(this.key(nx, ny, nz));
    }
    const above = this.world.get(x, y + 1, z);
    if (above > 0) {
      const shape = B.BLOCKS[above].shape;
      if ((shape === 'plant' || shape === 'torch') && !canStandOn(above, this.world.get(x, y, z))) {
        this.world.set(x, y + 1, z, B.AIR);
        this.onPop(x, y + 1, z, above);
      }
    }
  }

  update(dt: number) {
    this.clock += dt;
    if (this.clock < 0.07) return;
    this.clock = Math.min(this.clock - 0.07, 0.07);
    this.tick++;
    if (this.falling.size) this.stepFalling();
    if (this.tick % 3 === 0 && this.water.size) this.stepWater();
  }

  private stepFalling() {
    const batch = [...this.falling];
    this.falling.clear();
    for (const k of batch) {
      const [x, y, z] = this.unkey(k);
      const id = this.world.get(x, y, z);
      if (id < 0 || !B.BLOCKS[id].gravity) continue;
      const below = this.world.get(x, y - 1, z);
      if (below < 0 || B.SOLID[below] || B.isFurniture(below)) continue;
      this.world.set(x, y, z, B.AIR);
      this.world.set(x, y - 1, z, id);
    }
  }

  private stepWater() {
    const batch = [...this.water].slice(0, 400);
    const changes: [number, number, number, number, number][] = [];
    for (const k of batch) {
      this.water.delete(k);
      const [x, y, z] = this.unkey(k);
      const id = this.world.get(x, y, z);
      if (id < 0 || B.SOLID[id] || id === B.WATER || B.isFurniture(id)) continue;
      const want = this.desired(x, y, z, id);
      if (want !== id) changes.push([x, y, z, want, id]);
    }
    for (const [x, y, z, want, old] of changes) {
      this.world.set(x, y, z, want);
      const shape = B.BLOCKS[old].shape;
      if (shape === 'plant' || shape === 'torch') this.onPop(x, y, z, old);
    }
  }

  private desired(x: number, y: number, z: number, id: number): number {
    const w = this.world;
    let level = 0, sources = 0;
    if (B.waterLevel(w.get(x, y + 1, z))) level = 7;
    for (const [dx, dz] of SIDES) {
      const n = B.waterLevel(w.get(x + dx, y, z + dz));
      if (!n) continue;
      const under = w.get(x + dx, y - 1, z + dz);
      // Water only spreads sideways once it is resting on something.
      if (under < 0 || B.SOLID[under] || under === B.WATER) level = Math.max(level, n - 1);
      if (n === 8) sources++;
    }
    const below = w.get(x, y - 1, z);
    if (sources >= 2 && below >= 0 && (B.SOLID[below] || below === B.WATER)) return B.WATER;
    if (level > 0) return B.flowId(level);
    return B.waterLevel(id) ? B.AIR : id;
  }
}

export function canStandOn(id: number, ground: number): boolean {
  if (ground < 0) return true;
  const shape = B.BLOCKS[id].shape;
  if (shape === 'torch') return B.SOLID[ground] === 1;
  if (shape !== 'plant') return true;
  if (id === B.DEAD_BUSH) return ground === B.SAND || ground === B.DIRT || ground === B.GRASS;
  return ground === B.GRASS || ground === B.DIRT || ground === B.SNOWY || ground === B.GRAVE_SOIL || ground === B.ASH;
}
