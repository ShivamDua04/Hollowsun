import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { BAR, BELL, koto, recipe, type Recipe } from './recipe';

/** A hammer on the anvil: the struck bar, the block under it, and sparks. */
function anvil(l: Lab, t: number, volume: number, pitch = 1) {
  l.strike(t, l.around(880 * pitch, 0.015), BAR.slice(0, 4), 0.5, 0.32 * volume, l.drive(1.6), 0.15);
  l.strike(t, l.around(1393 * pitch, 0.015), BAR.slice(0, 3), 0.3, 0.16 * volume, l.out, 0.2);
  l.snap(t, volume, 1500, 0.01); l.thump(t, 170, 65, 0.14, volume);
  l.scatter(t, 0.2, 8, 1.6, (at) => l.snap(at, l.range(0.08, 0.25) * volume, 6000, 0.008, l.pan(l.range(-0.9, 0.9))));
}
/** Red-hot steel in water. */
function quench(l: Lab, t: number, len: number, volume: number) {
  l.noise(t, len, [[0, 0], [0.03, volume], [len * 0.4, volume * 0.5], [len, 0]], l.filter('highpass', [[0, 2500], [len, 5000]], 0.7, l.pan(0.2), t), 'white');
  l.scatter(t, len * 0.6, 20, 1.5, (at) => l.osc(at, 0.03, [[0, l.range(900, 2200)], [0.025, l.range(2000, 3500)]], [[0, 0.05], [0.025, 0]]));
}
/** A fire catching hold: pops, then the roar of it. */
function blaze(l: Lab, t: number, len: number, volume: number) {
  l.noise(t, len, [[0, 0], [len * 0.25, volume], [len, 0]], l.filter('lowpass', [[0, 300], [len * 0.3, 1400], [len, 500]], 0.7, l.out, t), 'brown');
  l.scatter(t, len, 22, 1.2, (at) => l.snap(at, l.range(0.1, 0.4) * volume, l.range(1500, 4000), l.range(0.003, 0.01), l.pan(l.range(-0.6, 0.6))));
}

