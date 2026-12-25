import * as B from '../../blocks';
import { hash3 } from '../../noise';
import { chainLine, clearAbove, freeTorii } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

/** Vey. A black sun standing on the earth, with a needle through it. */
export function meridian({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, disc = 30, hub = Y + 37;
  return {
    reach: R + 46, guard: R + 24, depth: 8,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 6, 70);
      b.polar(a.x, a.z, R + 40, (x, z, d, ang) => {
        const turn = ang - a.facing, r = hash3(x, 3, z);
        // An eclipse drawn on the floor: black heart, burning rim, rays that crack the plain outside.
        const ray = Math.abs(Math.sin(turn * 6 + Math.sin(d * 0.21) * 0.35)) * d;
        if (d < R) {
          const flame = 13.5 + Math.abs(Math.sin(turn * 9)) * 3 + Math.sin(turn * 5) * 1.2;
          b.set(x, Y - 1, z, d < 12 ? B.OBSIDIAN : d < flame ? B.BLOOD_CRYSTAL : Math.abs(d - (R - 1.5)) < 0.7 ? B.GILDED_BRICK : ray < 1 ? B.BLOOD_CRYSTAL : r < 0.2 ? B.VOID_STONE : B.BLACKSTONE_BRICKS);
          return;
        }
        if (d > R + 2 && ray < 2.2 - (d - R) * 0.03 && r < 0.8) { for (let y = Y + 4; y > Y - 8; y--) if (B.OPAQUE[b.get(x, y, z)]) { b.set(x, y, z, ray < 0.9 ? B.BLOOD_CRYSTAL : B.OBSIDIAN); break; } }
      });
      const [dx, dz] = at(R + 13, Math.PI), yaw = Math.PI / 2 - a.facing;
      b.oriented([dx, hub, dz], { yaw }, [-disc - 8, -disc - 8, -4, disc + 8, disc + 7, 4], (u, v, w) => {
        const q = Math.hypot(u, v), t = Math.atan2(v, u);
        const flare = disc + 1.5 + Math.abs(Math.sin(t * 8 + 0.6)) ** 3 * 5.5 + Math.sin(t * 3) * 1.4;
        if (q > flare || Math.abs(w) > 3) return -1;
        if (q > disc - 1.4) return Math.abs(w) < 1.6 ? (q > disc + 3 && hash3(Math.round(u), Math.round(v), 1) < 0.35 ? B.CURSED_CLOTH : B.BLOOD_CRYSTAL) : -1;
        // Cracks of light run inwards from the rim.
        const crack = Math.abs(Math.sin(t * 3.5 + Math.sin(q * 0.5) * 0.5)) * q < 0.85 && q > 9;
        if (crack && Math.abs(w) > 1.5) return B.BLOOD_CRYSTAL;
        const eye = (u / 9) ** 2 + (v / 3.6) ** 2;
        if (eye < 1 && w > 1.5) return eye > 0.72 ? B.BLOOD_CRYSTAL : Math.abs(u) < 1.4 ? B.OBSIDIAN : B.EMBER_ROCK;
        return hash3(Math.round(u) >> 1, Math.round(v) >> 1, 4) < 0.12 ? B.VOID_STONE : B.OBSIDIAN;
      });
      // The needle, just behind the disc.
      const [nx, nz] = at(R + 19, Math.PI);
      b.tube([nx, Y - 5, nz], [nx, 127, nz], 5.2, 1.4, (x, y, z) => (hash3(x, y >> 2, z) < 0.05 ? B.BLOOD_CRYSTAL : B.OBSIDIAN));
      for (const s of [-1, 1]) {
        const [fx, fz] = at(R + 13, Math.PI + s * 0.62), side = (h: number, k: number): [number, number, number] => [dx + Math.cos(yaw) * s * k, hub + h, dz - Math.sin(yaw) * s * k];
        chainLine(b, side(6, disc - 3), [fx, Y - 1, fz], -4, B.STORM_SLATE, 1);
        b.tube([dx + Math.cos(yaw) * s * 13, Y - 4, dz - Math.sin(yaw) * s * 13], side(-disc + 9, 11), 4.4, 2.2, B.OBSIDIAN);
      }
      // Leaning monoliths keep count of the days.
      for (let i = 0; i < 14; i++) {
        const turn = 0.3 + (i / 13) * (Math.PI * 2 - 0.6), [x, z] = at(R + 5, turn), tall = 9 + hash3(i, 2, a.x) * 11;
        if (angleGap(turn, Math.PI) < 0.75) continue;
        b.oriented([x, Y, z], { yaw: Math.atan2(a.x - x, a.z - z), lean: 0.14 }, [-2, -4, -1.2, 2, tall, 1.2], (u, v, w) => (v > tall - 3 && Math.abs(u) > tall - v ? -1 : w > 0.4 && Math.abs(u) < 0.6 && Math.round(v) % 3 !== 0 && v > 2 && v < tall - 3 ? B.BLOOD_CRYSTAL : B.OBSIDIAN));
      }
      for (const d of [R + 8, R + 20, R + 32]) { const [x, z] = at(d, 0); freeTorii(b, x, Y, z, a.facing, 6.5, 13, 1.1, { post: B.OBSIDIAN }); }
    },
  };
}
