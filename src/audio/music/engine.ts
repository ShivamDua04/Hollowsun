import type { MusicMood } from '../../core/contract';
import { db, random } from '../dsp';
import type { Mixer } from '../mixer';
import { INSTRUMENTS, type InstrumentId, type Orchestra } from './instruments';
import { Bar, type NoteOptions, type Player, type Track } from './score';
import { SCORE } from './tracks';

/** How far ahead music is written, in seconds. The game may stall for this long without a missed beat. */
const AHEAD = 1.4;
const CALM = 0.35;
const at = (v: number | ((n: number) => number), n: number) => (typeof v === 'number' ? v : v(n));

/** One mood while it plays: its own fader, its own clock, and every sound it has started. */
class Deck implements Player {
  readonly out: GainNode; readonly wet: GainNode;
  bar: number;
  /** When the next bar begins. */
  next: number;
  private channels = new Map<InstrumentId, GainNode>();
  private live = new Set<AudioBufferSourceNode>();
  /** The bars written most recently, to find beats in. */
  private recent: { start: number; beat: number; beats: number }[] = [];
  private rnd = random(Math.floor(Math.random() * 2 ** 31));
  private heat = -1;
  /** When a closed deck has gone silent. */
  ends = Infinity;

  constructor(private mixer: Mixer, private orchestra: Orchestra, readonly mood: MusicMood, readonly track: Track, begin: number, bar: number) {
    const c = mixer.ctx, level = db(track.trim);
    this.out = c.createGain(); this.wet = c.createGain();
    for (const [g, to] of [[this.out, mixer.music], [this.wet, mixer.musicWet]] as const) {
      g.gain.value = 0;
      if (track.enter) g.gain.setTargetAtTime(level, begin, track.enter / 3); else g.gain.setValueAtTime(level, begin);
      g.connect(to);
    }
    this.next = begin; this.bar = bar;
  }

  write(until: number, heat: number) {
    const now = this.mixer.ctx.currentTime;
    if (this.track.battle && this.ends === Infinity && Math.abs(heat - this.heat) > 0.01) {
      this.heat = heat;
      for (const g of [this.out.gain, this.wet.gain]) g.setTargetAtTime(db(this.track.trim - 4.5 + 6.5 * heat), Math.max(now, this.recent[0]?.start ?? this.next), 0.5);
    }
    // After a stall longer than the look-ahead, carry on from here instead of cramming in what was missed.
    if (this.next < now) this.next = now + 0.05;
    while (this.next < until && this.next < this.ends) {
      const n = this.bar++, beat = 60 / at(this.track.tempo, n), beats = at(this.track.meter, n);
      this.track.write(new Bar(this, this.next, beat, n, beats, heat, this.track.tonic + (this.track.lift?.(n) ?? 0), this.rnd));
      if (this.recent.push({ start: this.next, beat, beats }) > 6) this.recent.shift();
      this.next += beats * beat;
    }
  }

  /** The first beat after `t`, where another mood can take over in time. */
  beatAfter(t: number) {
    for (const r of this.recent) {
      const beat = Math.max(0, Math.ceil((t - r.start) / r.beat));
      if (beat < r.beats) return r.start + beat * r.beat;
    }
    return Math.max(t, this.next);
  }

  close(from: number, seconds: number) {
    this.ends = from + seconds;
    for (const g of [this.out.gain, this.wet.gain]) { g.cancelScheduledValues(from); g.setTargetAtTime(0, from, seconds / 5); }
  }
  dispose() {
    for (const s of this.live) s.stop();
    this.live.clear();
    this.out.disconnect(); this.wet.disconnect();
  }

