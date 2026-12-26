import type { Bakery } from '../bakery';
import { level, seamless, slice } from '../dsp';
import type { Lab } from '../lab';

/** Beds of sound that never stop, each rendered once and looped without a seam. */
export type LoopName = 'wind' | 'cave' | 'water' | 'hearth' | 'grave';
interface Loop { seconds: number; level: number; make(l: Lab): void }

const FOLD = 1.2;
const LOOPS: Record<LoopName, Loop> = {
  wind: { seconds: 12, level: -20, make(l) {
    // Three bands per side, each wandering on its own, so the wind never repeats in an obvious way.
    for (const p of [-0.85, 0.85]) for (const [f, q, v] of [[260, 1.2, 0.9], [640, 3, 0.5], [1400, 6, 0.28]]) {
      const g = l.gain(v, l.pan(p)), b = l.filter('bandpass', f, q, g);
      l.jitter(b.frequency, 0, 12, 0.35, f * 0.35); l.jitter(g.gain, 0, 12, 0.5, v * 0.6);
      l.noise(0, 12, 0.8, b, 'pink');
    }
  } },
  cave: { seconds: 10, level: -26, make(l) {
    // The air of a closed place: a low, uneven rumble and a hollow note in it.
    const heave = l.gain(0.6);
    l.jitter(heave.gain, 0, 10, 0.8, 0.35);
    l.noise(0, 10, 1, l.filter('lowpass', 180, 0.7, heave), 'brown');
    for (const [f, p] of [[73, -0.5], [110.5, 0.5]]) l.air(0, 10, f, 12, 0.18, l.pan(p), 'pink');
  } },
  water: { seconds: 8, level: -24, make(l) {
    // Water moving over stones: a wash, and many small bubbles at different depths.
    for (const p of [-0.6, 0.6]) { const g = l.gain(0.6, l.pan(p)); l.jitter(g.gain, 0, 8, 3, 0.4); l.noise(0, 8, 0.5, l.filter('bandpass', 900, 0.8, g), 'pink'); }
    l.scatter(0, 8, 160, 1, (t) => { const f = l.range(500, 1700); l.osc(t, 0.05, [[0, f], [0.04, f * 1.8]], [[0, 0], [0.006, l.range(0.04, 0.12)], [0.04, 0]], l.pan(l.range(-0.8, 0.8))); });
  } },
  hearth: { seconds: 8, level: -22, make(l) {
    // A fire you can sleep beside: the low breathing of it, and a steady crackle.
    const breathe = l.gain(0.7);
    l.jitter(breathe.gain, 0, 8, 1.5, 0.3);
    l.noise(0, 8, 0.9, l.filter('lowpass', 420, 0.7, breathe), 'brown');
    l.air(0, 8, 1100, 1, 0.12, breathe, 'pink');
    l.scatter(0, 8, 130, 1, (t) => l.snap(t, l.range(0.05, 0.3), l.range(1800, 5200), l.range(0.002, 0.006), l.pan(l.range(-0.5, 0.5))));
  } },
  grave: { seconds: 8, level: -26, make(l) {
    // Your own grave, burning red: a flame and, inside it, a note that is almost a voice.
    l.noise(0, 8, 0.7, l.filter('lowpass', 600, 0.7), 'brown');
    l.scatter(0, 8, 40, 1, (t) => l.snap(t, l.range(0.03, 0.12), 2500, 0.004));
    const breath = l.gain(0.5);
    l.wobble(breath.gain, 0, 8, 0.25, 0.4);
    l.throat(0, 8, { pitch: 146.8, volume: 0.12, from: 'u', breath: 0.5, drift: 25 }, breath);
  } },
};

/** Orders every loop from the bakery; `done` is called once per loop. */
export function bakeLoops(bakery: Bakery, done: (name: LoopName, b: AudioBuffer) => void) {
  for (const [name, loop] of Object.entries(LOOPS) as [LoopName, Loop][]) {
    bakery.add({
      id: `loop-${name}`, seconds: loop.seconds + 0.05, channels: 2, build: (l) => loop.make(l),
      done: (b) => done(name, level(seamless(slice(b, 0, loop.seconds), FOLD), loop.level)),
    });
  }
}
