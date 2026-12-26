import type { SfxName } from '../../core/contract';
import type { Lab, Vowel } from '../lab';
import { BELL, recipe, type Recipe } from './recipe';

/** Vey: a voice made only of breath, too close to one ear and then the other. */
function syllables(l: Lab, count: number) {
  const vowels: Vowel[] = ['a', 'e', 'i', 'o', 'u'];
  let t = 0.05, side = l.rnd() < 0.5 ? -1 : 1;
  for (let i = 0; i < count; i++) {
    const len = l.range(0.13, 0.26), v = l.range(0.6, 1), to = l.pan(side * l.range(0.35, 0.8)), a = vowels[Math.floor(l.rnd() * 5)], b = vowels[Math.floor(l.rnd() * 5)];
    l.throat(t, len + 0.05, { pitch: 100, volume: [[0, 0], [len * 0.35, v], [len, 0]], from: a, into: b, breath: 1, q: 0.55 }, to);
    // Consonants: s, sh and t.
    if (l.rnd() < 0.75) l.air(t - 0.04, 0.12, l.range(3800, 7200), 2.2, [[0, 0], [0.03, v * l.range(0.1, 0.24)], [0.1, 0]], to);
    // A second voice underneath, slightly late, that is not quite breath.
    l.throat(t + 0.03, len + 0.05, { pitch: [[0, 87], [len, 73]], volume: [[0, 0], [len * 0.5, v * 0.16], [len, 0]], from: 'O', into: 'U', breath: 0.6, growl: [27, 0.6] });
    t += len * l.range(0.75, 1.2) + (l.rnd() < 0.3 ? 0.14 : 0);
    side = -side;
  }
}

