import { pluck, toBuffer } from '../dsp';
import type { Lab } from '../lab';
import type { Mix } from '../voices';

/** Which slider a sound answers to. `ui` is menus and voices: it skips the silence of the nuke and never pans with the world. */
export type Bus = 'world' | 'ui' | 'ambience';

export interface Recipe extends Mix {
  seconds: number;
  bus: Bus;
  /** Different renders, picked at random so repeats never sound copied. */
  takes: number;
  /** Loudest 100 ms, in LUFS. This is the whole sfx mix: compare the numbers, not the synthesis. */
  level: number;
  stereo: boolean;
  /** Pushes the music down to [volume, seconds]. */
  duck?: [number, number];
  make(l: Lab, take: number): void;
}

const USUAL = { wet: 0.12, reach: 1, cap: 4, gap: 0.03, spread: 0.05, takes: 3, stereo: false, bus: 'world' as Bus };
export const recipe = (r: Pick<Recipe, 'seconds' | 'level' | 'make'> & Partial<Recipe>): Recipe => ({ ...USUAL, ...r });

/** Partials of a struck metal bar, and of a big bell (hum, prime, tierce, quint, nominal and up). */
export const BAR = [1, 2.76, 5.4, 8.93, 13.34];
export const BELL = [0.5, 1, 1.19, 1.5, 2, 2.51, 2.66, 3.01, 4.1, 5.43];

/** A plucked string for jingles, tuned like the koto in the score. */
export function koto(l: Lab, t: number, freq: number, volume: number, to: AudioNode = l.out) {
  l.sample(toBuffer([pluck(freq, 1.6, { bright: 0.75, ring: 1.6 }, l.rnd)]), t, volume, to);
}
