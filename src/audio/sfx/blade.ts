import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { blade, impact } from './combat';
import { BELL, recipe, type Recipe } from './recipe';

/** Hyoshigi: two blocks of hard wood struck together, the kabuki cue that something is about to happen. */
function clack(l: Lab, t: number, volume: number, pitch = 1) {
  l.osc(t, 0.05, [[0, 1650 * pitch], [0.03, 1480 * pitch]], [[0, volume], [0.04, 0]], l.out, 'triangle');
  l.osc(t, 0.03, 3900 * pitch, [[0, volume * 0.35], [0.02, 0]]);
  l.snap(t, volume * 0.9, 2400, 0.006);
}
/** A short breath through bamboo, the attack of a shakuhachi without the note. */
function breath(l: Lab, t: number, len: number, freq: number, volume: number, to: AudioNode = l.out) {
  l.air(t, len, [[0, freq * 0.8], [len * 0.3, freq * 1.1], [len, freq]], 4, [[0, 0], [len * 0.25, volume], [len, 0]], to, 'pink');
}

export const BLADE = {
  heavyCharge: recipe({
    seconds: 4.2, takes: 2, level: -18, stereo: true, wet: 0.24, cap: 1, spread: 0.01, make(l) {
      // The blade drawn back and the breath held: steel singing louder as it fills, until the cut lets it go.
      const all = l.gain([[0, 0], [0.18, 0.35], [1.1, 1], [3.6, 0.9], [4.15, 0]]), shake = l.gain(0.75, all);
      l.wobble(shake.gain, 0, 4.2, [[0, 4], [1.1, 11], [4, 16]], 0.22);
      for (const [r, p] of [[1, -0.5], [1.004, 0.5], [2.76, 0]]) l.osc(0, 4.2, [[0, 293.7 * r * 0.94], [1.1, 293.7 * r], [4, 293.7 * r * 1.01]], 0.12 / r, l.pan(p, shake));
      const hum = l.filter('lowpass', [[0, 200], [1.1, 1400], [4, 1800]], 2, shake);
      l.osc(0, 4.2, [[0, 49], [1.1, 73.4], [4, 73.4]], 0.4, hum, 'sawtooth');
      breath(l, 0, 1.2, 900, 0.5, shake);
      l.air(0.3, 3.9, [[0, 2000], [0.8, 4800], [3.8, 5200]], 3, 0.18, shake);
      l.thump(0, 120, 60, 0.18, 0.5);
    },
  }),
  heavyFull: recipe({
    seconds: 2, takes: 1, level: -13, stereo: true, wet: 0.45, cap: 1, spread: 0, make(l) {
      // Full: a struck bowl in D, bright enough to hear over anything, and a glint on top.
      l.strike(0, 587.3, [1, 2.71, 5.15, 8.43], 1.7, 0.36, l.pan(-0.3), 0.6);
      l.strike(0.004, 589.5, [1, 2.71, 5.15], 1.5, 0.3, l.pan(0.3), 0.6);
      l.strike(0.03, 1760, [1, 2.01, 3.03], 0.9, 0.2);
      l.air(0, 0.25, [[0, 3000], [0.05, 9500], [0.24, 6000]], 1.6, [[0, 0], [0.03, 0.6], [0.24, 0]]);
      l.thump(0, 150, 60, 0.2, 0.7);
    },
  }),
  heavyImpact: recipe({
    seconds: 1.3, takes: 3, level: -12, stereo: true, wet: 0.3, reach: 1.6, gap: 0.08, duck: [0.5, 0.25], make(l) {
      // Under the hit itself: the weight of it going into the ground.
      l.thump(0, 88, 27, 1, 1.1, l.drive(2.4));
      // Small speakers have no sub: the same weight an octave up, as a body knock in the ground.
      l.thump(0, 210, 95, 0.22, 0.6, l.drive(1.6));
      l.noise(0, 0.25, [[0, 0], [0.004, 0.7], [0.22, 0]], l.filter('bandpass', [[0, 600], [0.2, 220]], 1), 'pink');
      l.noise(0, 0.9, [[0, 0], [0.01, 0.8], [0.85, 0]], l.filter('lowpass', [[0, 900], [0.8, 70]], 0.7), 'brown');
      l.scatter(0.02, 0.5, 12, 1.5, (t) => l.noise(t, 0.04, [[0, l.range(0.1, 0.35)], [0.03, 0]], l.filter('bandpass', l.range(400, 1400), 1.4, l.pan(l.range(-0.8, 0.8))), 'pink'));
    },
  }),
  daze: recipe({
    seconds: 1.5, takes: 2, level: -16, stereo: true, wet: 0.4, reach: 1.4, cap: 2, gap: 0.15, spread: 0.02, make(l) {
      // A head ringing: two bells a tritone apart, wobbling, and the high whine after a blow.
      for (const [f, p] of [[830.6, -0.5], [1174.7, 0.5]]) {
        const v = l.gain(1, l.pan(p));
        l.wobble(v.gain, 0, 1.4, [[0, 9], [1.3, 4]], 0.5);
        l.strike(0, f, [1, 2.01, 2.92], 1.3, 0.26, v, 0.8);
      }
      l.osc(0.05, 1.3, [[0, 3150], [1.2, 3050]], [[0, 0], [0.15, 0.05], [1.25, 0]]);
      clack(l, 0, 0.5, 0.8);
    },
  }),
  hobble: recipe({
    seconds: 0.9, takes: 2, level: -15, stereo: true, wet: 0.25, reach: 1.3, cap: 2, gap: 0.15, spread: 0.03, make(l) {
      // A leg giving way: a dull crack, and something low that sags.
      l.noise(0, 0.05, [[0, 1.2], [0.04, 0]], l.filter('bandpass', 1300, 1.5, l.drive(3)), 'pink');
      l.osc(0, 0.6, [[0, 196], [0.5, 123]], [[0, 0], [0.01, 0.4], [0.55, 0]], l.filter('lowpass', 900, 1, l.drive(2.5)), 'triangle');
      l.thump(0.01, 110, 42, 0.4, 0.9);
      clack(l, 0.07, 0.35, 0.65);
    },
  }),
  lightTick: recipe({
    seconds: 0.25, takes: 4, level: -24, wet: 0.2, cap: 2, gap: 0.04, spread: 0.02, make(l) {
      // In rhythm: a small bright tick on the beat, like a rim of the shime.
      l.osc(0, 0.05, [[0, 2350], [0.03, 2330]], [[0, 0.5], [0.045, 0]], l.out, 'triangle');
      l.strike(0, 4698, [1, 1.51], 0.12, 0.12);
      l.snap(0, 0.4, 5000, 0.003);
    },
  }),
  bleedTear: recipe({
    seconds: 0.75, takes: 3, level: -13, stereo: true, wet: 0.2, gap: 0.06, cap: 3, make(l) {
      // Every open wound tearing at once: cloth and skin ripping, a wet spray, the pulse in it.
      const rip = l.gain(1, l.drive(3));
      l.jitter(rip.gain, 0, 0.3, 120, 0.9);
      l.air(0, 0.3, [[0, 700], [0.08, 2800], [0.28, 1200]], 1.6, [[0, 0], [0.02, 1], [0.28, 0]], rip, 'pink');
      l.scatter(0.03, 0.4, 18, 1.4, (t) => l.noise(t, 0.03, [[0, l.range(0.08, 0.3)], [0.025, 0]], l.filter('highpass', l.range(3000, 6500), 1, l.pan(l.range(-0.9, 0.9)))));
      l.thump(0, 92, 40, 0.3, 0.8); l.thump(0.22, 80, 40, 0.2, 0.4);
      l.osc(0, 0.5, [[0, 466], [0.45, 440]], [[0, 0], [0.01, 0.1], [0.45, 0]], l.out, 'triangle');
    },
  }),
  executeReady: recipe({
    seconds: 1.2, takes: 1, level: -15, stereo: true, wet: 0.35, reach: 1.6, cap: 2, gap: 0.3, spread: 0, make(l) {
      clack(l, 0, 0.9); clack(l, 0.11, 0.75, 1.03);
      l.strike(0.11, 880, [1, 2.76, 5.4], 0.9, 0.09, l.pan(0.3), 1);
    },
  }),
  execute: recipe({
    seconds: 3.6, takes: 2, level: -8.5, stereo: true, wet: 0.45, reach: 2, cap: 1, gap: 0.3, spread: 0.01, duck: [0.15, 1.3], make(l) {
      // An intake of breath, the draw, one cut where the animation lands it (0.52 s), then a long bell for the dead.
      const cut = 0.52;
      breath(l, 0, 0.45, 1100, 0.6);
      l.air(cut - 0.12, 0.3, [[0, 300], [0.11, 3200], [0.28, 500]], 1, [[0, 0], [0.11, 1], [0.28, 0]], l.drive(2), 'pink');
      blade(l, cut, 2350, 0.6, 0.05);
      l.origin += cut; impact(l, 2); l.origin -= cut;
      l.thump(cut, 92, 26, 1.4, 1.2, l.drive(2.5));
      for (const [f, v] of [[1174.7, 0.18], [1762, 0.22], [2349, 0.12]]) l.osc(cut + 0.005, 1.6, f, [[0, 0], [0.002, v], [1.5, 0]]);
      l.strike(cut + 0.05, 73.4, BELL, 2.8, 0.22, l.pan(-0.2), 0.25); l.strike(cut + 0.053, 73.8, BELL, 2.4, 0.18, l.pan(0.2), 0.25);
      l.noise(cut, 2.4, [[0, 0], [0.02, 0.4], [2.3, 0]], l.filter('lowpass', [[0, 1500], [2.2, 90]], 0.6, l.out, cut), 'brown');
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
