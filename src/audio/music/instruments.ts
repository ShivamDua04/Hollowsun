import type { Bakery } from '../bakery';
import { hz, level, pluck, seamless, slice, toBuffer } from '../dsp';
import type { Lab, Vowel } from '../lab';
import { BAR, BELL } from '../sfx/recipe';

export interface Instrument {
  /** MIDI notes that are rendered. Others are the nearest one, resampled. Unpitched sounds have one. */
  roots: number[];
  seconds: number;
  stereo?: boolean;
  /** Sustains for as long as the note asks. Otherwise it rings out by itself. */
  loop?: boolean;
  /** Fades of a note, in seconds. */
  attack?: number; release?: number;
  /** Place in the mix. */
  volume: number; pan?: number; wet: number;
  make(l: Lab, midi: number): void;
}

/** Bowed section: many players, none of them quite together. */
function bows(l: Lab, midi: number, players: number, dur: number, volume: number, noise: number, spread = 11) {
  const f = hz(midi), wood = l.filter('peaking', 480, 1.1, l.filter('peaking', 1250, 1, l.filter('lowpass', Math.min(7500, 1800 + f * 4), 0.6), 0, 3), 0, 4);
  for (let i = 0; i < players; i++) {
    const to = l.pan((i / (players - 1)) * 1.7 - 0.85, wood), s = l.osc(0, dur, f, volume / players ** 0.6, to, 'sawtooth');
    s.detune.value = spread * ((i * 3) % players) / (players - 1) * 2 - spread;
    l.wobble(s.detune, 0, dur, l.range(4.7, 6.1), l.range(5, 11));
    l.jitter(s.detune, 0, dur, 3, 5);
  }
  l.air(0, dur, Math.min(6000, f * 5), 0.8, noise, wood, 'pink');
}
/** Choir: a crowd of throats on one vowel. */
function singers(l: Lab, midi: number, vowel: Vowel, low: Vowel) {
  const f = hz(midi), man = midi < 56;
  for (const [side, size, off] of [[-0.8, 0.96, -5], [0, 1.05, 1], [0.8, 1, 5]]) {
    const pitch = f * 2 ** (off / 1200), detune = l.range(9, 17);
    l.throat(0, 3.7, { pitch, volume: 0.4, from: man ? low : vowel, breath: 0.14, drift: 16, size, crowd: [-detune, detune * 0.8] }, l.pan(side));
  }
}
const string = (l: Lab, midi: number, seconds: number, o: { bright: number; ring: number; pick?: number }, volume: number, to: AudioNode = l.out) =>
  l.sample(toBuffer([pluck(hz(midi), seconds, o, l.rnd)]), 0, volume, to);
const shut = (l: Lab, seconds: number) => l.gain([[0, 1], [seconds * 0.7, 0.7], [seconds, 0]]);

