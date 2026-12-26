import * as THREE from 'three';
import type { AudioApi, BlockSound, Ctx, MusicMood, SfxName } from '../core/contract';
import { Atmosphere } from './atmosphere/atmosphere';
import { Senses } from './atmosphere/surroundings';
import { Bakery } from './bakery';
import { Director } from './director';
import { RATE } from './dsp';
import { Mixer } from './mixer';
import { Music } from './music/engine';
import { Orchestra } from './music/instruments';
import { SCORE } from './music/tracks';
import { SfxBank } from './sfx/bank';
import { FIRST, NUKE_BLAST, RECIPES, SFX_NAMES, type GroundName, type SoundId } from './sfx';
import type { Bus } from './sfx/recipe';
import { Voices } from './voices';

/** Rites that end a charge: whatever was being gathered is let go. */
const RELEASES = new Set<SoundId>(['cleave', 'thunder', 'zap', 'fire', 'explosion', 'nuke', 'ice', 'shatter', 'void', 'blood', 'domain', 'swingHeavy', 'dash', 'hurt', 'death', 'execute', 'chainThrow', 'parry']);
const CHARGES: SoundId[] = ['charge', 'heavyCharge'];
/** A sound that is not rendered yet may still play if it is ready within this many seconds. */
const PATIENCE = 0.18;
/** Channels per bus. The world gets most; a raid of twelve still leaves room for the player's own blade. */
const CHANNELS: Record<Bus, number> = { world: 24, ui: 6, ambience: 8 };
type Options = { at?: THREE.Vector3; volume?: number; pitch?: number };

/**
 * All sound in the game. Nothing is recorded: effects and instruments are synthesised once,
 * in the background, and played from memory; the music is written bar by bar as you play,
 * and follows the game by itself (see Director).
 */
export class Sound implements AudioApi {
  private ctx: AudioContext | null = null;
  private mixer!: Mixer;
  private voices!: Record<Bus, Voices>;
  private conductor!: Music;
  private director!: Director;
  private atmosphere!: Atmosphere;
  private senses: Senses;
  // Rendering needs no permission, so it starts behind the title screen and is mostly done by the first click.
  private bakery = new Bakery();
  private bank = new SfxBank(this.bakery);
  private orchestra = new Orchestra(this.bakery);
  private levels = { master: 0.8, music: 0.7, effects: 0.9, ambience: 0.7 };
  /** Asked for before the browser allowed sound. */
  private mood: MusicMood | null = null;
  private spot = new THREE.Vector3();
  /** Milliseconds after the page opened at which each group of sounds could first be heard, for tests. */
  readonly readiness: Record<'first' | 'title' | 'explore' | 'all', number> = { first: 0, title: 0, explore: 0, all: 0 };
  /** Every name `sfx` accepts. */
  readonly ids = SFX_NAMES;

  constructor(private game: Ctx) {
    this.senses = new Senses(game);
    this.orchestra.order(SCORE.title.band, true);
    for (const m of ['explore', 'night', 'combat', 'sanctuary', 'dungeon'] as const) this.orchestra.order(SCORE[m].band);
    // The rest of the orchestra, in the order the story needs it.
    for (const t of Object.values(SCORE)) this.orchestra.order(t.band);
  }

