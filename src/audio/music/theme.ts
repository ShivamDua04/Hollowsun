/**
 * The HOLLOWSUN theme. A leap of a fifth, the sixth above it leaned on like a bruise, and a fall
 * that stops one step short of home: the sun that will not come back. Each phrase climbs a little
 * higher (sixth, seventh, octave) and only the last bar reaches the tonic.
 * Every Sovereign's theme is a version of it.
 */

/** [semitones above the tonic or null for a rest, beats] */
export type Note = readonly [number | null, number];
/** A melody cut into bars, each note with its beat in the bar. */
export type Line = readonly (readonly (readonly [beat: number, semi: number, beats: number])[])[];

/** Writes a melody as running notes and cuts it into bars. Notes may ring over the bar line. */
export function line(beatsPerBar: number, notes: readonly Note[]): Line {
  const total = notes.reduce((s, n) => s + n[1], 0), bars: [number, number, number][][] = Array.from({ length: Math.ceil(total / beatsPerBar - 0.001) }, () => []);
  let at = 0;
  for (const [semi, beats] of notes) {
    const bar = Math.floor(at / beatsPerBar + 0.0001);
    if (semi !== null) bars[bar].push([at - bar * beatsPerBar, semi, beats]);
    at += beats;
  }
  return bars;
}

/** The theme as it is sung on the title screen: eight bars of four. */
export const THEME = line(4, [
  [0, 1.5], [7, 0.5], [8, 1], [7, 0.5], [3, 0.5], [2, 4],
  [0, 1.5], [7, 0.5], [10, 1], [8, 0.5], [5, 0.5], [7, 4],
  [0, 1.5], [7, 0.5], [12, 1], [10, 0.5], [7, 0.5], [8, 2], [5, 2],
  [3, 1.5], [5, 0.5], [2, 2], [0, 4],
]);
/** Chords in semitones above the tonic. */
export const CHORD = {
  i: [0, 3, 7], bII: [1, 5, 8], ii: [2, 5, 8], III: [3, 7, 10], iv: [5, 8, 12], v: [7, 10, 14], V: [7, 11, 14], VI: [8, 12, 15], VII: [10, 14, 17],
  I: [0, 4, 7], IV: [5, 9, 12], vi: [9, 12, 16],
} as const;
export type ChordName = keyof typeof CHORD;
/** The harmony under the theme, one chord per bar. */
export const THEME_CHORDS: ChordName[] = ['i', 'VII', 'iv', 'V', 'VI', 'iv', 'V', 'i'];
/** Sustained chords for bar `k` of the theme. The seventh bar leans on the tonic before it gives way to the dominant. */
export function harmony(k: number): { beat: number; beats: number; chord: readonly number[] }[] {
  if (k !== 6) return [{ beat: 0, beats: 4, chord: CHORD[THEME_CHORDS[k]] }];
  return [{ beat: 0, beats: 2, chord: [7, 12, 15] }, { beat: 2, beats: 2, chord: CHORD.V }];
}

/** The first two bars alone, for places that only remember a piece of it. */
export const FRAGMENT: Line = THEME.slice(0, 2);
