/** Plain sample maths: the parts of the synthesis that Web Audio nodes cannot do well. */

/** Everything is rendered and played at this rate, so nothing is resampled on the way. */
export const RATE = 48000;

export type Rnd = () => number;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const db = (d: number) => 10 ** (d / 20);

/** Small seeded generator, so a render can be repeated exactly. */
export function random(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toBuffer(channels: Float32Array<ArrayBuffer>[]): AudioBuffer {
  const b = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: RATE });
  channels.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}

export type NoiseColor = 'white' | 'pink' | 'brown';
const noises = new Map<NoiseColor, AudioBuffer>();
/** Four seconds of noise, shared by every sound. */
export function noise(color: NoiseColor): AudioBuffer {
  const known = noises.get(color);
  if (known) return known;
  const rnd = random(color.length * 7919), d = new Float32Array(RATE * 4);
  let a = 0, b = 0, c = 0, sum = 0;
  for (let i = 0; i < d.length; i++) {
    const w = rnd() * 2 - 1;
    if (color === 'white') d[i] = w;
    else if (color === 'pink') {
      a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527;
      d[i] = a + b + c + w * 0.1848;
    } else { sum = (sum + 0.02 * w) / 1.02; d[i] = sum; }
  }
  // The coloured noises come out quiet: bring them to a common strength.
  if (color !== 'white') { const k = 0.35 / Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); for (let i = 0; i < d.length; i++) d[i] *= k; }
  const out = toBuffer([d]);
  noises.set(color, out);
  return out;
}

/**
 * Karplus-Strong string. A Web Audio delay loop cannot do this above about 370 Hz,
 * because a feedback loop there is at least one render block long.
 */
export function pluck(freq: number, seconds: number, o: { bright: number; ring: number; pick?: number }, rnd: Rnd): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(seconds * RATE)), soft = 0.5 - o.bright * 0.42;
  const period = RATE / freq - soft, n = Math.floor(period - 0.3), frac = period - n, ap = (1 - frac) / (1 + frac);
  const line = new Float32Array(n), loss = 10 ** (-3 / (freq * o.ring));
  // Brightness of the plectrum, then a comb for where along the string it strikes.
  const raw = new Float32Array(n), tone = 0.12 + o.bright * 0.85, gap = Math.max(1, Math.round(n * (o.pick ?? 0.13)));
  let lp = 0, mean = 0;
  for (let i = 0; i < n; i++) { lp += tone * (rnd() * 2 - 1 - lp); raw[i] = lp; }
  for (let i = 0; i < n; i++) { line[i] = raw[i] - raw[(i + n - gap) % n]; mean += line[i] / n; }
  let peak = 0;
  for (let i = 0; i < n; i++) { line[i] -= mean; peak = Math.max(peak, Math.abs(line[i])); }
  let last = 0, apIn = 0, apOut = 0;
  for (let i = 0, k = 0; i < out.length; i++) {
    const x = line[k], y = loss * ((1 - soft) * x + soft * last);
    last = x;
    apOut = ap * (y - apOut) + apIn; apIn = y;
    line[k] = apOut;
    out[i] = x / peak;
    if (++k === n) k = 0;
  }
  return out;
}

/** Impulse response of a space: scattered early echoes, then a tail that loses its highs as it dies. */
export function space(o: { seconds: number; pre: number; high: number; low: number; early: number; rise?: number }, rnd: Rnd): AudioBuffer {
  const length = Math.ceil((o.seconds * 1.15 + o.pre) * RATE), start = Math.floor(o.pre * RATE);
  const sides = [0, 1].map(() => {
    const d = new Float32Array(length);
    let lp = 0, lp2 = 0, hp = 0;
    for (let i = start; i < length; i++) {
      const t = (i - start) / RATE, k = t / o.seconds, cut = o.high * (o.low / o.high) ** Math.min(1, k * 1.4);
      const a = 1 - Math.exp((-2 * Math.PI * cut) / RATE);
      lp += a * (rnd() * 2 - 1 - lp); lp2 += a * (lp - lp2);
      hp += 0.016 * (lp2 - hp);
      // Narrow filters lose energy, so make up for it as the cutoff falls.
      d[i] = (lp2 - hp) * Math.exp(-6.9 * k) * Math.min(1, t / (o.rise ?? 0.004)) * Math.sqrt(o.high / cut);
    }
    for (let e = 0; e < 14; e++) {
      const i = start + Math.floor(rnd() ** 1.5 * 0.09 * RATE);
      for (let j = 0; j < 40; j++) d[i + j] += (rnd() * 2 - 1) * o.early * Math.exp(-j / 9) * (1 - e / 18);
    }
    return d;
  });
  return toBuffer(sides);
}

/** Makes a sustained sound loop without a seam by folding its last `fold` seconds into its start. */
export function seamless(b: AudioBuffer, fold: number): AudioBuffer {
  const x = Math.floor(fold * RATE), length = b.length - x;
  return toBuffer(Array.from({ length: b.numberOfChannels }, (_, c) => {
    const src = b.getChannelData(c), d = new Float32Array(src.subarray(0, length));
    for (let i = 0; i < x; i++) {
      const k = (i / x) * (Math.PI / 2);
      d[i] = src[i] * Math.sin(k) + src[length + i] * Math.cos(k);
    }
    return d;
  }));
}

/** Loudest 100 ms of a sound in LUFS (ITU-R BS.1770 weighting), so sounds can be matched by ear rather than by peak. */
export function loudness(b: AudioBuffer): number {
  const win = Math.floor(RATE * 0.1), sums = new Float64Array(Math.floor(b.length / win) + 1);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < d.length; i++) {
      const x = d[i], y = 1.53512486 * x - 2.69169619 * x1 + 1.19839281 * x2 + 1.69065929 * y1 - 0.73248077 * y2;
      const z = y - 2 * y1 + y2 + 1.99004745 * z1 - 0.99007225 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      sums[Math.floor(i / win)] += z * z;
    }
  }
  let best = 0;
  // Overlapping pairs catch a burst that falls across a window edge.
  for (let i = 0; i < sums.length; i++) best = Math.max(best, sums[i], (sums[i] + (sums[i + 1] ?? 0)) * 0.6);
  return -0.691 + 10 * Math.log10(best / win + 1e-12);
}

/** Scales a sound in place so that its loudest moment is `target` LUFS. */
export function level(b: AudioBuffer, target: number): AudioBuffer {
  const gain = db(target - loudness(b));
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= gain; }
  return b;
}

/** Cuts a slice out of a longer render, trims silence off its end and fades the edge. */
export function slice(b: AudioBuffer, from: number, seconds: number): AudioBuffer {
  const a = Math.floor(from * RATE), views = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
  let end = Math.min(b.length, a + Math.floor(seconds * RATE));
  while (end > a + 512 && views.every((d) => Math.abs(d[end - 1]) < 0.0004)) end--;
  const fade = Math.min(480, (end - a) >> 1);
  return toBuffer(views.map((d) => {
    const out = new Float32Array(end - a);
    for (let i = 0; i < out.length; i++) out[i] = d[a + i] * Math.min(1, (out.length - i) / fade);
    return out;
  }));
}