  /** Must be called from a click or key press. Later calls wake the sound up if the browser has paused it. */
  start() {
    if (this.ctx) { this.wake(); return; }
    const ctx = this.ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
    const m = this.mixer = new Mixer(ctx);
    this.voices = { world: new Voices(ctx, m.sfx, m.sfxWet, CHANNELS.world, m.front), ui: new Voices(ctx, m.ui, null, CHANNELS.ui), ambience: new Voices(ctx, m.ambience, m.ambienceWet, CHANNELS.ambience) };
    this.conductor = new Music(m, this.orchestra);
    this.director = new Director(this.game, this.conductor, m, (name, o) => this.sfx(name, o));
    this.atmosphere = new Atmosphere(m, this.bakery, (id, at, volume) => this.play(id, { at: this.spot.set(at.x, at.y, at.z), volume }));
    for (const [k, v] of Object.entries(this.levels) as [keyof Sound['levels'], number][]) m.set(k, v);
    if (this.mood) this.director.ask(this.mood);
    // Frames stop while the tab is hidden, so stop the clock too: the music resumes on the very next sample.
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else this.wake(); });
    this.wake();
  }
  private wake() { if (this.ctx && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); }

  setVolume(v: number) { this.level('master', v); }
  setMusicVolume(v: number) { this.level('music', v); }
  setEffectsVolume(v: number) { this.level('effects', v); }
  setAmbienceVolume(v: number) { this.level('ambience', v); }
  private level(bus: keyof Sound['levels'], v: number) { this.levels[bus] = v; if (this.ctx) this.mixer.set(bus, v); }

  sfx(name: SfxName, o: Options = {}) {
    if (!this.ctx) return;
    if (RELEASES.has(name)) for (const c of CHARGES) this.voices.world.release(c, o.at ?? null, 0.09);
    this.play(name, o);
  }

  music(mood: MusicMood) { this.mood = mood; if (this.ctx) this.director.ask(mood); }
  /** Goes back to a calm 0.35 whenever the mood changes, so call it after `music`. */
  intensity(v: number) { if (this.ctx) this.conductor.intensity(v); }

  step(k: BlockSound) { this.ground(`soft-${k}`, 0.24, 0.92); }
  dig(k: BlockSound) { this.ground(`soft-${k}`, 0.36, 0.78); }
  break(k: BlockSound) { this.ground(`hard-${k}`, 1, 1); }
  place(k: BlockSound) { this.ground(`soft-${k}`, 0.85, 0.74); }
  land(k: BlockSound, speed: number) { this.ground(`hard-${k}`, Math.min(1, speed * 0.05), 0.68); }
  splash(speed: number) { this.ground('splash', Math.min(1, speed * 0.075), 1); }

  /** `dt` here is real time: the sound keeps breathing under a pause, it just stops having new things to say. */
  update(real: number, listener: THREE.Vector3, yaw: number) {
    this.bakery.pump();
    if (!this.readiness.all) this.measure();
    if (!this.ctx) return;
    for (const v of Object.values(this.voices)) v.listen(listener, yaw);
    if (this.ctx.state !== 'running') return;
    this.senses.update(real, listener, yaw);
    const s = this.senses.now, playing = this.game.ui.screen === 'play';
    this.director.update(real, s);
    this.atmosphere.update(playing ? real : 0, s);
    this.conductor.update();
  }

  /** For tests and tuning: what is playing and how loud. */
  get probe() {
    if (!this.ctx) return null;
    return { music: this.conductor.state, levels: { ...this.mixer.levels }, voices: Object.fromEntries(Object.entries(this.voices).map(([k, v]) => [k, { busy: v.busy, ...v.stats }])), mixer: this.mixer, context: this.ctx };
  }

  private measure() {
    const r = this.readiness, now = Math.round(performance.now());
    if (!r.first && this.bank.ready(FIRST)) r.first = now;
    if (!r.title && this.orchestra.ready(SCORE.title.band)) r.title = now;
    if (!r.explore && this.orchestra.ready(SCORE.explore.band)) r.explore = now;
    if (this.bakery.idle) r.all = now;
  }

  private ground(id: GroundName, volume: number, pitch: number) { if (this.ctx) this.play(id, { volume, pitch }); }

  private play(id: SoundId, { at, volume = 1, pitch = 1 }: Options) {
    const asked = this.ctx!.currentTime, spot = at?.clone() ?? null;
    const buffer = this.bank.take(id, () => { if (this.ctx!.currentTime - asked < PATIENCE) this.play(id, { at: spot ?? undefined, volume, pitch }); });
    if (!buffer) return;
    const mix = RECIPES[id], nuke = id === 'nuke', voices = this.voices[mix.bus];
    if (!voices.play({ name: id, buffer, mix, volume, pitch, at: spot }, nuke)) return;
    if (nuke) this.mixer.vacuum(0.2, NUKE_BLAST + 0.5);
    // Distant or quiet events should not push the music around.
    if (mix.duck && volume > 0.5 && voices.near(spot, mix.reach)) this.mixer.duck(mix.duck[0], mix.duck[1]);
  }
}
