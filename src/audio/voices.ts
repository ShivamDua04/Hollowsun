import type * as THREE from 'three';

/** How one sound sits in the mix. */
export interface Mix {
  /** Send to the reverb, 0..1. */
  wet: number;
  /** How far it carries. 1 is a footstep to a clash of swords, 3 is a boss. */
  reach: number;
  /** Most copies at once, and the shortest time between two starts. */
  cap: number; gap: number;
  /** Random pitch spread, as a fraction. */
  spread: number;
}
export interface Shot { name: string; buffer: AudioBuffer; mix: Mix; volume: number; pitch: number; at: THREE.Vector3 | null }

/**
 * How much sound may start at once before more of it only makes mush. Recent starts add their volume here and
 * fade over `LOAD_TIME`; past `LOAD`, new sounds come in quieter, so twelve raiders hitting a wall read as one crowd.
 */
const LOAD = 2.6, LOAD_TIME = 0.14;

/** One reusable channel: source, distance filter, volume, pan and reverb send. */
class Strip {
  readonly filter: BiquadFilterNode; readonly gain: GainNode; readonly pan: StereoPannerNode; readonly send: GainNode;
  source: AudioBufferSourceNode | null = null;
  name = ''; volume = 0; start = 0; until = 0; mix: Mix | null = null;
  /** World position, valid when `placed`. */
  x = 0; y = 0; z = 0; placed = false;

  constructor(ctx: BaseAudioContext, dry: AudioNode, wet: AudioNode | null) {
    this.filter = ctx.createBiquadFilter(); this.gain = ctx.createGain(); this.pan = ctx.createStereoPanner(); this.send = ctx.createGain();
    this.filter.type = 'lowpass'; this.filter.Q.value = 0.4;
    this.filter.connect(this.gain); this.gain.connect(this.pan).connect(dry);
    if (wet) this.gain.connect(this.send).connect(wet);
  }
}

/** Plays rendered sounds in the world: distance, direction, voice limits and stealing. One per bus. */
export class Voices {
  private strips: Strip[];
  /** The nuke gets a channel of its own that ignores the silence it creates. */
  private front: Strip | null;
  private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  private lastStart = new Map<string, number>();
  private load = 0; private loadAt = 0;
  /** Counted since the start, for tests and for anyone tuning the mix. */
  readonly stats = { started: 0, refused: 0, softened: 0 };

  constructor(private ctx: BaseAudioContext, dry: AudioNode, wet: AudioNode | null, count: number, front: AudioNode | null = null) {
    this.strips = Array.from({ length: count }, () => new Strip(ctx, dry, wet));
    this.front = front ? new Strip(ctx, front, front) : null;
  }

  /** Channels sounding right now. */
  get busy() { const now = this.ctx.currentTime; return this.strips.reduce((n, s) => n + (s.source && s.until > now ? 1 : 0), 0); }

  listen(p: THREE.Vector3, yaw: number) {
    const e = this.ear, now = this.ctx.currentTime;
    e.x = p.x; e.y = p.y; e.z = p.z; e.rx = Math.cos(yaw); e.rz = -Math.sin(yaw);
    // Only long sounds are worth steering while they play.
    for (const s of this.strips) if (s.placed && s.until - now > 0.25 && now - s.start > 0.05) this.steer(s, now, 0.06);
  }

  /** Returns false if the sound was too far away or one too many. */
  play(o: Shot, front = false): boolean {
    const now = this.ctx.currentTime, { mix } = o;
    if (now - (this.lastStart.get(o.name) ?? -9) < mix.gap || (o.at && this.distance(o.at.x, o.at.y, o.at.z) > 55 * mix.reach)) { this.stats.refused++; return false; }
    const s = (front && this.front) || this.pick(o.name, mix.cap, now), busy = s.source !== null && s.until > now;
    // A few milliseconds of looseness, so that hits in the same frame do not land as one flammed click.
    const at = (busy ? now + 0.008 : now) + (mix.spread > 0 ? Math.random() * 0.006 : 0), g = s.gain.gain;
    if (busy) { g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.0018); s.source!.stop(at); }
    this.lastStart.set(o.name, now);
    this.load = this.load * Math.exp(-(now - this.loadAt) / LOAD_TIME) + o.volume;
    this.loadAt = now;
    const crowd = this.load > LOAD ? Math.sqrt(LOAD / this.load) : 1;
    if (crowd < 1) this.stats.softened++;
    this.stats.started++;

