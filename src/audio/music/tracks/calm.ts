import type { Bar, Track } from '../score';
import { CHORD, FRAGMENT, harmony, line, THEME, THEME_CHORDS, type Note } from '../theme';
import { STIR, stir } from './battle';

const D = 38, F = 41, C = 36;
/** Root, fifth, tenth: wide enough to stay clear in a low register. */
export const open = (c: readonly number[]) => [c[0], c[2], c[1] + 12];

/** Broken chords on the koto, never quite complete. */
function ripple(b: Bar, chord: readonly number[], volume: number, density: number) {
  const [r, t, f] = chord, notes = [r + 12, f + 12, r + 24, t + 24, f + 24, t + 24, r + 24, f + 12];
  notes.forEach((s, i) => { if (i === 0 || b.chance(density)) b.play('koto', (i * b.beats) / 8, s, 0, volume * (i % 4 ? 0.6 : 1)); });
}

export const title: Track = {
  tempo: 66, meter: 4, tonic: D, trim: 1.5, space: 'open', enter: 1.5, leave: 1.6, resume: 8,
  band: ['drone', 'wind', 'koto', 'shaku', 'strings', 'oo', 'ah', 'horn', 'bonsho', 'odaiko', 'taiko', 'boom', 'rise', 'sub', 'felt'],
  write(b) {
    const part = Math.floor(b.n / 8), k = b.n % 8, form = part ? 1 + ((part - 1) % 3) : 0, chord = CHORD[THEME_CHORDS[k]];
    if (k % 4 === 0) { b.play('drone', 0, 0, 16.5, 0.75); b.play('wind', 0, 0, 17, 0.5); }
    if (k === 0) b.strike('bonsho', 0, form === 2 ? 0.8 : 0.6, D - 60);
    if (form === 0) {
      if (k === 0) b.strike('boom', 0, 0.5);
      if (k >= 1 && k < 3) b.sing('shaku', FRAGMENT, k - 1, 24, 0.62);
      if (k === 4) b.strike('bonsho', 0, 0.4, D - 60);
      if (k >= 5 && k < 7) b.sing('koto', FRAGMENT, k - 5, 12, 0.7, { hold: 0 });
      if (k === 7) { b.riseTo(0.4); b.chord('strings', 0, open(CHORD.V), 4, 0.45, { swell: 0.9 }); }
    } else if (form === 1) {
      b.sing('shaku', THEME, k, 24, 0.66);
      ripple(b, chord, 0.5, 0.85);
      for (const h of harmony(k)) b.chord('strings', h.beat, open(h.chord), h.beats, 0.4, { attack: 0.9, release: 0.9, cut: 1500 });
      b.play('sub', 0, chord[0] > 5 ? chord[0] - 12 : chord[0], 3.8, 0.3);
      if (k === 7) b.riseTo(0.5);
    } else if (form === 2) {
      // The theme at full height: everyone, once.
      b.sing('strings', THEME, k, 36, 0.62, { attack: 0.09, release: 0.3 }); b.sing('horn', THEME, k, 12, 0.62, { cut: [700, 2200] });
      b.sing('ah', THEME, k, 24, 0.55, { attack: 0.1 });
      for (const h of harmony(k)) { b.chord('oo', h.beat, h.chord.map((s) => s + 12), h.beats, 0.5, { attack: 0.3 }); b.chord('strings', h.beat, open(h.chord), h.beats, 0.55, { attack: 0.3 }); }
      b.play('sub', 0, chord[0] > 5 ? chord[0] - 12 : chord[0], 3.8, 0.45);
      ripple(b, chord, 0.4, 1);
      b.drum('odaiko', k % 2 ? 'X.....x.X...x.x.' : 'X.......x.....o.', 0.6);
      if (k % 4 === 3) b.drum('taiko', '........o.oxxxXX', 0.5);
      if (k === 0) b.strike('boom', 0, 0.7);
    } else {
      // Afterwards, one person remembers it.
      if (k % 2 === 0) b.sing('felt', THEME, k, 24, 0.55, { hold: 2 }); else b.sing('felt', THEME, k, 12, 0.5, { hold: 2 });
      if (k % 2 === 0) b.chord('oo', 0, open(chord).map((s) => s + 12), 8, 0.35, { attack: 1.8, release: 2 });
      if (k === 6) b.play('shaku', 0, 26, 6, 0.4, { bend: [0, -30] });
    }
  },
};

