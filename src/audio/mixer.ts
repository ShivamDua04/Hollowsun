import { random, space } from './dsp';

/** Where sounds happen: under the sky, between stone walls, or in a vast hall. */
export type Space = 'open' | 'stone' | 'hall';
const SPACES: Record<Space, Parameters<typeof space>[0]> = {
  open: { seconds: 1.6, pre: 0.045, high: 4200, low: 500, early: 0.15, rise: 0.05 },
  stone: { seconds: 1.5, pre: 0.012, high: 6500, low: 900, early: 0.9 },
  hall: { seconds: 4.2, pre: 0.028, high: 7500, low: 1100, early: 0.35, rise: 0.02 },
};
const SPACE_LEVEL: Record<Space, number> = { open: 0.55, stone: 0.75, hall: 0.9 };

/** What the world is doing to everything that is not an effect: talking over it, or stopped. */
export type Hold = 'none' | 'dialogue' | 'paused';
/** [music, ambience, music low-pass] for each hold. */
const HOLDS: Record<Hold, [number, number, number]> = { none: [1, 1, 20000], dialogue: [0.5, 0.55, 20000], paused: [0.42, 0.3, 900] };

/** Leaves everything below 0.75 untouched and bends the rest so that it can never pass 0.99. */
function ceiling() {
  const c = new Float32Array(4097), knee = 0.75, room = 0.24;
  for (let i = 0; i < c.length; i++) {
    const x = (i / 2048 - 1) * 4, a = Math.abs(x);
    c[i] = a < knee ? x : Math.sign(x) * (knee + room * Math.tanh((a - knee) / room));
  }
  return c;
}

/**
 * Four buses, each on its own slider, meet in one chain that nothing can get out of too loud:
 *
 * effects ───────────────┬─ gate ─ glue ─ limiter ─ ceiling ─ master ─ out
 * ambience ── hold ──────┤          │
 * music ─ duck ─ hold ───┤   ui ────┤   (ui and `front` skip the gate, so they are heard while the world is silent)
 * reverbs ───────────────┘   front ─┘
 */
export class Mixer {
  readonly sfx: GainNode; readonly sfxWet: GainNode;
  readonly ambience: GainNode; readonly ambienceWet: GainNode;
  readonly music: GainNode; readonly musicWet: GainNode;
  readonly ui: GainNode;
  readonly front: GainNode;
  readonly out: GainNode;
  /** Just before the ceiling, where a level above 1 would mean the ceiling is working. */
  readonly beforeCeiling: GainNode;
  private gate: GainNode;
  private under: BiquadFilterNode; private wet = false;
  private ducks: GainNode[];
  private ambienceDuck: GainNode;
  private holds: { music: GainNode; ambience: GainNode; muffle: BiquadFilterNode };
  private rooms = {} as Record<Space, GainNode>;
  private room: Space = 'open';
  private hold: Hold = 'none';
  /** Slider positions, 0..1. */
  readonly levels = { master: 0.8, music: 0.7, effects: 0.9, ambience: 0.7 };

