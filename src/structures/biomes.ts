import * as B from '../blocks';
import { hash3 } from '../noise';
import { BIOMES, BONES, CRIMSON, INK_SEA, MEADOW, ORCHARD, SCAR, SCORCH, SHORE, STORM, TUNDRA, WASTE } from './grid';

export const BIOME_COUNT = BIOMES.length;

/** Where each land biome sits in climate space (temperature, moisture). The waste and the scar only exist around their Sovereigns. */
export const CLIMATE: [biome: number, temp: number, moist: number, pull: number][] = [
  [MEADOW, 0, 0.02, 1.1], [CRIMSON, 0.3, 0.36, 1], [ORCHARD, -0.22, 0.42, 1], [BONES, 0.44, -0.3, 1],
  [TUNDRA, -0.52, -0.02, 1], [STORM, -0.12, -0.46, 1], [SCORCH, 0.68, 0.1, 0.9],
];

/** Colour of grass and tall grass, as sRGB bytes: dusk first, colour second. */
export const GRASS_TINT: number[][] = [];
GRASS_TINT[INK_SEA] = [92, 92, 108];
GRASS_TINT[SHORE] = [104, 98, 110];
GRASS_TINT[MEADOW] = [112, 98, 106];
GRASS_TINT[CRIMSON] = [148, 62, 66];
GRASS_TINT[ORCHARD] = [150, 146, 158];
GRASS_TINT[BONES] = [158, 140, 118];
GRASS_TINT[TUNDRA] = [142, 158, 178];
GRASS_TINT[STORM] = [84, 98, 128];
GRASS_TINT[SCORCH] = [104, 74, 66];
GRASS_TINT[WASTE] = [98, 72, 134];
GRASS_TINT[SCAR] = [112, 54, 66];

export interface Ground { top: number; fill: number; rock: number; vein: number }
const g = (top: number, fill: number, rock: number, vein: number): Ground => ({ top, fill, rock, vein });
/** Surface materials. `rock` shows on cliffs, banded with `vein`. */
export const GROUND: Ground[] = [];
GROUND[INK_SEA] = g(B.GRAVEL, B.GRAVEL, B.BLACKSTONE, B.STONE);
GROUND[SHORE] = g(B.ASH, B.GRAVEL, B.BLACKSTONE, B.STONE);
GROUND[MEADOW] = g(B.GRASS, B.GRAVE_SOIL, B.BLACKSTONE, B.STONE);
GROUND[CRIMSON] = g(B.GRASS, B.GRAVE_SOIL, B.BLACKSTONE, B.STONE);
GROUND[ORCHARD] = g(B.GRASS, B.GRAVE_SOIL, B.STONE, B.BLACKSTONE);
GROUND[BONES] = g(B.SAND, B.SAND, B.SANDSTONE, B.BONE);
GROUND[TUNDRA] = g(B.SNOW, B.SNOW, B.STONE, B.ICE);
GROUND[STORM] = g(B.GRASS, B.GRAVEL, B.STORM_SLATE, B.BLACKSTONE);
GROUND[SCORCH] = g(B.ASH, B.ASH, B.BLACKSTONE, B.OBSIDIAN);
GROUND[WASTE] = g(B.VOID_STONE, B.VOID_STONE, B.VOID_STONE, B.BLACKSTONE);
GROUND[SCAR] = g(B.ASH, B.BLACKSTONE, B.OBSIDIAN, B.BLACKSTONE);

/** What the top of a flat column is made of. `patch` is low-frequency noise in about -1..1. */
export function topBlock(biome: number, x: number, z: number, h: number, patch: number, seed: number): number {
  const r = hash3(x, 0, z, seed);
  switch (biome) {
    case MEADOW: return patch > 0.34 + r * 0.12 ? B.GRAVE_SOIL : patch < -0.55 + r * 0.1 ? B.ASH : B.GRASS;
    case CRIMSON: return patch < -0.42 + r * 0.14 ? B.GRAVE_SOIL : B.GRASS;
    case BONES: return patch > 0.52 && r < 0.5 ? B.BONE : B.SAND;
    case TUNDRA: return patch > 0.36 ? B.ICE : r < 0.02 ? B.STONE : patch < -0.4 + r * 0.1 ? B.SNOWY : B.SNOW;
    case STORM: return patch > 0.25 + r * 0.12 ? B.STORM_SLATE : patch < -0.5 ? B.GRAVEL : B.GRASS;
    case SCORCH: return patch > 0.4 + r * 0.1 ? B.OBSIDIAN : patch > 0.18 + r * 0.15 ? B.BLACKSTONE : B.ASH;
    case WASTE: return patch > 0.12 + r * 0.16 ? B.GRASS : patch < -0.45 ? B.ASH : B.VOID_STONE;
    case SCAR: return patch > 0.3 + r * 0.1 ? B.OBSIDIAN : B.ASH;
    case SHORE: return patch > 0.1 ? B.GRAVEL : B.ASH;
    case INK_SEA: return h < 38 && r < 0.6 ? B.BLACKSTONE : B.GRAVEL;
    default: return GROUND[biome].top;
  }
}

/** Plants on open ground. Returns a block id or 0. */
export function cover(biome: number, ground: number, x: number, z: number, drift: number, seed: number): number {
  if (ground !== B.GRASS && ground !== B.GRAVE_SOIL && ground !== B.ASH && ground !== B.SNOWY) return ground === B.SAND && biome === BONES && hash3(x, 1, z, seed) < 0.005 ? B.DEAD_BUSH : 0;
  const r = hash3(x, 1, z, seed), soil = ground === B.GRASS;
  switch (biome) {
    // Lilies grow in dense drifts, never as scattered confetti.
    case MEADOW: return drift > 0.36 ? (r < 0.55 ? B.SPIDER_LILY : 0) : soil && r < 0.12 + Math.max(0, -drift) * 0.4 ? B.TALL_GRASS : 0;
    case CRIMSON: return drift > 0.5 ? (r < 0.5 ? B.SPIDER_LILY : 0) : soil && r < 0.1 + Math.max(0, -drift) * 0.35 ? B.TALL_GRASS : 0;
    case ORCHARD: return drift > 0.25 ? (r < 0.45 ? B.PALE_REED : 0) : soil && r < 0.16 ? B.TALL_GRASS : 0;
    case SHORE: return drift > 0.3 && r < 0.4 ? B.PALE_REED : 0;
    case TUNDRA: return drift > 0.35 && r < 0.3 ? B.PALE_REED : 0;
    case STORM: return soil && r < 0.2 + Math.max(0, -drift) * 0.4 ? B.TALL_GRASS : 0;
    case WASTE: return drift > 0.42 ? (r < 0.35 ? B.PALE_REED : 0) : soil && r < 0.3 ? B.TALL_GRASS : 0;
    default: return 0;
  }
}
