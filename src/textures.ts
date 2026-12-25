import * as THREE from 'three';
import { BLOCKS, TILES, tileIndex } from './blocks';
import { Brush, TS, type Pt } from './look/brush';
import { crafted } from './look/crafted';
import { ground } from './look/ground';

/**
 * All block art is painted in code. The texture array holds every tile twice:
 * layer n is the paint, and layer n + TILES.length is the light it gives off (alpha is the strength).
 * Paint alpha means "how much the biome tint applies" on tinted cubes and "visible" on every other tile.
 */
export { TS };

const BYTES = TS * TS * 4;
const data = new Uint8Array(BYTES * TILES.length * 2);

/** Cracks grow outwards from the centre as the block weakens. */
function paintCracks(b: Brush) {
  b.begin(99);
  const cracks: Pt[][] = [];
  for (let k = 0; k < 8; k++) cracks.push(...b.crack(32, 32, (k / 8) * Math.PI * 2 + b.rand(-0.3, 0.3), 36, 2));
  for (let s = 0; s < 6; s++) {
    const reach = (s + 1) * 6.5, layer = tileIndex('crack0') + s;
    b.begin(1);
    for (const c of cracks) {
      const part = c.filter(([x, y]) => Math.hypot(x - 32, y - 32) < reach);
      b.stroke(part, 2.4 + s * 0.55, [10, 6, 12], 1, 0.15, 0.25);
    }
    b.save(data, layer * BYTES, (layer + TILES.length) * BYTES, 'cutout');
  }
}

let painted = false;
function paintAll() {
  if (painted) return;
  painted = true;
  // Only cubes with a biome tint use alpha for tint. Everywhere else it means visible, whichever mesh the block ends up in.
  const tinted = new Set<number>(), bare = tileIndex('dirt'), b = new Brush();
  for (const { shape, faces, tint } of BLOCKS.filter(Boolean)) if (shape === 'cube' && tint !== 'none') faces.forEach((f) => tinted.add(f));
  TILES.forEach((t, i) => {
    if (t.startsWith('crack') && t.length === 6) return;
    b.begin(i + 1);
    (ground[t] ?? crafted[t] ?? ground.stone)(b);
    b.save(data, i * BYTES, (i + TILES.length) * BYTES, i === bare ? 'solid' : tinted.has(i) ? 'tinted' : 'cutout');
  });
  paintCracks(b);
}

export function createTileTexture(anisotropy: number): THREE.DataArrayTexture {
  paintAll();
  const t = new THREE.DataArrayTexture(data, TS, TS, TILES.length * 2);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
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
  const ctx = c.getContext('2d')!, img = ctx.createImageData(TS, TS), at = layer * BYTES, glow = at + BYTES * TILES.length;
  for (let i = 0; i < BYTES; i += 4) {
    const a = data[at + i + 3], r = data[at + i], g = data[at + i + 1], b = data[at + i + 2], light = data[glow + i + 3] / 255;
    // Coloured strokes on cutout tiles (crimson tips) keep their own colour, exactly as in the shader.
    const own = cutout ? Math.min(1, Math.max(0, ((Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, r, g, b) - 0.1) * 5)) : 1 - a / 255;
    for (let k = 0; k < 3; k++) {
      const m = tint ? own + (1 - own) * (tint[k] / 255) : 1;
      img.data[i + k] = data[at + i + k] * m * shade * (1 - light) + data[glow + i + k] * light;
    }
    img.data[i + 3] = cutout ? a : 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