  note(id: InstrumentId, start: number, midi: number, seconds: number, volume: number, o: NoteOptions) {
    const c = this.mixer.ctx, now = c.currentTime, found = this.orchestra.note(id, midi, !!o.reverse);
    if (!found || start < now) return;
    const def = INSTRUMENTS[id], src = c.createBufferSource(), g = c.createGain(), bent = o.bend ?? [0, 0];
    src.buffer = found.buffer; src.loop = !!def.loop;
    src.playbackRate.setValueAtTime(found.rate * 2 ** (bent[0] / 1200), start);
    if (bent[0] !== bent[1]) src.playbackRate.exponentialRampToValueAtTime(found.rate * 2 ** (bent[1] / 1200), start + Math.max(0.05, seconds * 0.8));

    const attack = o.attack ?? def.attack ?? 0, release = o.release ?? def.release ?? 0.08, natural = found.buffer.duration / found.rate;
    // Drums and bells (length 0) ring out; everything else is let go at the end of the note.
    const length = seconds || natural, p = g.gain;
    if (o.swell) { p.setValueAtTime(volume * 0.03, start); p.linearRampToValueAtTime(volume, start + length * o.swell); }
    else if (attack) { p.setValueAtTime(0, start); p.linearRampToValueAtTime(volume, start + Math.min(attack, length * 0.8)); }
    else p.setValueAtTime(volume, start);
    let end = start + natural;
    if (def.loop || length < natural) { p.setTargetAtTime(0, start + length, release / 4); end = start + length + release * 1.6; if (!def.loop) end = Math.min(end, start + natural); }

    let head: AudioNode = src;
    if (o.cut) {
      const f = c.createBiquadFilter(), [a, b] = typeof o.cut === 'number' ? [o.cut, o.cut] : o.cut;
      f.frequency.setValueAtTime(a, start);
      if (a !== b) f.frequency.exponentialRampToValueAtTime(b, start + Math.max(0.03, length * (o.swell ?? 0.35)));
      head = src.connect(f);
    }
    head.connect(g).connect(this.channel(id));
    src.onended = () => { this.live.delete(src); g.disconnect(); src.disconnect(); };
    this.live.add(src);
    // Sustained sounds start at a random place, so two notes in a row never have the same grain.
    src.start(start, def.loop ? this.rnd() * found.buffer.duration * 0.9 : 0);
    src.stop(end);
  }

  private channel(id: InstrumentId): GainNode {
    let g = this.channels.get(id);
    if (g) return g;
    const c = this.mixer.ctx, d = INSTRUMENTS[id], pan = c.createStereoPanner(), send = c.createGain();
    g = c.createGain();
    g.gain.value = d.volume; pan.pan.value = d.pan ?? 0; send.gain.value = d.wet;
    g.connect(pan).connect(this.out); pan.connect(send).connect(this.wet);
    this.channels.set(id, g);
    return g;
  }
}

/** Conducts: keeps the current mood written ahead of time and hands over to the next one on a beat. */
export class Music {
  private decks: Deck[] = [];
  private wanted: MusicMood | null = null;
  private heat = CALM;
  /** Where each mood left off, so returning to it does not start the same piece again. */
  private memory = new Map<MusicMood, number>();

  constructor(private mixer: Mixer, private orchestra: Orchestra) {}

  get mood() { return this.wanted; }

  play(mood: MusicMood) {
    if (mood === this.wanted) return;
    this.wanted = mood;
    this.heat = CALM;
    this.orchestra.order(SCORE[mood].band, true);
    this.mixer.setSpace(SCORE[mood].space);
  }
  intensity(v: number) { this.heat = Math.min(1, Math.max(0, v)); }

  update() {
    const now = this.mixer.ctx.currentTime, current = this.decks.at(-1);
    if (this.wanted && current?.mood !== this.wanted && this.orchestra.ready(SCORE[this.wanted].band)) this.hand(this.wanted, current, now);
    this.decks = this.decks.filter((d) => { if (d.ends > now) return true; d.dispose(); return false; });
    for (const d of this.decks) d.write(now + AHEAD, this.heat);
  }

  private hand(mood: MusicMood, from: Deck | undefined, now: number) {
    const track = SCORE[mood];
    let begin = now + 0.08;
    if (from) {
      const beat = from.beatAfter(begin);
      if (beat - now < 1.3) begin = beat;
      from.close(begin, from.track.leave);
      this.memory.set(from.mood, from.bar);
    }
    // Never more than two moods fading at once, however fast the game changes its mind.
    while (this.decks.length > 2) this.decks.shift()!.dispose();
    const left = this.memory.get(mood) ?? 0, bar = track.resume ? Math.ceil(left / track.resume) * track.resume : 0;
    this.decks.push(new Deck(this.mixer, this.orchestra, mood, track, begin, bar));
  }
}
