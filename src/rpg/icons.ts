import * as THREE from 'three';
import { BLOCKS } from '../blocks';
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
  const g: THREE.BufferGeometry = isFlat(id) ? flatGeometry() : new THREE.BoxGeometry(1, 1, 1);
  const uv = g.getAttribute('uv'), n = uv.count;
  const tile = new Float32Array(n * 3), tints = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    tile.set([uv.getX(i), 1 - uv.getY(i), itemLayer(b, isFlat(id) ? 0 : Math.floor(i / 4))], i * 3);
    tints.set(tint, i * 3);
  }
  g.setAttribute('aTile', new THREE.BufferAttribute(tile, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(tints, 3));
  cache.set(id, g);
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
