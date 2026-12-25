import type { Bar, Track } from '../score';
import { CHORD, line, type ChordName, type Line } from '../theme';
import { frenzy, under } from './battle';

/**
 * One theme per Sovereign. Each is the HOLLOWSUN theme told by somebody else, and each has a signature
 * figure (`blades`, `peal`, `stomp`, `clockwork`, `gravity`) that Vey steals in the last fight.
 */

// --- Kagerou: E, miyako-bushi, 176. Steel, speed, and one long breath of regret. ---

/** Sixteenths grouped 3+3+3+3+2+2, like a hand that cannot stop cutting. */
export function blades(b: Bar, root: number, volume: number) {
  const r = root > 5 ? root - 12 : root;
  b.riff('spic', [12, 19, 20, 12, 17, 19, 12, 13, 12, 12, 19, 17, 13, 12, 13, 8].map((s, i) => (i % 3 === 0 && i < 12 ? r + s : s)), 0.25, 0.18, volume, [0, 3, 6, 9, 12, 14], { cut: [7500, 2600] });
}
const KAGEROU = line(4, [
  [0, 1.5], [7, 0.5], [8, 1], [7, 0.5], [5, 0.5], [1, 4], [0, 1.5], [7, 0.5], [12, 1], [8, 0.5], [7, 0.5], [5, 4],
  [0, 1.5], [7, 0.5], [13, 1], [12, 0.5], [8, 0.5], [7, 2], [5, 2], [1, 1.5], [5, 0.5], [1, 2], [0, 4],
]);
const FLURRY = line(4, [[12, 0.5], [19, 0.25], [20, 0.25], [19, 0.5], [17, 0.25], [13, 0.25], [12, 0.75], [8, 0.25], [7, 1], [12, 0.5], [13, 0.25], [17, 0.25], [19, 0.5], [17, 0.25], [13, 0.25], [12, 2]]);
const KAGEROU_ROOTS = [0, 1, 0, 5, 8, 7, 1, 0];

const kagerou: Track = {
  tempo: 176, meter: 4, tonic: 40, lift: (n) => (Math.floor(n / 48) % 2 ? 2 : 0), trim: 4.5, battle: true, space: 'open', enter: 0, leave: 1.8, resume: 0,
  band: ['spic', 'biwa', 'shaku', 'odaiko', 'taiko', 'shime', 'ka', 'bass', 'sub', 'strings', 'horn', 'boom', 'crash', 'rise', 'koto', 'ah'],
  write(b) {
    const k = b.n % 16, part = Math.floor(b.n / 16) % 3, h = b.heat, root = KAGEROU_ROOTS[part === 1 ? k >> 1 : k % 8], r = under(root);
    // The draw: once a phrase everything stops, one string sounds, and then the blade is already back in its sheath.
    if (k === 15) { b.play('biwa', 0, 0, 0, 0.9); b.play('biwa', 0, 12, 0, 0.7); b.drum('shime', '..........ooxxXX', 0.5); b.strike('rise', 0, 0.35, 12); return; }
    if (k % 8 === 0) { b.strike('boom', 0, 0.75); b.strike('crash', 0, 0.45, 3); }
    b.drum('shime', h > 0.5 ? 'XoxoXoxoXoxoXoxx' : h > 0.2 ? 'X.x.X.xoX.x.X.xo' : 'X...X...X...X.x.', 0.45);
    b.drum('odaiko', k % 4 === 3 ? 'X..X..X..X..X.X.' : 'X..x....X..x....', 0.75);
    if (h > 0.2) b.drum('taiko', k % 2 ? '....X..x..x.X.xx' : '....X.......X...', 0.5);
    if (h > 0.3) b.drum('ka', '..x..x..x..x.x.x', 0.38);
    blades(b, root, part === 1 ? 0.36 : 0.52);
    b.riff('bass', [r, null, null, r, null, null, r, null], 0.5, 0.45, 0.62, [0, 3, 6], { cut: [1600, 500] }); b.play('sub', 0, r, 3.8, 0.28);
    if (part === 0 && k >= 4) { b.sing('biwa', FLURRY, k % 2, 0, 0.62, { hold: 0 }); if (h > 0.4) b.sing('koto', FLURRY, k % 2, 12, 0.5, { hold: 0 }); }
    if (part === 1) {
      // The lament floats over the blades at half their speed. She was the thousandth.
      b.sing('shaku', KAGEROU, k, 24, 0.75, { stretch: 2 }); b.sing('strings', KAGEROU, k, 24, 0.42, { stretch: 2, attack: 0.15 });
      b.chord('ah', 0, [root + 12, root + 19 > 24 ? root + 7 : root + 19], 4, 0.3);
    }
    if (part === 2) { b.sing('strings', KAGEROU, k % 8, 36, 0.62, { attack: 0.03, release: 0.12 }); b.sing('horn', KAGEROU, k % 8, 12, 0.6, { cut: [1000, 3400] }); if (h > 0.5) b.sing('ah', KAGEROU, k % 8, 24, 0.5, { attack: 0.05 }); }
    if (h > 0.7) frenzy(b, [0, 1, 7], h);
    if (k === 14) b.drum('taiko', 'x.x.x.x.xxxxXXXX', 0.6);
  },
};

