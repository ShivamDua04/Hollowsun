import type { Track } from '../score';
import { CHORD, line } from '../theme';
import { open } from './calm';

const D = 38;
const MAJOR = { ...CHORD, ii: [2, 5, 9] };
/** The theme with its sixth and third raised, and an ending that is allowed to arrive. */
const DAWN = line(4, [
  [0, 1.5], [7, 0.5], [9, 1], [7, 0.5], [4, 0.5], [2, 4],
  [0, 1.5], [7, 0.5], [12, 1], [11, 0.5], [7, 0.5], [9, 4],
  [12, 1.5], [11, 0.5], [9, 1], [7, 1], [5, 2], [4, 1], [2, 1], [4, 1.5], [2, 2.5], [0, 4],
]);
const DAWN_CHORDS = ['I', 'V', 'I', 'IV', 'I', 'ii', 'V', 'I'] as const;

export const victory: Track = {
  tempo: 76, meter: 4, tonic: D, trim: 2, space: 'hall', enter: 0, leave: 2.5, resume: 0,
  band: ['ah', 'oo', 'horn', 'strings', 'koto', 'odaiko', 'taiko', 'boom', 'crash', 'chime', 'sub', 'felt', 'bonsho'],
  write(b) {
    const k = b.n % 8, chord = MAJOR[DAWN_CHORDS[k]], low = chord[0] > 7 ? chord[0] - 12 : chord[0];
    if (b.n < 8) {
      b.sing('horn', DAWN, k, 12, 0.7, { cut: [800, 3000] }); b.sing('ah', DAWN, k, 24, 0.62, { attack: 0.08 }); b.sing('strings', DAWN, k, 36, 0.55, { attack: 0.08 });
      b.chord('ah', 0, chord.map((s) => s + 12), 4, 0.46, { attack: 0.2 }); b.chord('strings', 0, open(chord).map((s) => (s === chord[0] ? low : s)), 4, 0.5);
      b.play('sub', 0, low, 3.9, 0.5);
      b.drum('odaiko', k % 2 ? 'X.....X.X...X.X.' : 'X.......X.......', 0.6);
      b.play('chime', 0, chord[0] + 24, 0, 0.5); b.play('chime', 2, chord[2] + 24, 0, 0.35);
      if (k === 0) { b.strike('boom', 0, 0.9); b.strike('crash', 0, 0.7); }
      if (k === 7) b.strike('crash', 0, 0.6);
      if (k % 4 === 3) b.drum('taiko', '........xxxxXXXX', 0.5);
    } else {
      // Then quiet, warm, and a little empty.
      b.chord('strings', 0, [low, low + 7, chord[1] + 12], 4, 0.34, { attack: 1, release: 1.2, cut: 1300 }); b.chord('oo', 0, [chord[0] + 12, chord[2] + 12], 4, 0.28, { attack: 1, release: 1.2 });
      b.sing(Math.floor(b.n / 8) % 2 ? 'felt' : 'koto', DAWN, k, 24, 0.42, { hold: 1.5 });
    }
  },
};

const FAREWELL = line(4, [[null, 4], [12, 2], [10, 1], [8, 1], [7, 4], [3, 1.5], [5, 0.5], [3, 2], [2, 8]]);

export const death: Track = {
  tempo: 50, meter: 4, tonic: D, trim: 4.5, space: 'hall', enter: 0, leave: 1.5, resume: 0,
  band: ['boom', 'bonsho', 'ah', 'shaku', 'drone', 'wind', 'strings', 'sub', 'koto'],
  write(b) {
    if (b.n === 0) { b.strike('boom', 0, 0.8); b.chord('ah', 0, [0, 7, 13], 5, 0.5, { attack: 0.05, release: 3 }); b.play('strings', 0, 1, 7, 0.4, { release: 3, bend: [0, -200] }); }
    if (b.n % 4 === 0) { b.strike('bonsho', 0, b.n ? 0.4 : 0.8, D - 60); b.play('drone', 0, 0, 16.5, 0.7); b.play('wind', 0, -3, 17, 0.9); }
    b.sing('shaku', FAREWELL, b.n % 12, 24, 0.6);
    if (b.n >= 6 && b.n % 4 === 2) { b.play('koto', 0, 0, 0, 0.5); b.play('koto', 1.5, b.pick([7, 8, 14]), 0, 0.4); }
  },
};

