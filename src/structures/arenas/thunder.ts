import * as B from '../../blocks';
import { hash3, smoothstep } from '../../noise';
import { NEEDLE_DROP } from '../layout';
import { chainLine, clearAbove, freeTorii } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

/** Raijuna. A shrine on a needle of slate, ringed by lightning rods, with seven war drums hung in the sky. */
export function thunder({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, plain = Y - NEEDLE_DROP, cos = Math.cos(a.facing), sin = Math.sin(a.facing);
  return {
    reach: R + 34, guard: R + NEEDLE_DROP + 6, depth: NEEDLE_DROP + 6,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 4, 40);
      b.polar(a.x, a.z, R + 4, (x, z, d, ang) => {
        const rough = Math.sin(ang * 7 + 1) * 1.3 + Math.sin(ang * 17) * 0.8 + hash3(x, 2, z) * 1.2;
        for (let y = plain - 3; y < Y; y++) {
          const t = (Y - y) / NEEDLE_DROP, r = R + 2.4 - smoothstep(0, 0.5, t) * 11 + smoothstep(0.55, 1.1, t) * 8 + rough * Math.min(1, t * 4);
          if (d > r) continue;
          b.set(x, y, z, hash3(x >> 1, y >> 2, z >> 1) < 0.12 ? B.BLACKSTONE : d > r - 2 && hash3(x, y, z) < 0.02 ? B.STORM_CRYSTAL : B.STORM_SLATE);
        }
        const gap = angleGap(ang, a.facing), entry = gap * d < 5 && gap < 1;
        if (d < R + 0.5) {
          const spoke = d > 9 && d < R - 3 && Math.abs(((ang * 4) / Math.PI) - Math.round((ang * 4) / Math.PI)) * d < 0.7;
          b.set(x, Y - 1, z, Math.abs(d - 9) < 0.6 || Math.abs(d - (R - 3)) < 0.6 ? B.GILDED_BRICK : spoke || d < 1.6 ? B.STORM_CRYSTAL : hash3(x, 6, z) < 0.12 ? B.CRACKED_BRICKS : d < 9 ? B.BLACKSTONE : B.BLACKSTONE_BRICKS);
        } else if (d < R + 2.4 && !entry) b.fill(x, Y, z, x, Y + (Math.floor(ang * 9) % 3 === 0 ? 2 : 1), z, B.BLACKSTONE_BRICKS);
      });
      // The long stair up, on pointed arches.
      b.polar(a.x, a.z, R + NEEDLE_DROP + 5, (x, z, d) => {
        const along = (x - a.x) * cos + (z - a.z) * sin, side = Math.abs((z - a.z) * cos - (x - a.x) * sin);
        if (d < R || along < R - 1 || side > 5.5) return;
        const y = Y - 1 - Math.max(0, Math.floor(along - R - 1));
        if (y < plain - 1) return;
        const bay = ((along - R) % 9) - 4.5, arch = y - 4 - Math.abs(bay) * 1.6;
        b.fill(x, y + 1, z, x, y + 9, z, B.AIR);
        b.fill(x, Math.max(plain - 2, y - 3), z, x, y, z, side > 4.4 ? B.GILDED_BRICK : B.BLACKSTONE_BRICKS);
        if (Math.abs(bay) > 1.2) b.fill(x, Math.max(plain - 2, arch), z, x, y - 3, z, B.BLACKSTONE_BRICKS);
        if (Math.abs(bay) > 3.3) b.fill(x, plain - 2, z, x, y - 3, z, B.STORM_SLATE);
        if (side > 4.4) b.set(x, y + 1, z, Math.abs(bay) > 3.9 ? B.STORM_CRYSTAL : B.BLACKSTONE_BRICKS);
      });
      const [gx, gz] = at(R + 1, 0); freeTorii(b, gx, Y, gz, a.facing, 6.5, 13, 1);
      const [lx, lz] = at(R + NEEDLE_DROP + 3, 0); freeTorii(b, lx, plain, lz, a.facing, 7, 12, 1);
      const [sx, sz] = at(R + 1.5, Math.PI); freeTorii(b, sx, Y, sz, a.facing, 15, 23, 1.7, { broken: true });
      // Lightning rods.
      for (let i = 0; i < 10; i++) {
        const turn = 0.42 + (i / 9) * (Math.PI * 2 - 0.84), [x, z] = at(R + 2, turn), tall = 9 + (i % 3) * 5;
        if (angleGap(turn, Math.PI) < 0.3) continue;
        b.tube([x, Y - 3, z], [x + (x - a.x) * 0.06, Y + tall, z + (z - a.z) * 0.06], 1.3, 0.5, (_x, y) => (y > Y + tall - 4 ? B.STORM_CRYSTAL : (y - Y) % 5 === 0 ? B.GILDED_BRICK : B.BLACKSTONE));
      }
      // Seven drums in a halo behind the far gate.
      for (let i = 0; i < 7; i++) {
        const k = (i - 3) / 3, [x, z] = at(R + 9 - Math.abs(k) * 3, Math.PI + k * 0.85), y = Y + 26 - k * k * 12, r = 4.6 - Math.abs(k) * 0.8;
        b.oriented([x, y, z], { yaw: Math.atan2(a.x - x, a.z - z), lean: 0.12 }, [-r - 1, -r - 1, -2, r + 1, r + 1, 2], (u, v, w) => {
          const q = Math.hypot(u, v);
          if (q > r + 0.6) return -1;
          if (q > r - 0.9) return Math.abs(w) < 1.6 ? ((Math.floor(Math.atan2(v, u) * 4) & 1) ? B.GILDED_BRICK : B.CRIMSON_LOG) : -1;
          if (Math.abs(w) > 1.2) return -1;
          return Math.hypot(Math.abs(u) - 1.3, v - Math.sign(u) * 0.8) < 1 ? B.STORM_CRYSTAL : B.BONE;
        });
        if (i < 6) { const n = (i - 2) / 3, [x2, z2] = at(R + 9 - Math.abs(n) * 3, Math.PI + n * 0.85); chainLine(b, [x, y - 2, z], [x2, Y + 24 - n * n * 12, z2], 3); }
      }
    },
  };
}