    const src = this.ctx.createBufferSource(), rate = o.pitch * (1 + (Math.random() * 2 - 1) * mix.spread);
    src.buffer = o.buffer; src.playbackRate.value = rate;
    src.connect(s.filter);
    src.onended = () => { src.disconnect(); if (s.source === src) s.source = null; };
    src.start(at);
    s.source = src; s.name = o.name; s.mix = mix; s.volume = o.volume * crowd; s.start = at; s.until = at + o.buffer.duration / rate;
    s.placed = !!o.at;
    if (o.at) { s.x = o.at.x; s.y = o.at.y; s.z = o.at.z; }
    if (!busy) g.cancelScheduledValues(now);
    this.steer(s, at, 0);
    return true;
  }

  /** Close enough to matter. Sounds without a place always are. */
  near(at: THREE.Vector3 | null, reach: number) { return !at || this.distance(at.x, at.y, at.z) < 12 * reach; }

  /** Fades out every copy of a sound near `at` (or everywhere). */
  release(name: string, at: THREE.Vector3 | null, seconds: number) {
    const now = this.ctx.currentTime;
    for (const s of this.strips) {
      if (s.name !== name || !s.source || s.until <= now) continue;
      if (at && s.placed && Math.hypot(at.x - s.x, at.y - s.y, at.z - s.z) > 6) continue;
      s.gain.gain.cancelScheduledValues(now);
      s.gain.gain.setTargetAtTime(0, now, seconds / 4);
      s.source.stop(now + seconds);
      s.placed = false;
      s.until = now + seconds;
    }
  }

  /** A free channel, else the oldest copy of the same sound, else whatever is quietest and nearest its end. */
  private pick(name: string, cap: number, now: number): Strip {
    let free: Strip | null = null, same = 0, oldest: Strip | null = null, weak = this.strips[0], least = Infinity;
    for (const s of this.strips) {
      const left = s.source ? s.until - now : 0;
      if (left <= 0) { free ??= s; continue; }
      if (s.name === name) { same++; if (!oldest || s.start < oldest.start) oldest = s; }
      const worth = s.volume * Math.min(1, left) * s.mix!.reach;
      if (worth < least) { least = worth; weak = s; }
    }
    return same >= cap ? oldest! : free ?? weak;
  }

  private distance(x: number, y: number, z: number) { return Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z); }

  /** Sets volume, tone, pan and reverb from where the sound is. */
  private steer(s: Strip, t: number, glide: number) {
    const mix = s.mix!, set = (p: AudioParam, v: number) => { if (glide) p.setTargetAtTime(v, t, glide); else p.setValueAtTime(v, t); };
    let volume = s.volume, cut = 20000, pan = 0, wet = mix.wet;
    if (s.placed) {
      const e = this.ear, dx = s.x - e.x, dz = s.z - e.z, d = this.distance(s.x, s.y, s.z);
      const side = (dx * e.rx + dz * e.rz) / Math.max(d, 0.001), ahead = (dx * e.rz - dz * e.rx) / Math.max(d, 0.001);
      volume /= 1 + (d / (8 * mix.reach)) ** 1.7;
      // Air dulls distant sounds, the head dulls those behind.
      cut = Math.max(600, 20000 * Math.exp(-d / (24 * mix.reach)) * (ahead < 0 ? 1 + ahead * 0.45 : 1));
      pan = side * 0.85 * Math.min(1, d / 2.5);
      wet = Math.min(1.4, mix.wet * (1 + d / (12 * mix.reach)));
    }
    set(s.gain.gain, volume); set(s.filter.frequency, cut); set(s.pan.pan, pan); set(s.send.gain, wet);
  }
}
