import * as THREE from 'three';
import { rng } from '../noise';

const N = 256;

/**
 * One small repeating noise texture feeds the sky, mist, water and materials, which is far cheaper than
 * computing noise per pixel. R: soft clouds. G: ridges (veins, smoke edges). B: fine clouds. A: cracks (bright on cell borders).
 */
export function noiseTexture(): THREE.DataTexture {
  const r = rng(4117), out = new Uint8Array(N * N * 4);
  const lattice = (cells: number) => {
    const v = Float32Array.from({ length: cells * cells }, () => r() * Math.PI * 2);
    return (x: number, y: number) => {
      const fx = (x / N) * cells, fy = (y / N) * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const dot = (i: number, j: number) => { const a = v[((iy + j) % cells) * cells + ((ix + i) % cells)]; return Math.cos(a) * (tx - i) + Math.sin(a) * (ty - j); };
      const u = tx * tx * tx * (tx * (tx * 6 - 15) + 10), w = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
      return (dot(0, 0) * (1 - u) + dot(1, 0) * u) * (1 - w) + (dot(0, 1) * (1 - u) + dot(1, 1) * u) * w;
    };
  };
  const stack = (cells: number, octaves: number, ridged: boolean) => {
    const layers = Array.from({ length: octaves }, (_, o) => lattice(cells << o));
    return (x: number, y: number) => layers.reduce((s, l, o) => s + (ridged ? 1 - Math.min(1, Math.abs(l(x, y)) * 3.2) : l(x, y) * 1.5) * 0.5 ** o, 0) / (2 - 0.5 ** (octaves - 1));
  };
  const soft = stack(4, 5, false), ridge = stack(4, 4, true), fine = stack(16, 3, false);
  const pts = Array.from({ length: 49 }, (_, i) => [((i % 7) + 0.15 + r() * 0.7) * (N / 7), (Math.floor(i / 7) + 0.15 + r() * 0.7) * (N / 7)]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // Bent cell borders look like broken stone rather than a honeycomb.
    const px = x + soft(x, y) * 26, py = y + fine(x, y) * 14;
    let d1 = 1e9, d2 = 1e9;
    for (const p of pts) {
      let dx = Math.abs(px - p[0]) % N, dy = Math.abs(py - p[1]) % N;
      dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const i = (y * N + x) * 4, byte = (v: number) => Math.max(0, Math.min(255, v * 255));
    out[i] = byte(soft(x, y) + 0.5); out[i + 1] = byte(ridge(x, y)); out[i + 2] = byte(fine(x, y) + 0.5); out[i + 3] = byte(1 - (d2 - d1) / 9);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
