import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { BAR, BELL, recipe, type Recipe } from './recipe';

/** The tearing, meaty part of a blow. `size` 1 is a sword cut, 2 a hammer. */
export function impact(l: Lab, size: number) {
  const crush = l.drive(3 + size), body = l.filter('lowpass', [[0, 5200], [0.07 * size, 700]], 0.8, crush);
  l.snap(0, 0.9, 2200, 0.007);
  l.noise(0, 0.12 * size, [[0, 0], [0.002, 0.9], [0.09 * size, 0]], body, 'pink');
  // Flesh gives way in several small steps, not one.
  l.scatter(0.008, 0.06 * size, 4, 1.3, (t) => l.air(t, 0.05, l.range(260, 800), 2.2, [[0, 0], [0.004, 0.8], [0.04, 0]], crush));
  // Bone: two dry resonant cracks.
  for (const f of [1350, 2250]) l.osc(l.range(0.002, 0.012), 0.05, l.around(f, 0.15), [[0, 0.32], [0.028, 0]], l.out, 'triangle');
  l.thump(0, 165 / size ** 0.4, 46 / size ** 0.35, 0.13 * size, 0.85);
}

export const blade = (l: Lab, t: number, base: number, ring: number, volume: number) =>
  l.strike(t, l.around(base, 0.04), [1, 1.507, 2.13, 2.76, 3.62, 4.41], ring, volume, l.out, 0.35);

