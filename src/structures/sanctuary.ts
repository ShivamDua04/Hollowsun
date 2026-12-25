import type { Feature } from './feature';
import type { Anchor } from './layout';
export function makeSanctuary(a: Anchor): Feature {
  return { site: { id: a.id, kind: 'sanctuary', name: a.name, x: a.x, y: a.y + 1, z: a.z, radius: a.radius, tier: 1 }, x: 0, z: 0, reach: 70, pad: null, markers: [], draw() {} };
}
