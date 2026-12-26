import type { Bakery } from '../bakery';
import type { Mixer } from '../mixer';
import type { AmbientName } from '../sfx';
import { bakeLoops, type LoopName } from './loops';
import type { Surroundings } from './surroundings';

type Spot = { x: number; y: number; z: number };
/** Plays a one-shot of the world at a place. */
export type Play = (id: AmbientName, at: Spot, volume: number) => void;

/** One looping bed with its own level, tone and direction. Built once, steered for ever. */
class Bed {
  readonly gain: GainNode; readonly tone: BiquadFilterNode; readonly pan: StereoPannerNode; readonly send: GainNode;
  private level = -1; private cut = -1; private side = 0;

  constructor(private ctx: BaseAudioContext, buffer: AudioBuffer, dry: AudioNode, wet: AudioNode, wetness: number) {
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = 0.5; this.tone.frequency.value = 20000;
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    this.send = ctx.createGain(); this.send.gain.value = wetness;
    src.connect(this.tone).connect(this.gain).connect(this.pan).connect(dry);
    this.gain.connect(this.send).connect(wet);
    src.start(ctx.currentTime, Math.random() * buffer.duration);
  }

  /** Glides to a level, a low-pass and a side. Changes too small to hear are not sent to the audio thread. */
  steer(level: number, cut: number, side: number, glide: number) {
    const now = this.ctx.currentTime;
    if (Math.abs(level - this.level) > 0.004) { this.level = level; this.gain.gain.setTargetAtTime(level, now, glide); }
    if (Math.abs(cut - this.cut) > this.cut * 0.03) { this.cut = cut; this.tone.frequency.setTargetAtTime(cut, now, glide); }
    if (Math.abs(side - this.side) > 0.03) { this.side = side; this.pan.pan.setTargetAtTime(side, now, 0.12); }
  }
}

/** Seconds between two of each kind of one-shot, as [shortest, longest]. */
const EVERY: Record<'creak' | 'bell' | 'drip' | 'howl' | 'gust' | 'pop', [number, number]> = {
  creak: [7, 18], bell: [18, 38], drip: [1.2, 4.5], howl: [24, 60], gust: [6, 15], pop: [0.6, 2.4],
};
const WETNESS: Record<LoopName, number> = { wind: 0.25, cave: 0.6, water: 0.3, hearth: 0.2, grave: 0.4 };

/**
 * The sound of the place: wind that grows with height and open sky, the air of caves, water nearby, a fire at home,
 * your grave still burning, and now and then something else: a beam creaking, a drop, the Lantern's bell, a howl.
 * Nothing lives at night here. There are no insects.
 */
export class Atmosphere {
  private beds = new Map<LoopName, Bed>();
  private timers = { creak: 5, bell: 6, drip: 1, howl: 20, gust: 4, pop: 0.5 };
  private gust = 0; private gustTo = 0; private gustClock = 0;

  constructor(mixer: Mixer, bakery: Bakery, private play: Play) {
    bakeLoops(bakery, (name, b) => this.beds.set(name, new Bed(mixer.ctx, b, mixer.ambience, mixer.ambienceWet, WETNESS[name])));
  }

  /** `dt` is game time, so nothing new happens while the game is paused; the beds keep breathing under the pause. */
  update(dt: number, s: Surroundings) {
    const ear = s.ear, open = s.exposure * (1 - s.enclosed), high = s.height;
    // Gusts come and go on top of the steady wind, more of them the higher and more exposed you are.
    if ((this.gustClock -= dt) <= 0) { this.gustClock = 2 + Math.random() * 5; this.gustTo = Math.random() ** 2; }
    this.gust += (this.gustTo - this.gust) * Math.min(1, dt * 0.5);
    const wind = s.under ? 0 : (0.12 + 0.88 * open) * (0.35 + 0.65 * high) * (1 + this.gust * 0.5);
    this.bed('wind', Math.min(1.2, wind), 500 + 4500 * open * (0.4 + 0.6 * high), 0);
    this.bed('cave', s.under ? 0 : s.enclosed * 0.9, 1500, 0);
    this.place('water', s.water, ear, 14, 0.9);
    this.place('hearth', s.hearth, ear, 16, 1);
    this.place('grave', s.grave, ear, 20, 0.8);
    if (dt <= 0) return;

    const near = (r0: number, r1: number) => around(ear, r0, r1);
    if (this.due('creak', dt) && (s.enclosed > 0.5 || s.sanctuary || s.hearth)) this.play('amb-creak', near(4, 10), 0.8);
    if (this.due('drip', dt) && (s.enclosed > 0.6 || s.dungeon)) this.play('amb-drip', near(2, 9), 0.7);
    if (this.due('bell', dt) && s.lantern && s.lanternDistance > 30 && s.lanternDistance < 160) this.play('amb-bell', s.lantern, 1);
    if (this.due('howl', dt) && s.night && !s.sanctuary && !s.dungeon && s.enclosed < 0.3) this.play('amb-howl', near(45, 70), 1);
    if (this.due('gust', dt) && open > 0.6 && high > 0.5) this.play('amb-gust', near(5, 8), 0.5 + 0.5 * high);
    if (this.due('pop', dt) && s.hearth && dist(ear, s.hearth) < 9) this.play('amb-pop', s.hearth, 0.7);
  }

  private due(k: keyof Atmosphere['timers'], dt: number) {
    if ((this.timers[k] -= dt) > 0) return false;
    const [a, b] = EVERY[k];
    this.timers[k] = a + Math.random() * (b - a);
    return true;
  }

  private bed(name: LoopName, level: number, cut: number, side: number) { this.beds.get(name)?.steer(level, cut, side, 0.8); }

  /** A bed that comes from somewhere: louder and brighter close by, from the side it is on. */
  private place(name: LoopName, at: Spot | null, ear: Surroundings['ear'], reach: number, volume: number) {
    if (!at) { this.bed(name, 0, 2000, 0); return; }
    const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, at.y - ear.y, dz), k = Math.max(0, 1 - d / reach);
    const side = d > 0.5 ? ((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d) * 0.8 : 0;
    this.beds.get(name)?.steer(volume * k * k, 1200 + 12000 * k, side, 0.5);
  }
}

const dist = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const _spot = { x: 0, y: 0, z: 0 };
/** A random place between `r0` and `r1` metres away, around head height. Reused: copy it if it must last. */
function around(ear: Spot, r0: number, r1: number): Spot {
  const a = Math.random() * Math.PI * 2, r = r0 + Math.random() * (r1 - r0);
  _spot.x = ear.x + Math.cos(a) * r; _spot.y = ear.y + Math.random() * 3 - 1; _spot.z = ear.z + Math.sin(a) * r;
  return _spot;
}
