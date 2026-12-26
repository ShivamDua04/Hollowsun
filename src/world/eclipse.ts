import * as THREE from 'three';
import * as B from '../blocks';
import type { Actor, Ctx, SovereignId } from '../core/contract';
import { Creature } from '../actors/mobs/creature';
import type { Homestead } from '../rpg/home/homestead';
import { host } from '../rpg/host';
import type { PartialMods } from '../rpg/mods';
import type { Sky } from '../sky';
import type { UI } from '../ui/ui';
import { SEA } from '../worldgen';
import { Cache } from './cache';
import { PINS, type Pin } from './pins';

/** Read by the director and the raids: true from the first red light until dawn. */
export const eclipse = { active: false };

/** The warning comes a little before deep night, which starts at 0.66. Night ends when the cycle wraps. */
const WARN_AT = 0.6, LATEST = 0.78;
/** Nights since the last one: never sooner than the second, always by the third. */
const SOONEST = 2, ALWAYS = 3, CHANCE = 0.45;
const RED = 0xff2e3c, GLASS = 'eclipse-glass';
/** Most red-eyed elites at once, and in a night. */
const ELITES = 2, ELITES_NIGHT = 5;
/** What every kill and chest is worth more of until dawn. */
const SPOILS: PartialMods = { ash: 0.6, xp: 0.3, luck: 0.35 };
const COURTS: readonly SovereignId[] = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil'];

type Phase = 'calm' | 'warning' | 'red';
export interface SavedEclipse { nights: number; phase: Phase; cache: [number, number, number] | null; opened: boolean; elites: number }

/**
 * Eclipse nights. Now and then, once the first Sovereign is dead, the sun bleeds for a whole night: the sky turns,
 * the dead come out stronger and in greater numbers, two red-eyed elites walk, and a red cache waits somewhere, marked.
 * Everything pays better until dawn, and some things drop only then.
 */
export class Eclipse {
  private phase: Phase = 'calm';
  private nights = 0;
  private last = -1;
  private clock = 0; private spawnClock = 8; private auraClock = 0;
  private spot: THREE.Vector3 | null = null;
  private cache: Cache | null = null;
  private opened = false;
  private ambushed = false;
  private elites = new Set<Creature>();
  private spawned = 0;
  private pin: Pin[] = [];

  constructor(private ctx: Ctx) {
    PINS.add(() => this.pin);
    ctx.events.on('kill', ({ actor, byPlayer }) => this.killed(actor, byPlayer));
  }

  private get sky() { return this.ctx.sky as Sky; }
  get state() { return this.phase; }

  /** Whether the world is far enough along, and the player somewhere a red night is fair. */
  private allowed(): boolean {
    const { ctx } = this, f = ctx.flags;
    if (ctx.mode !== 'story' || !COURTS.some((s) => ctx.story.slain.has(s))) return false;
    if (f.has('dawn-walk') || f.has('eclipse-walk') || f.has('ending:dawn') || f.has('ending:eclipse')) return false;
    if (ctx.actors.list.some((a) => a.isBoss && a.alive)) return false;
    const p = ctx.player.pos;
    // Never at the gate of a court the player has not yet won.
    return !ctx.sites(p.x, p.z, 160).some((s) => s.kind === 'arena' && s.sovereign && !ctx.story.slain.has(s.sovereign) && Math.hypot(s.x - p.x, s.z - p.z) < s.radius + 90);
  }

  update(dt: number) {
    if (dt <= 0) return;
    const { ctx } = this, t = this.sky.time;
    this.sky.red = THREE.MathUtils.clamp(this.sky.red + (this.phase === 'calm' ? -dt / 18 : dt / 30), 0, 1);
    eclipse.active = this.phase !== 'calm';
    const crossed = this.last >= 0 && this.last < WARN_AT && t >= WARN_AT;
    this.last = t;
    if (this.phase === 'calm') {
      if (crossed && this.allowed()) { this.nights++; if (this.nights >= ALWAYS || (this.nights >= SOONEST && Math.random() < CHANCE)) this.begin(); }
      return;
    }
    if (this.phase === 'warning' && ctx.sky.isNight) this.rise();
    if (t < WARN_AT - 0.1 || (this.phase === 'warning' && t > LATEST)) { this.end(); return; }
    this.tend(dt);
  }

  // --- The night -------------------------------------------------------------

