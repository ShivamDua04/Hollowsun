import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Vec } from '../brush';
import { clearAbove, freeTorii, smallSword, stoneLantern, sword } from '../parts';
import { type ArenaPart, type Stage, angleGap } from './index';

/** Kagerou. Nine hundred and ninety-nine blades around a duelling ground ringed with lilies, under one enormous maple. */
export function swords({ a, Y, at }: Stage): ArenaPart {
  const R = a.radius, giants = Array.from({ length: 13 }, (_, i) => {
    const turn = 0.45 + (i / 12) * (Math.PI * 2 - 0.9), far = i % 2, [x, z] = at(R + 6 + far * 9 + hash3(i, 1, a.x) * 4, turn);
    return { x: Math.round(x), z: Math.round(z), turn, length: 17 + hash3(i, 2, a.z) * 15 + far * 9, kind: (['katana', 'greatsword', 'katana', 'cleaver'] as const)[i % 4] };
  });
  const [tx, tz] = at(R + 7, Math.PI).map(Math.round);
  return {
    reach: R + 34, guard: R + 10, depth: 8,
    draw(b) {
      clearAbove(b, a.x, Y, a.z, R + 5, 45);
      b.polar(a.x, a.z, R + 18, (x, z, d, ang) => {
        const r = hash3(x, 3, z), drift = Math.sin(x * 0.19 + Math.sin(z * 0.13) * 2) + Math.sin(z * 0.23), gap = angleGap(ang, a.facing);
        if (d < R + 4) {
          // Old sword strokes cross the earth in the middle.
          // The ground he fights on is bare and pale, so that a dark swordsman can be read against it.
          const scar = d < 15 && [0.4, 1.5, 2.45].some((q, i) => Math.abs((x - a.x) * Math.sin(q) - (z - a.z) * Math.cos(q) + (i - 1) * 3) < 0.55);
          const field = 23 + drift * 1.2, lilies = d > field && !(gap < 0.13);
          b.set(x, Y - 1, z, scar ? B.OBSIDIAN : d < field ? (r < 0.8 ? B.ASH : B.GRAVE_SOIL) : r < 0.2 ? B.GRAVE_SOIL : B.GRASS);
          b.set(x, Y, z, lilies && r < 0.72 ? B.SPIDER_LILY : d > field && r > 0.93 ? B.TALL_GRASS : B.AIR);
        }
        // Graves without names: a sword for each, too many to count.
        if (d > R + 1 && gap > 0.16 && x % 2 === 0 && (z + (x >> 1)) % 2 === 0 && r < 0.62 - (d - R) * 0.02) smallSword(b, x, Y, z, 3 + Math.floor(r * 5), hash3(x, 4, z) < 0.5);
      });
      for (const [i, g] of giants.entries()) sword(b, g.x, Y, g.z, { kind: g.kind, length: g.length, yaw: a.facing + g.turn + hash3(i, 5, a.x) * 1.2, lean: (hash3(i, 6, a.x) - 0.5) * 0.55, roll: (hash3(i, 7, a.x) - 0.5) * 0.35, rune: i === 6 ? B.BLOOD_CRYSTAL : undefined });
      for (const d of [R + 6, R + 18]) { const [x, z] = at(d, 0); freeTorii(b, x, Y, z, a.facing, 6, 11, 0.9); }
      for (const s of [-1, 1]) { const [x, z] = at(R + 1, s * 0.16).map(Math.round); stoneLantern(b, x, Y, z, B.BLOOD_CRYSTAL); }

      if (!b.near(tx, tz, 26)) return;
      const inward = a.facing, ix = Math.cos(inward), iz = Math.sin(inward), crown = Y + 24;
      const pads: [number, number, number, number][] = [[4, 5, 0, 9], [14, -1, 3, 7], [10, 1, -9, 6.5], [6, -1, 11, 7], [-7, 1, 6, 7], [-6, 3, -7, 7], [-13, -3, 0, 6], [20, -5, -4, 5], [1, -6, -15, 5.5], [0, -5, 17, 5.5]];
      const fork: Vec = [tx + ix * 2, Y + 14, tz + iz * 2];
      for (const [f, u, s, r] of pads) {
        const px = Math.round(tx + ix * f - iz * s), pz = Math.round(tz + iz * f + ix * s), py = crown + u;
        b.polar(px, pz, r + 1, (x, z, d) => {
          const v = hash3(x, 8, z), top = Math.round(Math.sqrt(Math.max(0, 1 - (d / (r + 1)) ** 2)) * 2.7);
          if (d > r + v * 1.4 - 0.7) return;
          for (let k = 0; k <= top; k++) b.soft(x, py + k, z, B.CRIMSON_LEAVES);
          if (d > r * 0.6 && v < 0.14) for (let k = 1; k < 2 + v * 24; k++) b.soft(x, py - k, z, B.CRIMSON_LEAVES);
        });
        b.curve([fork, [(fork[0] + px) / 2, py - 5, (fork[2] + pz) / 2], [px, py + 0.5, pz]], 1.4, 0.7, B.CRIMSON_LOG);
      }
      b.curve([[tx, Y - 3, tz], [tx - ix, Y + 6, tz - iz], fork], 3.4, 2.2, B.CRIMSON_LOG);
      for (let i = 0; i < 6; i++) { const q = i * 1.05; b.tube([tx, Y + 3, tz], [tx + Math.cos(q) * 6, Y - 1, tz + Math.sin(q) * 6], 1.6, 0.7, B.CRIMSON_LOG); }
      // One blade was driven into the trunk and left there.
      sword(b, Math.round(tx + ix * 3), Y + 8, Math.round(tz + iz * 3), { kind: 'katana', length: 12, yaw: Math.PI / 2 - inward, lean: 1.2 });
    },
  };
}
