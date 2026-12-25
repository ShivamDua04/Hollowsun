import * as THREE from 'three';
import { TILES, tileIndex, type Tile } from './blocks';
import { clamp, rng } from './noise';

/**
 * All block art is painted in code, 16x16 pixels per tile.
 * Alpha means "how much the biome tint applies" on solid tiles and "visible" on cutout tiles.
 */

export const TS = 16;
type RGB = [number, number, number];

const data = new Uint8Array(TS * TS * 4 * TILES.length);

class Painter {
  r: () => number;
  constructor(private base: number, seed: number) { this.r = rng(seed * 7919 + 13); }
  set(x: number, y: number, c: RGB, a = 255) {
    if (x < 0 || y < 0 || x >= TS || y >= TS) return;
    const i = this.base + (y * TS + x) * 4;
    data[i] = clamp(c[0], 0, 255); data[i + 1] = clamp(c[1], 0, 255); data[i + 2] = clamp(c[2], 0, 255); data[i + 3] = a;
  }
  get(x: number, y: number): RGB {
    const i = this.base + (y * TS + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  }
  each(fn: (x: number, y: number) => void) {
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) fn(x, y);
  }
  /** Tileable blotchy value in 0..1: soft shapes plus per-pixel grain. */
  blotch(cell: number, grain: number, stretchX = 1): (x: number, y: number) => number {
    const nx = Math.max(1, Math.round(TS / (cell * stretchX))), ny = Math.max(1, Math.round(TS / cell));
    const grid = Array.from({ length: nx * ny }, () => this.r());
    const noise = Array.from({ length: TS * TS }, () => this.r());
    const g = (i: number, j: number) => grid[((j + ny) % ny) * nx + ((i + nx) % nx)];
    return (x, y) => {
      const fx = (x / TS) * nx, fy = (y / TS) * ny;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const a = g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx, b = g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx;
      return (a * (1 - ty) + b * ty) * (1 - grain) + noise[y * TS + x] * grain;
    };
  }
  /** Fills with a small palette, which is what gives pixel art its crisp look. */
  palette(colors: RGB[], v: (x: number, y: number) => number, alpha = 255) {
    this.each((x, y) => this.set(x, y, colors[clamp(Math.floor(v(x, y) * colors.length), 0, colors.length - 1)], alpha));
  }
  shade(x: number, y: number, m: number) {
    if (x < 0 || y < 0 || x >= TS || y >= TS) return;
    const c = this.get(x, y), a = data[this.base + (y * TS + x) * 4 + 3];
    this.set(x, y, [c[0] * m, c[1] * m, c[2] * m], a);
  }
  /** Tileable rounded cells, used for cobblestone and gravel. */
  cells(count: number, paint: (id: number, edge: number, dx: number, dy: number) => RGB) {
    const n = Math.round(Math.sqrt(count)), s = TS / n;
    const pts: [number, number][] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + 0.2 + this.r() * 0.6) * s, (j + 0.2 + this.r() * 0.6) * s]);
    this.each((x, y) => {
      let d1 = 1e9, d2 = 1e9, id = 0, bx = 0, by = 0;
      pts.forEach(([px, py], k) => {
        let dx = x + 0.5 - px, dy = y + 0.5 - py;
        dx -= Math.round(dx / TS) * TS; dy -= Math.round(dy / TS) * TS;
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; id = k; bx = dx; by = dy; } else if (d < d2) d2 = d;
      });
      this.set(x, y, paint(id, d2 - d1, bx, by), 0);
    });
  }
}

const grey = (v: number): RGB => [v, v, v];
const DIRT: RGB[] = [[104, 72, 49], [121, 85, 58], [134, 96, 67], [140, 102, 72], [156, 114, 80]];
const STONE: RGB[] = [grey(108), grey(118), grey(125), grey(128), grey(138)];