export const CREATURES = {
  enemyHurt: recipe({
    seconds: 0.45, takes: 6, level: -19, gap: 0.06, cap: 4, spread: 0.14, make(l, take) {
      const f = [118, 142, 96, 160, 108, 131][take];
      l.throat(0, 0.36, { pitch: [[0, f * 1.35], [0.06, f * 1.1], [0.34, f * 0.62]], volume: [[0, 0], [0.015, 0.9], [0.12, 0.6], [0.34, 0]], from: take % 2 ? 'E' : 'A', into: 'O', breath: 0.35, growl: [l.range(34, 52), 0.75], size: l.range(0.86, 1.08), drift: 90 }, l.drive(3));
      l.air(0, 0.2, [[0, 1900], [0.18, 700]], 1.4, [[0, 0.2], [0.18, 0]], l.out, 'pink');
    },
  }),
  enemyDie: recipe({
    seconds: 1.7, takes: 5, level: -16, wet: 0.3, cap: 4, gap: 0.07, spread: 0.12, stereo: true, make(l, take) {
      const f = [112, 90, 134, 101, 122][take];
      l.throat(0, 1.05, { pitch: [[0, f * 1.5], [0.15, f * 1.15], [1, f * 0.4]], volume: [[0, 0], [0.03, 0.9], [0.4, 0.5], [1, 0]], from: 'A', into: 'U', breath: 0.4, growl: [[38, 0.8], [27, 0.9]][take % 2] as [number, number], size: 0.9, drift: 110 }, l.drive(3));
      l.thump(0, 100, 38, 0.24, 0.8);
      // The body comes apart into ash and blows away.
      l.scatter(0.12, 1.2, 60, 1.2, (t, k) => l.air(t, 0.04, l.range(1600, 6500), 2, [[0, 0], [0.004, l.range(0.1, 0.35) * (1 - k * 0.7)], [0.03, 0]], l.pan(l.range(-0.8, 0.8))));
      l.air(0.1, 1.5, [[0, 700], [0.5, 2200], [1.45, 4200]], 1, [[0, 0], [0.3, 0.3], [1.45, 0]], l.out, 'pink');
    },
  }),
  enemyAlert: recipe({
    seconds: 0.85, takes: 4, level: -17, wet: 0.28, reach: 1.6, cap: 3, gap: 0.12, spread: 0.12, make(l, take) {
      const f = [84, 101, 73, 118][take], snarl = l.drive(4);
      l.throat(0, 0.75, { pitch: [[0, f], [0.35, f * 1.7], [0.72, f * 1.25]], volume: [[0, 0], [0.22, 0.9], [0.5, 0.7], [0.74, 0]], from: 'U', into: 'A', breath: 0.35, growl: [l.range(24, 36), 0.95], size: 0.88, drift: 120 }, snarl);
      l.throat(0.05, 0.65, { pitch: [[0, f * 2.02], [0.33, f * 3.3], [0.6, f * 2.5]], volume: [[0, 0], [0.25, 0.25], [0.6, 0]], from: 'O', into: 'E', breath: 0.5, drift: 150 }, snarl);
    },
  }),
  roar: recipe({
    seconds: 3.4, takes: 2, level: -7.5, stereo: true, wet: 0.45, reach: 5, cap: 2, gap: 0.3, spread: 0.03, duck: [0.25, 1.3], make(l, take) {
      const f = [54, 62, 47][take], end = 2.7, crush = l.drive(5), env: [number, number][] = [[0, 0], [0.16, 1], [1.2, 0.85], [end, 0]];
      // Three throats that do not agree, an octave and a bit apart.
      for (const [r, p, size, v] of [[1, 0, 0.62, 1], [1.49, -0.7, 0.78, 0.7], [2.03, 0.7, 0.9, 0.6]]) {
        l.throat(0, end, {
          pitch: [[0, f * r * 0.8], [0.3, f * r * 1.45], [1.3, f * r * 1.2], [end, f * r * 0.6]], volume: env.map(([t, x]) => [t, x * v] as const),
          from: 'O', into: 'A', breath: 0.3, growl: [l.range(17, 29), 0.9], size, drift: 160, q: 0.7,
        }, l.pan(p, crush));
      }
      l.air(0, end, [[0, 500], [0.35, 1700], [end, 380]], 0.8, env.map(([t, x]) => [t, x * 0.45] as const), crush, 'pink');
      l.osc(0, end, [[0, 34], [0.3, 52], [end, 27]], env.map(([t, x]) => [t, x * 0.16] as const), l.drive(1.6));
      l.thump(0.1, 90, 30, 0.8, 0.9);
    },
  }),
  bossDown: recipe({
    seconds: 8, takes: 1, level: -5.5, stereo: true, wet: 0.6, reach: 20, cap: 1, gap: 1, spread: 0, duck: [0.05, 4.2], make(l) {
      const crush = l.drive(3);
      l.snap(0, 1.6, 900, 0.03, crush); l.thump(0, 130, 25, 2.4, 1, crush);
      l.noise(0, 1.9, [[0, 0], [0.004, 1.3], [0.3, 0.5], [1.8, 0]], l.filter('lowpass', [[0, 9000], [0.3, 1700], [1.7, 120]], 0.6, crush), 'pink');
      l.strike(0, 73.4, BELL, 6.5, 0.4, l.out, 0.25); l.strike(0, 110.4, BELL, 5.5, 0.2, l.pan(0.4), 0.3);
      // Grief first, then the light comes back: D minor opening into D major.
      const at = 1.9;
      for (const [f, g, p] of [[146.8, 146.8, 0], [220, 220, -0.5], [293.7, 293.7, 0.5], [349.2, 370, -0.8], [440, 440, 0.8], [587.3, 587.3, -0.2], [698.5, 740, 0.3]]) {
        l.throat(0.15, 7, { pitch: [[0, f], [at, f], [at + 0.25, g], [6.8, g]], volume: [[0, 0], [1, 0.16], [at + 0.6, 0.7], [6.9, 0]], from: 'o', into: 'a', breath: 0.12, drift: 12 }, l.pan(p));
      }
      l.thump(at, 110, 36, 1.2, 0.8);
      l.scatter(at, 4, 44, 0.9, (t, k) => l.strike(t, [1174.7, 1480, 1760, 2349, 2960, 3520][Math.floor(l.rnd() * 6)], [1, 2.4], l.range(0.2, 0.7), 0.07 * (1 - k * 0.6), l.pan(l.range(-1, 1))));
    },
  }),
  whisper: recipe({
    bus: 'ui', seconds: 2.1, takes: 6, level: -19, stereo: true, wet: 0.3, cap: 2, gap: 0.2, spread: 0.04, duck: [0.72, 1.1], make(l) { syllables(l, 5 + Math.floor(l.rnd() * 3)); },
  }),
  talk: recipe({
    bus: 'ui', seconds: 0.1, takes: 8, level: -23, wet: 0.05, duck: [0.7, 0.5], cap: 2, gap: 0.045, spread: 0.06, make(l, take) {
      const v: Vowel[] = ['a', 'o', 'e', 'a', 'u', 'o', 'i', 'e'];
      l.throat(0, 0.085, { pitch: [[0, l.range(196, 225)], [0.08, l.range(185, 215)]], volume: [[0, 0], [0.012, 0.8], [0.045, 0.5], [0.082, 0]], from: v[take], into: v[(take + 3) % 8], breath: 0.15 });
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