  /** Vey sees it first. */
  private begin() {
    const { ctx } = this, ui = ctx.ui as UI;
    this.phase = 'warning';
    this.nights = 0; this.opened = false; this.ambushed = false; this.spawned = 0;
    this.spot = this.pick();
    this.pin = this.spot ? [{ x: this.spot.x, z: this.spot.z, name: 'Red cache', kind: 'cache' }] : [];
    ctx.audio.sfx('bell', { pitch: 0.42, volume: 0.9 });
    ctx.audio.sfx('roar', { volume: 0.4, pitch: 0.5 });
    ctx.post.flash(0x5a0008, 0.35, 1.6);
    if (ctx.flags.has('turned')) ui.whisper('', 'The sun starts to bleed. Somewhere, something is eating well tonight.');
    else ui.whisper('Vey', 'Look up. The sun is bleeding. Everything out there will be hungry tonight. So will the chests.');
    if (!ctx.flags.has('tip:eclipse')) {
      ctx.flags.add('tip:eclipse');
      ui.notice({ kind: 'Eclipse night', title: 'Until dawn', text: 'More of the dead, and stronger. Two red-eyed elites walk. A red cache is marked on your map. Ash, drops and Eclipse Glass are better until the night ends.', color: '#ff2e3c', seconds: 9 });
    }
  }

  private rise() {
    const { ctx } = this;
    this.phase = 'red';
    ctx.ui.banner({ title: 'Eclipse Night', subtitle: 'The dead are stronger. So are the spoils', kind: 'chapter', seconds: 4.5 });
    ctx.audio.sfx('enemyAlert', { pitch: 0.55, volume: 0.7 });
    ctx.cam.shake(0.25, 1.2);
  }

  private end() {
    const { ctx } = this, was = this.phase;
    this.phase = 'calm';
    eclipse.active = false;
    for (const c of this.elites) if (c.alive) c.crumble();
    this.elites.clear();
    this.cache?.dispose(); this.cache = null;
    this.spot = null; this.pin = [];
    host(ctx).dropBuff('eclipse');
    if (was === 'red') (ctx.ui as UI).whisper(ctx.flags.has('turned') ? '' : 'Vey', ctx.flags.has('turned') ? 'The red drains out of the sky.' : 'There. It has stopped. Count what you took.');
  }

  private tend(dt: number) {
    const { ctx } = this, p = ctx.player.pos;
    if ((this.clock -= dt) <= 0) {
      this.clock = 1;
      host(ctx).buff('eclipse', SPOILS, 2);
      for (const c of this.elites) if (!c.alive) this.elites.delete(c);
    }
    if (this.phase === 'red' && (this.spawnClock -= dt) <= 0) { this.spawnClock = 25; if (this.elites.size < ELITES && this.spawned < ELITES_NIGHT) this.elite(); }
    // Red sparks off the ones with red eyes, so they can be told apart in the dark.
    if ((this.auraClock -= dt) <= 0) { this.auraClock = 0.45; for (const c of this.elites) ctx.fx.burst(_v.copy(c.pos).setY(c.pos.y + 1.2), { color: RED, count: 4, speed: 1.2, size: 0.08, seconds: 0.8, gravity: -3 }); }
    if (this.spot && !this.opened) this.tendCache(dt, Math.hypot(this.spot.x - p.x, this.spot.z - p.z));
  }

  private tendCache(dt: number, d: number) {
    const { ctx } = this, s = this.spot!, w = ctx.world;
    if (!this.cache && w.isReady(Math.floor(s.x), Math.floor(s.z))) {
      s.y = w.topSolid(Math.floor(s.x), Math.floor(s.z)) + 1;
      this.cache = new Cache(ctx, s, 'Break the red seal', () => this.open());
    }
    this.cache?.update(dt, d);
    if (this.phase === 'red' && !this.ambushed && d < 26 && this.cache) {
      this.ambushed = true;
      const tier = this.tier + 1;
      this.elite(s);
      for (let i = 0; i < 3; i++) { const at = this.floor(s.x + Math.cos(i * 2.1) * 4, s.z + Math.sin(i * 2.1) * 4, s.y); const c = at && ctx.actors.spawn('husk', at, { tier }); if (c instanceof Creature) c.notice(); }
      (ctx.ui as UI).whisper(ctx.flags.has('turned') ? '' : 'Vey', ctx.flags.has('turned') ? 'Something was keeping it.' : 'Of course it is guarded. Nothing good is free tonight.');
    }
  }

  private open() {
    const { ctx } = this, s = this.spot;
    if (!s || this.opened) return;
    if (ctx.actors.hostiles('player', s, 9).some((a) => a.alive)) { ctx.ui.toast('Not with them standing over it.'); ctx.audio.sfx('denied'); return; }
    this.opened = true;
    const at = s.clone().setY(s.y + 1.2);
    (ctx.rpg.homestead as Homestead).reward('rare', Math.min(6, this.tier + 1), at);
    ctx.rpg.give(GLASS, 3);
    ctx.fx.explosion(at, { color: RED, radius: 2.4, seconds: 0.7 });
    ctx.fx.burst(at, { color: 0xffb0a0, count: 60, speed: 6, size: 0.08, seconds: 1.2, gravity: 2 });
    ctx.audio.sfx('loot', { pitch: 0.6 }); ctx.audio.sfx('open', { pitch: 0.5 });
    ctx.hero.play('interact', { speed: 1.4 });
    this.cache?.dispose(); this.cache = null;
    this.pin = [];
    ctx.save();
  }

