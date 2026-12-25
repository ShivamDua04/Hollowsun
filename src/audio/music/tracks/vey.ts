import type { Bar, Track } from '../score';
import { CHORD, harmony, THEME, THEME_CHORDS } from '../theme';
import { engine, frenzy, race, under } from './battle';
import { CORRUPT } from './calm';
import { blades, clockwork, gravity, peal, QUOTES, stomp } from './sovereigns';

/**
 * The last fight, in D like the title screen. Vey opens with the theme gone sour, then puts on each
 * Sovereign's music in the order you killed them, and finally sings yours, all of it, louder than you can.
 */
interface Part { bars: number; meter: number; tempo: number; write(b: Bar, k: number): void }

const pulse = (b: Bar) => { if (b.heat > 0.2) b.drum('shime', 'XoxoXoxoXoxoXoxx', 0.42); b.drum('odaiko', 'X..x..X.X..x..X.', 0.75); b.drum('taiko', '....X..x....X.xx', 0.5); };
const landing = (b: Bar, k: number) => { if (k === 0) { b.strike('boom', 0, 0.85); b.strike('crash', 0, 0.5); } };

const PARTS: Part[] = [
  { bars: 8, meter: 4, tempo: 144, write(b, k) {
    const c = CHORD[(['i', 'bII', 'i', 'bII', 'i', 'bII', 'ii', 'V'] as const)[k]];
    engine(b, c[0], b.heat); if (b.heat > 0.7) frenzy(b, c, b.heat);
    b.sing('ah', CORRUPT, k % 2, 24, 0.7, { attack: 0.05 }); b.sing('oo', CORRUPT, k % 2, 12, 0.6, { attack: 0.05, bend: [0, -60] });
    if (k >= 4) b.sing('horn', CORRUPT, k % 2, 12, 0.62, { cut: [800, 2800] });
    b.play('koto', 3, c[0] + 24, 0, 0.6, { reverse: true });
  } },
  { bars: 8, meter: 4, tempo: 160, write(b, k) {
    const { melody, roots } = QUOTES.kagerou, r = under(roots[k]);
    blades(b, roots[k], 0.55); pulse(b); if (b.heat > 0.7) frenzy(b, [0, 1, 7], b.heat); b.riff('bass', [r, null, null, r, null, null, r, null], 0.5, 0.45, 0.62, [0, 3, 6], { cut: [1600, 500] });
    b.sing('strings', melody, k, 36, 0.6, { attack: 0.04 }); b.sing('biwa', melody, k, 12, 0.6, { hold: 0 }); b.sing('horn', melody, k, 12, 0.5, { cut: [900, 2800] });
  } },
  { bars: 16, meter: 3, tempo: 172, write(b, k) {
    const { melody, chords } = QUOTES.raijuna, c = CHORD[chords[k]];
    peal(b, c, 0.55); b.play('bass', 0, c[0] - 12, 0.8, 0.6, { cut: [1500, 450] }); b.play('sub', 0, c[0] - 12, 2.6, 0.3);
    for (const beat of [1, 2]) b.chord('spic', beat, c.map((s) => s + 12), 0.4, 0.62);
    b.sing('ah', melody, k, 24, 0.7, { attack: 0.06 }); b.sing('strings', melody, k, 24, 0.5, { attack: 0.06 });
    if (b.heat > 0.7) frenzy(b, c, b.heat);
    b.drum('odaiko', k % 2 ? '..X...' : 'X...X.', 0.75); if (k % 4 === 3) b.drum('taiko', 'ooxxxxXXXXXX', 0.6);
  } },
  { bars: 4, meter: 4, tempo: 72, write(b, k) {
    const { melody, chords } = QUOTES.goroth, c = CHORD[chords[k + 4]];
    stomp(b, c[0], 1); b.sing('ah', melody, k + 4, 0, 0.85, { attack: 0.1 }); b.sing('ah', melody, k + 4, 12, 0.75, { attack: 0.1 }); b.sing('horn', melody, k + 4, 12, 0.66, { cut: [500, 2600] });
    b.drum('taiko', 'X.xx.xX.xXXX', 0.5);
  } },
  { bars: 8, meter: 3.5, tempo: 152, write(b, k) {
    const { melody, chords } = QUOTES.shiora, c = CHORD[chords[k]], low = c[0] - 12;
    clockwork(b, c, 0.75); b.sing('ah', melody, k, 24, 0.72, { attack: 0.06 }); b.sing('horn', melody, k, 12, 0.5, { cut: [900, 2600] });
    b.riff('bass', [low, null, low, null, low, null, low + 12], 0.5, 0.42, 0.55, [0, 2, 4], { cut: [1300, 450] }); b.play('sub', 0, low, 3.3, 0.3);
    b.riff('spic', [c[0], c[2], c[1], c[2], c[0] + 12, c[1], c[2]].map((s) => s + 12), 0.5, 0.3, 0.5, [0, 2, 4]);
    if (b.heat > 0.7) frenzy(b, c.map((s) => s - 12), b.heat);
    b.drum('odaiko', 'X.x.X..', 0.72); b.drum('taiko', 'X..x..x.x.XxXx', 0.45);
  } },
  { bars: 4, meter: 5, tempo: 92, write(b, k) {
    const { melody, roots } = QUOTES.nihil;
    gravity(b, roots[k + 4], 1); b.sing('horn', melody, k + 4, 12, 0.7, { cut: [700, 2400], bend: [40, -40] }); b.sing('ah', melody, k + 4, 24, 0.6, { bend: [-40, 40] });
    b.drum('odaiko', 'X.....X..x', 0.8); b.drum('taiko', '..x..x..XX', 0.5);
    if (b.heat > 0.7) frenzy(b, [0, 4, 6], b.heat);
    if (k === 3) b.riseTo(0.7);
  } },
  { bars: 16, meter: 4, tempo: 144, write(b, k) {
    const bar = k % 8, c = CHORD[THEME_CHORDS[bar]], again = k >= 8;
    engine(b, c[0], 1); race(b, c, true, 0.5); if (b.heat > 0.7) frenzy(b, c, b.heat);
    b.sing('ah', THEME, bar, 24, 0.85, { attack: 0.05 }); b.sing('horn', THEME, bar, 12, 0.72, { cut: [900, 3400] }); b.sing('strings', THEME, bar, 36, 0.66, { attack: 0.04 });
    for (const h of harmony(bar)) b.chord('ah', h.beat, h.chord.map((s) => s + 12), h.beats, 0.5, { attack: 0.1 });
    // Second time round, everybody it has eaten joins in.
    if (again) { peal(b, c, 0.5); b.strike('anvil', 1, 0.5); b.strike('anvil', 3, 0.5); b.riff('box', [c[0] + 36, c[1] + 24, c[2] + 24, c[1] + 24], 0.5, 0, 0.45, [0, 4]); }
    if (bar === 0) { b.strike('boom', 0, 0.8); b.strike('crash', 0, 0.6); }
  } },
];
const LENGTH = PARTS.reduce((s, p) => s + p.bars, 0);
function find(n: number): { part: Part; k: number } {
  let k = n % LENGTH;
  for (const part of PARTS) { if (k < part.bars) return { part, k }; k -= part.bars; }
  return { part: PARTS[0], k: 0 };
}

export const vey: Track = {
  tempo: (n) => find(n).part.tempo, meter: (n) => find(n).part.meter, tonic: 38,
  // The last eight bars are sung a whole tone higher.
  lift: (n) => (n % LENGTH >= LENGTH - 8 ? 2 : 0),
  trim: 4.5, battle: true, space: 'hall', enter: 0, leave: 2.6, resume: 0,
  band: ['bass', 'sub', 'odaiko', 'taiko', 'shime', 'spic', 'ah', 'oo', 'horn', 'strings', 'boom', 'crash', 'rise', 'koto', 'biwa', 'chime', 'anvil', 'box', 'ka'],
  write(b) {
    const { part, k } = find(b.n);
    landing(b, k);
    part.write(b, k);
  },
};