// --- Raijuna: G harmonic minor, a waltz at 172. A wedding that has been going on for a hundred years. ---

const RAIJUNA = line(3, [
  [0, 2], [7, 1], [8, 2], [7, 1], [3, 3], [2, 3], [0, 2], [7, 1], [11, 2], [12, 1], [8, 3], [7, 3],
  [12, 2], [14, 1], [15, 2], [14, 1], [12, 3], [11, 3], [8, 2], [7, 1], [5, 2], [3, 1], [2, 3], [0, 3],
]);
const RAIJUNA_CHORDS: ChordName[] = ['i', 'VI', 'i', 'V', 'i', 'V', 'iv', 'V', 'i', 'i', 'iv', 'V', 'VI', 'iv', 'V', 'i'];

/** Wedding bells falling through the chord. */
export function peal(b: Bar, c: readonly number[], volume: number) {
  const fall = [c[0] + 24, c[2] + 12, c[1] + 12];
  fall.forEach((s, i) => b.play('chime', (i * b.beats) / 3, s, 0, volume * (i ? 0.65 : 1)));
}
const raijuna: Track = {
  tempo: 172, meter: 3, tonic: 43, lift: (n) => (Math.floor(n / 64) % 2 ? 1 : 0), trim: 6, battle: true, space: 'open', enter: 0, leave: 2, resume: 0,
  band: ['chime', 'spic', 'strings', 'ah', 'oo', 'odaiko', 'taiko', 'boom', 'crash', 'bass', 'sub', 'horn', 'shime', 'rise', 'bonsho', 'ka'],
  write(b) {
    const k = b.n % 16, part = Math.floor(b.n / 16) % 4, h = b.heat, c = CHORD[RAIJUNA_CHORDS[k]], low = c[0] - 12, calm = part === 3 && h < 0.8;
    if (k === 0) { b.strike('boom', 0, 0.8); b.strike('crash', 0, 0.5); b.strike('bonsho', 0, 0.5, 43 - 60); }
    b.play('bass', 0, low, 0.8, calm ? 0.3 : 0.6, { cut: [1500, 450] }); b.play('sub', 0, low, 2.6, 0.32);
    // The waltz itself: low, high, high.
    for (const beat of [1, 2]) b.chord('spic', beat, c.map((s) => (s > 11 ? s : s + 12)), 0.4, 0.62);
    if (part !== 1 || k % 2 === 0) peal(b, c, calm ? 0.55 : 0.42);
    b.sing(calm ? 'oo' : 'ah', RAIJUNA, k, 12, part === 0 ? 0.62 : 0.55, { attack: 0.07, release: 0.3 });
    if (h > 0.7) frenzy(b, c, h);
    if (part >= 1 && !calm) b.sing('strings', RAIJUNA, k, 24, 0.55, { attack: 0.06, release: 0.2 });
    if (part === 2) b.sing('horn', RAIJUNA, k, 0, 0.62, { cut: [800, 3000] });
    if (!calm) {
      // Two bars of three heard as three bars of two: the drums fight the dance.
      b.drum('odaiko', k % 2 ? '..X...' : 'X...X.', 0.75); if (h > 0.2) b.drum('shime', h > 0.45 ? 'XxxxxxXxxxxx' : 'X.x.x.', 0.36);
      if (k % 4 === 3) b.drum('taiko', 'ooxxxxXXXXXX', 0.6);
      if (k % 8 === 7) b.riseTo(0.5);
    } else if (k === 15) b.drum('taiko', 'ooxxxxXXXXXX', 0.6);
    if (h > 0.55) b.riff('spic', [c[0], c[1], c[2], c[0] + 12, c[2], c[1]].map((s) => s + 12), 0.5, 0.3, 0.42, [0]);
    if (h > 0.75 && k % 4 === 0) b.strike('boom', 1.5, 0.6, 3);
  },
};

