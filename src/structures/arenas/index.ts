import type { Feature } from '../feature';
import { MarkerList } from '../feature';
import type { Anchor } from '../layout';
export function buildArena(a: Anchor, _seed: number): Feature {
  const m = new MarkerList(a.id, a.tier);
  return { site: { id: a.id, kind: 'arena', name: a.name, x: a.x, y: a.y + 1, z: a.z, radius: a.radius, tier: a.tier, sovereign: a.sovereign ?? undefined }, x: a.x, z: a.z, reach: 70, pad: null, markers: m.items, draw() {} };
}
