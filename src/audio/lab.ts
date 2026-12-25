import { noise, random, type NoiseColor, type Rnd } from './dsp';

/** A value, or a curve of [seconds, value] points. */
export type Curve = number | readonly (readonly [number, number])[];

/** Formants as [frequency, decibels, bandwidth]. Low voices for monsters and monks, high ones for choirs. */
const VOWELS = {
  A: [[600, 0, 60], [1040, -7, 70], [2250, -9, 110], [2450, -9, 120], [2750, -20, 130]],
  E: [[400, 0, 40], [1620, -12, 80], [2400, -9, 100], [2800, -12, 120], [3100, -18, 120]],
  O: [[400, 0, 40], [750, -11, 80], [2400, -21, 100], [2600, -20, 120], [2900, -40, 120]],
  U: [[350, 0, 40], [600, -20, 80], [2400, -32, 100], [2675, -28, 120], [2950, -36, 120]],
  a: [[800, 0, 80], [1150, -6, 90], [2900, -24, 120], [3900, -20, 130], [4950, -40, 140]],
  e: [[400, 0, 60], [1600, -18, 80], [2700, -24, 120], [3300, -30, 150], [4950, -44, 200]],
  i: [[270, 0, 60], [2140, -12, 90], [2950, -20, 100], [3900, -26, 120], [4950, -44, 120]],
  o: [[450, 0, 40], [800, -11, 80], [2830, -22, 100], [3800, -22, 120], [4950, -50, 120]],
  u: [[325, 0, 50], [700, -16, 60], [2700, -35, 170], [3800, -40, 180], [4950, -60, 200]],
} as const;
export type Vowel = keyof typeof VOWELS;

const shapes = new Map<number, Float32Array<ArrayBuffer>>();
function tanhShape(k: number) {
  let s = shapes.get(k);
  if (!s) {
    s = new Float32Array(2049);
    for (let i = 0; i < s.length; i++) s[i] = Math.tanh((i / 1024 - 1) * k) / Math.tanh(k);
    shapes.set(k, s);
  }
  return s;
}

/**
 * Building blocks for one sound. Times are relative to `origin`.
 * Volume curves rise in straight lines and fall exponentially, the way struck things do.
 */
export class Lab {
  origin = 0;
  readonly rnd: Rnd;
  constructor(readonly ctx: BaseAudioContext, readonly out: AudioNode, seed: number) { this.rnd = random(seed); }

  range(a: number, b: number) { return a + (b - a) * this.rnd(); }
  around(v: number, spread = 0.06) { return v * this.range(1 - spread, 1 + spread); }

  private bend(p: AudioParam, t: number, c: Curve, volume: boolean) {
    const at = this.origin + t;
    if (typeof c === 'number') { p.setValueAtTime(c, Math.max(0, at)); return; }
    const floor = (v: number) => Math.max(v, volume ? 0.0006 : 0.01);
    let prev = c[0][1];
    p.setValueAtTime(volume ? prev : floor(prev), Math.max(0, at + c[0][0]));
    for (const [s, v] of c.slice(1)) {
      if (volume && v >= prev) p.linearRampToValueAtTime(v, at + s);
      else {
        if (volume && prev < 0.0006) p.setValueAtTime(0.0006, at + s - 0.0001);
        p.exponentialRampToValueAtTime(floor(v), at + s);
      }
      prev = v;
    }
  }