/** D, E, F, A, B flat: the hirajoshi tuning of the koto. */
const HIRAJOSHI = [0, 2, 3, 7, 8];
const step = (i: number) => HIRAJOSHI[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
const RHYTHMS = [[1.5, 0.5, 2], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 3], [0.5, 1.5, 1, 1, 2], [0.25, 0.25, 1.5, 2]];

/** An improvised koto phrase that wanders by small steps and comes to rest on the root, the fifth or the second. */
function wander(b: Bar, volume: number) {
  let i = b.pick([4, 5, 6, 7, 8]), beat = b.pick([0, 0.5, 1]);
  const rhythm = b.pick(RHYTHMS);
  rhythm.forEach((len, k) => {
    if (k === rhythm.length - 1) i = [0, 3, 5, 6, 8].reduce((a, c) => (Math.abs(c - i) < Math.abs(a - i) ? c : a));
    const s = step(i) + 12;
    b.play('koto', beat, s, 0, volume * (k ? 0.75 : 1), b.chance(0.25) ? { bend: [-90, 0] } : {});
    if (k === rhythm.length - 1 && b.chance(0.5)) b.play('koto', beat + 0.06, s - 12, 0, volume * 0.6);
    beat += len;
    i += b.pick([-2, -1, -1, 1, 1, 2]);
  });
}

/** Instruments the land adds. */
const COLOURS = ['chime', 'box', 'groan', 'felt', 'oo', 'heart', 'shaku', 'koto'] as const;

/**
 * What the land adds to a calm track, on top of what it is already playing: glass in the snow, iron groaning near
 * the furnaces, a choir drowned in the marsh, petals of koto under the blossom, and the flute higher on the peaks.
 */
function colour(b: Bar, chord: readonly number[], k: number) {
  switch (b.land) {
    case 'snow':
      if (k % 2 === 0 && b.chance(0.7)) b.play('chime', b.pick([0, 1, 2]), b.pick(chord) + 24, 0, 0.32);
      if (b.chance(0.35)) b.play('box', b.pick([0.5, 1.5, 2.5, 3]), b.pick(chord) + 36, 0, 0.18);
      break;
    case 'ember':
      if (k % 4 === 1 && b.chance(0.6)) b.strike('groan', b.pick([0, 1.5]), 0.34, b.pick([-5, 0, 1]) + 38 - 60);
      if (k % 2 === 0) b.strike('heart', 0, 0.22);
      break;
    case 'marsh':
      if (k % 4 === 2) b.chord('oo', 0, [chord[0], chord[2] + 1], 7, 0.24, { attack: 2, release: 3, cut: 900 });
      break;
    case 'blossom':
      if (b.chance(0.6)) for (const [i, s] of [chord[0] + 24, chord[2] + 24, chord[1] + 36].entries()) b.play('felt', 2 + i * 0.5, s, 2, 0.2);
      break;
    case 'peak':
      if (k % 4 === 3 && b.chance(0.7)) b.play('shaku', 0.5, b.pick(chord) + 36, 3, 0.32, { bend: [-80, 0] });
      break;
    case 'plain':
      if (k % 8 === 5 && b.chance(0.5)) b.play('koto', 3, chord[0] + 36, 0, 0.3);
      break;
  }
}

export const explore: Track = {
  tempo: 58, meter: 4, tonic: D, trim: 3.5, space: 'open', enter: 4, leave: 2.2, resume: 4,
  band: ['drone', 'wind', 'koto', 'shaku', 'strings', 'sub', 'bonsho', 'heart', 'oo', ...COLOURS, ...STIR],
  write(b) {
    const k = b.n % 16, chord = CHORD[(['i', 'VI', 'iv', 'v'] as const)[Math.floor(k / 4)]];
    if (b.alert) stir(b, chord, k);
    colour(b, chord, k);
    if (k % 4 === 0) {
      b.play('drone', 0, k === 4 ? -4 : 0, 16.5, 0.55); b.play('wind', 0, b.pick([-3, 0, 2]), 17, 0.9);
      b.chord('strings', 1, open(chord), 14, 0.34, { swell: 0.55, release: 3, cut: 1100 });
      b.play('sub', 0, chord[0] > 5 ? chord[0] - 12 : chord[0], 10, 0.22, { attack: 2, release: 2 });
    }
    if (k === 12 || k === 13) b.sing('shaku', FRAGMENT, k - 12, 24, 0.5);
    else if (k % 2 === 0 && b.chance(0.72)) wander(b, 0.6);
    else if (k % 2 === 1 && b.chance(0.3)) b.play('shaku', 1, step(b.pick([5, 6, 8, 9])) + 24 - (b.chance(0.5) ? 12 : 0), 3.6, 0.4, { bend: [b.pick([-60, 0]), 0] });
    if (k === 8 && b.chance(0.6)) b.strike('bonsho', 0, 0.28, D - 60);
    if (k === 6 && b.chance(0.5)) b.chord('oo', 0, [24, 31], 7, 0.22, { attack: 2, release: 3 });
  },
};

