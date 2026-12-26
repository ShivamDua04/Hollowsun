import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { BELL, recipe, type Recipe } from './recipe';

/** Rolling low noise that heaves instead of fading evenly. */
export function rumble(l: Lab, t: number, dur: number, volume: number, cut: [number, number], to: AudioNode = l.out) {
  const heave = l.gain(0.6, to);
  l.jitter(heave.gain, t, dur, 5, 0.42);
  l.noise(t, dur, [[0, 0], [0.04, volume], [dur * 0.25, volume * 0.6], [dur * 0.98, 0]], l.filter('lowpass', [[0, cut[0]], [dur, cut[1]]], 0.6, heave, t), 'brown');
}
/** A choir of throats on one chord, spread across the stereo field. */
function chorus(l: Lab, t: number, dur: number, notes: number[], volume: [number, number][], from: 'a' | 'u' | 'o' | 'A' | 'O', into: 'a' | 'u' | 'o' | 'A' | 'O') {
  notes.forEach((f, i) => {
    const to = l.pan(((i % 5) / 4) * 1.6 - 0.8);
    for (const d of [0.994, 1.005]) l.throat(t, dur, { pitch: f * d, volume, from, into, breath: 0.12, drift: 14 }, to);
  });
}
/** Electric tearing: a buzz gated at random, plus crackle. */
export function arc(l: Lab, t: number, dur: number, volume: number, to: AudioNode = l.out) {
  const env = l.gain([[0, volume], [dur * 0.4, volume * 0.6], [dur, 0]], to, t), gate = l.gain(0.5, l.filter('highpass', 500, 0.7, env));
  l.jitter(gate.gain, t, dur, 160, 0.9);
  const o = l.osc(t, dur, [[0, l.range(190, 240)], [dur, 70]], 0.5, l.drive(8, gate), 'sawtooth');
  l.jitter(o.detune, t, dur, 300, 1900);
  l.air(t, dur, [[0, 7500], [dur, 2600]], 0.8, 0.6, gate);
}

const D_MINOR = [146.8, 220, 293.7, 349.2, 440, 587.3];