export const COMBAT = {
  swing: recipe({
    seconds: 0.34, takes: 5, level: -21, gap: 0.05, spread: 0.08, make(l) {
      const peak = l.range(0.055, 0.075);
      l.air(0, 0.24, [[0, 520], [peak, l.around(2500, 0.15)], [0.22, 700]], 1.3, [[0, 0], [peak, 1], [0.21, 0]]);
      l.air(0.01, 0.2, [[0, 1700], [peak, 4300], [0.18, 2100]], 7, [[0, 0], [peak, 0.8], [0.17, 0]]);
      l.air(0, 0.2, [[0, 160], [peak, 420], [0.18, 150]], 1, [[0, 0], [peak, 1.1], [0.17, 0]], l.out, 'pink');
      blade(l, peak, 3150, 0.22, 0.02);
    },
  }),
  swingHeavy: recipe({
    seconds: 0.62, takes: 3, level: -16.5, wet: 0.2, make(l) {
      const rip = l.drive(3), peak = 0.13;
      l.air(0, 0.42, [[0, 240], [peak, 1500], [0.4, 260]], 0.9, [[0, 0], [peak, 1], [0.4, 0]], rip, 'pink');
      l.air(0.03, 0.34, [[0, 1100], [peak, 3600], [0.3, 1200]], 5, [[0, 0], [peak - 0.02, 0.6], [0.28, 0]]);
      l.osc(0, 0.4, [[0, 64], [peak, 124], [0.38, 44]], [[0, 0], [peak, 0.42], [0.38, 0]]);
      blade(l, peak, 2350, 0.42, 0.035);
    },
  }),
  hit: recipe({ seconds: 0.26, takes: 6, level: -14, gap: 0.028, spread: 0.07, cap: 5, make(l) { impact(l, 1); } }),
  hitHeavy: recipe({
    seconds: 0.7, takes: 4, level: -10, wet: 0.22, reach: 1.4, gap: 0.05, duck: [0.62, 0.1], make(l) {
      impact(l, 1.9);
      l.thump(0.004, 118, 33, 0.5, 0.42, l.drive(3));
      l.noise(0.02, 0.5, [[0, 0], [0.02, 0.4], [0.45, 0]], l.filter('lowpass', [[0, 1400], [0.4, 160]], 0.7), 'brown');
    },
  }),
  crit: recipe({
    seconds: 1.05, takes: 3, level: -10, wet: 0.3, reach: 1.4, gap: 0.05, spread: 0.02, duck: [0.55, 0.12], make(l) {
      impact(l, 1.4);
      l.air(0, 0.14, [[0, 7800], [0.12, 1500]], 1.4, [[0, 0.9], [0.12, 0]]);
      // D and A, the root and fifth of the score, so a crit always lands in key.
      for (const [f, v] of [[1174.7, 0.2], [1762, 0.24], [2349, 0.14], [3529, 0.1]]) {
        l.osc(0.004, 0.95, f, [[0, 0], [0.002, v], [0.85, 0]]);
        l.osc(0.004, 0.7, f * 1.004, [[0, 0], [0.002, v * 0.6], [0.6, 0]]);
      }
      blade(l, 0.002, 4150, 0.3, 0.08);
    },
  }),
  guard: recipe({
    seconds: 0.5, takes: 4, level: -14, wet: 0.18, make(l) {
      l.snap(0, 0.7, 1400, 0.012);
      l.strike(0, l.around(412, 0.05), BAR, 0.24, 0.42, l.drive(2), 0.2);
      l.strike(0.001, l.around(655, 0.05), BAR, 0.17, 0.25, l.out, 0.2);
      l.air(0, 0.12, [[0, 2600], [0.1, 800]], 0.8, [[0, 0.7], [0.09, 0]]);
      l.thump(0, 150, 60, 0.14, 0.8);
    },
  }),
  parry: recipe({
    seconds: 2.6, takes: 3, level: -7, stereo: true, wet: 0.45, reach: 2, cap: 2, spread: 0.012, duck: [0.18, 0.4], make(l) {
      // Steel finding steel: a hair of scrape, then every frequency at once for three thousandths of a second.
      l.air(0, 0.014, [[0, 3000], [0.012, 9000]], 1.2, [[0, 0.4], [0.012, 1]]);
      l.snap(0.006, 1.6, 900, 0.006); l.snap(0.0075, 1.4, 5000, 0.02);
      const hot = l.drive(2.4), left = l.pan(-0.5), right = l.pan(0.5);
      // Two blades, each with its own crowd of partials, sliding along each other and apart.
      for (let i = 0; i < 9; i++) {
        const f = 1500 * 1.29 ** i * l.range(0.96, 1.04), len = 0.8 / (1 + i * 0.3);
        l.osc(0.006, len + 0.03, [[0, f * 1.03], [0.04, f]], [[0, 0.34 / (1 + i * 0.22)], [len, 0]], i % 2 ? left : right);
      }
      l.strike(0.006, 587, [1, 2.02, 2.76, 4.07], 0.18, 0.55, hot, 0.25);
      // Weight under it: the blow you did not take, falling away.
      l.osc(0.006, 0.45, [[0, 120], [0.4, 36]], [[0, 0], [0.004, 0.75], [0.42, 0]], l.drive(2.2));
      // The ring you chase: a clean high D and A that beat slowly against themselves and drift apart in the stereo.
      for (const [f, v, len, p] of [[2349.3, 0.46, 2.3, -0.7], [2355.5, 0.4, 2.1, 0.7], [3520, 0.32, 1.7, 0.4], [3530, 0.26, 1.5, -0.4], [4698.6, 0.18, 1.1, 0], [7040, 0.09, 0.6, 0]]) {
        l.osc(0.008, len + 0.05, f, [[0, 0], [0.003, v], [0.1, v * 0.72], [len, 0]], l.pan(p));
      }
      // A bell an octave down to hold the ring up, and a koto harmonic like a held breath let out.
      l.strike(0.01, 1174.7, [1, 2.76, 5.4], 1.6, 0.08, l.pan(0.15), 1.2);
      l.air(0.05, 0.6, [[0, 1100], [0.3, 1250], [0.58, 1000]], 5, [[0, 0], [0.08, 0.3], [0.58, 0]], l.out, 'pink');
      // Sparks, a shimmer that moves across you, then the ground answering.
      l.scatter(0.012, 0.4, 18, 1.8, (t) => l.snap(t, l.range(0.08, 0.34), 6500, l.range(0.004, 0.016), l.pan(l.range(-0.9, 0.9))));
      const sweep = l.pan(0); sweep.pan.setValueAtTime(-0.8, l.origin + 0.01); sweep.pan.linearRampToValueAtTime(0.8, l.origin + 1.2);
      l.air(0.01, 1.3, [[0, 9000], [1.2, 5500]], 2.5, [[0, 0], [0.02, 0.22], [1.25, 0]], sweep);
      l.thump(0.006, 190, 48, 0.26, 0.8, l.drive(1.5));
      l.air(0.016, 0.42, [[0, 6000], [0.38, 900]], 0.7, [[0, 0.42], [0.36, 0]]);
    },
  }),
  dash: recipe({
    seconds: 0.5, takes: 4, level: -19, wet: 0.16, stereo: true, make(l, take) {
      const side = take % 2 ? 1 : -1, move = l.pan(0);
      move.pan.setValueAtTime(-0.6 * side, l.origin); move.pan.linearRampToValueAtTime(0.6 * side, l.origin + 0.3);
      const flap = l.gain(0.75, move);
      l.wobble(flap.gain, 0, 0.45, [[0, 38], [0.4, 14]], 0.25);
      l.air(0, 0.42, [[0, 320], [0.07, 2100], [0.4, 240]], 1, [[0, 0], [0.035, 1], [0.4, 0]], flap, 'pink');
      l.air(0, 0.3, [[0, 1500], [0.06, 5200], [0.28, 1800]], 2.5, [[0, 0], [0.04, 0.35], [0.27, 0]], move);
      l.osc(0, 0.26, [[0, 140], [0.24, 60]], [[0, 0], [0.02, 0.2], [0.24, 0]]);
    },
  }),
  jump: recipe({
    seconds: 0.22, level: -30, make(l) {
      l.air(0, 0.18, [[0, 420], [0.08, 1200], [0.17, 600]], 0.9, [[0, 0], [0.03, 0.8], [0.16, 0]], l.out, 'pink');
      l.noise(0, 0.05, [[0, 0.5], [0.04, 0]], l.filter('lowpass', 500, 0.7), 'pink');
    },
  }),
  hurt: recipe({
    seconds: 0.75, takes: 4, level: -13, cap: 2, gap: 0.09, duck: [0.5, 0.15], make(l) {
      const crush = l.drive(4);
      l.snap(0, 0.5, 1800, 0.01);
      l.thump(0, 130, 42, 0.28, 0.2, crush);
      l.noise(0, 0.13, [[0, 1.3], [0.11, 0]], l.filter('lowpass', [[0, 3000], [0.1, 400]], 0.8, crush), 'pink');
      // Breath knocked out of a chest.
      l.throat(0.015, 0.26, { pitch: [[0, l.range(170, 200)], [0.24, 105]], volume: [[0, 0], [0.02, 1.5], [0.24, 0]], from: 'E', into: 'U', breath: 0.45, growl: [46, 0.4], size: 1.08 });
      l.osc(0.02, 0.7, 2960, [[0, 0], [0.05, 0.045], [0.66, 0]]);
    },
  }),
  heal: recipe({
    seconds: 1.9, takes: 1, level: -18, stereo: true, wet: 0.4, cap: 2, gap: 0.12, spread: 0, make(l) {
      // D major pentatonic, climbing: the only sound in combat that is not in minor.
      [587.3, 740, 880, 1174.7, 1480].forEach((f, i) => {
        const to = l.pan((i % 2 ? 0.5 : -0.5) * (i / 4));
        l.strike(i * 0.075, f, [1, 2.005, 3.98], 1 - i * 0.1, 0.24, to, 1.4);
      });
      l.air(0, 1.4, [[0, 500], [0.9, 2600]], 1.2, [[0, 0], [0.5, 0.16], [1.35, 0]], l.out, 'pink');
      for (const f of [293.7, 440]) l.osc(0, 1.6, f, [[0, 0], [0.4, 0.14], [1.55, 0]], l.out, 'triangle');
      l.thump(0.02, 75, 52, 0.22, 0.5); l.thump(0.27, 68, 48, 0.24, 0.36);
    },
  }),
  death: recipe({
    seconds: 4.6, takes: 1, level: -9.5, stereo: true, wet: 0.5, cap: 1, spread: 0, duck: [0.08, 2.6], make(l) {
      impact(l, 2);
      l.thump(0, 96, 26, 1.6, 0.7, l.drive(3));
      l.strike(0.02, 146.8, BELL, 3.6, 0.17);
      // The heart: slower, slower, not at all.
      for (const [t, v] of [[0.75, 1], [0.98, 0.7], [1.85, 0.62], [2.12, 0.4]]) l.thump(t, 72, 42, 0.2, v);
      for (const [f, p] of [[293.7, -0.6], [349.2, 0.6], [440, 0]]) {
        l.throat(0.05, 3.6, { pitch: [[0, f], [1, f], [3.5, f * 0.5]], volume: [[0, 0], [0.25, 0.3], [3.5, 0]], from: 'a', into: 'u', breath: 0.25 }, l.pan(p));
      }
      l.noise(0, 4, [[0, 0], [0.05, 0.4], [3.8, 0]], l.filter('lowpass', [[0, 1800], [3.5, 90]], 0.6), 'brown');
    },
  }),
  telegraph: recipe({
    seconds: 0.72, takes: 1, level: -14.5, wet: 0.2, reach: 1.8, cap: 3, gap: 0.08, spread: 0.01, make(l) {
      // A tritone that swells and is cut off: it has to be understood without looking.
      for (const [f, v] of [[1244.5, 0.3], [1760, 0.3], [1773, 0.2]]) l.osc(0, 0.5, [[0, f * 0.94], [0.3, f]], [[0, 0], [0.03, v * 0.45], [0.34, v], [0.48, 0]], l.out, 'triangle');
      l.air(0, 0.4, [[0, 2500], [0.34, 8000]], 2, [[0, 0], [0.34, 0.4], [0.38, 0]]);
      l.strike(0.34, 2489, [1, 1.414, 2.83], 0.34, 0.16);
      l.osc(0, 0.4, [[0, 60], [0.34, 120]], [[0, 0], [0.32, 0.1], [0.38, 0]]);
    },
  }),
  charge: recipe({
    seconds: 4.2, takes: 1, level: -18, stereo: true, wet: 0.2, cap: 2, spread: 0.01, make(l) {
      // Climbs for 1.6 s, then trembles at the top until the release cuts it off.
      const env: [number, number][] = [[0, 0], [0.12, 0.28], [1.6, 1], [3.4, 0.9], [4.15, 0]], all = l.gain(env), shake = l.gain(0.7, all);
      l.wobble(shake.gain, 0, 4.2, [[0, 5], [1.6, 19], [4.1, 26]], 0.3);
      for (const [r, p] of [[1, 0], [1.006, -0.7], [1.498, 0.7]]) {
        const cut = l.filter('lowpass', [[0, 240], [1.6, 2600], [4, 3200]], 3, l.pan(p, shake));
        l.osc(0, 4.2, [[0, 55 * r], [1.6, 110 * r], [4.1, 116 * r]], 0.2, cut, 'sawtooth');
      }
      l.air(0, 4.2, [[0, 600], [1.6, 5200], [4, 6800]], 2.2, 0.5, shake);
      l.osc(0, 4.2, [[0, 440], [1.6, 880], [4.1, 932]], 0.05, all);
      l.osc(0, 4.2, [[0, 36], [1.6, 73], [4, 73]], 0.22, all);
    },
  }),
  ready: recipe({
    seconds: 0.9, takes: 1, level: -15.5, wet: 0.35, cap: 2, spread: 0, stereo: true, make(l) {
      l.strike(0, 1174.7, [1, 2.01, 3.03], 0.3, 0.3); l.strike(0.055, 1760, [1, 2.01, 3.03, 4.2], 0.7, 0.4);
      l.air(0, 0.3, [[0, 2000], [0.06, 9000], [0.28, 5000]], 1.6, [[0, 0], [0.055, 0.7], [0.28, 0]]);
      l.thump(0.05, 140, 58, 0.18, 0.7);
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
