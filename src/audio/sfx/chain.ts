import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { BAR, recipe, type Recipe } from './recipe';

/**
 * The grave chain: old iron, heavy links, a hook that was a coffin nail. Every link is a small struck bar,
 * so a rattle is many of them, never a noise burst.
 */

/** One link knocking on the next. */
function link(l: Lab, t: number, pitch: number, volume: number, to: AudioNode = l.out) {
  const f = l.around(2700 * pitch, 0.12);
  l.strike(t, f, BAR.slice(0, 3), l.range(0.025, 0.06), volume, to, 0.5);
  l.snap(t, volume * 0.8, 3500, 0.004, to);
}
/** Links running through a hand or a ring. `curve` below 1 gathers towards the end, above 1 thins out. */
function rattle(l: Lab, t: number, span: number, count: number, curve: number, pitch: [number, number], volume: number, to: AudioNode = l.out) {
  l.scatter(t, span, count, curve, (at, k) => link(l, at, pitch[0] + (pitch[1] - pitch[0]) * k, volume * l.range(0.5, 1), to));
}
/** The hook: a heavy iron spike that rings a little when it strikes. */
function hook(l: Lab, t: number, base: number, ring: number, volume: number, to: AudioNode = l.out) {
  l.strike(t, l.around(base, 0.04), [1, 2.31, 3.86, 5.2], ring, volume, l.drive(1.8, to), 0.3);
}
/** Iron under strain: stick and slip, the sound of a rope bridge made of metal. */
function strain(l: Lab, t: number, len: number, pitch: number, volume: number, to: AudioNode = l.out) {
  const body = l.filter('bandpass', [[0, 900 * pitch], [len, 1300 * pitch]], 2.4, l.gain([[0, 0], [len * 0.25, volume], [len * 0.8, volume * 0.6], [len, 0]], to, t), t);
  const saw = l.osc(t, len, [[0, 190 * pitch], [len * 0.6, 240 * pitch], [len, 205 * pitch]], 1, l.drive(3, body), 'sawtooth');
  l.jitter(saw.detune, t, len, 40, 160);
  const grip = l.gain(0.6, body);
  l.jitter(grip.gain, t, len, 70, 0.9);
  l.noise(t, len, 0.5, grip, 'pink');
}