  // --- The dead ------------------------------------------------------------

  private get tier() {
    const p = this.ctx.player.pos, home = this.ctx.world.gen.structures.spawn;
    return THREE.MathUtils.clamp(Math.min(1 + Math.floor(Math.hypot(p.x - home.x, p.z - home.z) / 170), 1 + Math.ceil(this.ctx.rpg.level / 4)), 1, 6);
  }

  /** A crowned elite with red eyes, near the player or at a given place. */
  private elite(near?: THREE.Vector3) {
    const { ctx } = this, p = ctx.player.pos;
    if (!near && (ctx.rpg.homestead.nearHearth(p.x, p.z, 26) || ctx.sites(p.x, p.z, 8).some((s) => s.kind === 'sanctuary' || s.kind === 'arena'))) return;
    let at: THREE.Vector3 | null = null;
    for (let i = 0; i < 10 && !at; i++) {
      const a = Math.random() * Math.PI * 2, r = near ? 2.5 : 30 + Math.random() * 14;
      at = this.floor((near ?? p).x + Math.cos(a) * r, (near ?? p).z + Math.sin(a) * r, (near ?? p).y);
    }
    if (!at) return;
    const tier = Math.min(6, this.tier + 1), c = ctx.actors.spawn(tier >= 3 && Math.random() < 0.5 ? 'boneknight' : 'gravewarden', at, { tier });
    if (!(c instanceof Creature)) return;
    c.crown();
    c.hp = c.maxHp = Math.round(c.maxHp * 1.4);
    c.sight = 34;
    if (!near) c.march = p.clone();
    this.elites.add(c);
    this.spawned++;
  }

  private killed(actor: Actor, byPlayer: boolean) {
    if (this.phase === 'calm' || !byPlayer || actor.team === 'neutral' || actor.team === 'beast') return;
    const { ctx } = this, red = actor instanceof Creature && this.elites.delete(actor), n = red ? 2 : Math.random() < 0.1 ? 1 : 0;
    if (!n) return;
    ctx.rpg.give(GLASS, n);
    ctx.fx.burst(_v.copy(actor.pos).setY(actor.pos.y + 1), { color: RED, count: red ? 40 : 14, speed: 4, size: 0.09, seconds: 1, gravity: 1 });
  }

  /** Dry, open ground, or null. */
  private floor(x: number, z: number, near: number): THREE.Vector3 | null {
    const { world } = this.ctx, bx = Math.floor(x), bz = Math.floor(z);
    if (!world.isReady(bx, bz)) return null;
    const y = world.topSolid(bx, bz);
    if (Math.abs(y + 1 - near) > 12 || B.BLOCKS[world.get(bx, y, bz)]?.shape !== 'cube' || B.waterLevel(world.get(bx, y + 1, bz)) > 0) return null;
    if (this.ctx.sites(x, z, 6).some((s) => s.kind === 'sanctuary' || s.kind === 'arena')) return null;
    return new THREE.Vector3(bx + 0.5, y + 1, bz + 0.5);
  }

  /** Somewhere out in the open, a walk away but not a journey. Read from the generator, so the land need not be loaded. */
  private pick(): THREE.Vector3 | null {
    const { ctx } = this, p = ctx.player.pos, gen = ctx.world.gen, base = Math.random() * Math.PI * 2;
    for (let i = 0; i < 24; i++) {
      const a = base + i * 2.4, r = 80 + (i % 4) * 18, x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r), col = gen.column(x, z);
      if (col.h <= SEA || col.road < 4 || ctx.sites(x, z, 14).length || ctx.rpg.homestead.nearHearth(x, z, 40)) continue;
      return new THREE.Vector3(x + 0.5, col.h + 1, z + 0.5);
    }
    return null;
  }

  // --- Saving ------------------------------------------------------------------

  serialize(): SavedEclipse {
    const s = this.spot;
    return { nights: this.nights, phase: this.phase, cache: s && [s.x, s.y, s.z], opened: this.opened, elites: this.spawned };
  }

  restore(data: unknown) {
    const d = (data ?? {}) as Partial<SavedEclipse>;
    this.cache?.dispose(); this.cache = null;
    this.nights = Math.max(0, Math.min(ALWAYS, Math.round(d.nights ?? 0)));
    this.phase = d.phase === 'warning' || d.phase === 'red' ? d.phase : 'calm';
    this.opened = !!d.opened;
    this.spawned = d.elites ?? 0;
    this.ambushed = this.opened;
    this.spot = this.phase !== 'calm' && d.cache ? new THREE.Vector3(...d.cache) : null;
    this.pin = this.spot && !this.opened ? [{ x: this.spot.x, z: this.spot.z, name: 'Red cache', kind: 'cache' }] : [];
    this.sky.red = this.phase === 'red' ? 1 : 0;
    eclipse.active = this.phase !== 'calm';
  }
}
const _v = new THREE.Vector3();