// --- Goroth: C phrygian, 66. A foundry at the bottom of the world. ---

const GOROTH = line(4, [
  [0, 1.5], [7, 0.5], [8, 1], [7, 0.5], [3, 0.5], [1, 4], [0, 1.5], [7, 0.5], [10, 1], [8, 0.5], [5, 0.5], [7, 4],
  [0, 1.5], [7, 0.5], [12, 1], [10, 0.5], [7, 0.5], [8, 2], [5, 2], [3, 1.5], [5, 0.5], [1, 2], [0, 4],
]);
const GOROTH_CHORDS: ChordName[] = ['i', 'bII', 'iv', 'i', 'VI', 'bII', 'bII', 'i'];

/** Hammer, anvil, chain. */
export function stomp(b: Bar, root: number, volume: number) {
  const r = under(root) - 12;
  b.strike('boom', 0, 0.8 * volume); b.drum('odaiko', 'X.....x.X...X...', 0.85 * volume); b.drum('anvil', '....X.......X..o', 0.62 * volume);
  b.play('bass', 0, r + 12, 1.4, 0.75 * volume, { cut: [2400, 350] }); b.play('bass', 1.5, r + 12, 0.4, 0.6 * volume, { cut: 700 });
  b.play('bass', 2, r + 12, 1.1, 0.75 * volume, { cut: [2000, 350] }); b.play('bass', 3.25, r + 13, 0.6, 0.65 * volume, { cut: 900, bend: [0, -100] });
  b.play('sub', 0, r + 12, 3.8, 0.45 * volume);
}
const goroth: Track = {
  tempo: 66, meter: 4, tonic: 36, lift: (n) => (Math.floor(n / 24) % 2 ? 1 : 0), trim: 3.5, battle: true, space: 'stone', enter: 0, leave: 2, resume: 0,
  band: ['boom', 'odaiko', 'anvil', 'bass', 'sub', 'ah', 'horn', 'taiko', 'crash', 'strings', 'groan', 'drone', 'rise', 'shime', 'spic'],
  write(b) {
    const k = b.n % 8, part = Math.floor(b.n / 8) % 3, h = b.heat, c = CHORD[GOROTH_CHORDS[k]];
    if (k % 4 === 0) b.play('drone', 0, 0, 16.5, 0.6);
    stomp(b, c[0], 1);
    // Monks in the furnace. They sing low, and they do not breathe.
    b.sing('ah', GOROTH, k, 12, 0.85, { attack: 0.12, release: 0.5 }); b.sing('ah', GOROTH, k, 0, 0.6, { attack: 0.12, release: 0.5 });
    if (h > 0.2) b.chord('ah', 0, c.map((s) => s + 12), 4, part ? 0.5 : 0.32, { attack: 0.3 });
    if (part >= 1) b.sing('horn', GOROTH, k, 12, 0.72, { cut: [500, 2600], attack: 0.14 });
    if (part === 2) { b.sing('strings', GOROTH, k, 24, 0.55, { attack: 0.1 }); b.sing('ah', GOROTH, k, 24, 0.5, { attack: 0.1 }); }
    // Triplets against the hammer, as if the machine had started to run.
    if (h > 0.4) b.drum('taiko', k % 2 ? 'X.xx.xX.xXXX' : 'X.xx.xX.xx.x', 0.55);
    if (h > 0.65) { b.riff('spic', [c[0] + 12, c[0] + 12, c[2] + 12], 1 / 3, 0.25, 0.5, [0, 3, 6, 9]); b.drum('shime', 'x.xX.xx.xX.x', 0.34); }
    if (h > 0.8) b.riff('strings', [c[0] + 24, c[1] + 24, c[2] + 24].map((s) => (s > 32 ? s - 12 : s)), 1 / 6, 0.15, 0.34, [0, 6, 12, 18], { attack: 0.01, release: 0.05 });
    if (k % 4 === 0) b.strike('crash', 0, 0.55, -5);
    if (k % 2 === 1 && b.chance(0.5)) b.strike('groan', 1, 0.6, 36 - 60);
    if (k === 7) b.riseTo(0.5);
  },
};

// --- Shiora: B minor in 7/8. A clock with one tooth missing. ---

