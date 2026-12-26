import { type HeraldDef, heraldSite } from '../actors/heralds/roster';
import * as B from '../blocks';
import { hash3 } from '../noise';
import type { Brush } from './brush';
import { type Feature, MarkerList, lookYaw } from './feature';
import { bell, clearAbove, gravestone, rubble, stoneLantern, torii, worn } from './parts';

/** Room to fight in. The herald's leash is wider, so a fight can spill onto the road. */
const FLAT = 12;

/** A small court for each Herald, on the road to the court it serves. */
export function makeHeraldCourt(h: HeraldDef, x: number, y: number, z: number, rot: number, tier: number): Feature {
  const id = heraldSite(h), m = new MarkerList(id, tier), dx = [0, -1, 0, 1][rot], dz = [1, 0, -1, 0][rot];
  // It waits at the back of its court, facing the way in.
  m.add('dungeonBoss', h.kind, x - dx * 4, y, z - dz * 4, lookYaw(x - dx * 4, z - dz * 4, x + dx * 9, z + dz * 9));
  m.add('lore', `herald-${h.id}`, x + dz * 9 + dx * 5, y, z - dx * 9 + dz * 5, lookYaw(0, 0, dx, dz));
  return {
    site: { id, kind: 'landmark', name: h.place, x, y, z, radius: FLAT + 2, tier }, x, z, reach: FLAT + 8, pad: { x, z, y: y - 1, flat: FLAT, end: FLAT + 8 }, markers: m.items,
    guards: (px, py, pz) => py >= y - 3 && py < y + 16 && (px - x) ** 2 + (pz - z) ** 2 <= (FLAT - 2) ** 2,
    draw(b) {
      clearAbove(b, x, y, z, FLAT + 0.5, 14);
      DRESS[h.id](b, x, y, z, rot);
    },
  };
}

type Dress = (b: Brush, x: number, y: number, z: number, rot: number) => void;
const ring = (b: Brush, x: number, y: number, z: number, r: number, paint: (px: number, pz: number, d: number) => number) =>
  b.polar(x, z, r, (px, pz, d) => { const id = paint(px, pz, d); if (id >= 0) b.set(px, y - 1, pz, id); });

