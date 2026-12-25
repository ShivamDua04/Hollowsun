import { random, space } from './dsp';

/** Where sounds happen: under the sky, between stone walls, or in a vast hall. */
export type Space = 'open' | 'stone' | 'hall';
const SPACES: Record<Space, Parameters<typeof space>[0]> = {
  open: { seconds: 1.6, pre: 0.045, high: 4200, low: 500, early: 0.15, rise: 0.05 },
  stone: { seconds: 1.5, pre: 0.012, high: 6500, low: 900, early: 0.9 },
  hall: { seconds: 4.2, pre: 0.028, high: 7500, low: 1100, early: 0.35, rise: 0.02 },
};
const SPACE_LEVEL: Record<Space, number> = { open: 0.55, stone: 0.75, hall: 0.9 };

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
 * sfx ──────────┬─ gate ─ glue ─ limiter ─ ceiling ─ out
 * music ─ duck ─┤          │
 * reverbs ──────┘   front ─┘   (`front` skips the gate, so the nuke is heard while the world is silent)
 */
export class Mixer {
  readonly sfx: GainNode; readonly sfxWet: GainNode;
  readonly music: GainNode; readonly musicWet: GainNode;
  readonly front: GainNode;
  readonly out: GainNode;
  private gate: GainNode;
  private ducks: GainNode[];
  private rooms = {} as Record<Space, GainNode>;
  private room: Space = 'open';

  constructor(readonly ctx: BaseAudioContext) {
    const gain = (v: number, ...to: AudioNode[]) => { const g = ctx.createGain(); g.gain.value = v; to.forEach((n) => g.connect(n)); return g; };
    this.out = gain(1, ctx.destination);
    // The shaper's input range is -1..1, so scale the ±4 it covers down and back.
    const clip = ctx.createWaveShaper(); clip.curve = ceiling(); clip.connect(this.out);
    const limiter = this.squash(-4, 20, 0.001, 0.12, 2); limiter.connect(gain(0.25, clip));
    const glue = this.squash(-20, 2, 0.02, 0.25, 12); glue.connect(gain(0.62, limiter));
    this.gate = gain(1, glue);
    this.front = gain(0, glue);
    const rnd = random(99);
    for (const k of Object.keys(SPACES) as Space[]) {
      const verb = ctx.createConvolver();
      verb.buffer = space(SPACES[k], rnd);
      verb.connect(gain(SPACE_LEVEL[k], this.gate));
      this.rooms[k] = gain(k === this.room ? 1 : 0, verb);
    }
    this.sfx = gain(0, this.gate);
    this.sfxWet = gain(0, ...Object.values(this.rooms));
    const hall = ctx.createConvolver();
    hall.buffer = space(SPACES.hall, random(7));
    hall.connect(gain(SPACE_LEVEL.hall, this.gate));
    // Laptop speakers have no bottom octave: give the music some air instead of more weight.
    const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = 130; low.gain.value = -3.5;
    high.type = 'highshelf'; high.frequency.value = 3600; high.gain.value = 5;
    low.connect(high).connect(this.gate);
    this.ducks = [gain(1, low), gain(1, hall)];
    this.music = gain(0, this.ducks[0]);
    this.musicWet = gain(0, this.ducks[1]);
  }

  private squash(threshold: number, ratio: number, attack: number, release: number, knee: number) {
    const c = this.ctx.createDynamicsCompressor();
    c.threshold.value = threshold; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release; c.knee.value = knee;
    return c;
  }

  /** Squared, so the slider feels even to the ear. */
  setSfx(v: number) { for (const g of [this.sfx, this.sfxWet, this.front]) g.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.02); }
  setMusic(v: number) { for (const g of [this.music, this.musicWet]) g.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.02); }

  setSpace(s: Space) {
    this.room = s;
    for (const k of Object.keys(this.rooms) as Space[]) this.rooms[k].gain.setTargetAtTime(k === s ? 1 : 0, this.ctx.currentTime, 0.4);
  }

  /** Pushes the music down to `level` and lets it swell back after `hold` seconds. */
  duck(level: number, hold: number, back = 0.35, at = this.ctx.currentTime) {
    for (const { gain } of this.ducks) {
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(level, at, 0.018);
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
