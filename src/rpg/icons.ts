import * as THREE from 'three';
import { BLOCKS, type Block } from '../blocks';
import { itemLayer } from '../debris';
import { tileCanvas } from '../textures';

const GRASS_TINT = [140, 192, 98];
const LEAF: Record<string, number[]> = { grass: GRASS_TINT, oak: [112, 164, 70], birch: [142, 190, 82], spruce: [86, 140, 88] };
export const itemTint = (id: number): number[] => LEAF[BLOCKS[id].tint] ?? [255, 255, 255];
export const isFlat = (id: number) => BLOCKS[id].shape === 'plant' || BLOCKS[id].shape === 'torch';

const cache = new Map<number, THREE.BufferGeometry>();

/** Unit cube (or a flat sprite for plants) using the block's own textures. */
export function itemGeometry(id: number): THREE.BufferGeometry {
  const hit = cache.get(id);
  if (hit) return hit;
  const b = BLOCKS[id], tint = itemTint(id).map((v) => v / 255);
  const thin = b.shape === 'thin';
  const g: THREE.BufferGeometry = thin ? boxesGeometry(b.boxes) : isFlat(id) ? flatGeometry() : new THREE.BoxGeometry(1, 1, 1);
  const uv = g.getAttribute('uv'), n = uv.count;
  const tile = new Float32Array(n * 3), tints = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    tile.set([uv.getX(i), 1 - uv.getY(i), thin ? b.boxes[Math.floor(i / 24)].layer : itemLayer(b, isFlat(id) ? 0 : Math.floor(i / 4))], i * 3);
    tints.set(tint, i * 3);
  }
  g.setAttribute('aTile', new THREE.BufferAttribute(tile, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(tints, 3));
  cache.set(id, g);
  return g;
}

/** The small boxes of a 'thin' block, 24 vertices each, centred like the unit cube. */
function boxesGeometry(boxes: Block['boxes']) {
  const g = new THREE.BufferGeometry(), position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
  boxes.forEach(({ from, to }, k) => {
    const size = to.map((v, i) => (v - from[i]) / 16), box = new THREE.BoxGeometry(size[0], size[1], size[2]);
    box.translate((from[0] + to[0]) / 32 - 0.5, (from[1] + to[1]) / 32 - 0.5, (from[2] + to[2]) / 32 - 0.5);
    const across = [size[2], size[2], size[0], size[0], size[0], size[0]], up = [size[1], size[1], size[2], size[2], size[1], size[1]];
    position.push(...box.getAttribute('position').array); normal.push(...box.getAttribute('normal').array);
    const u = box.getAttribute('uv');
    for (let i = 0; i < 24; i++) uv.push(u.getX(i) * across[i >> 2], u.getY(i) * up[i >> 2]);
    index.push(...Array.from(box.getIndex()!.array, (i) => i + k * 24));
    box.dispose();
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function flatGeometry() {
  const front = new THREE.PlaneGeometry(1.5, 1.5), g = new THREE.BufferGeometry();
  const p = Array.from(front.getAttribute('position').array), uv = Array.from(front.getAttribute('uv').array);
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p, ...p], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, ...uv], 2));
  g.setIndex([0, 2, 1, 2, 3, 1, 4, 5, 6, 6, 5, 7]);
  return g;
}

const icons = new Map<number, string>();

/** Isometric inventory icon as a data URL. */
export function itemIcon(id: number): string {
  const hit = icons.get(id);
  if (hit) return hit;
  const b = BLOCKS[id], S = 96, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  const tint = b.tint === 'none' ? null : itemTint(id), cut = b.shape !== 'cube' && b.shape !== 'liquid';
  if (isFlat(id)) {
    x.drawImage(tileCanvas(b.faces[0], tint, 1, true), 8, 6, 80, 80);
  } else if (b.shape === 'thin') {
    // Isometric boxes, back to front, each showing its top and two sides.
    const at = (px: number, py: number, pz: number): [number, number] => [48 + (px - pz) * 2.5, 71 + (px + pz) * 1.25 - 20 - py * 2.9];
    for (const { from: f, to: t, layer } of [...b.boxes].sort((p, q) => p.from[1] - q.from[1] || p.from[0] + p.from[2] - q.from[0] - q.from[2])) {
      const side = (o: [number, number], u: [number, number], v: [number, number], shade: number) => {
        x.setTransform((u[0] - o[0]) / 16, (u[1] - o[1]) / 16, (v[0] - o[0]) / 16, (v[1] - o[1]) / 16, o[0], o[1]);
        x.drawImage(tileCanvas(layer, null, shade, true), 0, 0, 16, 16);
      };
      side(at(f[0], t[1], f[2]), at(t[0], t[1], f[2]), at(f[0], t[1], t[2]), 1);
      side(at(f[0], t[1], t[2]), at(t[0], t[1], t[2]), at(f[0], f[1], t[2]), 0.8);
      side(at(t[0], t[1], t[2]), at(t[0], t[1], f[2]), at(t[0], f[1], t[2]), 0.6);
    }
  } else {
    const w = 40 / 16, h = 20 / 16, v = 46 / 16;
    const face = (layer: number, shade: number, m: [number, number, number, number, number, number]) => {
      x.setTransform(...m);
      x.drawImage(tileCanvas(layer, tint, shade, cut), 0, 0, 16.15, 16.15);
    };
    face(b.faces[2], 1, [w, h, -w, h, 48, 5]);
    face(b.faces[4], 0.8, [w, h, 0, v, 8, 25]);
    face(b.faces[0], 0.6, [w, -h, 0, v, 48, 45]);
  }
  const url = c.toDataURL();
  icons.set(id, url);
  return url;
}