/** Dawn: the theme in the major at last, slow enough to lie down to, and then only the morning. */
export const dawn: Track = {
  tempo: 56, meter: 4, tonic: D, trim: 2.5, space: 'hall', enter: 3, leave: 4, resume: 0,
  band: ['felt', 'strings', 'oo', 'shaku', 'koto', 'chime', 'bonsho', 'sub', 'horn'],
  write(b) {
    const k = b.n % 8, part = Math.floor(b.n / 8), chord = MAJOR[DAWN_CHORDS[k]], low = chord[0] > 7 ? chord[0] - 12 : chord[0];
    if (b.n === 0) b.strike('bonsho', 0, 0.7, D - 60);
    b.chord('strings', 0, [low, low + 7, chord[1] + 12], 4, part ? 0.4 : 0.3, { attack: 1.4, release: 1.6, cut: 1500 });
    b.play('sub', 0, low, 3.9, 0.22);
    if (part === 0) b.sing('felt', DAWN, k, 24, 0.55, { hold: 1.5 });
    else if (part === 1) { b.sing('shaku', DAWN, k, 24, 0.55); b.chord('oo', 0, [chord[0] + 12, chord[2] + 12], 4, 0.3, { attack: 1 }); }
    else if (part === 2) { b.sing('horn', DAWN, k, 12, 0.5, { cut: [700, 2000] }); b.sing('strings', DAWN, k, 36, 0.4, { attack: 0.2 }); b.play('chime', 0, chord[0] + 24, 0, 0.3); }
    else if (k % 2 === 0) b.play('koto', b.pick([0, 1, 2]), b.pick(chord) + 24, 0, 0.4);
  },
};

/** Eclipse: the theme with its fifth flattened, sung by too many people in the dark, and never allowed to end. */
const ECLIPSED = line(4, [[0, 1.5], [6, 0.5], [8, 1], [6, 0.5], [3, 0.5], [1, 4], [0, 1.5], [6, 0.5], [10, 1], [8, 0.5], [6, 0.5], [7, 4]]);
export const eclipse: Track = {
  tempo: 52, meter: 4, tonic: D, trim: 3, space: 'hall', enter: 2, leave: 4, resume: 0,
  band: ['drone', 'groan', 'ah', 'oo', 'strings', 'odaiko', 'bonsho', 'sub', 'boom', 'koto'],
  write(b) {
    const k = b.n % 8, root = [0, 1, 0, -2, 0, 1, 6, 0][k];
    if (k % 4 === 0) { b.play('drone', 0, 0, 16.5, 0.8); b.strike('bonsho', 0, 0.5, D - 60 - 1); }
    if (b.n === 0) b.strike('boom', 0, 0.8);
    b.chord('ah', 0, [root + 12, root + 18, root + 25], 4, 0.4, { attack: 1.2, release: 1.5, cut: 1300 });
    b.play('sub', 0, root, 3.9, 0.3);
    b.sing(b.n >= 8 ? 'strings' : 'oo', ECLIPSED, k, 24, 0.5, { attack: 0.3 });
    if (k % 2 === 1) b.strike('odaiko', 0, 0.5);
    if (b.chance(0.3)) b.strike('groan', b.pick([0, 2]), 0.4, D - 60 + b.pick([0, 1, 6]));
    if (b.n >= 16 && k % 4 === 2) b.play('koto', 2, b.pick([13, 18, 25]), 0, 0.35, { reverse: true });
  },
};