export const CHAIN = {
  chainThrow: recipe({
    seconds: 0.55, takes: 4, level: -17, stereo: true, wet: 0.16, gap: 0.08, spread: 0.04, make(l, take) {
      // The arm, then the links paying out of the hand faster and faster.
      const side = take % 2 ? 0.35 : -0.35;
      l.air(0, 0.2, [[0, 300], [0.07, 2200], [0.19, 500]], 1, [[0, 0], [0.06, 0.9], [0.19, 0]], l.pan(-side), 'pink');
      hook(l, 0, 1900, 0.12, 0.25, l.pan(side));
      rattle(l, 0.02, 0.32, 22, 0.75, [0.85, 1.25], 0.26, l.pan(side * 0.5));
      l.thump(0, 140, 70, 0.09, 0.35);
    },
  }),
  chainWhistle: recipe({
    seconds: 0.5, takes: 3, level: -24, stereo: true, wet: 0.2, gap: 0.08, spread: 0.06, make(l) {
      // Air through the eye of the hook, falling in pitch as it flies away.
      const go = l.pan(0); go.pan.setValueAtTime(-0.2, l.origin); go.pan.linearRampToValueAtTime(0.25, l.origin + 0.4);
      l.air(0, 0.45, [[0, 2900], [0.08, 3500], [0.42, 2300]], 14, [[0, 0], [0.06, 0.8], [0.3, 0.5], [0.44, 0]], go);
      l.air(0, 0.45, [[0, 5800], [0.08, 7000], [0.42, 4600]], 10, [[0, 0], [0.06, 0.25], [0.42, 0]], go);
    },
  }),
  chainBiteStone: recipe({
    seconds: 0.9, takes: 4, level: -13, stereo: true, wet: 0.3, reach: 1.4, gap: 0.06, make(l) {
      l.snap(0, 1.2, 1200, 0.008);
      hook(l, 0, 1450, 0.55, 0.45);
      // Stone cracking, then grit pattering down.
      l.noise(0, 0.08, [[0, 1.2], [0.07, 0]], l.filter('bandpass', [[0, 3200], [0.07, 900]], 1.2), 'white');
      l.scatter(0.03, 0.45, 14, 1.6, (t) => l.noise(t, 0.02, [[0, l.range(0.05, 0.2)], [0.015, 0]], l.filter('bandpass', l.range(2000, 5000), 2, l.pan(l.range(-0.7, 0.7)))));
      l.thump(0, 200, 70, 0.12, 0.7);
      rattle(l, 0.03, 0.18, 6, 1.4, [0.9, 0.8], 0.16);
    },
  }),
  chainBiteFlesh: recipe({
    seconds: 0.7, takes: 4, level: -13, stereo: true, wet: 0.16, gap: 0.06, make(l) {
      const wet = l.drive(3);
      l.snap(0, 0.5, 1600, 0.006);
      l.noise(0, 0.1, [[0, 0], [0.003, 1], [0.09, 0]], l.filter('lowpass', [[0, 3000], [0.08, 500]], 0.9, wet), 'pink');
      // The hook going in, and the meat closing round it.
      l.air(0.004, 0.14, [[0, 900], [0.12, 260]], 3, [[0, 0.9], [0.12, 0]], wet);
      l.thump(0, 150, 50, 0.16, 0.9);
      hook(l, 0.002, 1100, 0.12, 0.12);
      rattle(l, 0.05, 0.24, 8, 1.3, [1, 0.85], 0.18);
    },
  }),
  chainTaut: recipe({
    seconds: 0.8, takes: 3, level: -14, stereo: true, wet: 0.2, gap: 0.1, make(l) {
      // All the slack goes at once and the links lock.
      rattle(l, 0, 0.05, 7, 0.6, [0.95, 1.2], 0.3);
      l.strike(0.05, l.around(520, 0.05), BAR, 0.45, 0.5, l.drive(2.5), 0.2);
      l.thump(0.05, 120, 48, 0.25, 0.8);
      strain(l, 0.08, 0.6, 0.9, 0.35);
    },
  }),
  chainReel: recipe({
    seconds: 0.75, takes: 3, level: -17, stereo: true, wet: 0.14, gap: 0.1, make(l) {
      rattle(l, 0, 0.6, 30, 0.7, [0.8, 1.15], 0.24);
      l.air(0, 0.6, [[0, 500], [0.55, 1800]], 1.6, [[0, 0], [0.2, 0.4], [0.6, 0]], l.out, 'pink');
      strain(l, 0, 0.35, 1.2, 0.18);
    },
  }),
  chainYank: recipe({
    seconds: 0.8, takes: 3, level: -14, stereo: true, wet: 0.16, reach: 1.3, gap: 0.08, make(l) {
      rattle(l, 0, 0.06, 8, 0.6, [1, 1.3], 0.3);
      l.strike(0.05, 610, BAR, 0.3, 0.4, l.drive(2), 0.25);
      // A body pulled off its feet, past you.
      l.air(0.05, 0.5, [[0, 250], [0.2, 1400], [0.48, 300]], 1, [[0, 0], [0.18, 1], [0.48, 0]], l.out, 'pink');
      l.thump(0.06, 110, 40, 0.3, 0.8);
    },
  }),
  chainCreak: recipe({
    seconds: 0.42, takes: 6, level: -22, wet: 0.18, gap: 0.05, cap: 2, spread: 0.09, make(l) {
      strain(l, 0, l.range(0.22, 0.36), l.range(0.8, 1.2), 0.5);
      if (l.rnd() < 0.7) link(l, l.range(0.05, 0.25), 0.7, 0.18);
    },
  }),
  chainRelease: recipe({
    seconds: 0.8, takes: 3, level: -16, stereo: true, wet: 0.2, gap: 0.1, make(l) {
      // The hook lets go, the slack falls, and you fly.
      hook(l, 0, 2300, 0.2, 0.3);
      rattle(l, 0.02, 0.5, 16, 1.5, [1.1, 0.7], 0.22);
      l.air(0, 0.5, [[0, 400], [0.12, 2600], [0.48, 400]], 0.9, [[0, 0], [0.1, 0.9], [0.48, 0]], l.out, 'pink');
    },
  }),
  chainArrive: recipe({
    seconds: 0.6, takes: 3, level: -17, stereo: true, wet: 0.14, gap: 0.1, make(l) {
      hook(l, 0, 1700, 0.18, 0.28);
      rattle(l, 0.01, 0.35, 12, 1.6, [1, 0.75], 0.2);
      l.thump(0, 130, 55, 0.12, 0.5);
    },
  }),
  chainMiss: recipe({
    seconds: 0.6, takes: 3, level: -20, stereo: true, wet: 0.2, gap: 0.1, make(l) {
      rattle(l, 0, 0.45, 12, 1.4, [0.9, 0.7], 0.22);
      l.air(0, 0.3, [[0, 1800], [0.28, 700]], 2, [[0, 0.3], [0.28, 0]]);
    },
  }),
  chainRetract: recipe({
    seconds: 0.4, takes: 4, level: -21, stereo: true, wet: 0.1, gap: 0.08, make(l) {
      rattle(l, 0, 0.24, 12, 0.8, [1.05, 0.85], 0.22);
      // Back in the hand.
      l.osc(0.27, 0.06, [[0, 330], [0.05, 290]], [[0, 0.5], [0.05, 0]], l.out, 'triangle');
      link(l, 0.27, 0.6, 0.3);
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