export const night: Track = {
  tempo: 50, meter: 4, tonic: D, trim: 3, space: 'open', enter: 4, leave: 2.2, resume: 4,
  band: ['drone', 'wind', 'koto', 'shaku', 'strings', 'groan', 'heart', 'bonsho', 'oo', 'sub', ...COLOURS, ...STIR],
  write(b) {
    const k = b.n % 16;
    if (b.alert) stir(b, CHORD[k < 8 ? 'i' : 'bII'], k);
    if (b.land !== 'plain') colour(b, CHORD.i, k);
    if (k % 4 === 0) { b.play('drone', 0, k === 8 ? 1 : 0, 16.5, 0.7); b.play('wind', 0, b.pick([-7, -5, -2]), 17, 1); }
    // Two violins a semitone apart, barely moving. They want you to look behind you.
    if (k % 4 === 1) { const s = b.pick([36, 41, 42]); b.play('strings', 0, s, 7, 0.24, { swell: 0.7, release: 2.5 }); b.play('strings', 1.5, s + 1, 6, 0.24, { swell: 0.8, release: 2.5, bend: [0, b.pick([-50, 40])] }); }
    if (k % 2 === 0) b.strike('heart', 0, 0.3 + b.heat * 0.4);
    if (b.chance(0.22)) b.strike('groan', b.pick([0, 1, 2]), 0.42, b.pick([-3, 0, 1, 6]) + D - 60);
    if (k === 6 || k === 7) b.sing('shaku', CORRUPT, k - 6, 24, 0.42, { bend: [0, -70] });
    if (k % 4 === 2 && b.chance(0.8)) { b.play('koto', 0, b.pick([0, 12]), 0, 0.6, { bend: [40, 0] }); b.play('koto', b.pick([1.5, 2, 2.5]), b.pick([6, 13, 18]), 0, 0.45); }
    if (k % 4 === 3 && b.chance(0.6)) b.play('koto', 1, b.pick([24, 25, 30]), 0, 0.45, { reverse: true });
    if (k === 12) b.strike('bonsho', 0, 0.35, D - 60 - 1);
    if (k === 10) b.chord('oo', 0, [12, 18, 25], 8, 0.34, { swell: 0.6, release: 3 });
  },
};
/** The fragment with its fifth flattened: the theme as the dark tells it. */
export const CORRUPT = line(4, [[0, 1.5], [6, 0.5], [8, 1], [6, 0.5], [3, 0.5], [1, 4]]);

const LULLABY: Note[] = [
  [0, 2], [7, 1], [9, 1.5], [7, 0.5], [4, 1], [2, 3], [null, 3],
  [0, 2], [7, 1], [12, 1.5], [11, 0.5], [7, 1], [9, 3], [7, 3],
  [5, 2], [9, 1], [7, 1.5], [5, 0.5], [4, 1], [4, 1], [2, 1], [0, 1], [-3, 3],
  [5, 1], [4, 1], [2, 1], [2, 2], [4, 1], [0, 3], [null, 3],
];
const HOME = line(3, LULLABY), HOME_CHORDS = ['I', 'vi', 'V', 'V', 'I', 'I', 'IV', 'V', 'ii', 'I', 'vi', 'IV', 'ii', 'V', 'I', 'I'] as const;
const MAJOR = { ...CHORD, ii: [2, 5, 9] };

