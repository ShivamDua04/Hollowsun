import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Brush } from '../brush';
import { bell, clearAbove, hand, ribcage, rubble, skull, stoneLantern, torii } from '../parts';
import type { Plan } from './plan';
import type { Theme } from './theme';

/** What stands on the surface over the stairwell. Each kind of dungeon is recognisable from far away. */
export function drawEntrance(b: Brush, plan: Plan, t: Theme, x: number, z: number) {
  const y = plan.surface, T = b.turned(x, y, z, plan.wellRot);
  clearAbove(b, x, y, z, 19, 34);
  // Paved ring with a low kerb, open at the corner where the stairs begin.
  b.fill(x - 12, y - 1, z - 12, x + 12, y - 1, z + 12, (px, _y, pz) => {
    const d = Math.max(Math.abs(px - x), Math.abs(pz - z));
    return d <= 7 ? -1 : d <= 9 || hash3(px, 3, pz) < 0.75 - (d - 9) * 0.16 ? t.floor(px, y, pz) : -1;
  });
  T.fill(-8, 0, -8, 8, 0, 8, (lx, _y, lz) => (Math.max(Math.abs(lx), Math.abs(lz)) !== 8 || (lx <= -4 && lz <= -4) ? -1 : t.trim));
  for (const s of [-1, 1]) { const [lx, , lz] = T.at(-11 + s * 3, 0, -11 - s * 3); stoneLantern(b, lx, y, lz, t.lamp); }

  switch (t.id) {
    case 'ossuary': {
      const dir = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][plan.wellRot] + Math.PI;
      ribcage(b, x, y, z, dir, { ribs: 7, gap: 4.4, width: 13, height: 17, thick: 1.35, broken: 0.12 });
      skull(b, x + Math.round(Math.cos(dir) * 21), y - 1, z + Math.round(Math.sin(dir) * 21), Math.PI / 2 - dir, 6.5, { glow: B.RUNE_STONE, open: true });
      b.tube([x + Math.cos(dir) * 13, y + 14, z + Math.sin(dir) * 13], [x + Math.cos(dir) * 17, y + 9, z + Math.sin(dir) * 17], 2, 2, B.BONE);
      return;
    }
    case 'foundry': {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const tall = 24 + Math.round(hash3(sx, 1, sz, x) * 6);
        T.fill(sx * 9, -3, sz * 9, sx * 14, tall, sz * 14, (lx, ly, lz) => {
          const ex = Math.abs(Math.abs(lx) - 11.5), ez = Math.abs(Math.abs(lz) - 11.5), w = 2.5 - Math.floor(ly / 9) * 0.5;
          if (Math.max(ex, ez) > w || (ly > tall - 4 && hash3(lx, ly, lz, 4) < (ly - tall + 5) * 0.25)) return -1;
          if (Math.min(ex, ez) < 1 && ly > 2 && ly < tall - 5 && ly % 9 > 1) return hash3(lx, ly >> 1, lz) < 0.8 ? B.EMBER_ROCK : B.OBSIDIAN;
          return ly % 9 === 0 ? B.GILDED_BRICK : B.OBSIDIAN;
        });
        // Chains hold a crucible over the shaft.
        const from = T.at(sx * 10, tall - 7, sz * 10), to = T.at(sx * 4, 16, sz * 4);
        for (let i = 0; i <= 16; i++) { const k = i / 16, sag = Math.sin(k * Math.PI) * 2; b.set(Math.round(from[0] + (to[0] - from[0]) * k), Math.round(from[1] + (to[1] - from[1]) * k - sag), Math.round(from[2] + (to[2] - from[2]) * k), B.STORM_SLATE); }
      }
      b.fill(x - 6, y + 9, z - 6, x + 6, y + 17, z + 6, (px, py, pz) => {
        const v = (py - y - 9) / 8, r = 2.6 + Math.sqrt(v) * 3.2, d = Math.hypot(px - x, pz - z);
        return d > r ? -1 : v > 0.85 && d < r - 1 ? B.EMBER_ROCK : v > 0.8 ? B.GILDED_BRICK : hash3(px, py, pz) < 0.12 ? B.EMBER_ROCK : B.OBSIDIAN;
      });
      return;
    }
    case 'palms': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8, d = 13.5, big = i % 2 === 0;
        hand(b, x + Math.cos(a) * d, y - 2, z + Math.sin(a) * d, a + Math.PI, big ? 14 : 10, big ? 0.62 : 0.9, rubble, B.CURSED_CLOTH);
      }
      for (let i = 0; i < 4; i++) torii(b.turned(...T.at(-7, 0, -13 - i * 5), plan.wellRot), 3, 6, 0);
      return;
    }
    case 'choir': {
      for (let i = 0; i < 4; i++) {
        const W = b.turned(x, y, z, i);
        for (const s of [-1, 1]) W.tube([s * 10, -3, 10], [s * 9.5, 15, 10], 1.7, 1.1, t.wall);
        W.curve([[-9.5, 14, 10], [-7, 19, 10], [-3, 23, 10], [0, 26, 10], [3, 23, 10], [7, 19, 10], [9.5, 14, 10]], 1.1, 1.1, t.wall);
        W.tube([0, 26, 10], [0, 24, 0], 0.8, 0.8, B.MARBLE);
        W.tube([10, 15, 10], [10.5, 23, 10.5], 1.1, 0.4, B.ICE);
        W.fill(-8, 0, 10, 8, 19, 10, (lx, ly) => (ly < 12 + hash3(lx, 1, i, x) * 7 - Math.abs(lx) * 0.2 ? -1 : Math.abs(lx) * 0.75 + ly < 23 && hash3(lx, ly, i) < 0.6 ? B.ICE : -1));
      }
      b.fill(x, y + 17, z, x, y + 23, z, B.CHAIN);
      bell(b, x, y + 17, z, 4.4, 8);
      return;
    }
  }
}
