import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Vec } from '../brush';
import { bell, clearAbove, freeTorii } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

const BAYS = 16, WALL_TOP = 23, APEX = 45;

/** Shiora. A round cathedral of frost, roof broken open, with an organ that has not finished its note. */
export function cathedral({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, bay = (Math.PI * 2) / BAYS;
  /** Bays whose vault has fallen in. */
  const fallen = (i: number) => hash3(i, 4, a.x) < 0.34;
  const frost = (x: number, y: number, z: number) => { const r = hash3(x, y, z, 9); return r < 0.1 ? B.ICE : r < 0.17 ? B.STONE : B.FROST_BRICK; };
  return {
    reach: R + 20, guard: R + 14, depth: 8,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 14, 58);
      b.polar(a.x, a.z, R + 5, (x, z, d, ang) => {
        const turn = ang - a.facing, near = Math.round(turn / bay) * bay, off = angleGap(turn, near) * d;
        if (d < R + 1) {
          // A six-armed snowflake under the ice.
          const arm = Math.abs(((turn / (Math.PI / 3)) % 1 + 1.5) % 1 - 0.5) * (Math.PI / 3) * d, flake = d < 20 && (arm < 0.7 || (Math.abs(((d + arm * 1.4) % 6) - 3) < 0.6 && arm < 5));
          b.set(x, Y - 1, z, d < 2 ? B.STORM_CRYSTAL : flake ? B.STORM_CRYSTAL : Math.abs(d - 21.5) < 0.7 ? B.MARBLE : d > 21 ? ((Math.floor(d / 3) + Math.floor((turn + 7) * 5)) & 1 ? B.MARBLE : B.FROST_BRICK) : B.ICE);
          return;
        }
        if (d > R + 3.6) return;
        const half = bay * 0.5 * d, entry = angleGap(ang, a.facing) * d, side = half - off;
        const broken = fallen(Math.round((turn / bay) + BAYS) % BAYS) ? hash3(x, 5, z) * 5 + 2 : 0;
        for (let y = Y - 4; y < Y + WALL_TOP - broken; y++) {
          const v = y - Y;
          // Pointed window in each bay, pointed portal at the entrance.
          const portal = entry < 5 && v < 13 - entry * entry * 0.28, sill = v > 5 && v < 20 - (off * off) * 0.62 && off < 3.9;
          if (portal) { b.set(x, y, z, v < 0 ? B.MARBLE : B.AIR); continue; }
          if (entry < 7 && v < 16 - entry * entry * 0.2) { b.set(x, y, z, B.MARBLE); continue; }
          if (sill && entry > 7) { if (d > R + 1.6 && d < R + 2.7) b.set(x, y, z, off < 0.6 || v === 11 ? B.MARBLE : hash3(x, y >> 1, z) < 0.62 ? B.ICE : (v + Math.round(off)) % 4 === 0 ? B.STORM_CRYSTAL : B.VOID_GLASS); else b.set(x, y, z, B.AIR); continue; }
          b.set(x, y, z, side < 1.6 || v === 21 ? B.MARBLE : frost(x, y, z));
        }
      });
      for (let i = 0; i < BAYS; i++) {
        const turn = (i + 0.5) * bay, p = (d: number, h: number): Vec => { const [x, z] = at(d, turn); return [x, Y + h, z]; };
        b.tube(p(R + 3, -3), p(R + 3, WALL_TOP + 2), 1.8, 1.4, frost);
        b.tube(p(R + 3, WALL_TOP + 2), p(R + 3, WALL_TOP + 12), 1.4, 0.4, B.ICE);
        b.curve([p(R + 13, -3), p(R + 12, 8), p(R + 8, 16), p(R + 3, 20)], 1.5, 0.9, frost);
        b.tube(p(R + 12, 8), p(R + 12.5, 16), 1, 0.4, B.ICE);
        // Ribs climb to the crown. Broken ones end in the air.
        const whole = !fallen(i), rib: Vec[] = [];
        for (let k = 0; k <= (whole ? 8 : 3 + (i % 3)); k++) { const t = k / 8, q = t * Math.PI * 0.5; rib.push(p((R + 2) * Math.cos(q), WALL_TOP - 1 + Math.sin(q) * (APEX - WALL_TOP))); }
        b.curve(rib, 1.15, 0.85, frost);
      }
      b.polar(a.x, a.z, 5, (x, z, d) => { if (d > 3) b.fill(x, Y + APEX - 1, z, x, Y + APEX, z, B.MARBLE); });
      // Rose window over the portal.
      const [rx, rz] = at(R + 2.2, 0);
      b.oriented([rx, Y + 23, rz], { yaw: Math.PI / 2 - a.facing }, [-7, -7, -1.6, 7, 9, 1.6], (u, v) => {
        const q = Math.hypot(u, v);
        if (q > 6.8) return -1;
        return q > 5.6 || Math.abs(q - 2.4) < 0.5 || Math.abs(Math.sin(Math.atan2(v, u) * 4)) < 0.2 ? B.MARBLE : q < 2 ? B.STORM_CRYSTAL : B.VOID_GLASS;
      });
      // The organ: pipes rising to a point, lit from inside.
      const [ox, oz] = at(R + 0.8, Math.PI);
      b.oriented([ox, Y, oz], { yaw: Math.PI / 2 - a.facing }, [-13, -1, -2, 13, 36, 2.6], (u, v, w) => {
        const s = Math.abs(u), pipe = Math.floor(s / 2), tall = 33 - pipe * 3.2 + (pipe & 1) * 3;
        if (v < 4) return s < 9 && w < 1.6 + (v < 2 ? 1 : 0) ? (v > 3 ? B.MARBLE : B.DARK_PLANKS) : -1;
        if (v > tall || w > 1.2) return -1;
        return s % 2 < 1.15 ? (v < 7 && w > 0 ? B.GILDED_BRICK : B.MARBLE) : w < 0 ? B.STORM_CRYSTAL : -1;
      });
      b.fill(a.x, Y + APEX - 9, a.z, a.x, Y + APEX - 2, a.z, B.CHAIN); bell(b, a.x, Y + APEX - 9, a.z, 4, 7);
      const [gx, gz] = at(R + 15, 0); freeTorii(b, gx, Y, gz, a.facing, 6, 11, 0.9, { post: B.MARBLE });
    },
  };
}