const art: Partial<Record<Tile, (p: Painter) => void>> = {
  dirt: (p) => dirt(p),
  grass_top: (p) => p.palette([grey(168), grey(186), grey(200), grey(212), grey(228)], p.blotch(3, 0.62)),
  grass_side: (p) => {
    dirt(p);
    const v = p.blotch(2, 0.8);
    for (let x = 0; x < TS; x++) {
      const depth = 3 + Math.floor(p.r() * 2.6);
      for (let y = 0; y < depth; y++) p.set(x, y, grey(172 + v(x, y) * 52 - (y === depth - 1 ? 26 : 0)), 255);
      p.shade(x, depth, 0.78);
    }
  },
  stone: (p) => p.palette(STONE, p.blotch(3, 0.4, 2), 0),
  cobble: (p) => {
    const tone = Array.from({ length: 16 }, () => 112 + p.r() * 44);
    p.cells(12, (id, edge, dx, dy) => (edge < 1.1 ? grey(74) : grey(tone[id % 16] - (dx + dy) * 4 + (p.r() - 0.5) * 12)));
  },
  gravel: (p) => {
    const tone: RGB[] = [[138, 130, 126], [114, 108, 106], [156, 148, 142], [128, 112, 102], [100, 96, 96]];
    p.cells(36, (id, edge, dx, dy) => {
      const c = tone[id % 5], m = edge < 0.6 ? 0.72 : 1 - (dx + dy) * 0.05;
      return [c[0] * m, c[1] * m, c[2] * m];
    });
  },
  sand: (p) => p.palette([[206, 191, 144], [216, 203, 156], [221, 209, 163], [226, 215, 171], [234, 224, 184]], p.blotch(4, 0.6), 0),
  sandstone_top: (p) => p.palette([[208, 194, 147], [216, 203, 157], [222, 210, 165]], p.blotch(4, 0.5), 0),
  sandstone: (p) => {
    const v = p.blotch(2, 0.35, 4);
    p.palette([[202, 186, 138], [213, 199, 152], [220, 207, 161], [226, 214, 170]], v, 0);
    for (let x = 0; x < TS; x++) {
      p.shade(x, 0, 1.06); p.shade(x, 3, 0.86); p.shade(x, 9 + (x % 7 === 0 ? 1 : 0), 0.88); p.shade(x, 15, 0.82);
    }
  },
  snow: (p) => p.palette([[232, 240, 248], [240, 246, 252], [246, 250, 254], [252, 254, 255]], p.blotch(4, 0.45), 0),
  snow_side: (p) => {
    dirt(p);
    for (let x = 0; x < TS; x++) {
      const depth = 4 + Math.floor(p.r() * 2.4);
      for (let y = 0; y < depth; y++) p.set(x, y, y === depth - 1 ? [212, 224, 238] : [242 + p.r() * 10, 247, 253], 0);
      p.shade(x, depth, 0.78);
    }
  },
  ice: (p) => {
    p.palette([[142, 184, 238], [152, 193, 243], [162, 201, 247]], p.blotch(5, 0.25), 0);
    for (let k = 0; k < 4; k++) {
      let x = Math.floor(p.r() * TS), y = Math.floor(p.r() * TS);
      for (let i = 0; i < 6; i++) { p.set(x & 15, y & 15, [196, 224, 252], 0); x++; if (p.r() < 0.7) y--; }
    }
  },
  bedrock: (p) => p.palette([grey(38), grey(62), grey(88), grey(112), grey(70)], p.blotch(2, 0.5), 0),
  oak_log: (p) => bark(p, [[78, 60, 36], [96, 75, 46], [110, 87, 54], [124, 99, 62]]),
  spruce_log: (p) => bark(p, [[42, 28, 15], [54, 37, 21], [64, 45, 27], [76, 54, 33]]),
  birch_log: (p) => {
    p.palette([[208, 208, 202], [220, 220, 214], [230, 230, 225], [238, 238, 234]], p.blotch(4, 0.4), 0);
    for (let k = 0; k < 9; k++) {
      const y = Math.floor(p.r() * TS), x = Math.floor(p.r() * TS), w = 2 + Math.floor(p.r() * 4);
      for (let i = 0; i < w; i++) p.set((x + i) & 15, y, [54, 52, 48], 0);
      if (p.r() < 0.5) p.set((x + 1) & 15, (y + 1) & 15, [92, 90, 84], 0);
    }
  },
  oak_top: (p) => rings(p, [186, 150, 92], [150, 116, 68], [98, 76, 47]),
  birch_top: (p) => rings(p, [214, 196, 142], [184, 164, 112], [220, 220, 214]),
  spruce_top: (p) => rings(p, [138, 104, 62], [108, 80, 46], [56, 38, 22]),
  oak_leaves: (p) => leaves(p, 0.24),
  birch_leaves: (p) => leaves(p, 0.28),
  spruce_leaves: (p) => leaves(p, 0.2),
  oak_planks: (p) => planks(p, [178, 142, 86]),
  birch_planks: (p) => planks(p, [212, 194, 138]),
  spruce_planks: (p) => planks(p, [122, 90, 54]),
  coal_ore: (p) => ore(p, [36, 36, 38], [62, 62, 66]),
  iron_ore: (p) => ore(p, [204, 160, 130], [232, 198, 174]),
  gold_ore: (p) => ore(p, [246, 200, 52], [255, 240, 138]),
  diamond_ore: (p) => ore(p, [68, 214, 214], [178, 252, 246]),
  glass: (p) => {
    p.each((x, y) => p.set(x, y, [198, 226, 236], 0));
    for (let i = 0; i < TS; i++) {
      for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) p.set(x, y, i % 5 === 2 ? [232, 246, 250] : [176, 210, 222]);
    }
    for (const [x, y] of [[3, 5], [4, 4], [5, 3], [3, 7], [4, 6], [5, 5], [6, 4], [7, 3], [11, 12], [12, 11]]) p.set(x, y, [240, 250, 253]);
  },
  bricks: (p) => p.each((x, y) => {
    const row = Math.floor(y / 4), bx = (x + (row % 2) * 4) % 8;
    if (y % 4 === 3 || bx === 7) return p.set(x, y, grey(168 + p.r() * 16), 0);
    const id = Math.floor((x + (row % 2) * 4) / 8) + row * 3, t = 0.9 + ((id * 37) % 10) / 45 + (p.r() - 0.5) * 0.1;
    const m = t * (y % 4 === 0 ? 1.1 : 1);
    p.set(x, y, [158 * m, 82 * m, 66 * m], 0);
  }),
  stone_bricks: (p) => {
    const v = p.blotch(3, 0.5);
    p.each((x, y) => {
      const row = y >> 3, bx = (x + row * 4) % 8 + (((x + row * 4) >> 3) % 2) * 8, by = y % 8;
      let c = 112 + v(x, y) * 26;
      const wide = bx % 8;
      if (by === 7 || wide === 7) c = 78; else if (by === 0 || wide === 0) c += 16;
      p.set(x, y, grey(c), 0);
    });
  },
  marble: (p) => {
    p.palette([[222, 224, 228], [230, 232, 235], [238, 240, 242]], p.blotch(6, 0.15), 0);
    for (let k = 0; k < 3; k++) {
      let x = Math.floor(p.r() * TS), y = 0;
      while (y < TS) { p.set(x & 15, y, [198, 202, 210], 0); y++; if (p.r() < 0.6) x += p.r() < 0.6 ? 1 : -1; }
    }
  },
  lamp: (p) => p.cells(10, (id, edge, dx, dy) => {
    const m = 1 - Math.hypot(dx, dy) * 0.05;
    return edge < 0.9 ? [176, 118, 56] : [255 * m, (214 + (id % 3) * 14) * m, (128 + (id % 4) * 20) * m];
  }),
  torch: (p) => {
    p.each((x, y) => p.set(x, y, [120, 90, 50], 0));
    for (let y = 6; y < 16; y++) for (let x = 7; x < 9; x++) p.set(x, y, x === 7 ? [140, 106, 60] : [108, 80, 44]);
    p.set(7, 6, [255, 244, 180]); p.set(8, 6, [255, 236, 150]); p.set(7, 7, [255, 206, 84]); p.set(8, 7, [255, 176, 56]);
    p.set(7, 8, [84, 60, 34]); p.set(8, 8, [70, 50, 28]);
  },
  tall_grass: (p) => {
    p.each((x, y) => p.set(x, y, grey(176), 0));
    for (let k = 0; k < 13; k++) {
      let x = 1 + p.r() * 14;
      const h = 6 + p.r() * 9, lean = (p.r() - 0.5) * 0.7, tone = 150 + p.r() * 60;
      for (let i = 0; i < h; i++) { p.set(Math.floor(x), 15 - i, grey(tone + i * 3)); x += lean * (i / h); }
    }
  },
  poppy: (p) => flower(p, [206, 42, 38], [150, 22, 26], [40, 28, 28]),
  dandelion: (p) => flower(p, [255, 216, 48], [236, 170, 26], [255, 238, 130]),
  cornflower: (p) => flower(p, [86, 124, 236], [58, 84, 196], [196, 208, 255]),
  dead_bush: (p) => {
    p.each((x, y) => p.set(x, y, [120, 84, 44], 0));
    for (let k = 0; k < 7; k++) {
      let x = 7.5, y = 15;
      const dx = (k - 3) * 0.32 + (p.r() - 0.5) * 0.3, n = 8 + p.r() * 6;
      for (let i = 0; i < n; i++) { p.set(Math.floor(x), y, k % 2 ? [122, 86, 46] : [98, 66, 34]); x += dx; y--; }
    }
  },
  cactus_side: (p) => {
    p.each((x, y) => {
      const rib = x % 4, m = rib === 0 ? 0.74 : rib === 2 ? 1.12 : 0.96, n = (p.r() - 0.5) * 10;
      p.set(x, y, [78 * m + n, 138 * m + n, 56 * m + n], 0);
    });
    for (let k = 0; k < 11; k++) p.set((Math.floor(p.r() * 4) * 4 + 2) & 15, Math.floor(p.r() * TS), [226, 232, 196], 0);
  },
  cactus_top: (p) => p.each((x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), m = d > 7 ? 0.74 : d > 5 ? 1.06 : 0.94;
    p.set(x, y, [92 * m, 152 * m, 66 * m + p.r() * 8], 0);
  }),
  bookshelf: (p) => {
    planks(p, [178, 142, 86]);
    const covers: RGB[] = [[150, 46, 40], [44, 92, 150], [62, 122, 62], [190, 150, 62], [112, 62, 130], [196, 190, 176], [70, 70, 82]];
    for (const y0 of [1, 9]) {
      let x = 1;
      while (x < 15) {
        const c = covers[Math.floor(p.r() * covers.length)], w = p.r() < 0.35 ? 2 : 1, h = 5 + Math.floor(p.r() * 2);
        for (let i = 0; i < w && x < 15; i++, x++) {
          for (let y = 0; y < 6; y++) {
            const m = y < 6 - h ? 0 : i ? 0.82 : 1;
            p.set(x, y0 + y, m ? (y === 3 ? [c[0] * 1.3, c[1] * 1.3, c[2] * 1.3] : [c[0] * m, c[1] * m, c[2] * m]) : [48, 34, 20], 0);
          }
        }
      }
    }
  },
  water: (p) => p.palette([[48, 104, 200], [56, 116, 212], [64, 128, 222]], p.blotch(4, 0.2)),
  wool_white: (p) => wool(p, [232, 234, 236]),
  wool_red: (p) => wool(p, [178, 42, 38]),
  wool_orange: (p) => wool(p, [236, 126, 32]),
  wool_yellow: (p) => wool(p, [246, 202, 48]),
  wool_green: (p) => wool(p, [92, 160, 40]),
  wool_blue: (p) => wool(p, [52, 84, 188]),
  wool_purple: (p) => wool(p, [130, 54, 178]),
  wool_black: (p) => wool(p, [36, 36, 42]),
};