const DEFS = {
  // Plucked and struck
  koto: { roots: [38, 45, 50, 55, 60, 65, 70, 75, 80, 86], seconds: 2.8, volume: 0.5, pan: -0.18, wet: 0.4, make(l, m) {
    const box = l.filter('peaking', 260, 1.4, l.filter('peaking', 1150, 1.2, shut(l, 2.8), 0, 2), 0, 5);
    string(l, m, 2.8, { bright: 0.6, ring: 3.6 - (m - 38) * 0.03, pick: 0.23 }, 0.8, box);
    l.air(0, 0.03, 2600, 1, [[0, 0.22], [0.022, 0]]);
  } },
  biwa: { roots: [40, 47, 52, 57, 64, 71, 76], seconds: 1, volume: 0.5, pan: 0.22, wet: 0.24, make(l, m) {
    // A short, buzzing string hit hard with a big wooden plectrum.
    const buzz = l.drive(3.5, l.filter('peaking', 900, 1, shut(l, 1), 0, 6));
    string(l, m, 1, { bright: 0.95, ring: 1.1, pick: 0.06 }, 0.8, buzz);
    l.snap(0, 0.5, 1500, 0.01); l.osc(0, 0.05, [[0, 420], [0.04, 260]], [[0, 0.45], [0.04, 0]]);
  } },
  felt: { roots: [41, 48, 53, 58, 65, 72, 77, 84], seconds: 3, volume: 0.5, pan: 0.12, wet: 0.42, make(l, m) {
    const f = hz(m), soft = l.filter('lowpass', [[0, f * 8 + 1800], [0.5, f * 3 + 500]], 0.5);
    for (const d of [0.9988, 1.0012]) [1, 2.001, 3.004, 4.01, 5.02, 6.04, 8.1].forEach((r, i) => l.osc(0, 3, f * r * d, [[0, 0], [0.005, 0.3 / (1 + i * 1.3)], [0.3, 0.13 / (1 + i * 2.6)], [2.95 / (1 + i * 0.5), 0]], soft));
    l.noise(0, 0.06, [[0, 0.3], [0.05, 0]], l.filter('lowpass', 1400, 0.7), 'pink');
  } },
  box: { roots: [67, 72, 77, 82, 87, 92], seconds: 1.8, volume: 0.3, pan: 0.25, wet: 0.5, make(l, m) {
    const f = hz(m);
    for (const [r, v, t] of [[1, 0.5, 1.7], [2.003, 0.13, 0.9], [4.12, 0.16, 0.45], [6.27, 0.12, 0.18], [9.7, 0.06, 0.08]]) if (f * r < 19000) l.osc(0, t + 0.03, f * r, [[0, 0], [0.0015, v], [t, 0]]);
    l.snap(0, 0.16, 4200, 0.006);
  } },
  chime: { roots: [55, 62, 67, 74, 79], seconds: 4, volume: 0.32, pan: -0.25, wet: 0.55, make(l, m) {
    // Tubular bells: the note you hear is not in the metal at all, the ear infers it from the partials.
    const f = hz(m);
    for (const [r, v, t] of [[0.5, 0.1, 3.6], [1, 0.3, 3.9], [2, 0.34, 3.2], [2.98, 0.26, 2.2], [4.17, 0.18, 1.5], [5.45, 0.1, 0.8], [6.9, 0.06, 0.4]]) l.osc(0, t + 0.05, f * r, [[0, 0], [0.003, v], [t, 0]]);
    l.snap(0, 0.25, 3000, 0.012);
  } },
  bonsho: { roots: [38], seconds: 8, stereo: true, volume: 0.6, wet: 0.5, make(l, m) {
    const f = hz(m);
    l.strike(0, f, BELL, 7.4, 0.3, l.pan(-0.3), 0.25); l.strike(0.004, f * 1.006, BELL, 6.4, 0.26, l.pan(0.3), 0.25);
    l.thump(0, f * 0.9, f * 0.5, 0.4, 0.5); l.air(0, 0.1, 600, 1, [[0, 0.7], [0.09, 0]], l.out, 'pink');
  } },
  // Breath and bow
  shaku: { roots: [57, 62, 67, 72, 77, 82], seconds: 4.6, volume: 0.42, pan: 0.15, wet: 0.55, attack: 0.012, release: 0.18, make(l, m) {
    const f = hz(m), env: [number, number][] = [[0, 0], [0.09, 1], [0.3, 0.78], [2.4, 0.85], [4.5, 0]], voice = l.gain(env);
    [1, 2, 3, 4].forEach((r, i) => {
      const o = l.osc(0, 4.6, [[0, f * r * 0.945], [0.1, f * r * 1.004], [0.16, f * r]], [0.62, 0.17, 0.1, 0.03][i], voice);
      // The player shakes the head once the note has settled.
      const depth = l.gain([[0, 0], [0.6, 0], [1.6, 17], [4.5, 22]], l.ctx.createGain());
      depth.disconnect(); depth.connect(o.detune); l.osc(0, 4.6, [[0, 4.4], [4.5, 5.5]], 1, depth);
      l.jitter(o.detune, 0, 4.6, 5, 5);
    });
    l.air(0, 4.6, f * 1.02, 9, [[0, 0], [0.05, 1.5], [0.25, 0.5], [4.4, 0.3], [4.55, 0]], l.out, 'pink');
    l.air(0, 4.6, Math.min(5200, f * 4), 0.9, [[0, 0], [0.04, 0.34], [0.2, 0.09], [4.5, 0]], l.out, 'pink');
  } },
  strings: { roots: [38, 44, 50, 56, 62, 68, 74, 80, 86], seconds: 3.4, stereo: true, loop: true, attack: 0.28, release: 0.5, volume: 0.34, wet: 0.4, make(l, m) { bows(l, m, 7, 3.4, 0.3, 0.05); } },
  spic: { roots: [38, 45, 52, 59, 66, 73, 80], seconds: 0.42, stereo: true, volume: 0.42, pan: -0.1, wet: 0.26, make(l, m) {
    const v = l.gain([[0, 0], [0.012, 1], [0.07, 0.62], [0.36, 0]]), f = hz(m), bite = l.filter('lowpass', [[0, 8500], [0.12, 2200 + f]], 0.7, v);
    for (let i = 0; i < 5; i++) l.osc(0, 0.42, f * 2 ** (l.range(-12, 12) / 1200), 0.22, l.pan(i * 0.4 - 0.8, bite), 'sawtooth');
    l.air(0, 0.07, [[0, 5200], [0.06, 2200]], 0.8, [[0, 0.5], [0.06, 0]], v);
  } },
  horn: { roots: [38, 45, 50, 55, 60, 65, 70], seconds: 3.2, stereo: true, loop: true, attack: 0.09, release: 0.28, volume: 0.36, wet: 0.42, make(l, m) {
    const f = hz(m), warm = l.drive(1.6, l.filter('lowpass', 900 + f * 3.2, 0.8));
    for (let i = 0; i < 5; i++) { const o = l.osc(0, 3.2, f, 0.17, l.pan(i * 0.35 - 0.7, warm), 'sawtooth'); o.detune.value = i * 4 - 8; l.jitter(o.detune, 0, 3.2, 4, 6); }
    l.osc(0, 3.2, f / 2, 0.12, l.out, 'triangle');
  } },
  // Voices
  ah: { roots: [38, 43, 48, 53, 58, 63, 68, 74, 79], seconds: 3.7, stereo: true, loop: true, attack: 0.16, release: 0.6, volume: 0.42, wet: 0.6, make(l, m) { singers(l, m, 'a', 'A'); } },
  oo: { roots: [38, 45, 50, 56, 62, 68, 74, 80], seconds: 3.7, stereo: true, loop: true, attack: 0.5, release: 0.9, volume: 0.34, wet: 0.6, make(l, m) { singers(l, m, 'u', 'O'); } },
  glass: { roots: [66, 73, 80, 87], seconds: 3.6, stereo: true, loop: true, attack: 0.7, release: 1, volume: 0.2, wet: 0.65, make(l, m) {
    const f = hz(m);
    for (const [r, v, p] of [[1, 0.4, -0.5], [1.003, 0.36, 0.5], [2.005, 0.12, 0.2], [3.01, 0.06, -0.3]]) { const g = l.gain(0.75, l.pan(p)); l.wobble(g.gain, 0, 3.6, l.range(3.2, 5.4), 0.22); l.osc(0, 3.6, f * r, v, g); }
    l.air(0, 3.6, f * 2, 14, 0.25);
  } },
  // Low end
  bass: { roots: [24, 29, 34, 39, 44], seconds: 2.6, loop: true, attack: 0.004, release: 0.05, volume: 0.42, wet: 0.05, make(l, m) {
    const f = hz(m), amp = l.drive(6, l.filter('lowpass', 2300, 0.8, l.filter('highpass', 48, 0.6)));
    for (const [r, v, type] of [[1, 0.45, 'sawtooth'], [1.007, 0.35, 'sawtooth'], [2.003, 0.2, 'square']] as const) l.osc(0, 2.6, f * r, v, amp, type);
    l.osc(0, 2.6, f, 0.55);
  } },
  sub: { roots: [26, 38], seconds: 2, loop: true, attack: 0.08, release: 0.3, volume: 0.5, wet: 0, make(l, m) { const f = hz(m); l.osc(0, 2, f, 0.8); l.osc(0, 2, f * 2, 0.16); l.osc(0, 2, f * 3, 0.05); } },
  drone: { roots: [38], seconds: 11, stereo: true, loop: true, attack: 3, release: 2.5, volume: 0.36, wet: 0.35, make(l, m) {
    const f = hz(m);
    [[0.5, 0], [1, -0.7], [1.004, 0.7], [1.498, 0.4], [2.006, -0.4]].forEach(([r, p], i) => {
      const cut = l.filter('lowpass', 260, 2.5, l.pan(p)); l.wobble(cut.frequency, 0, 11, 0.09 + i * 0.045, 150);
      const o = l.osc(0, 11, f * r, 0.3, cut, i ? 'sawtooth' : 'triangle'); l.jitter(o.detune, 0, 11, 1, 6);
    });
  } },
  wind: { roots: [60], seconds: 9.5, stereo: true, loop: true, attack: 4, release: 3, volume: 0.2, wet: 0.2, make(l) {
    for (const p of [-0.8, 0.8]) for (const [f, q] of [[340, 2], [720, 5], [1500, 7]]) {
      const g = l.gain(0.5, l.pan(p)), b = l.filter('bandpass', f, q, g); l.jitter(b.frequency, 0, 9.5, 0.5, f * 0.3); l.jitter(g.gain, 0, 9.5, 0.6, 0.4); l.noise(0, 9.5, 0.7, b, 'pink');
    }
  } },
  groan: { roots: [38], seconds: 5.5, stereo: true, volume: 0.36, wet: 0.7, make(l, m) {
    // Something huge and iron, leaning.
    const v = l.gain([[0, 0], [1.4, 0.6], [2.6, 1], [5.4, 0]]), f = hz(m);
    for (const [r, p] of [[1, 0], [2.13, -0.6], [3.38, 0.6], [5.21, -0.2], [7.9, 0.3]]) { const o = l.osc(0, 5.5, [[0, f * r * 1.06], [2.6, f * r], [5.4, f * r * 0.86]], 0.3 / r ** 0.5, l.pan(p, v), r > 1 ? 'triangle' : 'sawtooth'); l.jitter(o.detune, 0, 5.5, 14, 26); }
    l.air(0, 5.5, [[0, 500], [2.6, 1100], [5.4, 380]], 6, 0.5, v, 'pink');
  } },
  rise: { roots: [60], seconds: 2.4, stereo: true, volume: 0.3, wet: 0.3, make(l) {
    l.air(0, 2.4, [[0, 700], [2.36, 9000]], 0.8, [[0, 0], [1.2, 0.12], [2.33, 1], [2.38, 0]]);
    for (const [r, p] of [[1, -0.5], [1.42, 0.5], [2.02, 0]]) l.osc(0, 2.4, 293 * r, [[0, 0], [2.33, 0.12], [2.38, 0]], l.pan(p), 'triangle');
  } },
  // Drums
  odaiko: { roots: [60], seconds: 1.6, volume: 0.75, wet: 0.3, make(l) {
    l.thump(0, 108, 46, 1.2, 1.2, l.drive(1.7)); l.thump(0, 230, 104, 0.32, 0.6);
    l.noise(0, 0.12, [[0, 2.4], [0.1, 0]], l.filter('lowpass', [[0, 3400], [0.1, 380]], 0.8), 'pink'); l.snap(0, 0.6, 1500, 0.01);
  } },
  taiko: { roots: [60], seconds: 0.8, volume: 0.6, pan: -0.25, wet: 0.24, make(l) {
    l.thump(0, 205, 98, 0.5, 1, l.drive(1.5)); l.osc(0, 0.2, 232, [[0, 0.3], [0.17, 0]]);
    l.noise(0, 0.09, [[0, 2.2], [0.075, 0]], l.filter('lowpass', [[0, 4200], [0.08, 700]], 0.8), 'pink'); l.snap(0, 0.7, 1900, 0.009);
  } },
  shime: { roots: [60], seconds: 0.25, volume: 0.32, pan: 0.32, wet: 0.2, make(l) {
    l.osc(0, 0.12, [[0, 560], [0.08, 470]], [[0, 0.7], [0.1, 0]], l.out, 'triangle'); l.osc(0, 0.06, 1130, [[0, 0.35], [0.045, 0]]);
    l.air(0, 0.1, 3400, 0.8, [[0, 0.9], [0.075, 0]]); l.snap(0, 0.4, 5000, 0.005);
  } },
  ka: { roots: [60], seconds: 0.16, volume: 0.32, pan: -0.38, wet: 0.24, make(l) { l.osc(0, 0.07, 1180, [[0, 0.7], [0.05, 0]], l.out, 'triangle'); l.osc(0, 0.04, 2710, [[0, 0.4], [0.03, 0]]); l.snap(0, 0.6, 2500, 0.006); } },
  anvil: { roots: [60], seconds: 1.3, volume: 0.34, pan: 0.28, wet: 0.45, make(l) { l.strike(0, 612, BAR.slice(0, 4), 0.9, 0.35, l.drive(2), 0.12); l.strike(0, 927, BAR.slice(0, 3), 0.6, 0.22, l.out, 0.2); l.snap(0, 0.9, 1500, 0.012); l.thump(0, 170, 60, 0.18, 0.6); } },
  boom: { roots: [60], seconds: 2.6, stereo: true, volume: 0.7, wet: 0.35, make(l) { l.thump(0, 92, 27, 2.1, 1.4, l.drive(2)); l.noise(0, 1.6, [[0, 0], [0.004, 1.5], [1.5, 0]], l.filter('lowpass', [[0, 3200], [1.4, 120]], 0.6), 'pink'); l.snap(0, 0.6, 700, 0.02); } },
  crash: { roots: [60], seconds: 3, stereo: true, volume: 0.24, wet: 0.4, make(l) {
    for (const p of [-0.7, 0.7]) l.noise(0, 2.9, [[0, 0], [0.004, 0.8], [0.4, 0.34], [2.85, 0]], l.filter('highpass', [[0, 2600], [2.8, 5200]], 0.6, l.pan(p)));
    [317, 461, 683, 911, 1289, 1907].forEach((f, i) => l.osc(0, 2.4, f, [[0, 0], [0.01, 0.05], [2 - i * 0.2, 0]], l.pan(i % 2 ? 0.4 : -0.4), 'square'));
  } },
  heart: { roots: [60], seconds: 0.8, volume: 0.7, wet: 0.08, make(l) { l.thump(0, 74, 41, 0.24, 1); l.thump(0.25, 66, 38, 0.26, 0.66); } },
} satisfies Record<string, Instrument>;