export const sanctuary: Track = {
  // The theme in the major, slowed to a lullaby. The one place where the melody comes home.
  tempo: 74, meter: 3, tonic: F, trim: 4, space: 'stone', enter: 2.5, leave: 2, resume: 16,
  band: ['felt', 'koto', 'strings', 'oo', 'shaku', 'box', 'sub'],
  write(b) {
    const k = b.n % 16, form = Math.floor(b.n / 16) % 3, chord = MAJOR[HOME_CHORDS[k]], low = chord[0] > 7 ? chord[0] - 12 : chord[0];
    b.play('felt', 0, low, 3, 0.42);
    for (const [beat, s] of [[1, chord[1] + 12], [1.5, chord[2] + 12], [2, chord[0] + 24]]) if (b.chance(0.9)) b.play(form === 1 ? 'koto' : 'felt', beat, s, 2, 0.26);
    if (form === 0) b.sing('felt', HOME, k, 24, 0.62, { hold: 1.4 });
    if (form === 1) { b.sing('shaku', HOME, k, 24, 0.42); if (k % 2 === 0) b.sing('box', HOME, k, 36, 0.3, { hold: 0 }); }
    if (form === 2) { b.sing('box', HOME, k, 36, 0.5, { hold: 0 }); b.sing('oo', HOME, k, 24, 0.34, { attack: 0.15 }); }
    b.chord('strings', 0, [low, low + 7, chord[1] + 12], 3, form ? 0.36 : 0.24, { attack: 0.7, release: 1, cut: 1300 });
    if (k % 4 === 0 && form) b.chord('oo', 0, [chord[0] + 12, chord[2] + 12], 6, 0.24, { attack: 1.2, release: 1.5 });
    b.play('sub', 0, low, 2.7, 0.16);
  },
};

export const dungeon: Track = {
  tempo: 52, meter: 4, tonic: C, trim: 1.5, space: 'stone', enter: 3, leave: 1.8, resume: 4,
  band: ['drone', 'groan', 'box', 'ah', 'oo', 'biwa', 'strings', 'sub', 'heart', 'bonsho', ...STIR],
  write(b) {
    const k = b.n % 16;
    if (b.alert) stir(b, CHORD[[0, 1].includes(k >> 2) ? 'i' : k >> 2 === 2 ? 'bII' : 'v'], k);
    if (k % 4 === 0) { b.play('drone', 0, k === 12 ? 1 : 0, 16.5, 0.9); b.play('sub', 0, 0, 14, 0.3, { attack: 2, release: 2 }); }
    if (b.chance(0.34)) b.strike('groan', b.pick([0, 1.5, 3]), 0.5, C - 60 + b.pick([0, 0, 1, -5, 7]));
    // Water, falling a long way.
    if (b.chance(0.55)) { const s = b.pick([36, 37, 43, 41]), at = b.pick([0.5, 1.75, 2.5, 3]); b.play('box', at, s, 0, 0.26); b.play('box', at + 0.38, s, 0, 0.09); }
    // Somebody is still praying down here.
    if (k >= 4 && k < 8) { const s = [0, 1, 0, -2][k - 4]; b.play('ah', 0, s + 12, 3.9, 0.36, { attack: 0.5, cut: 900 }); b.play('ah', 0, s + 7, 3.9, 0.26, { attack: 0.7, cut: 800 }); }
    if (k === 10 || k === 11) b.sing('biwa', FRAGMENT, k - 10, 12, 0.5, { hold: 0 });
    if (k % 4 === 2) b.strike('odaiko', b.pick([0, 2]), 0.26);
    if (k === 14) b.play('strings', 0, 37, 7, 0.2, { swell: 0.8, release: 2, bend: [0, -40] });
    if (k === 0) b.strike('bonsho', 0, 0.3, C - 60 - 5);
  },
};

export const dialogue: Track = {
  tempo: 60, meter: 4, tonic: D, trim: 5, space: 'open', enter: 2, leave: 1.6, resume: 4,
  band: ['strings', 'felt', 'oo', 'sub', 'koto'],
  write(b) {
    const k = b.n % 8, chord = CHORD[(['i', 'i', 'VI', 'VI', 'iv', 'iv', 'v', 'v'] as const)[k]], color = [26, 34, 31, 29][k >> 1];
    if (k % 2 === 0) { b.chord('strings', 0, [...open(chord), color], 8, 0.38, { attack: 1.6, release: 2, cut: 1200 }); b.play('sub', 0, chord[0] > 5 ? chord[0] - 12 : chord[0], 7, 0.2, { attack: 1 }); }
    if (k === 0 || (k === 1 && b.n > 1)) b.sing('felt', FRAGMENT, k, 24, 0.42, { hold: 1.6 });
    else if (b.chance(0.6)) b.play('felt', b.pick([0, 1, 1.5]), b.pick(chord) + 24, 3, 0.34);
    if (k % 4 === 3 && b.chance(0.6)) b.play('koto', 2, b.pick([12, 19, 24]), 0, 0.3);
    if (k === 4) b.chord('oo', 0, [chord[0] + 12, chord[2] + 12], 7, 0.22, { attack: 1.8, release: 2 });
  },
};