function dirt(p: Painter) {
  p.palette(DIRT, p.blotch(3, 0.62), 0);
  for (let k = 0; k < 4; k++) p.set(Math.floor(p.r() * TS), Math.floor(p.r() * TS), [142, 132, 122], 0);
}
function bark(p: Painter, colors: RGB[]) {
  const col = Array.from({ length: TS }, () => p.r());
  p.each((x, y) => {
    const v = col[x] * 0.62 + p.r() * 0.22 + (Math.sin(y * 0.9 + col[x] * 20) * 0.5 + 0.5) * 0.16;
    p.set(x, y, colors[clamp(Math.floor(v * 4), 0, 3)], 0);
  });
}
function rings(p: Painter, light: RGB, dark: RGB, rim: RGB) {
  p.each((x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    const c = d > 7 ? rim : Math.floor(d) % 2 ? light : dark, m = 0.95 + p.r() * 0.1;
    p.set(x, y, [c[0] * m, c[1] * m, c[2] * m], 0);
  });
}
function leaves(p: Painter, holes: number) {
  const v = p.blotch(2.6, 0.55), gap = p.blotch(2, 0.75);
  p.each((x, y) => p.set(x, y, grey(118 + Math.floor(v(x, y) * 5) * 26), gap(x, y) < holes + 0.12 ? 0 : 255));
}
function planks(p: Painter, c: RGB) {
  const joints = [3, 11, 6, 14];
  const v = p.blotch(1, 0.3, 5);
  p.each((x, y) => {
    const row = y >> 2;
    let m = 0.88 + v(x, y) * 0.2 + (row % 2) * 0.03;
    if (y % 4 === 3) m *= 0.68; else if (x === joints[row]) m *= 0.74;
    p.set(x, y, [c[0] * m, c[1] * m, c[2] * m], 0);
  });
}
function ore(p: Painter, c: RGB, hi: RGB) {
  p.palette(STONE, p.blotch(3, 0.4, 2), 0);
  for (const [bx, by] of [[3, 3], [10, 2], [6, 8], [12, 9], [2, 12], [9, 13]]) {
    const x = bx + Math.floor(p.r() * 2), y = by + Math.floor(p.r() * 2);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [2, 0]]) {
      if (p.r() < 0.88) p.set(x + dx, y + dy, dx + dy === 0 ? hi : c, 0);
    }
    p.shade(x, y + 2, 0.75); p.shade(x + 1, y + 2, 0.75);
  }
}
function flower(p: Painter, petal: RGB, dark: RGB, centre: RGB) {
  p.each((x, y) => p.set(x, y, [70, 120, 44], 0));
  for (let y = 8; y < 16; y++) p.set(7, y, y % 3 ? [74, 132, 46] : [58, 106, 38]);
  for (const [x, y] of [[8, 12], [9, 11], [6, 13], [5, 12]]) p.set(x, y, [84, 146, 52]);
  for (let y = 3; y < 8; y++) for (let x = 5; x < 10; x++) {
    const d = Math.hypot(x - 7, y - 5);
    if (d < 2.6) p.set(x, y, d < 0.8 ? centre : y > 5 ? dark : petal);
  }
}
function wool(p: Painter, c: RGB) {
  const v = p.blotch(3, 0.4);
  p.each((x, y) => {
    const m = 0.92 + v(x, y) * 0.12 + ((x + y) % 4 === 0 ? 0.03 : 0) - ((x - y + 16) % 4 === 0 ? 0.03 : 0);
    p.set(x, y, [c[0] * m, c[1] * m, c[2] * m], 0);
  });
}

