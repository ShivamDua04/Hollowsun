import type * as THREE from 'three';
import type { AudioApi, BlockSound as SoundKind, MusicMood, SfxName } from '../core/contract';

/** All sound effects are synthesised, so the game ships no audio files. */
interface Voice { freq: number; q: number; decay: number; gain: number; grains: number; tone?: number }
const VOICES: Record<SoundKind, Voice> = {
  grass: { freq: 1500, q: 0.7, decay: 0.07, gain: 0.5, grains: 4 },
  stone: { freq: 900, q: 1.6, decay: 0.05, gain: 0.85, grains: 2, tone: 170 },
  wood: { freq: 520, q: 2.4, decay: 0.06, gain: 1.0, grains: 2, tone: 125 },
  sand: { freq: 2600, q: 0.5, decay: 0.09, gain: 0.32, grains: 4 },
  snow: { freq: 3400, q: 0.9, decay: 0.06, gain: 0.36, grains: 5 },
  glass: { freq: 3600, q: 5, decay: 0.09, gain: 0.7, grains: 3, tone: 1900 },
  cloth: { freq: 700, q: 0.6, decay: 0.06, gain: 0.45, grains: 2 },
};

/** STUB: block sounds work, everything else is a simple blip. Owned by the audio agent. */
export class Sound implements AudioApi {
  setMusicVolume(_v: number) {}
  music(_m: MusicMood) {}
  intensity(_v: number) {}
  update(_dt: number, _at: THREE.Vector3, _yaw: number) {}
  sfx(name: SfxName, o: { at?: THREE.Vector3; volume?: number; pitch?: number } = {}) {
    if (name === 'click') return this.click();
    if (this.ctx) this.burst(this.ctx.currentTime, 700 * (o.pitch ?? 1), 0.8, 0.12, 0.3 * (o.volume ?? 1));
  }
  volume = 0.7;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;

  /** Must be called from a click or key press. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain();
    const limiter = c.createDynamicsCompressor();
    this.out.connect(limiter).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.setVolume(this.volume);
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.out.gain.value = v * v;
  }

  private burst(at: number, freq: number, q: number, decay: number, gain: number) {
    const c = this.ctx!;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, at + decay + 0.01);
    src.connect(f).connect(g).connect(this.out);
    src.start(at, Math.random() * 0.8, decay + 0.05);
  }

  private tone(at: number, from: number, to: number, decay: number, gain: number, type: OscillatorType = 'sine') {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + decay);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + decay);
    o.connect(g).connect(this.out);
    o.start(at); o.stop(at + decay + 0.02);
  }

  private hit(kind: SoundKind, loud: number, pitch: number, length: number) {
    if (!this.ctx) return;
    const v = VOICES[kind], t = this.ctx.currentTime, p = pitch * (0.9 + Math.random() * 0.2);
    for (let i = 0; i < v.grains; i++) {
      this.burst(t + i * 0.022 * length * (0.6 + Math.random() * 0.8), v.freq * p * (0.8 + Math.random() * 0.4), v.q, v.decay * length, v.gain * loud * (1 - i * 0.14));
    }
    if (v.tone) this.tone(t, v.tone * p, v.tone * p * 0.6, 0.07 * length, loud * 0.35, 'triangle');
  }

  step(k: SoundKind) { this.hit(k, 0.2, 0.9, 0.9); }
  dig(k: SoundKind) { this.hit(k, 0.3, 0.75, 0.8); }
  break(k: SoundKind) { this.hit(k, 0.85, 0.95, 1.7); }
  place(k: SoundKind) { this.hit(k, 0.7, 0.72, 1.1); }
  land(k: SoundKind, speed: number) { this.hit(k, Math.min(0.9, speed * 0.045), 0.65, 1.3); }
  splash(speed: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = Math.min(0.8, speed * 0.06);
    for (let i = 0; i < 5; i++) this.burst(t + i * 0.035, 900 + Math.random() * 1400, 0.6, 0.22, g * (1 - i * 0.15));
  }
  click() { if (this.ctx) this.tone(this.ctx.currentTime, 620, 480, 0.045, 0.16, 'square'); }
}
