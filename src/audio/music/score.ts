import type { MusicMood } from '../../core/contract';
import type { Rnd } from '../dsp';
import type { Space } from '../mixer';
import type { InstrumentId } from './instruments';
import type { Line } from './theme';

export interface NoteOptions {
  /** Seconds. Defaults come from the instrument. */
  attack?: number; release?: number;
  /** Swells to full volume over this fraction of the note, starting from almost nothing. */
  swell?: number;
  /** Low-pass that opens from the first to the second value over the note's attack. */
  cut?: number | [number, number];
  /** Glides from one offset to another, in cents. */
  bend?: [number, number];
  reverse?: boolean;
  /** Notes of the fight layer, which rises and falls with the fighting on top of a calm track. */
  layer?: 'fight';
}
/** The kind of land the music is walking through, for the colour the calm tracks add. */
export type Land = 'plain' | 'snow' | 'ember' | 'marsh' | 'blossom' | 'peak';
export interface Player { note(id: InstrumentId, at: number, midi: number, seconds: number, volume: number, o: NoteOptions): void }

/** One bar being written. Tracks describe music in beats; the bar turns it into sounds with times. */
export class Bar {
  constructor(
    private player: Player, private start: number, private beat: number,
    /** Counts up for as long as the mood lasts. */
    readonly n: number,
    /** Length in beats. */
    readonly beats: number,
    /** 0..1, how dangerous things are. */
    readonly heat: number,
    readonly tonic: number, readonly rnd: Rnd,
    /** Where the player is. */
    readonly land: Land,
    /** A Sovereign's phase, from 1. `turn` is true in the first bar of a new one. */
    readonly phase: number, readonly turn: boolean,
    /** Enemies are about: calm tracks write their fight layer, ready to be heard. */
    readonly alert: boolean,
  ) {}

  chance(p: number) { return this.rnd() < p; }
  pick<T>(from: readonly T[]): T { return from[Math.floor(this.rnd() * from.length)]; }

  /** `semi` counts from the tonic. Lengths and positions are in beats. */
  play(id: InstrumentId, beat: number, semi: number, length: number, volume: number, o: NoteOptions = {}) {
    this.player.note(id, this.start + beat * this.beat, this.tonic + semi, length * this.beat, volume * (0.93 + this.rnd() * 0.14), o);
  }
  chord(id: InstrumentId, beat: number, semis: readonly number[], length: number, volume: number, o: NoteOptions = {}) {
    for (const s of semis) this.play(id, beat, s, length, volume / Math.sqrt(semis.length), o);
  }
  /** The part of a melody that belongs to bar `k` of it. `stretch` 2 plays it at half speed over twice the bars. */
  sing(id: InstrumentId, melody: Line, k: number, shift: number, volume: number, o: NoteOptions & { stretch?: number; hold?: number } = {}) {
    const slow = o.stretch ?? 1, bar = melody[Math.floor(k / slow)], from = (k % slow) * this.beats;
    for (const [beat, semi, length] of bar ?? []) {
      const at = beat * slow - from;
      if (at >= -0.001 && at < this.beats - 0.001) this.play(id, at, semi + shift, length * slow * (o.hold ?? 0.96), volume, o);
    }
  }
  /** Even steps across the bar: `X` accent, `x` normal, `o` ghost, `.` rest. */
  drum(id: InstrumentId, pattern: string, volume: number, tune = 0, o: NoteOptions = {}) {
    const step = this.beats / pattern.length;
    [...pattern].forEach((c, i) => {
      const v = c === 'X' ? 1 : c === 'x' ? 0.62 : c === 'o' ? 0.32 : 0;
      if (v) this.play(id, i * step, 60 - this.tonic + tune, 0, v * volume, o);
    });
  }
  /** One unpitched hit. */
  strike(id: InstrumentId, beat: number, volume: number, tune = 0, o: NoteOptions = {}) { this.play(id, beat, 60 - this.tonic + tune, 0, volume, o); }
  /** Repeats a figure of semitones (null rests) in even steps, with accents every so often. */
  riff(id: InstrumentId, figure: readonly (number | null)[], step: number, length: number, volume: number, accents: readonly number[], o: NoteOptions = {}) {
    for (let i = 0; i * step < this.beats - 0.001; i++) {
      const s = figure[i % figure.length];
      if (s !== null) this.play(id, i * step, s, length, volume * (accents.includes(i) ? 1 : 0.6), o);
    }
  }
  /** A noise swell that ends exactly on the next bar. */
  riseTo(volume: number) {
    const seconds = this.beats * this.beat;
    if (seconds >= 2.36) this.strike('rise', this.beats - 2.36 / this.beat, volume);
    else this.strike('rise', 0, volume, 12 * Math.log2(2.36 / seconds));
  }
}

export interface Track {
  /** Beats per minute, and beats per bar. Either may change from bar to bar. */
  tempo: number | ((n: number) => number);
  meter: number | ((n: number) => number);
  /** MIDI note of the tonic, in the octave the bass plays in. */
  tonic: number;
  /** Semitones to move everything by, so a long fight does not stay in one key. */
  lift?: (n: number) => number;
  /** Trim in decibels, measured so that moods sit at the right loudness next to each other. */
  trim: number;
  space: Space;
  /** Fights also get louder as `heat` rises, not only denser. */
  battle?: boolean;
  /** Everything it plays. Rendered before the track starts. */
  band: InstrumentId[];
  /** Seconds to fade in when it takes over, and out when it leaves. */
  enter: number; leave: number;
  /** Bars per phrase. Coming back to a mood resumes at the next phrase; 0 always starts from the top. */
  resume: number;
  write(b: Bar): void;
}
export type Score = Record<MusicMood, Track>;
