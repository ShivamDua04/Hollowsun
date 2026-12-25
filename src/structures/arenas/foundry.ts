import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Brush } from '../brush';
import { chainLine, clearAbove, freeTorii, sword } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

/** Goroth. A furnace the size of a church, in a crater, still burning a city that is no longer there. */
export function foundry({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, crackAt = (x: number, z: number) => Math.abs(Math.sin(x * 0.21 + Math.sin(z * 0.17) * 1.9) + Math.sin(z * 0.24 + Math.sin(x * 0.11) * 1.4));
  return {
    reach: R + 34, guard: R + 13, depth: 8,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 0.6, 50);
      b.polar(a.x, a.z, R + 16, (x, z, d, ang) => {
        const r = hash3(x, 3, z), gap = angleGap(ang, a.facing);
        if (d < R + 1) {
          const crack = crackAt(x, z), ring = Math.abs(d - 12) < 0.6 || Math.abs(d - (R - 2)) < 0.6;
          b.set(x, Y - 1, z, ring ? B.GILDED_BRICK : d > 5 && crack < 0.11 ? B.EMBER_ROCK : d > 5 && crack < 0.24 ? B.OBSIDIAN : r < 0.25 ? B.CRACKED_BRICKS : r < 0.4 ? B.BLACKSTONE : B.BLACKSTONE_BRICKS);
          return;
        }
        // Molten falls run down the crater wall.
        if (gap < 0.3) return;
        const fall = Math.abs(Math.sin(ang * 3.5 + 0.6)) > 0.985 - (d - R) * 0.001;
        for (let y = Y - 1; y < Y + 30; y++) { const id = b.get(x, y, z); if (id > 0 && B.OPAQUE[id] && fall) b.set(x, y, z, r < 0.85 ? B.EMBER_ROCK : B.OBSIDIAN); }
      });
      furnace(b);
      // Chains cross the crater and hold the crucible over the middle.
      for (let i = 0; i < 4; i++) { const [x, z] = at(R + 6, 0.8 + i * 1.5708); chainLine(b, [x, Y + 27, z], [a.x, Y + 29, a.z], 5, B.STORM_SLATE, 0.8); b.tube([x, Y + 8, z], [x, Y + 30, z], 2, 1.2, (_x, y) => ((y - Y) % 6 === 0 ? B.GILDED_BRICK : B.OBSIDIAN)); }
      b.polar(a.x, a.z, 7, (x, z, d) => { for (let v = 0; v < 9; v++) { const r = 2.4 + Math.sqrt(v / 8) * 4; if (d <= r) b.set(x, Y + 21 + v, z, v > 6 && d < r - 1.1 ? B.EMBER_ROCK : v === 7 ? B.GILDED_BRICK : hash3(x, v, z) < 0.1 ? B.EMBER_ROCK : B.OBSIDIAN); } });
      const [gx, gz] = at(R + 7, 0); freeTorii(b, gx, Y, gz, a.facing, 7, 14, 1.4, { post: B.OBSIDIAN });
      hammer(b);
    },
  };

  /** A chapel front whose doors are the mouth of a furnace. */
  function furnace(b: Brush) {
    const [x, z] = at(R + 3, Math.PI);
    if (!b.near(x, z, 26)) return;
    b.oriented([x, Y, z], { yaw: Math.PI / 2 - a.facing }, [-17, -3, -9, 17, 46, 2], (u, v, w) => {
      const s = Math.abs(u), iu = Math.round(u), iv = Math.round(v), iw = Math.round(w), r = hash3(iu, iv, iw, 6);
      const stack = Math.hypot(s - 12, w + 5), stackTall = 41 - (u > 0 ? 7 : 0) - r * 2;
      if (stack < 3.4 - v * 0.02 && v < stackTall) return stack < 1.6 && v > 20 ? B.EMBER_ROCK : iv % 8 === 0 ? B.GILDED_BRICK : r < 0.12 ? B.CRACKED_BRICKS : B.OBSIDIAN;
      const front = 24 - Math.max(0, s - 5) * 1.25;
      if (v > front || s > 15 || w > 1.2) return -1;
      const mouth = s < 6 && v > 1 && v < 11 - (s * s) * 0.14 + 3;
      if (mouth) return w > -2.4 ? ((iu + 18) % 3 === 0 && w > -0.6 ? B.IRON_GRATE : B.AIR) : B.EMBER_ROCK;
      const eye = Math.hypot(s - 4.6, (v - 17) * 1.3) < 1.9;
      if (eye && w > -1) return B.EMBER_ROCK;
      if (w > 0 && !(s < 8 && v > 13 && v < 15.4) && Math.abs(v - front) > 1.6 && s < 13) return -1;
      return Math.abs(v - front) < 1.7 || (v > 13 && v < 15.4 && s < 8) ? B.GILDED_BRICK : r < 0.15 ? B.CRACKED_BRICKS : B.BLACKSTONE_BRICKS;
    });
  }

  /** The Saint's first hammer, dropped against the rim. */
  function hammer(b: Brush) {
    const [x, z] = at(R + 9, 1.9);
    b.oriented([x, Y + 10, z], { yaw: 0.8 - a.facing, lean: 0.35, roll: 0.5 }, [-7, -5, -5, 7, 32, 5], (u, v, w) => {
      if (v < 5) return Math.abs(u) > 6 || Math.abs(w) > 3.6 ? -1 : Math.abs(u) > 4.6 ? B.GILDED_BRICK : hash3(Math.round(u), Math.round(v), Math.round(w)) < 0.12 ? B.EMBER_ROCK : B.OBSIDIAN;
      return Math.hypot(u, w) < 1.2 ? (Math.floor(v) % 4 === 0 ? B.GILDED_BRICK : B.DARK_PLANKS) : -1;
    });
    const [sx, sz] = at(R + 11, -1.7).map(Math.round);
    sword(b, sx, Y + 16, sz, { kind: 'cleaver', length: 26, yaw: 1 - a.facing, lean: -0.3, steel: B.OBSIDIAN, edge: B.EMBER_ROCK });
  }
}
