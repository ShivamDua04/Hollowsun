import { Noise, clamp, hash3, lerp, rng, smoothstep } from './noise';
import * as B from './blocks';
import { Places } from './structures/places';

export const CS = 16;
export const CH = 128;
export const SEA = 48;
export const CHUNK_VOLUME = CS * CS * CH;
export const cellIndex = (x: number, y: number, z: number) => (y << 8) | (z << 4) | x;

export const BIOMES = ['Ocean', 'Beach', 'Plains', 'Forest', 'Birch Forest', 'Desert', 'Snowfields', 'Mountains'] as const;
export const OCEAN = 0, BEACH = 1, PLAINS = 2, FOREST = 3, BIRCH = 4, DESERT = 5, SNOWFIELD = 6, MOUNTAIN = 7;

/** Site and marker lookups live in structures/, so terrain stays separate from places. */
export interface Column { h: number; biome: number; temp: number; moist: number }

/** How far a tree's leaves can reach outside its trunk column. */
const TREE_REACH = 3;
const TREE_GRID = 5;

/**
 * Deterministic terrain. Every function depends only on world coordinates and the
 * seed, so chunks can be generated in any order, on any thread, and still line up.
 */
export class WorldGen {
  private a: Noise; private b: Noise; private c: Noise; private d: Noise;

  constructor(readonly seed: number) {
    this.a = new Noise(seed ^ 0x1f3a);
    this.b = new Noise(seed ^ 0x77c1);
    this.c = new Noise(seed ^ 0x2be5);
    this.d = new Noise(seed ^ 0x590d);
  }

  private places: Places | null = null;
  /** Shrines, arenas, dungeons and everything placed in them. */
  get structures(): Places { return (this.places ??= new Places(this)); }

  climate(x: number, z: number): [temp: number, moist: number] {
    return [
      this.c.fbm2(x / 820 + 31.7, z / 820 - 12.2, 3) * 1.8,
      this.d.fbm2(x / 680 - 71.3, z / 680 + 44.9, 3) * 1.8,
    ];
  }

  column(x: number, z: number): Column {
    const continent = this.a.fbm2(x / 560 + 3.1, z / 560 + 8.4, 4) * 1.5 + 0.3;
    const hills = this.b.fbm2(x / 120, z / 120, 4);
    const rough = smoothstep(-0.2, 0.5, this.c.n2(x / 310, z / 310));
    const mountainMask = smoothstep(0.1, 0.5, this.d.fbm2(x / 480 + 9.9, z / 480 - 5.5, 2) * 1.5) * smoothstep(-0.1, 0.25, continent);
    const ridge = Math.pow(1 - Math.abs(this.a.fbm2(x / 210 - 40, z / 210 + 13, 5)), 3);

    let h = SEA + 4 + clamp(continent, -0.9, 0.9) * 20 + hills * lerp(4, 13, rough);
    h += mountainMask * (ridge * 52 + 4);

    // Rivers wind along the zero line of a low-frequency noise.
    const river = Math.abs(this.b.fbm2(x / 380 + 55, z / 380 - 21, 3));
    if (h > SEA - 4) h = lerp(SEA - 4, h, smoothstep(0.01, 0.24, river));

    h = Math.floor(clamp(h, 6, 118));

    let [temp, moist] = this.climate(x, z);
    temp -= Math.max(0, h - 72) / 45;

    let biome: number;
    if (h < SEA - 1) biome = OCEAN;
    else if (h <= SEA + 1 && temp > -0.35) biome = BEACH;
    else if (h > 84) biome = MOUNTAIN;
    else if (temp < -0.35) biome = SNOWFIELD;
    else if (temp > 0.28 && moist < 0.2) biome = DESERT;
    else if (moist > 0.08) biome = this.c.n2(x / 170 + 7, z / 170) > 0.15 ? BIRCH : FOREST;
    else biome = PLAINS;
    return { h, biome, temp, moist };
  }

  isCave(x: number, y: number, z: number, h: number): boolean {
    if (y < 4 || y > h) return false;
    // Keep a roof under water so lakes do not hang over empty caves.
    if (h <= SEA + 2 && y > h - 6) return false;
    const depth = h - y;
    const n1 = Math.abs(this.a.n3(x / 46, y / 30, z / 46));
    if (n1 < 0.085) {
      // Tunnels close up near the surface, except in a few areas that get real cave mouths.
      const entrance = depth < 14 ? smoothstep(0.25, 0.45, this.d.n2(x / 70 + 13, z / 70 - 29)) : 0;
      const width = 0.085 * Math.max(smoothstep(3, 14, depth), entrance);
      if (n1 >= width) return false;
      const n2 = this.b.n3(x / 46 + 91, y / 30, z / 46 - 37);
      if (Math.abs(n2) < width) return true;
    }
    return depth > 10 && this.c.n3(x / 34, y / 20, z / 34) > 0.52;
  }

