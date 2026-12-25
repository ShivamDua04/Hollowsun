import type { Bar, Track } from '../score';
import { CHORD, THEME, THEME_CHORDS, type ChordName } from '../theme';

const D = 38;
export const under = (root: number) => (root > 5 ? root - 12 : root);

/** Bass and drums that carry a fight. `drive` 0..1 fills in the gaps. */
export function engine(b: Bar, root: number, drive: number) {
  const r = under(root);
  b.riff('bass', [r, r, r + 12, r, r, r + 7, r, r + 12], 0.5, 0.42, 0.62, [0, 3, 6], { cut: [900 + drive * 1500, 500] });
  b.play('sub', 0, r, b.beats * 0.95, 0.3);
  b.drum('odaiko', b.pick(['X..x..X...x.X...', 'X.....X...X.x...', 'X..X..x...X...x.']), 0.72);
  b.drum('taiko', drive > 0.6 ? 'o.xoX.o.oxo.X.xx' : '....X..o....X...', 0.5);
  if (drive > 0.2) b.drum('shime', drive > 0.45 ? 'xoxoXoxoxoxoXoxx' : 'x.o.X.o.x.o.X.o.', 0.4);
}
/** The last layer: high strings shaking, rims rattling, nobody holding back. */
export function frenzy(b: Bar, c: readonly number[], amount: number) {
  const top = [c[0], c[1], c[2], c[1]].map((s) => (s > 11 ? s + 24 : s + 36));
  b.riff('strings', top, 0.25, 0.22, 0.4 * amount, [0, 4, 8, 12, 16], { attack: 0.008, release: 0.05 });
  b.drum('ka', 'xoxxoxxo'.repeat(Math.ceil(b.beats / 2)).slice(0, Math.round(b.beats * 4)), 0.42 * amount);
}
/** Racing broken chords in short strings. */
export function race(b: Bar, c: readonly number[], fast: boolean, volume: number) {
  const up = [c[0], c[2], c[1], c[2], c[0] + 12, c[2], c[1], c[2]].map((s) => s + 12);
  b.riff('spic', up, fast ? 0.25 : 0.5, 0.2, volume, [0, 3, 6, 8, 11, 14], { cut: [6500, 2400] });
}

const FORMS: ChordName[][] = [
  ['i', 'i', 'i', 'i', 'VI', 'VI', 'VII', 'VII'], ['i', 'i', 'bII', 'bII', 'VI', 'VI', 'V', 'V'],
  THEME_CHORDS, ['i', 'i', 'i', 'i', 'bII', 'bII', 'V', 'V'],
];

export const combat: Track = {
  tempo: 148, meter: 4, tonic: D, lift: (n) => [0, 0, -2, 1][Math.floor(n / 32) % 4], trim: 4.5, battle: true, space: 'open', enter: 0, leave: 2.4, resume: 8,
  band: ['bass', 'sub', 'odaiko', 'taiko', 'shime', 'ka', 'spic', 'ah', 'horn', 'strings', 'boom', 'crash', 'rise', 'biwa'],
  write(b) {
    const k = b.n % 8, form = Math.floor(b.n / 8) % 4, chord = CHORD[FORMS[form][k]], h = b.heat, rest = form === 3;
    if (b.n === 0 || k === 0) { b.strike('boom', 0, 0.7); if (h > 0.3 || form === 2) b.strike('crash', 0, 0.45); }
    if (rest && k < 4) {
      // Drums alone for four bars, so that the return means something.
      b.drum('odaiko', 'X..x..X.X..x..X.', 0.75); b.drum('taiko', '..x..x....x..xxx', 0.5); b.drum('ka', 'x.xxx.xx.xx.x.xx', 0.4);
      b.play('strings', 0, k + 24, 4, 0.36, { swell: 0.9, cut: 2500 });
    } else {
      engine(b, chord[0], h);
      race(b, chord, h > 0.45, 0.5);
    }
    if (form === 2) { b.sing('horn', THEME, k, 12, 0.62, { cut: [900, 3200] }); if (h > 0.4) b.sing('ah', THEME, k, 24, 0.55, { attack: 0.06 }); }
    if (form === 1 && k % 2 === 0) { b.chord('ah', 0, chord.map((s) => s + 12), 0.7, 0.6, { attack: 0.02, release: 0.35 }); b.chord('horn', 0, [under(chord[0]) + 12, under(chord[0]) + 19], 0.7, 0.6, { attack: 0.02 }); }
    if (form === 0 && k % 4 === 3) b.riff('biwa', [12, null, 13, 12, null, 10, 12, null], 0.5, 0.5, 0.6, [0, 3, 6]);
    if (h > 0.7 && !rest) frenzy(b, chord, h);
    if (k === 7) { b.riseTo(0.55); b.drum('taiko', '........xxxxXXXX', 0.55); }
  },
};