export const POWERS = {
  cleave: recipe({
    seconds: 1.15, takes: 3, level: -9.5, stereo: true, wet: 0.34, reach: 2, gap: 0.05, duck: [0.45, 0.18], make(l) {
      const rip = l.drive(5);
      l.snap(0, 1.2, 1600, 0.01);
      l.air(0, 0.42, [[0, 7500], [0.05, 5200], [0.4, 320]], 0.75, [[0, 0], [0.008, 1.1], [0.1, 0.7], [0.4, 0]], rip);
      // Steel drawn across the air, rising out of the cut.
      for (const [r, p] of [[1, -0.7], [1.335, 0.7], [1.78, 0], [2.67, 0.3]]) l.osc(0.01, 0.8, [[0, 1900 * r], [0.2, 2750 * r], [0.75, 2680 * r]], [[0, 0], [0.05, 0.12], [0.75, 0]], l.pan(p));
      // The world notices it has been cut a moment later.
      l.snap(0.13, 0.9, 3200, 0.02, l.pan(0.5)); l.air(0.13, 0.25, [[0, 3800], [0.22, 700]], 1.2, [[0, 0.8], [0.22, 0]], l.pan(-0.4));
      l.thump(0, 135, 35, 0.5, 0.6, l.drive(2.5));
      l.air(0.02, 1, [[0, 900], [0.9, 180]], 0.8, [[0, 0.4], [0.95, 0]], l.out, 'pink');
    },
  }),
  thunder: recipe({
    seconds: 4.2, takes: 2, level: -7, stereo: true, wet: 0.35, reach: 4, cap: 3, gap: 0.07, duck: [0.35, 0.4], make(l) {
      // Crack: the bolt is long, so its sound arrives as a volley.
      const crack = l.drive(3.5), n = 9;
      for (let i = 0; i < n; i++) {
        const t = i === 0 ? 0 : l.rnd() ** 1.4 * 0.17, v = i === 0 ? 1.5 : l.range(0.4, 1.1), len = l.range(0.012, 0.05), side = l.pan(l.range(-0.8, 0.8), crack);
        l.noise(t, len + 0.02, [[0, v], [len, 0]], l.filter('highpass', l.range(300, 1600), 0.6, side));
      }
      arc(l, 0, 0.22, 0.6);
      l.noise(0.01, 0.55, [[0, 0], [0.02, 1.2], [0.5, 0]], l.filter('lowpass', [[0, 5000], [0.45, 260]], 0.6), 'pink');
      l.thump(0, 120, 30, 0.7, 1.3, l.drive(2));
      // Roll: the same bolt, heard again from further and further away.
      rumble(l, 0.12, 3.9, 2.6, [900, 70]);
      for (let i = 0; i < 6; i++) { const t = 0.35 + i * 0.42 + l.range(-0.12, 0.12); l.noise(t, 0.7, [[0, 0], [0.09, 1.1 / (1 + i * 0.5)], [0.62, 0]], l.filter('lowpass', 420 / (1 + i * 0.4), 0.7, l.pan(l.range(-0.7, 0.7))), 'brown'); }
    },
  }),
  zap: recipe({
    seconds: 0.42, takes: 5, level: -15, gap: 0.04, spread: 0.12, make(l) {
      l.snap(0, 1, 2600, 0.006);
      arc(l, 0, 0.3, 0.8);
      l.osc(0, 0.12, [[0, 5200], [0.1, 240]], [[0, 0.35], [0.1, 0]], l.out, 'square');
      l.thump(0, 170, 62, 0.12, 0.7);
    },
  }),
  fire: recipe({
    seconds: 1.35, takes: 2, level: -14, stereo: true, wet: 0.2, reach: 1.6, make(l) {
      const roar = l.gain(0.7), warm = l.drive(2, roar);
      l.jitter(roar.gain, 0, 1.3, 14, 0.35);
      l.noise(0, 1.25, [[0, 0], [0.07, 1.1], [0.35, 0.5], [1.2, 0]], l.filter('lowpass', [[0, 300], [0.09, 2600], [0.5, 900], [1.2, 260]], 0.9, warm), 'pink');
      l.air(0, 0.9, [[0, 200], [0.1, 480], [0.85, 130]], 1.1, [[0, 0], [0.06, 1.5], [0.85, 0]], warm, 'brown');
      l.thump(0, 110, 42, 0.25, 0.75);
      l.scatter(0.06, 1.1, 26, 1.5, (t, k) => l.snap(t, l.range(0.1, 0.5) * (1 - k * 0.6), l.range(1800, 5000), l.range(0.002, 0.007), l.pan(l.range(-0.8, 0.8))));
    },
  }),
  explosion: recipe({
    seconds: 2.9, takes: 2, level: -6.5, stereo: true, wet: 0.32, reach: 3, cap: 3, gap: 0.06, duck: [0.3, 0.35], make(l) {
      const crush = l.drive(3.5);
      l.snap(0, 1.4, 700, 0.014);
      l.noise(0, 1.1, [[0, 0], [0.004, 1.5], [0.16, 0.8], [1.05, 0]], l.filter('lowpass', [[0, 7000], [0.12, 1900], [1, 130]], 0.7, crush), 'pink');
      l.thump(0, 150, 27, 0.95, 1.6, l.drive(2.2));
      l.thump(0.045, 75, 30, 0.6, 0.8);
      rumble(l, 0.1, 2.7, 1.8, [600, 60]);
      // Stone coming back down.
      l.scatter(0.35, 1.9, 22, 1.3, (t, k) => {
        const f = l.range(180, 900);
        l.air(t, 0.08, f, 3, [[0, 0], [0.003, l.range(0.3, 0.9) * (1 - k * 0.7)], [0.06, 0]], l.pan(l.range(-1, 1)), 'pink');
      });
    },
  }),
  /** Call this at the flash. Light first; the sound is swallowed, and the blast lands NUKE_BLAST seconds later. */
  nuke: recipe({
    seconds: 10.5, takes: 1, level: -2.5, stereo: true, wet: 0, reach: 40, cap: 1, gap: 1, spread: 0, duck: [0, 2.4], make(l) {
      // Everything is pulled inwards and upwards...
      l.snap(0, 0.5, 3000, 0.02); l.thump(0, 90, 38, 0.24, 0.6);
      l.air(0, 0.42, [[0, 260], [0.38, 6500]], 1.2, [[0, 0], [0.34, 0.55], [0.4, 0]], l.out, 'pink');
      l.osc(0, 0.42, [[0, 70], [0.39, 640]], [[0, 0], [0.35, 0.3], [0.4, 0]], l.out, 'triangle');
      // ...and then there is nothing but a thin ringing in the ears...
      l.osc(0.42, 0.9, 6300, [[0, 0], [0.3, 0.012], [0.82, 0.02], [0.86, 0]]);
      // ...until it arrives.
      const t = NUKE_BLAST, crush = l.drive(4), white = l.drive(2.5);
      l.snap(t, 2.2, 300, 0.03, white);
      l.noise(t, 3.2, [[0, 0], [0.005, 1.8], [0.5, 1.2], [1.4, 0.45], [3.1, 0]], l.filter('lowpass', [[0, 16000], [0.5, 6000], [1.4, 900], [3, 160]], 0.6, l.pan(-0.6, white), t));
      l.noise(t, 3.2, [[0, 0], [0.005, 1.8], [0.5, 1.2], [1.4, 0.45], [3.1, 0]], l.filter('lowpass', [[0, 16000], [0.5, 5400], [1.4, 1000], [3, 150]], 0.6, l.pan(0.6, white), t));
      l.thump(t, 120, 21, 2.8, 2.2, crush); l.thump(t + 0.09, 62, 27, 1.8, 1.2, crush);
      // The second front, thrown back by the horizon.
      l.noise(t + 0.95, 2.4, [[0, 0], [0.12, 1.3], [2.3, 0]], l.filter('lowpass', [[0, 1300], [2.2, 90]], 0.7, crush, t + 0.95), 'brown');
      l.thump(t + 0.95, 58, 23, 1.6, 1.1);
      rumble(l, t + 0.2, 8.6, 5, [420, 38], l.pan(-0.5)); rumble(l, t + 0.25, 8.5, 5, [380, 42], l.pan(0.5));
      chorus(l, t + 0.5, 6.5, [73.4, 110, 146.8, 155.6], [[0, 0], [2, 0.2], [6.3, 0]], 'O', 'A');
      l.scatter(t + 1, 5.5, 40, 1.5, (at, k) => l.air(at, 0.14, l.range(120, 700), 2.5, [[0, 0], [0.004, l.range(0.3, 1) * (1 - k * 0.8)], [0.11, 0]], l.pan(l.range(-1, 1)), 'pink'));
    },
  }),
  ice: recipe({
    seconds: 1.3, takes: 4, level: -15, stereo: true, wet: 0.36, reach: 1.5, make(l) {
      // Frost racing outwards: ticks that crowd together, then a chord of glass.
      l.scatter(0, 0.32, 26, 0.55, (t, k) => l.strike(t, l.range(2600, 5200) * (1 + k * 0.7), [1, 2.4], l.range(0.02, 0.07), l.range(0.08, 0.2), l.pan(l.range(-0.9, 0.9))));
      for (const [f, p] of [[1760, -0.5], [2637, 0.5], [3951, 0], [5919, 0.2]]) l.osc(0.05, 1.2, l.around(f, 0.01), [[0, 0], [0.22, 0.1], [1.15, 0]], l.pan(p));
      l.air(0, 0.9, [[0, 7500], [0.3, 5200], [0.85, 2600]], 0.9, [[0, 0], [0.04, 0.55], [0.85, 0]]);
      l.scatter(0.02, 0.28, 7, 1, (t) => { l.snap(t, l.range(0.3, 0.8), 1500, 0.008); l.thump(t, l.range(280, 420), 170, 0.03, 0.3); });
      l.thump(0, 120, 55, 0.18, 0.6);
    },
  }),
  shatter: recipe({
    seconds: 1.5, takes: 4, level: -13, stereo: true, wet: 0.34, reach: 1.5, gap: 0.05, duck: [0.6, 0.1], make(l) {
      l.snap(0, 1.3, 2200, 0.014);
      l.air(0, 0.22, [[0, 7500], [0.2, 3200]], 0.7, [[0, 0.9], [0.2, 0]]);
      l.thump(0, 210, 66, 0.13, 0.9);
      l.scatter(0, 1.05, 52, 2.6, (t, k) => {
        const f = l.range(1900, 8200);
        l.strike(t, f, [1, 1.58, 2.71], l.range(0.03, 0.26), l.range(0.08, 0.26) * (1 - k * 0.6), l.pan(l.range(-1, 1)), 0.8);
      });
    },
  }),
  void: recipe({
    seconds: 1.9, takes: 3, level: -11, stereo: true, wet: 0.38, reach: 2, duck: [0.35, 0.45], make(l) {
      // Sound running backwards into a hole at 0.3 s, then the hole closing.
      const hole = 0.3, bent = l.gain(0.6);
      l.wobble(bent.gain, 0, 1.8, [[0, 60], [hole, 190], [1.7, 21]], 0.5);
      l.thump(0, 85, 48, 0.12, 0.5);
      l.air(0, hole + 0.02, [[0, 300], [hole, 3800]], 1.4, [[0, 0], [hole - 0.01, 1], [hole + 0.01, 0]], l.out, 'pink');
      for (const [f, p] of [[98, -0.6], [138.6, 0.6], [207.7, 0]]) l.osc(0, hole + 0.03, [[0, f], [hole, f * 2.6]], [[0, 0], [hole, 0.3], [hole + 0.02, 0]], l.pan(p, bent), 'sawtooth');
      l.thump(hole, 98, 25, 1.1, 1.1, l.drive(4));
      l.throat(hole, 1.4, { pitch: [[0, 98], [1.3, 41]], volume: [[0, 0], [0.03, 2], [1.35, 0]], from: 'O', into: 'U', breath: 0.35, growl: [23, 0.7], size: 0.8 }, bent);
      l.air(hole, 1.3, [[0, 2600], [1.2, 110]], 2, [[0, 0.7], [1.25, 0]], bent, 'pink');
      l.osc(hole + 0.02, 1.2, [[0, 1244], [1.1, 415]], [[0, 0], [0.05, 0.07], [1.15, 0]]);
    },
  }),
  blood: recipe({
    seconds: 0.95, takes: 4, level: -13.5, wet: 0.2, reach: 1.5, make(l) {
      const wet = l.drive(2.5);
      l.noise(0, 0.3, [[0, 0], [0.01, 0.9], [0.26, 0]], l.filter('lowpass', [[0, 600], [0.05, 2400], [0.25, 260]], 7, wet), 'pink');
      l.scatter(0.03, 0.5, 11, 1.4, (t) => { const f = l.range(180, 520); l.osc(t, 0.07, [[0, f], [0.055, f * l.range(1.8, 3)]], [[0, 0], [0.01, l.range(0.15, 0.4)], [0.06, 0]], wet); });
      l.air(0, 0.16, [[0, 5200], [0.14, 1100]], 1, [[0, 0.7], [0.14, 0]]);
      for (const [t, v] of [[0, 1.1], [0.24, 0.75]]) l.thump(t, 95, 40, 0.24, v);
      l.throat(0.05, 0.8, { pitch: 82, volume: [[0, 0], [0.12, 0.25], [0.75, 0]], from: 'A', into: 'O', breath: 0.6, growl: [31, 0.8] });
    },
  }),
  domain: recipe({
    seconds: 7, takes: 1, level: -7, stereo: true, wet: 0.55, reach: 6, cap: 1, gap: 0.5, spread: 0, duck: [0.12, 2.2], make(l) {
      // One great bell, a held breath, and the choir opening like a door.
      l.thump(0, 100, 27, 1.5, 1.5, l.drive(1.8)); l.snap(0, 0.8, 900, 0.02);
      l.strike(0, 146.8, BELL, 5.4, 0.3, l.out, 0.28); l.strike(0.004, 147.6, BELL, 4.6, 0.18, l.pan(0.5), 0.28);
      const open = 1.35, swell: [number, number][] = [[0, 0], [0.5, 0.1], [open, 1.1], [open + 1.3, 0.75], [5.3, 0]];
      chorus(l, 0.05, 5.4, D_MINOR, swell, 'u', 'a');
      chorus(l, 0.05, 1.5, [311.1, 622.3], [[0, 0], [open - 0.05, 0.4], [open + 0.05, 0]], 'u', 'a');
      l.air(0.2, open - 0.1, [[0, 900], [open - 0.2, 8500]], 0.9, [[0, 0], [open - 0.22, 0.6], [open - 0.15, 0]]);
      l.thump(open, 120, 25, 1.9, 1.9, l.drive(2.2)); l.snap(open, 1, 500, 0.03);
      l.noise(open, 2.6, [[0, 1.8], [2.4, 0]], l.filter('lowpass', [[0, 9000], [0.5, 1800], [2.3, 160]], 0.6, l.out, open), 'pink');
      l.strike(open, 293.7, BELL, 4.4, 0.16, l.pan(-0.3), 0.3);
      rumble(l, open, 5, 2.4, [400, 50]);
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;

/** Seconds from the nuke sound's start to its blast. */
export const NUKE_BLAST = 1.35;
