import type { Lab } from '../lab';
import { BELL, recipe, type Recipe } from './recipe';

/** Things the world does by itself, now and then. Played by the atmosphere, never by the game. */
export type AmbientName = 'amb-creak' | 'amb-bell' | 'amb-drip' | 'amb-howl' | 'amb-gust' | 'amb-pop';

const amb = (r: Pick<Recipe, 'seconds' | 'level' | 'make'> & Partial<Recipe>) => recipe({ bus: 'ambience', wet: 0.5, reach: 3, cap: 2, gap: 0.2, spread: 0.08, takes: 4, stereo: true, ...r });

/** Old wood taking weight: the slow stick and slip of a beam. */
function creak(l: Lab, t: number, len: number, pitch: number, volume: number) {
  const body = l.filter('peaking', 480 * pitch, 3, l.filter('bandpass', [[0, 600 * pitch], [len, 850 * pitch]], 1.6, l.gain([[0, 0], [len * 0.3, volume], [len, 0]], l.out, t), t), t, 8);
  const s = l.osc(t, len, [[0, 95 * pitch], [len * 0.5, 130 * pitch], [len, 105 * pitch]], 1, l.drive(4, body), 'sawtooth');
  l.jitter(s.detune, t, len, 18, 220);
  const grip = l.gain(0.7, body);
  l.jitter(grip.gain, t, len, 30, 1);
  l.noise(t, len, 0.3, grip, 'pink');
}

export const AMBIENT: Record<AmbientName, Recipe> = {
  'amb-creak': amb({ seconds: 1.6, level: -22, takes: 5, make(l) { creak(l, 0, l.range(0.7, 1.3), l.range(0.8, 1.25), 0.7); if (l.rnd() < 0.5) creak(l, l.range(0.9, 1.2), 0.35, l.range(1, 1.3), 0.4); } }),
  'amb-bell': amb({
    seconds: 7, level: -24, takes: 2, spread: 0.004, gap: 6, make(l) {
      // The Last Lantern's bell, far away: mostly hum and tail, the strike lost on the wind.
      l.strike(0, 110 * l.range(0.995, 1.005), BELL, 6.5, 0.3, l.filter('lowpass', 1800, 0.7, l.pan(l.range(-0.5, 0.5))), 0.25);
      l.air(0, 0.2, [[0, 700], [0.2, 250]], 1, [[0, 0.3], [0.18, 0]], l.out, 'pink');
    },
  }),
  'amb-drip': amb({
    seconds: 0.5, level: -26, takes: 6, wet: 0.9, cap: 3, gap: 0.12, spread: 0.12, make(l) {
      // A drop into still water: a bubble whose note rises as it closes.
      const f = l.range(900, 1600);
      l.osc(0, 0.06, [[0, f], [0.05, f * 2.2]], [[0, 0], [0.003, 0.5], [0.05, 0]], l.pan(l.range(-0.6, 0.6)));
      l.snap(0, 0.12, 3000, 0.003);
    },
  }),
  'amb-howl': amb({
    seconds: 4.4, level: -25, takes: 3, wet: 0.8, gap: 8, spread: 0.06, make(l) {
      // Something on the hills that used to be a dog.
      const f = l.range(330, 420), muffled = l.filter('lowpass', 1600, 0.7, l.pan(l.range(-0.8, 0.8)));
      l.throat(0, 3.6, { pitch: [[0, f * 0.8], [0.5, f], [2.2, f * 1.08], [3.5, f * 0.7]], volume: [[0, 0], [0.4, 0.8], [2.6, 0.6], [3.5, 0]], from: 'u', into: 'o', breath: 0.25, drift: 30 }, muffled);
      l.throat(0.05, 3.2, { pitch: [[0, f * 0.81], [0.5, f * 1.012], [2.1, f * 1.1], [3.1, f * 0.72]], volume: [[0, 0], [0.5, 0.35], [3.1, 0]], from: 'u', into: 'o', breath: 0.3, drift: 30 }, muffled);
    },
  }),
  'amb-gust': amb({
    seconds: 3.6, level: -24, takes: 3, wet: 0.3, gap: 2, make(l) {
      const move = l.pan(0); move.pan.setValueAtTime(l.range(-0.8, -0.2), l.origin); move.pan.linearRampToValueAtTime(l.range(0.2, 0.8), l.origin + 3.2);
      l.air(0, 3.4, [[0, 300], [1.2, l.range(900, 1400)], [3.3, 350]], 1.4, [[0, 0], [1.1, 0.9], [3.3, 0]], move, 'pink');
      l.air(0, 3.4, [[0, 1800], [1.3, l.range(2600, 3400)], [3.3, 1500]], 6, [[0, 0], [1.2, 0.25], [3.3, 0]], move);
    },
  }),
  'amb-pop': amb({
    seconds: 0.25, level: -24, takes: 5, wet: 0.15, reach: 1, cap: 3, gap: 0.06, spread: 0.15, make(l) {
      // A knot of resin bursting in the fire.
      l.snap(0, 1, l.range(1500, 3000), l.range(0.003, 0.008));
      l.osc(0, 0.03, l.range(700, 1300), [[0, 0.2], [0.025, 0]], l.out, 'triangle');
    },
  }),
};