  /** Tint for grass and leaves, as sRGB bytes. */
  grassTint(x: number, z: number, out: number[]): void {
    const [temp, moist] = this.climate(x, z);
    const dry = clamp(temp * 1.1 - moist * 0.6 + 0.1, 0, 1);
    const cold = clamp(-temp * 1.6, 0, 1);
    const lush = clamp(moist * 1.3 + 0.2, 0, 1);
    let r = lerp(156, 126, lush), g = lerp(196, 184, lush), b = lerp(104, 90, lush);
    r = lerp(r, 202, dry); g = lerp(g, 194, dry); b = lerp(b, 112, dry);
    out[0] = lerp(r, 128, cold); out[1] = lerp(g, 188, cold); out[2] = lerp(b, 138, cold);
  }

  generate(cx: number, cz: number): Uint8Array {
    const out = new Uint8Array(CHUNK_VOLUME);
    const ox = cx * CS, oz = cz * CS;
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) this.fillColumn(out, x, z, ox + x, oz + z);
    }
    this.placeOres(out, cx, cz);
    this.placeTrees(out, ox, oz);
    this.structures.build(out, cx, cz);
    return out;
  }

  private fillColumn(out: Uint8Array, x: number, z: number, wx: number, wz: number) {
    const col = this.column(wx, wz);
    const { h, biome } = col;
    const jitter = hash3(wx, 0, wz, this.seed);
    const soil = 3 + Math.floor(jitter * 2);

    let top = B.GRASS, fill = B.DIRT;
    if (biome === OCEAN) { top = fill = h < SEA - 9 && jitter < 0.7 ? B.GRAVEL : B.SAND; }
    else if (biome === BEACH || biome === DESERT) { top = fill = B.SAND; }
    else if (biome === SNOWFIELD) top = B.SNOWY;
    else if (biome === MOUNTAIN) {
      if (h > 95 + jitter * 5) { top = B.SNOW; fill = B.STONE; } else { top = fill = B.STONE; }
    }

    for (let y = 0; y <= h; y++) {
      let id: number;
      if (y === 0 || (y < 4 && hash3(wx, y, wz, 5) < 0.55 - y * 0.12)) id = B.BEDROCK;
      else if (this.isCave(wx, y, wz, h)) continue;
      else if (y === h) id = top;
      else if (y > h - soil) id = fill;
      else if (biome === DESERT && y > h - soil - 5) id = B.SANDSTONE;
      else id = B.STONE;
      out[cellIndex(x, y, z)] = id;
    }
    for (let y = h + 1; y <= SEA; y++) out[cellIndex(x, y, z)] = B.WATER;
    if (h < SEA && col.temp < -0.35) out[cellIndex(x, SEA, z)] = B.ICE;

    // Ground cover
    const ground = out[cellIndex(x, h, z)];
    const above = cellIndex(x, h + 1, z);
    if (h + 1 >= CH || out[above] !== B.AIR) return;
    const r = hash3(wx, 1, wz, this.seed);
    if (ground === B.GRASS) {
      const patch = this.d.n2(wx / 22, wz / 22);
      const flowers = this.b.n2(wx / 28 + 300, wz / 28);
      if (flowers > 0.32 && r < 0.09) {
        out[above] = hash3(wx >> 3, 2, wz >> 3, this.seed) < 0.35 ? B.POPPY : r < 0.045 ? B.DANDELION : B.CORNFLOWER;
      } else if (r > 0.93 - Math.max(0, patch) * 0.45) out[above] = B.TALL_GRASS;
    } else if (ground === B.SAND && biome === DESERT && r < 0.006) out[above] = B.DEAD_BUSH;
  }

  private placeOres(out: Uint8Array, cx: number, cz: number) {
    const r = rng(Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ this.seed);
    const vein = (ore: number, tries: number, size: number, maxY: number) => {
      for (let t = 0; t < tries; t++) {
        let x = Math.floor(r() * CS), y = 3 + Math.floor(r() * (maxY - 3)), z = Math.floor(r() * CS);
        for (let i = 0; i < size; i++) {
          if (x >= 0 && x < CS && z >= 0 && z < CS && y > 0 && y < CH) {
            const k = cellIndex(x, y, z);
            if (out[k] === B.STONE) out[k] = ore;
          }
          const d = Math.floor(r() * 6);
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
        }
      }
    };
    vein(B.COAL_ORE, 11, 12, 100);
    vein(B.IRON_ORE, 9, 8, 60);
    vein(B.GOLD_ORE, 3, 7, 30);
    vein(B.DIAMOND_ORE, 2, 6, 17);
  }

  /** One tree candidate per grid cell keeps trees spaced apart and chunk-independent. */
  private placeTrees(out: Uint8Array, ox: number, oz: number) {
    const g0x = Math.floor((ox - TREE_REACH) / TREE_GRID), g1x = Math.floor((ox + CS + TREE_REACH) / TREE_GRID);
    const g0z = Math.floor((oz - TREE_REACH) / TREE_GRID), g1z = Math.floor((oz + CS + TREE_REACH) / TREE_GRID);
    for (let gz = g0z; gz <= g1z; gz++) {
      for (let gx = g0x; gx <= g1x; gx++) {
        const x = gx * TREE_GRID + Math.floor(hash3(gx, 3, gz, this.seed) * (TREE_GRID - 1));
        const z = gz * TREE_GRID + Math.floor(hash3(gx, 4, gz, this.seed) * (TREE_GRID - 1));
        const { h, biome } = this.column(x, z);
        if (h <= SEA) continue;
        const roll = hash3(gx, 5, gz, this.seed);
        const chance = [0, 0, 0.03, 0.4, 0.36, 0.05, 0.13, 0][biome];
        if (roll >= chance || this.isCave(x, h, z, h)) continue;
        const r = rng(Math.imul(x, 83492791) ^ Math.imul(z, 29986577) ^ this.seed);
        this.growTree(out, x - ox, h + 1, z - oz, biome, r);
      }
    }
  }

  private growTree(out: Uint8Array, x: number, y: number, z: number, biome: number, r: () => number) {
    const put = (px: number, py: number, pz: number, id: number, force = false) => {
      if (px < 0 || px >= CS || pz < 0 || pz >= CS || py >= CH) return;
      const k = cellIndex(px, py, pz);
      const cur = out[k];
      if (force || cur === B.AIR || B.BLOCKS[cur].shape === 'plant') out[k] = id;
    };
    const disc = (cy: number, radius: number, leaf: number, cornerChance: number) => {
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const corner = radius > 0 && Math.abs(dx) === radius && Math.abs(dz) === radius;
          // Draw the random number for every corner so results do not depend on the chunk.
          if (corner && r() >= cornerChance) continue;
          put(x + dx, cy, z + dz, leaf);
        }
      }
    };

    if (biome === DESERT) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) put(x, y + i, z, B.CACTUS, true);
      return;
    }
    if (biome === SNOWFIELD) {
      const height = 7 + Math.floor(r() * 4);
      const topY = y + height;
      put(x, topY + 1, z, B.SPRUCE_LEAVES);
      let radius = 0;
      for (let i = 0; i < height - 2; i++) {
        disc(topY - i, radius, B.SPRUCE_LEAVES, 0);
        radius = radius >= (i > 4 ? 3 : 2) ? 1 : radius + 1;
      }
      for (let i = 0; i < height; i++) put(x, y + i, z, B.SPRUCE_LOG, true);
      return;
    }
    const birch = biome === BIRCH && r() < 0.85;
    const log = birch ? B.BIRCH_LOG : B.OAK_LOG;
    const leaf = birch ? B.BIRCH_LEAVES : B.OAK_LEAVES;
    const height = (birch ? 5 : 4) + Math.floor(r() * 3);
    const big = !birch && r() < 0.18;
    const topY = y + height + (big ? 2 : 0);
    if (big) {
      disc(topY - 4, 2, leaf, 0.3);
      disc(topY - 3, 3, leaf, 0);
      disc(topY - 2, 3, leaf, 0.2);
      disc(topY - 1, 2, leaf, 0.8);
      disc(topY, 2, leaf, 0);
      disc(topY + 1, 1, leaf, 0);
    } else {
      disc(topY - 3, 2, leaf, 0.6);
      disc(topY - 2, 2, leaf, 0.4);
      disc(topY - 1, 1, leaf, 1);
      disc(topY, 1, leaf, 0);
    }
    for (let yy = y; yy < topY; yy++) put(x, yy, z, log, true);
    put(x, y - 1, z, B.DIRT, true);
  }
}
