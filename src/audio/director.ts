import type * as THREE from 'three';
import type { Ctx, MusicMood, SfxName, SovereignId } from '../core/contract';
import type { Surroundings } from './atmosphere/surroundings';
import type { Hold, Mixer } from './mixer';
import type { Music } from './music/engine';

/** Moods a story beat asks for and keeps until it lets go: a duel, its victory, an ending. */
const SOVEREIGNS = new Set<string>(['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil', 'vey'] satisfies SovereignId[]);
const HELD = new Set<MusicMood>([...(SOVEREIGNS as Set<MusicMood>), 'victory', 'dawn', 'eclipse']);
/** Seconds a new choice must hold before the music follows it, so walking along an edge does not flicker. */
const SETTLE = 2.5;
/** How far away enemies count towards how bad a fight is. */
const NEAR = 22;
/** Enemies this close may start a fight at any moment, so the fight layer is made ready. */
const ALERT = 40;

type Play = (name: SfxName, o: { at?: THREE.Vector3; volume?: number }) => void;

/**
 * Chooses what the music is doing from what the game is doing: the title, exploring by day or night, a dungeon, the
 * Last Lantern, a raid, a fight. Small fights raise a layer inside the calm track instead of changing the piece.
 * It also turns a few game events into sound, so the systems that cause them need not know about audio.
 */
export class Director {
  private held: MusicMood | null = null;
  private choice: MusicMood | null = null; private since = 0;
  private threat = 0;
  private clock = 0;
  private graves: THREE.Vector3[] | null = null;
  private graveDue = -1;

  constructor(private game: Ctx, private music: Music, private mixer: Mixer, private play: Play) {
    const on = game.events.on.bind(game.events);
    on('forged', ({ stack }) => { const n = stack.level ?? 0; this.play(n >= 10 ? 'forge10' : n >= 6 ? 'forge6' : n >= 3 ? 'forge3' : 'forge', {}); });
    on('swung', (e) => { const v = e.victims[0]; if ((e.kind === 'heavy' || e.kind === 'plunge') && e.landed > 0 && v) this.play('heavyImpact', { at: v.pos, volume: e.kind === 'plunge' ? 1 : 0.85 }); });
    on('sovereignEngaged', () => this.music.phase(1));
    on('sovereignPhase', ({ phase }) => { this.music.phase(phase); this.play('phaseTurn', {}); });
  }

  /** A mood asked for by the game. Held moods stay until an exploring mood is asked for again. */
  ask(mood: MusicMood) {
    if (HELD.has(mood)) { this.held = mood; this.music.play(mood); } else { this.held = null; this.choose(true); }
  }

  update(real: number, s: Surroundings) {
    const { game, mixer } = this, screen = game.ui.screen;
    const hold: Hold = screen === 'pause' ? 'paused' : screen === 'dialogue' || screen === 'panel' ? 'dialogue' : 'none';
    mixer.setHold(hold);
    mixer.setSpace(this.held ? this.music.space : s.enclosed > 0.55 || s.dungeon ? 'stone' : 'open');
    mixer.setUnder(s.under);
    this.music.setLand(s.land);
    this.watchGraves(real);
    if ((this.clock -= real) > 0) return;
    this.clock = 0.25;
    this.since += 0.25;
    this.threat = this.measure();
    // Dying silences even a Sovereign's theme; getting up brings it back if the fight is still on.
    if (this.held) { this.music.fight(0); this.music.play(game.combat.dead ? 'death' : this.held); return; }
    this.music.fight(this.threat, this.threat > 0 || game.actors.hostiles('player', game.player.pos, ALERT).length > 0);
    this.music.intensity(0.35 + 0.6 * this.threat);
    this.choose(false, s);
  }

  /** How bad the fighting is, 0..1. */
  private measure(): number {
    const { game } = this;
    if (!game.combat.inCombat || game.combat.dead) return 0;
    const near = game.actors.hostiles('player', game.player.pos, NEAR);
    // Sovereigns bring their own music; a named foe of any other kind is worth all of it.
    if (near.some((a) => a.isBoss && !SOVEREIGNS.has(a.kind))) return 1;
    return Math.min(0.95, 0.5 + 0.12 * near.length);
  }

  private choose(now: boolean, s?: Surroundings) {
    const want = this.pick(s);
    if (want !== this.choice) { this.choice = want; this.since = 0; }
    const urgent = want === 'title' || want === 'death' || want === 'combat';
    if (now || urgent || this.since >= SETTLE || !this.music.mood) this.music.play(want);
  }

  private pick(s?: Surroundings): MusicMood {
    const { game } = this, raid = game.rpg.homestead.besieged();
    if (game.ui.screen === 'title') return 'title';
    if (game.combat.dead) return 'death';
    // A raid, or a fight with something named, is worth the whole battle piece.
    if (raid || (this.threat >= 1 && !s?.dungeon)) return 'combat';
    if (s?.dungeon) return 'dungeon';
    if (s?.sanctuary || (s?.hearth && Math.hypot(s.hearth.x - s.ear.x, s.hearth.z - s.ear.z) < 10)) return 'sanctuary';
    return game.sky.isNight ? 'night' : 'explore';
  }

  /** A grave flames up where you fell, once the death has had its moment; taking one back is heard where it was. */
  private watchGraves(real: number) {
    const list = this.game.rpg.graves, dead = this.game.combat.dead;
    if (!this.graves) { this.graves = list.map((g) => g.pos); return; }
    if (list.length > this.graves.length) this.graveDue = 1.2;
    else if (list.length < this.graves.length && !dead) {
      const gone = this.graves.find((p) => !list.some((g) => g.pos === p));
      if (gone) this.play('graveRecover', { at: gone });
    }
    if (list.length !== this.graves.length) this.graves = list.map((g) => g.pos);
    if (this.graveDue > 0 && (this.graveDue -= real) <= 0) { const g = list.at(-1); if (g) this.play('graveAppear', { at: g.pos }); }
  }
}