  constructor(readonly ctx: BaseAudioContext) {
    const gain = (v: number, ...to: AudioNode[]) => { const g = ctx.createGain(); g.gain.value = v; to.forEach((n) => g.connect(n)); return g; };
    this.out = gain(0, ctx.destination);
    // The shaper's input range is -1..1, so scale the ±4 it covers down and back.
    const clip = ctx.createWaveShaper(); clip.curve = ceiling(); clip.connect(this.out);
    this.beforeCeiling = gain(1, gain(0.25, clip));
    const limiter = this.squash(-4, 20, 0.001, 0.12, 2); limiter.connect(this.beforeCeiling);
    const glue = this.squash(-20, 2, 0.02, 0.25, 12); glue.connect(gain(0.8, limiter));
    // Under water, the world goes thick and far away. Menus and voices do not.
    this.under = ctx.createBiquadFilter(); this.under.type = 'lowpass'; this.under.frequency.value = 20000; this.under.Q.value = 0.7; this.under.connect(glue);
    this.gate = gain(1, this.under);
    this.front = gain(0, glue);
    this.ui = gain(0, glue);
    const rnd = random(99);
    for (const k of Object.keys(SPACES) as Space[]) {
      const verb = ctx.createConvolver();
      verb.buffer = space(SPACES[k], rnd);
      verb.connect(gain(SPACE_LEVEL[k], this.gate));
      this.rooms[k] = gain(k === this.room ? 1 : 0, verb);
    }
    this.sfx = gain(0, this.gate);
    this.sfxWet = gain(0, ...Object.values(this.rooms));

    const ambienceHold = gain(1, this.gate);
    this.ambienceDuck = gain(1, ambienceHold);
    this.ambience = gain(0, this.ambienceDuck);
    this.ambienceWet = gain(0, ...Object.values(this.rooms));

    const muffle = ctx.createBiquadFilter(), musicHold = gain(1, this.gate);
    muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.Q.value = 0.5; muffle.connect(musicHold);
    this.holds = { music: musicHold, ambience: ambienceHold, muffle };
    const hall = ctx.createConvolver();
    hall.buffer = space(SPACES.hall, random(7));
    hall.connect(gain(SPACE_LEVEL.hall, muffle));
    // Laptop speakers have no bottom octave: give the music some air instead of more weight.
    const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = 130; low.gain.value = -3.5;
    high.type = 'highshelf'; high.frequency.value = 3600; high.gain.value = 5;
    low.connect(high).connect(muffle);
    this.ducks = [gain(1, low), gain(1, hall)];
    this.music = gain(0, this.ducks[0]);
    this.musicWet = gain(0, this.ducks[1]);
  }

  private squash(threshold: number, ratio: number, attack: number, release: number, knee: number) {
    const c = this.ctx.createDynamicsCompressor();
    c.threshold.value = threshold; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release; c.knee.value = knee;
    return c;
  }

  /** Sliders are squared, so they feel even to the ear. */
  set(bus: keyof Mixer['levels'], v: number) {
    this.levels[bus] = Math.min(1, Math.max(0, v));
    const k = this.levels[bus] ** 2, to = bus === 'master' ? [this.out] : bus === 'music' ? [this.music, this.musicWet]
      : bus === 'ambience' ? [this.ambience, this.ambienceWet] : [this.sfx, this.sfxWet, this.front, this.ui];
    for (const g of to) g.gain.setTargetAtTime(k, this.ctx.currentTime, 0.02);
  }

  setSpace(s: Space) {
    if (s === this.room) return;
    this.room = s;
    for (const k of Object.keys(this.rooms) as Space[]) this.rooms[k].gain.setTargetAtTime(k === s ? 1 : 0, this.ctx.currentTime, 0.6);
  }
  get space() { return this.room; }

  setUnder(on: boolean) {
    if (on === this.wet) return;
    this.wet = on;
    this.under.frequency.setTargetAtTime(on ? 650 : 20000, this.ctx.currentTime, 0.08);
  }

  /** Talking pulls the music and the wind back; a pause muffles them, as if heard through a door. */
  setHold(h: Hold) {
    if (h === this.hold) return;
    this.hold = h;
    const [music, ambience, cut] = HOLDS[h], now = this.ctx.currentTime;
    this.holds.music.gain.setTargetAtTime(music, now, 0.35);
    this.holds.ambience.gain.setTargetAtTime(ambience, now, 0.35);
    this.holds.muffle.frequency.setTargetAtTime(cut, now, 0.25);
  }

  /** Pushes the music down to `level` and lets it swell back after `hold` seconds. The ambience gives way a little too. */
  duck(level: number, hold: number, back = 0.35, at = this.ctx.currentTime) {
    for (const { gain } of [...this.ducks, this.ambienceDuck]) {
      const to = gain === this.ambienceDuck.gain ? 0.4 + level * 0.6 : level;
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(to, at, 0.018);
      gain.setTargetAtTime(1, at + hold, back);
    }
  }

  /** Sucks all other sound out of the world for a while. */
  vacuum(from: number, until: number, at = this.ctx.currentTime) {
    const g = this.gate.gain;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(0, at + from, 0.09);
    g.setTargetAtTime(1, at + until, 0.5);
  }
}