export type InstrumentId = keyof typeof DEFS;
export const INSTRUMENTS: Record<InstrumentId, Instrument> = DEFS;

/** Renders instruments on demand and finds the right recording for a note. */
export class Orchestra {
  private notes = new Map<InstrumentId, AudioBuffer[]>();
  private reversed = new Map<AudioBuffer, AudioBuffer>();
  private ordered = new Set<InstrumentId>();

  constructor(private bakery: Bakery) {}

  /** Queues instruments; `now` puts them ahead of everything else. */
  order(ids: readonly InstrumentId[], now = false) {
    for (const id of ids) {
      if (this.ordered.has(id)) continue;
      this.ordered.add(id);
      const d = INSTRUMENTS[id], step = d.seconds + 0.02, notes: AudioBuffer[] = [];
      // Two notes per job, because finishing a job happens between two frames of the game.
      for (let from = 0; from < d.roots.length; from += 2) {
        const roots = d.roots.slice(from, from + 2);
        this.bakery.add({
          id: `music-${id}`, seconds: step * roots.length, channels: d.stereo ? 2 : 1,
          build: (l) => roots.forEach((m, i) => { l.origin = i * step; d.make(l, m); }),
          // Every note of every instrument leaves here equally loud; `volume` and the score do the rest.
          done: (b) => {
            roots.forEach((_, i) => { const n = slice(b, i * step, d.seconds); notes[from + i] = level(d.loop ? seamless(n, 0.6) : n, -14); });
            if (notes.filter(Boolean).length === d.roots.length) this.notes.set(id, notes);
          },
        });
      }
    }
    if (now) this.bakery.hurry(ids.map((id) => `music-${id}`));
  }
  ready(ids: readonly InstrumentId[]) { return ids.every((id) => this.notes.has(id)); }

  note(id: InstrumentId, midi: number, backwards: boolean): { buffer: AudioBuffer; rate: number } | null {
    const all = this.notes.get(id), { roots } = INSTRUMENTS[id];
    if (!all) return null;
    let best = 0;
    roots.forEach((r, i) => { if (Math.abs(r - midi) < Math.abs(roots[best] - midi)) best = i; });
    return { buffer: this.turn(all[best], backwards), rate: 2 ** ((midi - roots[best]) / 12) };
  }

  private turn(b: AudioBuffer, backwards: boolean) {
    if (!backwards) return b;
    let r = this.reversed.get(b);
    if (!r) {
      r = toBuffer(Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c).slice().reverse()));
      this.reversed.set(b, r);
    }
    return r;
  }
}
