import type { Noise } from '../noise';
import { lerp, smoothstep } from '../noise';
import type { Column } from '../worldgen';
import type { Anchor } from './layout';

/** Height of the plain that the thunder shrine's needle rises from. */
export const NEEDLE_DROP = 26;

/** Reshapes the ground around an anchor, and sets `pad` by how much it is under control. */
export function shapeAnchor(a: Anchor, x: number, z: number, c: Column, noise: Noise) {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), R = a.radius;
  const level = (flat: number, end: number, y = a.y) => {
    if (d >= end) return;
    c.h = lerp(c.h, y, 1 - smoothstep(flat, end, d));
    c.pad = Math.max(c.pad, 1 - smoothstep(flat, flat + (end - flat) * 0.45, d));
  };
  switch (a.sovereign) {
    case null: return level(64, 118);
    case 'kagerou': return level(R + 6, R + 42);
    case 'raijuna': return level(R + 34, R + 74, a.y - NEEDLE_DROP);
    case 'goroth': {
      if (d > R + 72) return;
      const ang = Math.atan2(dz, dx), peak = 21 + noise.n2(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6) * 8;
      const inner = a.y + peak * smoothstep(R + 1, R + 13, d) - smoothstep(R + 15, R + 40, d) * peak * 0.75;
      c.h = lerp(inner, c.h, smoothstep(R + 18, R + 70, d));
      c.pad = Math.max(c.pad, 1 - smoothstep(R + 10, R + 24, d));
      return;
    }
    case 'shiora': return level(R + 14, R + 52);
    case 'nihil': {
      // A dry moat of nothing, crossed only by the road.
      level(R + 26, R + 66);
      c.h -= 12 * smoothstep(R + 2, R + 5, d) * (1 - smoothstep(R + 17, R + 23, d + noise.n2(x / 9, z / 9) * 3));
      return;
    }
    case 'vey': return level(R + 34, R + 100);
  }
}