const DRESS: Record<HeraldDef['id'], Dress> = {
  /** Slate, three drum stands around the back, and a gate of crimson poles. */
  ukon(b, x, y, z, rot) {
    ring(b, x, y, z, 9, (px, pz, d) => (d > 8 ? B.STORM_SLATE : hash3(px, 3, pz) < 0.6 ? B.STORM_SLATE : B.STONE));
    const T = b.turned(x, y, z, rot);
    for (const [u, w] of [[-5, -5], [0, -7], [5, -5]] as const) {
      T.fill(u, 0, w, u, 2, w, B.DARK_PLANKS);
      T.fill(u - 1, 3, w - 1, u + 1, 4, w + 1, (pu, _v, pw) => (pu === u && pw === w ? B.STORM_CRYSTAL : B.CURSED_CLOTH));
    }
    torii(b.turned(...T.at(0, 0, 9), rot), 3, 6, 0);
    for (const s of [-4, 4]) { const [lx, , lz] = T.at(s, 0, 8); stoneLantern(b, lx, y, lz, B.SOUL_LANTERN); }
  },
  /** Ash underfoot and a dead kiln, split open, still warm at the bottom. */
  tetsubin(b, x, y, z, rot) {
    ring(b, x, y, z, 10, (px, pz) => (hash3(px, 4, pz) < 0.55 ? B.ASH : hash3(px, 5, pz) < 0.5 ? B.CRACKED_BRICKS : B.GRAVEL));
    const T = b.turned(x, y, z, rot), [kx, , kz] = T.at(0, 0, -8);
    b.ellipsoid(kx, y + 1, kz, 3.4, 4, 3.4, (px, py, pz) => { const r = Math.hypot(px - kx, pz - kz); return r < 2.4 && py < y + 4 ? (py === y ? B.EMBER_ROCK : B.AIR) : hash3(px, py, pz, 6) < 0.18 ? B.CRACKED_BRICKS : B.STONE_BRICKS; });
    // The kiln has been cracked open towards the court.
    T.fill(-1, 0, -6, 1, 3, -5, B.AIR);
    T.fill(-1, 4, -8, 1, 7, -8, B.CRACKED_BRICKS);
    for (const [u, w] of [[-6, 2], [6, -1], [4, 6]] as const) { const [px, , pz] = T.at(u, 0, w); b.set(px, y, pz, B.CRACKED_BRICKS); b.set(px + 1, y, pz, B.ASH); }
  },
  /** Tiers of frost-brick seats around the back, all of them empty. */
  suzu(b, x, y, z, rot) {
    ring(b, x, y, z, 9.5, (px, pz, d) => (d > 8.5 ? B.FROST_BRICK : hash3(px, 6, pz) < 0.2 ? B.SNOW : B.MARBLE));
    const T = b.turned(x, y, z, rot);
    for (let tier = 0; tier < 3; tier++) for (let a = -6; a <= 6; a++) {
      const ang = (a / 6) * 1.1, r = 9 + tier, u = Math.round(Math.sin(ang) * r), w = -Math.round(Math.cos(ang) * r);
      T.fill(u, 0, w, u, tier, w, B.FROST_BRICK);
      if (tier === 2 && a % 3 === 0) T.set(u, 3, w, B.CANDLES);
    }
    for (const s of [-1, 1]) T.fill(s * 7, 0, 3, s * 7, 3, 3, B.PAPER_SCREEN);
    const [bx, , bz] = T.at(0, 0, -7);
    bell(b, bx, y + 7, bz, 1.6, 3);
    T.fill(0, 5, -7, 0, 6, -7, B.CHAIN);
  },
  /** A circle drawn in void stone, broken, with bits of the floor still hanging above it. */
  enso(b, x, y, z, rot) {
    ring(b, x, y, z, 9.5, (px, pz, d) => { const a = Math.atan2(pz - z, px - x) + rot; return Math.abs(d - 7.5) < 1 && Math.cos(a) < 0.92 ? B.VOID_STONE : hash3(px, 7, pz) < 0.3 ? rubble(px, y, pz) : B.BLACKSTONE; });
    for (let k = 0; k < 9; k++) {
      const a = k * 0.71 + rot, r = 5 + (k % 3) * 2, px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r), h = y + 4 + (k % 4) * 2;
      b.set(px, h, pz, k % 2 ? B.VOID_STONE : B.BLACKSTONE);
      if (k % 3 === 0) { b.set(px + 1, h, pz, B.BLACKSTONE); b.set(px, h - 1, pz, B.VOID_GLASS); }
    }
  },
  /** A grave by the road with your coat hung on a post, and candles somebody keeps lit. */
  borrowed(b, x, y, z, rot) {
    ring(b, x, y, z, 9, (px, pz) => (hash3(px, 8, pz) < 0.5 ? B.GRAVE_SOIL : worn(px, y, pz)));
    const T = b.turned(x, y, z, rot), [gx, , gz] = T.at(0, 0, -7);
    gravestone(b, gx, y, gz, 0.9);
    T.fill(0, -1, -5, 0, -1, -3, B.DIRT);
    T.fill(3, 0, -7, 3, 3, -7, B.DARK_PLANKS); T.fill(2, 3, -7, 4, 3, -7, B.DARK_PLANKS); T.fill(2, 1, -7, 4, 2, -7, B.CURSED_CLOTH);
    for (const [u, w] of [[-2, -6], [2, -5], [-1, -4], [1, -8]] as const) T.set(u, 0, w, B.CANDLES);
    T.set(-3, 0, -6, B.BLOOD_CRYSTAL);
    for (const [u, w] of [[-6, 0], [6, 2], [-5, 5]] as const) { const [px, , pz] = T.at(u, 0, w); gravestone(b, px, y, pz, hash3(px, 9, pz)); }
  },
};
