import type { BlockSound, SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { BAR, BELL, koto, recipe, type Recipe } from './recipe';

/** A knock on wood: short, hollow, pitched. */
function knock(l: Lab, t: number, freq: number, volume: number) {
  l.osc(t, 0.07, [[0, freq * 1.08], [0.05, freq]], [[0, volume], [0.055, 0]], l.out, 'triangle');
  l.osc(t, 0.04, freq * 2.63, [[0, volume * 0.4], [0.028, 0]]);
  l.air(t, 0.03, freq * 3, 1.5, [[0, volume * 0.7], [0.02, 0]]);
}
/** A loaded brush dragged over paper. */
const brush = (l: Lab, t: number, len: number, from: number, to: number, volume: number) => {
  const grain = l.gain(0.7);
  l.jitter(grain.gain, t, len, 45, 0.4);
  l.air(t, len, [[0, from], [len, to]], 0.9, [[0, 0], [len * 0.3, volume], [len * 0.95, 0]], grain);
};
const bonsho = (l: Lab, t: number, freq: number, ring: number, volume: number) => {
  l.strike(t, freq, BELL, ring, volume, l.pan(-0.25), 0.22);
  l.strike(t + 0.003, freq * 1.006, BELL, ring * 0.85, volume * 0.8, l.pan(0.25), 0.22);
  l.air(t, 0.09, [[0, 900], [0.08, 240]], 1, [[0, volume * 2], [0.08, 0]], l.out, 'pink');
  l.thump(t, freq * 0.8, freq * 0.5, 0.35, volume * 1.6);
};

export const WORLD = {
  click: recipe({ bus: 'ui', seconds: 0.12, takes: 4, level: -26, wet: 0.04, gap: 0.02, make(l) { knock(l, 0, l.around(760, 0.04), 0.8); brush(l, 0, 0.09, 3800, 2400, 0.22); } }),
  open: recipe({ bus: 'ui', seconds: 0.5, takes: 2, level: -23, stereo: true, make(l) { knock(l, 0, 420, 0.7); brush(l, 0.02, 0.36, 1500, 5200, 0.85); l.thump(0, 120, 70, 0.14, 0.5); koto(l, 0.05, 293.7, 0.14); } }),
  close: recipe({ bus: 'ui', seconds: 0.4, takes: 2, level: -24, stereo: true, make(l) { brush(l, 0, 0.24, 4800, 1300, 0.8); knock(l, 0.15, 350, 0.8); l.thump(0.15, 105, 60, 0.13, 0.5); } }),
  equip: recipe({
    bus: 'ui', seconds: 0.75, takes: 3, level: -20, wet: 0.2, make(l) {
      // Steel leaving a scabbard.
      l.air(0, 0.26, [[0, 1700], [0.22, 6200]], 4, [[0, 0], [0.18, 0.9], [0.24, 0]]);
      l.air(0, 0.2, [[0, 700], [0.18, 1500]], 1.5, [[0, 0], [0.05, 0.4], [0.18, 0]], l.out, 'pink');
      l.strike(0.2, l.around(2480, 0.03), [1, 1.51, 2.13, 2.76], 0.5, 0.17, l.out, 0.3); knock(l, 0, 300, 0.4);
    },
  }),
  craft: recipe({
    seconds: 1.5, takes: 2, level: -16, stereo: true, wet: 0.25, cap: 2, make(l) {
      [[0, 0.75], [0.27, 0.85], [0.56, 1.1]].forEach(([t, v], i) => {
        l.strike(t, l.around(880, 0.015), BAR.slice(0, 4), 0.32 + i * 0.2, 0.32 * v, l.out, 0.15); l.snap(t, v, 1500, 0.01); l.thump(t, 170, 65, 0.13, v);
        l.scatter(t, 0.18, 7, 1.6, (at) => l.snap(at, l.range(0.08, 0.25), 6000, 0.008, l.pan(l.range(-0.9, 0.9))));
      });
      l.air(0.62, 0.8, [[0, 6800], [0.75, 3000]], 0.7, [[0, 0], [0.04, 0.35], [0.78, 0]]);
    },
  }),
  enchant: recipe({
    seconds: 3, takes: 1, level: -15, stereo: true, wet: 0.5, cap: 1, spread: 0, duck: [0.55, 1.4], make(l) {
      l.osc(0, 1.5, [[0, 73.4], [1.05, 146.8]], [[0, 0], [1, 0.18], [1.15, 0]], l.filter('lowpass', 700, 1), 'sawtooth');
      [587.3, 659.3, 698.5, 880, 932.3, 1174.7, 1318.5, 1396.9, 1760].forEach((f, i) => l.strike(0.1 + i * 0.11 - i * i * 0.003, f, [1, 2.76, 4.1], 0.7, 0.1 + i * 0.012, l.pan(Math.sin(i * 2) * 0.7), 1));
      l.air(0, 1.1, [[0, 700], [1, 7500]], 1.3, [[0, 0], [0.98, 0.5], [1.05, 0]]);
      l.thump(1.05, 130, 42, 0.6, 0.55); bonsho(l, 1.05, 293.7, 1.8, 0.16);
      for (const [f, p] of [[293.7, -0.5], [440, 0.5], [587.3, 0]]) l.throat(0.6, 2.3, { pitch: f, volume: [[0, 0], [0.45, 0.35], [2.2, 0]], from: 'u', into: 'a', breath: 0.15 }, l.pan(p));
    },
  }),
  loot: recipe({ seconds: 0.9, takes: 2, level: -20, stereo: true, wet: 0.25, spread: 0, gap: 0.05, make(l) { brush(l, 0, 0.12, 1200, 2600, 0.4); koto(l, 0, 587.3, 0.5, l.pan(-0.3)); koto(l, 0.075, 880, 0.55, l.pan(0.3)); l.strike(0.075, 1760, [1, 2.76], 0.4, 0.09); } }),
  coin: recipe({ seconds: 0.45, takes: 5, level: -22.5, gap: 0.035, spread: 0.05, make(l) { const f = l.around(2650, 0.06); l.strike(0, f, [1, 1.53, 2.33], 0.13, 0.3); l.strike(l.range(0.045, 0.07), f * 1.335, [1, 1.53, 2.33], 0.28, 0.34); l.air(0, 0.16, 5200, 1, [[0, 0.16], [0.15, 0]]); } }),
  levelUp: recipe({
    bus: 'ui', seconds: 4, takes: 1, level: -10.5, stereo: true, wet: 0.45, cap: 1, spread: 0, duck: [0.3, 1.9], make(l) {
      // The first notes of the theme, climbing to where the theme never gets: the octave.
      [[0, 293.7], [0.2, 440], [0.34, 466.2], [0.5, 587.3]].forEach(([t, f], i) => { koto(l, t, f, 0.5, l.pan(i * 0.3 - 0.45)); koto(l, t + 0.004, f / 2, 0.35); l.strike(t, f * 2, [1, 2.76], 0.7, 0.1); });
      for (const t of [0, 0.34]) l.thump(t, 110, 52, 0.3, 0.45);
      l.thump(0.5, 125, 38, 0.9, 0.6, l.drive(2.5)); l.snap(0.5, 0.7, 2000, 0.02);
      l.air(0.05, 0.47, [[0, 800], [0.44, 8000]], 1, [[0, 0], [0.43, 0.6], [0.46, 0]]);
      for (const [f, p] of [[146.8, 0], [293.7, -0.6], [440, 0.6], [587.3, -0.2], [740, 0.3]]) l.throat(0.42, 3.4, { pitch: f, volume: [[0, 0], [0.12, 0.45], [1, 0.3], [3.3, 0]], from: 'o', into: 'a', breath: 0.12 }, l.pan(p));
      l.scatter(0.5, 2, 22, 1.4, (t, k) => l.strike(t, [1174.7, 1760, 2349, 2960][Math.floor(l.rnd() * 4)], [1, 2.4], 0.5, 0.07 * (1 - k * 0.6), l.pan(l.range(-1, 1))));
    },
  }),
  quest: recipe({
    bus: 'ui', seconds: 2.4, takes: 1, level: -15, stereo: true, wet: 0.35, cap: 1, spread: 0, duck: [0.55, 0.9], make(l) {
      brush(l, 0, 0.34, 900, 4200, 0.8); l.thump(0.3, 118, 46, 0.5, 0.55, l.drive(2)); l.snap(0.3, 0.3, 900, 0.015);
      koto(l, 0.3, 146.8, 0.6, l.pan(-0.3)); koto(l, 0.44, 293.7, 0.5); koto(l, 0.58, 440, 0.5, l.pan(0.3)); koto(l, 0.86, 466.2, 0.34, l.pan(0.3)); koto(l, 1.02, 440, 0.4, l.pan(0.3));
    },
  }),
  shrine: recipe({
    seconds: 6.5, takes: 1, level: -13.5, stereo: true, wet: 0.55, reach: 1.6, cap: 1, spread: 0, duck: [0.4, 2.6], make(l) {
      bonsho(l, 0, 146.8, 5.5, 0.3); l.strike(0.45, 587.3, [1, 2.71, 5.2], 3.6, 0.1, l.pan(0.4));
      for (const [f, p, t] of [[146.8, 0, 0.3], [220, -0.6, 0.5], [293.7, 0.6, 0.7], [370, -0.3, 1], [440, 0.3, 1.2]]) l.throat(t, 4.8, { pitch: f, volume: [[0, 0], [1.4, 0.3], [4.7, 0]], from: 'u', into: 'o', breath: 0.2, drift: 12 }, l.pan(p));
      l.noise(0, 0.9, [[0, 0], [0.12, 0.3], [0.85, 0]], l.filter('bandpass', [[0, 400], [0.12, 1500], [0.85, 500]], 0.8), 'pink');
    },
  }),
  denied: recipe({ bus: 'ui', seconds: 0.3, takes: 2, level: -22, gap: 0.12, make(l) { knock(l, 0, 235, 1); knock(l, 0.095, 198, 1); l.osc(0, 0.2, 104, [[0, 0], [0.005, 0.3], [0.18, 0]], l.filter('lowpass', 500, 1), 'square'); } }),
  bell: recipe({ seconds: 7, takes: 1, level: -14, stereo: true, wet: 0.5, reach: 5, cap: 2, gap: 0.1, spread: 0.004, make(l) { bonsho(l, 0, 110, 6.5, 0.4); } }),
} satisfies Partial<Record<SfxName, Recipe>>;

// --- Footsteps, digging and building ----------------------------------------

interface Grain { freq: number; q: number; decay: number; grains: number; tone?: number; body: number; level: number }
const GRAINS: Record<BlockSound, Grain> = {
  grass: { freq: 1500, q: 0.7, decay: 0.07, grains: 4, body: 0.35, level: -21 },
  stone: { freq: 900, q: 1.6, decay: 0.05, grains: 2, tone: 170, body: 0.6, level: -18 },
  wood: { freq: 520, q: 2.4, decay: 0.06, grains: 2, tone: 125, body: 0.6, level: -17.5 },
  sand: { freq: 2600, q: 0.5, decay: 0.09, grains: 4, body: 0.25, level: -23 },
  snow: { freq: 3400, q: 0.9, decay: 0.06, grains: 5, body: 0.3, level: -23 },
  glass: { freq: 3600, q: 5, decay: 0.09, grains: 3, tone: 1900, body: 0.15, level: -19 },
  cloth: { freq: 700, q: 0.6, decay: 0.06, grains: 2, body: 0.3, level: -21 },
};
const ground = (g: Grain, length: number, takes: number) => recipe({
  seconds: 0.3 * length, takes, level: g.level, wet: 0.08, cap: 5, gap: 0.02, spread: 0.1, make(l) {
    for (let i = 0; i < g.grains; i++) {
      const d = g.decay * length;
      l.air(i * 0.022 * length * l.range(0.6, 1.4), d + 0.03, g.freq * l.range(0.8, 1.2), g.q, [[0, 0], [0.004, 1 - i * 0.14], [d + 0.01, 0]]);
    }
    if (g.tone) l.osc(0, 0.1 * length, [[0, g.tone], [0.07 * length, g.tone * 0.6]], [[0, 0.4], [0.07 * length, 0]], l.out, 'triangle');
    l.thump(0, 120, 62, 0.06 * length, g.body);
  },
});

/** `soft-*` for steps, digging and placing; `hard-*` for breaking and landing. */
export type GroundName = `soft-${BlockSound}` | `hard-${BlockSound}` | 'splash';
export const GROUND = Object.fromEntries([
  ...Object.entries(GRAINS).flatMap(([k, g]) => [[`soft-${k}`, ground(g, 1, 5)], [`hard-${k}`, ground(g, 1.7, 3)]]),
  ['splash', recipe({
    seconds: 0.8, takes: 3, level: -18, stereo: true, wet: 0.2, gap: 0.08, make(l) {
      for (let i = 0; i < 6; i++) l.air(i * 0.035, 0.32, [[0, l.range(1500, 2600)], [0.28, l.range(500, 900)]], 0.6, [[0, 0], [0.01, 1 - i * 0.14], [0.28, 0]], l.pan(l.range(-0.6, 0.6)));
      l.scatter(0.1, 0.5, 12, 1.3, (t) => { const f = l.range(500, 1500); l.osc(t, 0.05, [[0, f], [0.04, f * 1.9]], [[0, 0], [0.006, 0.14], [0.042, 0]], l.pan(l.range(-0.8, 0.8))); });
      l.thump(0, 130, 55, 0.18, 0.7);
    },
  })],
]) as Record<GroundName, Recipe>;