function paintCracks() {
  const r = rng(99);
  const pixels: [number, number][] = [];
  for (let k = 0; k < 9; k++) {
    let x = 7.5, y = 7.5;
    const a = (k / 9) * Math.PI * 2 + r() * 0.5;
    for (let i = 0; i < 11; i++) {
      pixels.push([Math.floor(x), Math.floor(y)]);
      x += Math.cos(a) + (r() - 0.5) * 1.3; y += Math.sin(a) + (r() - 0.5) * 1.3;
    }
  }
  // Grow outwards from the centre as the block weakens.
  pixels.sort((a, b) => Math.hypot(a[0] - 7.5, a[1] - 7.5) - Math.hypot(b[0] - 7.5, b[1] - 7.5));
  for (let s = 0; s < 6; s++) {
    const p = new Painter((tileIndex('crack0') + s) * TS * TS * 4, 1);
    pixels.slice(0, Math.floor((pixels.length * (s + 1)) / 6)).forEach(([x, y]) => p.set(x, y, [20, 18, 16]));
  }
}

let painted = false;
function paintAll() {
  if (painted) return;
  painted = true;
  TILES.forEach((t, i) => {
    const p = new Painter(i * TS * TS * 4, i + 1), paint = art[t];
    if (paint) return paint(p);
    // Placeholder until real art exists: a noisy colour derived from the name.
    const c: RGB = [40 + p.r() * 150, 30 + p.r() * 110, 40 + p.r() * 130];
    const see = /leaves|glass|grate|lily|reed/.test(t);
    p.each((x, y) => { const m = 0.8 + p.r() * 0.4; p.set(x, y, [c[0] * m, c[1] * m, c[2] * m], see ? (p.r() < 0.6 ? 255 : 0) : 0); });
  });
  paintCracks();
}

export function createTileTexture(anisotropy: number): THREE.DataArrayTexture {
  paintAll();
  const t = new THREE.DataArrayTexture(data, TS, TS, TILES.length);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** A tile as a canvas, tinted and shaded, for inventory icons. */
export function tileCanvas(layer: number, tint: ArrayLike<number> | null, shade: number, cutout: boolean): HTMLCanvasElement {
  paintAll();
  const c = document.createElement('canvas');
  c.width = c.height = TS;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(TS, TS), base = layer * TS * TS * 4;
  for (let i = 0; i < TS * TS; i++) {
    const a = data[base + i * 4 + 3];
    for (let k = 0; k < 3; k++) {
      const m = tint && a ? tint[k] / 255 : 1;
      img.data[i * 4 + k] = data[base + i * 4 + k] * m * shade;
    }
    img.data[i * 4 + 3] = cutout ? a : 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