  gain(c: Curve, to: AudioNode = this.out, t = 0) {
    const g = this.ctx.createGain();
    if (typeof c !== 'number') g.gain.value = 0;
    this.bend(g.gain, t, c, true);
    g.connect(to);
    return g;
  }
  filter(type: BiquadFilterType, freq: Curve, q: number, to: AudioNode = this.out, t = 0, boost = 0) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q; f.gain.value = boost;
    this.bend(f.frequency, t, freq, false);
    f.connect(to);
    return f;
  }
  /** Saturation, from warm (1) to crushed (10+). Leaves the level of full-scale input unchanged. */
  drive(amount: number, to: AudioNode = this.out) {
    const w = this.ctx.createWaveShaper();
    w.curve = tanhShape(amount); w.oversample = '2x';
    w.connect(to);
    return w;
  }
  pan(p: number, to: AudioNode = this.out) {
    const n = this.ctx.createStereoPanner();
    n.pan.value = p; n.connect(to);
    return n;
  }
  /** Repeats that fade, in seconds and feedback. */
  echo(time: number, feedback: number, level: number, to: AudioNode = this.out) {
    const input = this.ctx.createGain(), d = this.ctx.createDelay(1), f = this.ctx.createGain(), l = this.ctx.createGain();
    d.delayTime.value = time; f.gain.value = feedback; l.gain.value = level;
    input.connect(to); input.connect(d); d.connect(f).connect(d); d.connect(l).connect(to);
    return input;
  }

  osc(t: number, dur: number, freq: Curve, volume: Curve, to: AudioNode = this.out, type: OscillatorType = 'sine') {
    const o = this.ctx.createOscillator();
    o.type = type;
    this.bend(o.frequency, t, freq, false);
    o.connect(this.gain(volume, to, t));
    o.start(this.origin + t); o.stop(this.origin + t + dur);
    return o;
  }
  noise(t: number, dur: number, volume: Curve, to: AudioNode = this.out, color: NoiseColor = 'white') {
    const s = this.sample(noise(color), t, volume, to, 1, this.rnd() * 3.9);
    s.loop = true;
    s.stop(this.origin + t + dur);
    return s;
  }
  sample(b: AudioBuffer, t: number, volume: Curve, to: AudioNode = this.out, rate = 1, offset = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.playbackRate.value = rate;
    s.connect(this.gain(volume, to, t));
    s.start(this.origin + t, offset);
    return s;
  }
  /** Slow wobble or audio-rate modulation of any parameter. */
  wobble(p: AudioParam, t: number, dur: number, freq: Curve, depth: number, type: OscillatorType = 'sine') {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; g.gain.value = depth;
    this.bend(o.frequency, t, freq, false);
    o.connect(g).connect(p);
    o.start(this.origin + t); o.stop(this.origin + t + dur);
  }
  /** Random drift: unstable pitch, flicker, turbulence. */
  jitter(p: AudioParam, t: number, dur: number, speed: number, depth: number) {
    const g = this.ctx.createGain(), f = this.ctx.createBiquadFilter(), s = this.ctx.createBufferSource();
    s.buffer = noise('white'); s.loop = true;
    f.type = 'lowpass'; f.frequency.value = speed;
    // Low-passed noise is quiet, so scale it back up to roughly ±depth.
    g.gain.value = (depth * 0.8) / Math.sqrt(speed / 24000);
    s.connect(f).connect(g).connect(p);
    s.start(this.origin + t, this.rnd() * 3.9); s.stop(this.origin + t + dur);
  }

  // --- Compound voices ------------------------------------------------------

  /** A struck solid: sine partials at `ratios` of `base`, higher ones dying sooner. */
  strike(t: number, base: number, ratios: readonly number[], ring: number, volume: number, to: AudioNode = this.out, tilt = 0.5) {
    ratios.forEach((r, i) => {
      const f = base * r, len = ring / (1 + i * 0.35);
      if (f < 20000) this.osc(t, len + 0.05, f, [[0, volume / (1 + i * tilt)], [len, 0]], to);
    });
  }
  /** Drum skin or sub impact: a sine that falls in pitch. */
  thump(t: number, from: number, to: number, len: number, volume: number, out: AudioNode = this.out) {
    this.osc(t, len + 0.03, [[0, from], [len * 0.35, to * 1.15], [len, to]], [[0, 0], [0.002, volume], [len, 0]], out);
  }
  /** Moving air: noise through a gliding band. A narrow band holds little energy, so it is made up for: volume means the same at any width. */
  air(t: number, dur: number, freq: Curve, q: number, volume: Curve, to: AudioNode = this.out, color: NoiseColor = 'white') {
    const top = typeof freq === 'number' ? freq : Math.max(...freq.map((p) => p[1]));
    const share = color === 'white' ? 0.577 * Math.sqrt((1.57 * top) / q / 24000) : 0.35 * Math.sqrt(1.44 / q / 10);
    this.noise(t, dur, volume, this.filter('bandpass', freq, q, this.gain(Math.min(7, 0.3 / share), to), t), color);
  }
  /** Very short broadband snap. */
  snap(t: number, volume: number, high = 1800, len = 0.012, to: AudioNode = this.out) {
    this.noise(t, len + 0.01, [[0, volume], [len, 0]], this.filter('highpass', high, 0.7, to));
  }
  /** Many small events scattered over `span`, thinning out (`curve` > 1) or gathering (< 1). */
  scatter(t: number, span: number, count: number, curve: number, fn: (t: number, k: number) => void) {
    for (let i = 0; i < count; i++) { const k = this.rnd() ** curve; fn(t + k * span, k); }
  }

  /** Something with a throat: a buzzing source and breath through formants that move from one vowel to another. */
  throat(t: number, dur: number, o: {
    pitch: Curve; volume: Curve; from: Vowel; into?: Vowel;
    /** 0..1 air in the voice, 1 is a whisper. */
    breath?: number;
    /** Roughness: rate in Hz and depth 0..1. */
    growl?: [number, number];
    /** Formant scale. Below 1 is a bigger body. */
    size?: number; drift?: number; q?: number;
    /** Several people sharing the throat, as offsets in cents. */
    crowd?: number[];
  }, to: AudioNode = this.out) {
    const { breath = 0.1, size = 1, drift = 25, q = 1, crowd = [0] } = o, out = this.gain(o.volume, to, t), mix = this.ctx.createGain();
    const a = VOWELS[o.from], b = VOWELS[o.into ?? o.from];
    a.forEach(([f, d, bw], i) => {
      const [f2, d2] = b[i], g = this.gain(1, out);
      g.gain.setValueAtTime(10 ** (d / 20), Math.max(0, this.origin + t));
      g.gain.linearRampToValueAtTime(10 ** (d2 / 20), this.origin + t + dur);
      mix.connect(this.filter('bandpass', [[0, f * size], [dur, f2 * size]], (f / bw) * q, g, t));
    });
    let src: AudioNode = mix;
    if (o.growl) {
      const rough = this.gain(1 - o.growl[1] * 0.5, mix);
      this.wobble(rough.gain, t, dur, o.growl[0], o.growl[1] * 0.5, 'sawtooth');
      this.jitter(rough.gain, t, dur, 60, o.growl[1] * 0.3);
      src = rough;
    }
    if (breath < 1) {
      for (const cents of crowd) {
        const s = this.osc(t, dur, o.pitch, (1 - breath) / Math.sqrt(crowd.length), src, 'sawtooth');
        s.detune.value = cents;
        this.jitter(s.detune, t, dur, 9, drift);
      }
    }
    if (breath > 0) this.noise(t, dur, breath * 1.6, src, 'pink');
  }
}