const SHIORA = line(3.5, [
  [0, 1], [7, 1], [8, 1.5], [7, 1], [3, 1], [2, 1.5], [0, 1], [7, 1], [10, 1.5], [8, 1], [7, 1], [5, 1.5],
  [0, 1], [7, 1], [12, 1.5], [11, 1], [7, 1], [8, 1.5], [5, 1], [3, 1], [2, 1.5], [0, 3.5],
]);
const SHIORA_CHORDS: ChordName[] = ['i', 'III', 'VI', 'iv', 'i', 'V', 'iv', 'i'];

/** Music box in seven: two, two, and a three that arrives too soon. */
export function clockwork(b: Bar, c: readonly number[], volume: number) {
  const box = [c[0] + 24, c[2] + 12, c[1] + 24, c[2] + 12, c[0] + 24, c[1] + 24, c[2] + 24];
  box.forEach((s, i) => b.play('box', i / 2, s > 33 ? s - 12 : s, 0, volume * ([0, 2, 4].includes(i) ? 1 : 0.6)));
}
const shiora: Track = {
  tempo: 152, meter: 3.5, tonic: 47, lift: (n) => (Math.floor(n / 32) % 3) * -2, trim: 5.5, battle: true, space: 'hall', enter: 0, leave: 2.2, resume: 0,
  band: ['box', 'oo', 'ah', 'glass', 'strings', 'spic', 'odaiko', 'taiko', 'boom', 'crash', 'sub', 'bass', 'chime', 'rise', 'ka', 'horn'],
  write(b) {
    const k = b.n % 8, part = Math.floor(b.n / 8) % 4, h = b.heat, c = CHORD[SHIORA_CHORDS[k]], low = c[0] - 12;
    clockwork(b, c, part === 2 ? 0.45 : 0.62);
    if (k % 2 === 0) b.chord('glass', 0, [c[0] + 24, c[1] + 24], 7, 0.5, { attack: 0.5 });
    b.sing(part === 0 ? 'oo' : 'ah', SHIORA, k, 24, part === 0 ? 0.66 : 0.72, { attack: 0.07, release: 0.35 });
    b.play('sub', 0, low, 3.3, 0.34);
    if (part === 0 && k < 4 && b.n < 8) { if (k === 0) b.strike('boom', 0, 0.6); return; }
    // The conductor beats time: strict, small, merciless.
    b.drum('odaiko', 'X.x.X..', 0.62); b.drum('ka', h > 0.5 ? 'xoxoxox' : 'x.x.x..', 0.4);
    b.riff('spic', [c[0], c[2], c[1] + 12, c[2], c[0] + 12, c[1] + 12, c[2]].map((s) => (s > 14 ? s : s + 12)), 0.5, 0.3, 0.5, [0, 2, 4]);
    if (h > 0.2) b.riff('bass', [low, null, low, null, low, null, low + 12], 0.5, 0.42, 0.5, [0, 2, 4], { cut: [1300, 450] });
    b.chord('oo', 0, c.map((s) => s + 12), 3.5, 0.42, { attack: 0.2, release: 0.5 });
    if (part >= 2) b.sing('strings', SHIORA, k, 24, 0.55, { attack: 0.05, release: 0.2 });
    if (part === 3) { b.sing('chime', SHIORA, k, 12, 0.42, { hold: 0 }); b.sing('horn', SHIORA, k, 0, 0.5, { cut: [900, 2600] }); }
    if (h > 0.45) b.drum('taiko', k % 2 ? 'X..x..x.x.XxXx' : 'X..x..x.x...x.', 0.5);
    if (h > 0.7) frenzy(b, c.map((s) => s - 12), h);
    if (k === 0) { b.strike('crash', 0, 0.5, 7); b.strike('boom', 0, 0.55); }
    if (k === 7) b.riseTo(0.4);
  },
};

// --- Nihil: D, 5/4, near 84. Nothing in this room falls the same way twice. ---

/** The theme turned upside down. What rose now falls, and it comes out strangely serene. */
const NIHIL = line(5, [
  [12, 1.5], [5, 0.5], [4, 1], [5, 1], [9, 1], [10, 5], [12, 1.5], [5, 0.5], [2, 1], [4, 1], [7, 1], [5, 5],
  [12, 1.5], [5, 0.5], [0, 1], [2, 1], [5, 1], [4, 2], [7, 3], [9, 1.5], [7, 0.5], [10, 3], [12, 5],
]);
/** Roots of parallel French sixths: a chord with no way home, sliding. */
const NIHIL_ROOTS = [0, -2, 0, 5, 0, 4, -3, 0];
const SIXTH = [0, 4, 6, 10];

