/** Small seeded RNG (mulberry32). Returns values in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless hash of integer coordinates to [0, 1). */
export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient noise, roughly in [-1, 1]. */
export class Noise {
  private p = new Uint8Array(512);

  constructor(seed: number) {
    const r = rng(seed);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
  }

  n2(x: number, y: number): number {
    const p = this.p;
    const xf = Math.floor(x), yf = Math.floor(y);
    const X = xf & 255, Y = yf & 255;
    x -= xf; y -= yf;
    const u = fade(x), v = fade(y);
    const g = (h: number, a: number, b: number) => {
      switch (h & 7) {
        case 0: return a + b;
        case 1: return a - b;
        case 2: return -a + b;
        case 3: return -a - b;
        case 4: return a * 1.414;
        case 5: return -a * 1.414;
        case 6: return b * 1.414;
        default: return -b * 1.414;
      }
    };
    const A = p[X] + Y, B = p[X + 1] + Y;
    return lerp(
      lerp(g(p[A], x, y), g(p[B], x - 1, y), u),
      lerp(g(p[A + 1], x, y - 1), g(p[B + 1], x - 1, y - 1), u),
      v,
    );
  }

  n3(x: number, y: number, z: number): number {
    const p = this.p;
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    const X = xf & 255, Y = yf & 255, Z = zf & 255;
    x -= xf; y -= yf; z -= zf;
    const u = fade(x), v = fade(y), w = fade(z);
    const g = (hash: number, a: number, b: number, c: number) => {
      const h = hash & 15;
      const i = h < 8 ? a : b;
      const j = h < 4 ? b : h === 12 || h === 14 ? a : c;
      return ((h & 1) === 0 ? i : -i) + ((h & 2) === 0 ? j : -j);
    };
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(
      lerp(
        lerp(g(p[AA], x, y, z), g(p[BA], x - 1, y, z), u),
        lerp(g(p[AB], x, y - 1, z), g(p[BB], x - 1, y - 1, z), u), v),
      lerp(
        lerp(g(p[AA + 1], x, y, z - 1), g(p[BA + 1], x - 1, y, z - 1), u),
        lerp(g(p[AB + 1], x, y - 1, z - 1), g(p[BB + 1], x - 1, y - 1, z - 1), u), v),
      w,
    );
  }

  fbm2(x: number, y: number, octaves: number): number {
    let sum = 0, amp = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.n2(x, y) * amp;
      norm += amp;
      amp *= 0.5;
      x = x * 2 + 17.3; y = y * 2 - 9.1;
    }
    return sum / norm;
  }
}
