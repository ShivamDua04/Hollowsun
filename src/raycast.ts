import * as THREE from 'three';
import { BLOCKS, hitBox } from './blocks';
import type { World } from './world';

export interface Hit { x: number; y: number; z: number; id: number; normal: THREE.Vector3; point: THREE.Vector3; dist: number }

/** Walks the grid cell by cell and returns the first block whose shape the ray touches. */
export function raycast(world: World, o: THREE.Vector3, d: THREE.Vector3, reach: number, solidOnly = false): Hit | null {
  const cell = [Math.floor(o.x), Math.floor(o.y), Math.floor(o.z)];
  const org = [o.x, o.y, o.z], dir = [d.x, d.y, d.z];
  const step = dir.map(Math.sign);
  const delta = dir.map((v) => (v ? Math.abs(1 / v) : Infinity));
  const next = dir.map((v, a) => (v ? ((v > 0 ? cell[a] + 1 : cell[a]) - org[a]) / v : Infinity));
  for (let t = 0; t <= reach;) {
    const id = world.get(cell[0], cell[1], cell[2]);
    if (id > 0) {
      const shape = BLOCKS[id].shape;
      if (shape !== 'liquid' && !(solidOnly && (shape === 'plant' || shape === 'torch'))) {
        const h = boxHit(org, dir, cell, hitBox(id));
        if (h && h.t <= reach) {
          const normal = new THREE.Vector3();
          if (h.axis >= 0) normal.setComponent(h.axis, -step[h.axis]);
          return { x: cell[0], y: cell[1], z: cell[2], id, normal, point: d.clone().multiplyScalar(h.t).add(o), dist: h.t };
        }
      }
    }
    const a = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    t = next[a];
    next[a] += delta[a];
    cell[a] += step[a];
  }
  return null;
}

function boxHit(o: number[], d: number[], cell: number[], b: readonly number[]): { t: number; axis: number } | null {
  let near = -Infinity, far = Infinity, axis = -1;
  for (let a = 0; a < 3; a++) {
    const lo = cell[a] + b[a], hi = cell[a] + b[a + 3];
    if (!d[a]) { if (o[a] < lo || o[a] > hi) return null; continue; }
    let t0 = (lo - o[a]) / d[a], t1 = (hi - o[a]) / d[a];
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > near) { near = t0; axis = a; }
    far = Math.min(far, t1);
  }
  if (near > far || far < 0) return null;
  return near < 0 ? { t: 0, axis: -1 } : { t: near, axis };
}