/** Everything drifts on one slow tide of pitch, so it stays in tune with itself and with nothing else. */
const tide = (n: number, depth = 48): [number, number] => [depth * Math.sin(n * 0.83), depth * Math.sin((n + 1) * 0.83)];
/** Weight: swells sucked backwards into a low note that keeps falling. */
export function gravity(b: Bar, root: number, volume: number) {
  const bend = tide(b.n), last = b.beats - 1;
  b.play('sub', 0, root - 12 < -14 ? root : root - 12, b.beats * 0.9, 0.5 * volume, { bend: [bend[0], bend[1] - 300] });
  b.play('bass', 0, root < -4 ? root : root - 12, 2.6, 0.62 * volume, { cut: [1800, 300], bend: [0, -700] });
  b.play('koto', Math.max(0, last - 2), root + 24, 0, 0.7 * volume, { reverse: true }); b.play('koto', Math.max(0, last - 1.5), root + 30, 0, 0.6 * volume, { reverse: true });
  b.chord('ah', 0, SIXTH.map((s) => s + root + 12), b.beats, 0.66 * volume, { attack: 0.5, release: 0.5, bend });
}
const nihil: Track = {
  tempo: (n) => 84 * (1 + 0.09 * Math.sin(n * 0.7)), meter: 5, tonic: 38, trim: 5, battle: true, space: 'hall', enter: 0, leave: 2.4, resume: 0,
  band: ['sub', 'bass', 'koto', 'ah', 'oo', 'glass', 'strings', 'odaiko', 'taiko', 'boom', 'horn', 'shaku', 'groan', 'bonsho', 'crash', 'shime', 'spic', 'ka'],
  write(b) {
    const k = b.n % 8, part = Math.floor(b.n / 8) % 3, h = b.heat, root = NIHIL_ROOTS[k], bend = tide(b.n);
    gravity(b, root, 1);
    if (k === 0) { b.strike('boom', 0, 0.8, -3); b.strike('bonsho', 0, 0.6, 38 - 60 - 1); }
    b.sing(part === 0 ? 'glass' : 'horn', NIHIL, k, part === 0 ? 36 : 12, part === 0 ? 0.8 : 0.62, { attack: 0.1, bend });
    b.sing('oo', NIHIL, k, 24, 0.6, { attack: 0.12, bend });
    if (part === 2) b.sing('strings', NIHIL, k, 36, 0.5, { attack: 0.1, bend: [bend[1], bend[0]] });
    b.drum('odaiko', k % 2 ? 'X.....X...' : 'X.....X..x', 0.8);
    if (h > 0.3) b.drum('taiko', k % 2 ? '..x..x..XX' : '..x..x..x.', 0.5);
    if (h > 0.55) { b.riff('spic', [0, 6, 10, 4, 6].map((s) => s + root + 24), 0.5, 0.3, 0.52, [0, 3, 6, 8], { bend: [0, -60] }); b.drum('shime', 'x.xxx.xxx.xxx.xxx.xx', 0.3); }
    if (h > 0.75) { frenzy(b, [root, root + 4, root + 6], h); b.play('strings', 0, root + 34, 5, 0.42, { swell: 0.9, bend: [0, 200] }); }
    if (b.chance(0.4)) b.strike('groan', b.pick([0, 2]), 0.6, 38 - 60 + root);
    if (b.chance(0.4)) b.play('shaku', b.pick([1, 3]), 24 + root + b.pick([0, 6, 10]), 2, 0.4, { bend: [0, -500] });
    if (k % 4 === 3) { b.play('bonsho', 0, 0, 0, 0.45, { reverse: true }); b.strike('crash', 0, 0.4, 0, { reverse: true }); }
  },
};

export const SOVEREIGN_TRACKS = { kagerou, raijuna, goroth, shiora, nihil };
/** Lines and harmonies for the one who has heard them all. */
export const QUOTES = {
  kagerou: { melody: KAGEROU, roots: KAGEROU_ROOTS }, raijuna: { melody: RAIJUNA, chords: RAIJUNA_CHORDS },
  goroth: { melody: GOROTH, chords: GOROTH_CHORDS }, shiora: { melody: SHIORA, chords: SHIORA_CHORDS }, nihil: { melody: NIHIL, roots: NIHIL_ROOTS },
} satisfies Record<string, { melody: Line } & ({ roots: number[] } | { chords: ChordName[] })>;