export const HOME = {
  graveAppear: recipe({
    seconds: 3.6, takes: 1, level: -14, stereo: true, wet: 0.5, reach: 3, cap: 1, spread: 0, make(l) {
      // Where you fell, something keeps your things: a red flame takes, and a bell rings very far down.
      l.noise(0, 1, [[0, 0], [0.18, 0.9], [1, 0]], l.filter('lowpass', [[0, 150], [0.2, 1100], [1, 300]], 0.8, l.drive(1.6)), 'brown');
      l.thump(0.05, 70, 30, 0.9, 0.8);
      l.strike(0.15, 98, BELL, 3.2, 0.26, l.pan(-0.2), 0.25); l.strike(0.153, 98.6, BELL, 2.8, 0.2, l.pan(0.2), 0.25);
      l.throat(0.3, 2.8, { pitch: [[0, 293.7], [2.7, 277.2]], volume: [[0, 0], [0.8, 0.3], [2.7, 0]], from: 'u', into: 'o', breath: 0.3, drift: 18 }, l.pan(0.3));
    },
  }),
  graveRecover: recipe({
    seconds: 2.2, takes: 1, level: -14, stereo: true, wet: 0.4, cap: 1, spread: 0, duck: [0.6, 0.9], make(l) {
      // The flame drawn back into you, and everything you carried falling into your hands.
      l.noise(0, 0.5, [[0, 0], [0.45, 0.8], [0.5, 0]], l.filter('bandpass', [[0, 300], [0.48, 2400]], 0.9), 'pink');
      [293.7, 349.2, 392, 440, 587.3].forEach((f, i) => koto(l, 0.48 + i * 0.07, f, 0.45, l.pan(i * 0.35 - 0.7)));
      l.scatter(0.5, 0.5, 9, 1.2, (t) => { const f = l.around(2650, 0.08); l.strike(t, f, [1, 1.53, 2.33], 0.15, 0.12, l.pan(l.range(-0.7, 0.7))); });
      l.thump(0.48, 120, 50, 0.3, 0.6);
    },
  }),
  raidBell: recipe({
    seconds: 3.4, takes: 1, level: -11, stereo: true, wet: 0.5, reach: 6, cap: 1, spread: 0, duck: [0.5, 1.5], make(l) {
      // The hansho, the fire bell: struck fast, again and again, by someone running out of breath.
      [0, 0.24, 0.46, 0.66, 0.84, 1, 1.16, 1.33].forEach((t, i) => {
        const v = 0.32 * (i === 0 ? 1.2 : 1 - i * 0.05);
        l.strike(t, 523 * l.range(0.995, 1.005), BELL, 1.8, v, l.pan(-0.2), 0.3);
        l.snap(t, 0.4, 1800, 0.006);
      });
      l.strike(1.6, 523, BELL, 1.8, 0.3, l.pan(0.2), 0.3);
    },
  }),
  raidApproach: recipe({
    seconds: 3.6, takes: 2, level: -14, stereo: true, wet: 0.65, reach: 7, cap: 1, gap: 2.2, spread: 0.02, make(l) {
      // Far off, coming closer: the dead have drums now, and a horn made of something that was alive.
      for (const [t, v] of [[0, 1], [0.42, 0.7], [0.84, 1], [1.5, 0.8], [1.92, 1]]) {
        l.thump(t, 92, 40, 0.7, v, l.drive(1.8));
        l.noise(t, 0.12, [[0, v * 0.8], [0.1, 0]], l.filter('lowpass', 600, 0.7), 'pink');
      }
      const horn = l.filter('lowpass', [[0, 300], [1.4, 1100], [2.8, 400]], 1.2, l.gain([[0, 0], [1.2, 0.3], [2.9, 0]]));
      for (const d of [-9, 0, 11]) { const o = l.osc(0.2, 3, [[0, 77.8], [0.5, 73.4], [2.8, 69.3]], 0.33, horn, 'sawtooth'); o.detune.value = d; }
    },
  }),
  hearthLight: recipe({
    seconds: 2.6, takes: 2, level: -15, stereo: true, wet: 0.35, cap: 1, spread: 0.02, make(l) {
      blaze(l, 0, 1.6, 0.9);
      l.air(0, 0.5, [[0, 200], [0.4, 1600]], 0.8, [[0, 0], [0.35, 0.8], [0.5, 0]], l.out, 'pink');
      l.strike(0.4, 587.3, [1, 2.76, 5.4], 1.8, 0.1, l.pan(0.3), 1);
      koto(l, 0.45, 349.2, 0.35, l.pan(-0.3)); koto(l, 0.6, 440, 0.3, l.pan(0.3));
    },
  }),
  strongbox: recipe({
    seconds: 0.6, takes: 4, level: -19, bus: 'ui', wet: 0.15, gap: 0.05, make(l) {
      // A heavy lid and an iron hasp, and what is inside shifting.
      l.osc(0, 0.09, [[0, 150], [0.07, 105]], [[0, 0.8], [0.08, 0]], l.out, 'triangle');
      l.strike(0.02, l.around(1240, 0.05), BAR.slice(0, 3), 0.18, 0.2, l.drive(1.6), 0.3);
      l.thump(0, 110, 55, 0.12, 0.7);
      l.scatter(0.06, 0.25, 6, 1.3, (t) => l.noise(t, 0.03, [[0, 0.15], [0.025, 0]], l.filter('bandpass', l.range(800, 2400), 1.5)));
    },
  }),
  forge: recipe({
    seconds: 1.1, takes: 3, level: -15, bus: 'ui', stereo: true, wet: 0.3, cap: 2, make(l) { anvil(l, 0, 1); anvil(l, 0.32, 0.8, 1.01); },
  }),
  forge3: recipe({
    seconds: 1.9, takes: 2, level: -14, bus: 'ui', stereo: true, wet: 0.35, cap: 1, spread: 0, make(l) {
      anvil(l, 0, 0.9); anvil(l, 0.28, 1, 1.01);
      koto(l, 0.56, 440, 0.5, l.pan(-0.3)); koto(l, 0.7, 587.3, 0.5, l.pan(0.3));
    },
  }),
  forge6: recipe({
    seconds: 3, takes: 1, level: -12.5, bus: 'ui', stereo: true, wet: 0.4, cap: 1, spread: 0, duck: [0.5, 1.2], make(l) {
      anvil(l, 0, 0.9); anvil(l, 0.26, 1, 1.01); anvil(l, 0.52, 1.15, 0.99);
      quench(l, 0.85, 1.4, 0.5);
      l.strike(0.85, 146.8, BELL, 2, 0.2, l.pan(-0.2), 0.25);
      [293.7, 440, 587.3].forEach((f, i) => koto(l, 0.85 + i * 0.09, f, 0.45, l.pan(i * 0.5 - 0.5)));
    },
  }),
  forge10: recipe({
    seconds: 5, takes: 1, level: -10.5, bus: 'ui', stereo: true, wet: 0.5, cap: 1, spread: 0, duck: [0.25, 2.6], make(l) {
      // Something in the steel wakes up and answers the hammer.
      anvil(l, 0, 0.9); anvil(l, 0.25, 1, 1.01); anvil(l, 0.5, 1.2, 0.99);
      quench(l, 0.8, 1.8, 0.55);
      l.thump(0.8, 110, 34, 1.2, 0.9, l.drive(2.2));
      l.strike(0.8, 73.4, BELL, 4, 0.3, l.pan(-0.25), 0.22); l.strike(0.803, 73.8, BELL, 3.6, 0.24, l.pan(0.25), 0.22);
      for (const [f, p] of [[146.8, 0], [293.7, -0.6], [440, 0.6], [587.3, -0.2]]) l.throat(0.9, 3.8, { pitch: f, volume: [[0, 0], [0.6, 0.35], [3.7, 0]], from: 'o', into: 'a', breath: 0.14 }, l.pan(p));
      l.scatter(0.9, 2.5, 18, 1.4, (t, k) => l.strike(t, [1174.7, 1760, 2349][Math.floor(l.rnd() * 3)], [1, 2.4], 0.5, 0.06 * (1 - k * 0.6), l.pan(l.range(-1, 1))));
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
