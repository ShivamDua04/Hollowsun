import * as B from '../../blocks';
import { hash3 } from '../../noise';
import { chainLine, clearAbove, freeTorii, hand, shard } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

/** Nihil. A throne room that fell upwards. The king's hands are all that still hold it. */
export function throne({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, ceiling = Y + 41;
  const stone = (x: number, y: number, z: number) => (hash3(x, y, z, 2) < 0.1 ? B.OBSIDIAN : B.VOID_STONE);
  return {
    reach: R + 30, guard: R + 24, depth: 16,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 1.5, 60);
      b.polar(a.x, a.z, R + 4, (x, z, d, ang) => {
        const turn = ang - a.facing, tile = (Math.floor((x - a.x + 200) / 4) + Math.floor((z - a.z + 200) / 4)) & 1;
        if (d < R + 1.4) {
          const eye = Math.abs((d - 11) * 0.8) < 2.6 && Math.abs(((turn / (Math.PI / 4)) % 1 + 1.5) % 1 - 0.5) * (Math.PI / 4) * d < 3.2 - Math.abs(d - 11) * 1.1;
          const pupil = eye && Math.abs(d - 11) < 0.8 && Math.abs(((turn / (Math.PI / 4)) % 1 + 1.5) % 1 - 0.5) * (Math.PI / 4) * d < 0.9;
          b.set(x, Y - 1, z, pupil ? B.OBSIDIAN : eye ? B.RUNE_STONE : Math.abs(d - (R - 1)) < 0.6 || Math.abs(d - 4.5) < 0.6 ? B.GILDED_BRICK : d < 4 ? B.VOID_GLASS : tile ? B.OBSIDIAN : B.VOID_STONE);
          b.fill(x, Y - 5, z, x, Y - 2, z, stone);
        }
      });
      // The floor of the old hall is now the sky: a torn ring with columns hanging from it.
      b.polar(a.x, a.z, R + 6, (x, z, d, ang) => {
        const turn = ang - a.facing, torn = R - 2 + Math.sin(turn * 5) * 3 + Math.sin(turn * 11 + 2) * 1.6, hole = 13 + Math.sin(turn * 4 + 1) * 2.6;
        if (d > torn || d < hole) return;
        const tile = (Math.floor((x - a.x + 200) / 4) + Math.floor((z - a.z + 200) / 4)) & 1, thick = 2 + Math.round(hash3(x >> 1, 7, z >> 1) * 2);
        b.fill(x, ceiling, z, x, ceiling, z, d < hole + 1.4 ? B.GILDED_BRICK : tile ? B.MARBLE : B.OBSIDIAN);
        b.fill(x, ceiling + 1, z, x, ceiling + thick, z, stone);
      });
      for (let i = 0; i < 12; i++) {
        const turn = (i + 0.5) * (Math.PI / 6), [x, z] = at(R - 7, turn), len = hash3(i, 3, a.x) < 0.4 ? 7 + hash3(i, 4, a.x) * 5 : 15;
        b.tube([x, ceiling, z], [x, ceiling - len, z], 1.5, 1.5, (_x, y) => (y > ceiling - 2 ? B.GILDED_BRICK : B.MARBLE));
        b.tube([x, ceiling, z], [x, ceiling - 1, z], 2.4, 2.4, B.GILDED_BRICK);
        if (len > 14) b.tube([x, ceiling - 15, z], [x, ceiling - 16, z], 2.2, 2.2, B.GILDED_BRICK);
        else b.ellipsoid(x, ceiling - len - 4, z, 1.8, 1.4, 1.8, B.MARBLE);
        if (i % 3 === 0) { b.fill(Math.round(x), ceiling - len - 5, Math.round(z), Math.round(x), ceiling - len - 2, Math.round(z), B.CHAIN); b.set(Math.round(x), ceiling - len - 6, Math.round(z), B.RUNE_STONE); }
      }
      // The throne, upside down, above the far side.
      const [tx, tz] = at(17, Math.PI);
      b.oriented([tx, ceiling, tz], { yaw: Math.PI / 2 - a.facing }, [-9, -27, -8, 9, 0, 9], (u, down, w) => {
        const s = Math.abs(u), v = -down;
        if (v < 6) return s < 9 - v && w < 8 - v * 1.2 && w > -7 ? (v % 2 < 1 ? B.GILDED_BRICK : B.OBSIDIAN) : -1;
        if (v < 10) return s < 4.4 && w > -5 && w < 2.6 ? B.OBSIDIAN : -1;
        if (s > 3.3 && s < 4.6 && v < 14 && w > -5 && w < 2.6) return B.GILDED_BRICK;
        const back = 25 - s * 0.9 + (Math.round(s) % 2) * 2;
        if (w > -5.4 && w < -3 && s < 5 && v < back) return s < 1.6 && v > 14 && v < 21 && w > -4 ? B.RUNE_STONE : s > 4 || v > back - 1.6 ? B.GILDED_BRICK : B.CURSED_CLOTH;
        return -1;
      });
      // Six hands around the rim: the crown.
      for (let i = 0; i < 6; i++) {
        const turn = (i + 0.5) * (Math.PI / 3), [x, z] = at(R + 11, turn);
        hand(b, x, Y - 14, z, a.facing + turn + Math.PI, 22, 0.42, stone, B.GILDED_BRICK);
        const [cx, cz] = at(R - 5, turn + 0.2);
        chainLine(b, [x, Y + 14, z], [cx, ceiling, cz], 3);
      }
      for (let i = 0; i < 9; i++) { const turn = i * 2.4, [x, z] = at(R + 5 + (i % 3) * 6, turn).map(Math.round); if (angleGap(turn, 0) > 0.3) shard(b, x, Y + 8 + ((i * 7) % 19), z, 2 + (i % 3), i % 2 ? B.MARBLE : B.OBSIDIAN, stone); }
      const [gx, gz] = at(R + 24, 0); freeTorii(b, gx, Y, gz, a.facing, 6, 12, 1, { post: B.VOID_STONE });
    },
  };
}
