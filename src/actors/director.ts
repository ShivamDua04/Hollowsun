import * as THREE from 'three';
import type { Ctx, Marker } from '../core/contract';
import { BLOCKS, waterLevel } from '../blocks';
import { BIOMES } from '../worldgen';
import { Creature } from './mobs/creature';
import { pack } from './mobs/pack';
import { refillSearches } from './mobs/pathing';
import { Raids } from '../rpg/home/raids';
import { eclipse } from '../world/eclipse';

const WAKE = 46, SLEEP = 78, CAP = 26;
/** Nothing appears within HOME of the player's hearth, and nobody new sets out for a player who is within REST of it. */
const HOME = 22, REST = 14;
const BEASTS = new Set(['ashdeer', 'mournwolf', 'gravecrow', 'emberfox']);
const KEEPERS = ['dirgebearer', 'ironpilgrim', 'manyhands'];

/** What walks where. The first pattern that matches the biome's name wins. */
const LANDS: [RegExp, Record<string, number>][] = [
  [/snow|frost|ice|white/i, { mournwolf: 4, wailer: 3, husk: 3, boneknight: 0.6 }],
  [/forest|maple|birch|wood|grove|blossom|crimson|pale/i, { paperwitch: 2.4, stalker: 2, husk: 4, mournwolf: 2.5, mawling: 1.5 }],
  [/desert|ash|waste|dune|ember|beach/i, { mawling: 5, husk: 4, wailer: 1, gravewarden: 0.6 }],
  [/mountain|spire|peak|storm|slate/i, { wailer: 3, stalker: 2.5, mawling: 2, boneknight: 0.7 }],
  [/./, { husk: 5, mawling: 3, wailer: 1.6, stalker: 1, paperwitch: 1, mournwolf: 2, gravewarden: 0.4 }],
];
/** Company each kind keeps: [fewest, most, escort, how many]. */
const GROUPS: Record<string, [number, number, string?, number?]> = {
  husk: [2, 4], mawling: [3, 6], wailer: [1, 1, 'husk', 2], stalker: [1, 2], paperwitch: [1, 1, 'husk', 2], mournwolf: [3, 4], boneknight: [1, 1], gravewarden: [1, 1, 'husk', 1],
};
/** Distance from home before the worse things turn up. */
const NEEDS_TIER: Record<string, number> = { stalker: 2, paperwitch: 2, boneknight: 3, gravewarden: 3 };

/** Decides what lives near the player: the garrisons of places, the roaming Hollow, the beasts and the night's surprises. */
export class Director {
  private markers = new Map<string, Marker>();
  private scanned = new Set<string>();
  /** Marker id to the creature standing there now. */
  private posted = new Map<string, Creature>();
  /** Ordinary marker creatures killed since the last rest. */
  private fallen = new Set<string>();
  /** Wandering creatures, and how long each has gone without meeting the player. */
  private roamers = new Map<Creature, number>();
  private clock = 0; private scanClock = 0;
  /** Rises through a hunt and falls in a lull. New groups only come while it builds. */
  private tide = 0; private building = false; private tideLeft = 25;
  private beastLeft = 6; private eventLeft = 150; private foxLeft = 60 + Math.random() * 120;
  private duel = false;
  /** The dead coming for the player's hearth: the one exception to the peace around it. */
  readonly raids: Raids;

  constructor(private ctx: Ctx) {
    this.raids = new Raids(ctx, () => this.raidPlan());
    ctx.rpg.homestead.besieged = () => this.raids.state !== 'calm';
    const { events, flags } = ctx;
    events.on('parry', ({ attacker }) => { if (attacker instanceof Creature) attacker.parried(); });
    events.on('kill', ({ actor }) => {
      if (!(actor instanceof Creature)) return;
      this.roamers.delete(actor);
      const m = actor.marker && this.markers.get(actor.marker);
      if (!m) return;
      this.posted.delete(m.id);
      if (m.kind === 'dungeonBoss') flags.add(`cleared:${m.id}`); else this.fallen.add(m.id);
    });
    events.on('rested', () => this.reset(14));
    events.on('respawn', () => { this.duel = false; this.reset(0); });
    events.on('playerDeath', () => { this.duel = false; });
    events.on('sovereignEngaged', () => { this.duel = true; this.dismiss(); });
    events.on('sovereignSlain', () => { this.duel = false; this.calm(70); });
  }

  update(dt: number) {
    pack.tick(dt); refillSearches();
    if (dt <= 0) return;
    this.raids.update(dt);
    this.tideLeft -= dt; this.beastLeft -= dt; this.eventLeft -= dt; this.foxLeft -= dt;
    this.tide = THREE.MathUtils.clamp(this.tide + (this.building ? dt / 60 : -dt / 25), 0, 1);
    if (this.tideLeft <= 0) { this.building = !this.building; this.tideLeft = this.building ? 50 + Math.random() * 50 : (this.ctx.sky.isNight ? 25 : 60) + Math.random() * 35; }
    if ((this.scanClock -= dt) <= 0) { this.scanClock = 0.5; this.scan(); this.garrison(); this.retire(); }
    if ((this.clock -= dt) > 0) return;
    this.clock = 2.5;
    if (this.duel || this.sheltered() || this.underground() || this.ctx.actors.list.length >= CAP) return;
    this.beasts();
    if (this.ctx.mode === 'builder') return;
    if (this.ctx.sky.isNight && this.eventLeft <= 0 && !this.ctx.combat.inCombat) { this.eventLeft = 200 + Math.random() * 160; this.nightEvent(); } else this.hunt();
  }

  // --- Places -------------------------------------------------------------

  private scan() {
    const { world } = this.ctx;
    for (const [cx, cz] of world.loaded()) {
      const key = `${cx},${cz}`;
      if (this.scanned.has(key)) continue;
      this.scanned.add(key);
      for (const m of world.gen.structures.markersIn(cx, cz)) if (m.kind === 'enemy' || m.kind === 'elite' || m.kind === 'dungeonBoss') this.markers.set(m.id, m);
    }
  }

  private garrison() {
    if (this.ctx.mode === 'builder' || this.duel) return;
    const { player, world, flags, actors } = this.ctx, p = player.pos;
    for (const m of this.markers.values()) {
      if (this.posted.has(m.id) || this.fallen.has(m.id) || Math.abs(m.x - p.x) > WAKE || Math.abs(m.z - p.z) > WAKE || Math.abs(m.y - p.y) > 28 || this.ctx.rpg.homestead.nearHearth(m.x, m.z, REST)) continue;
      if (m.kind === 'dungeonBoss' ? flags.has(`cleared:${m.id}`) : actors.list.length >= CAP + 10) continue;
      if (!world.isReady(m.x, m.z)) continue;
      const kind = m.type && actors.kinds().includes(m.type) ? m.type : m.kind === 'dungeonBoss' ? KEEPERS[hash(m.id) % KEEPERS.length] : m.kind === 'elite' ? (hash(m.id) % 2 ? 'boneknight' : 'gravewarden') : 'husk';
      const a = actors.spawn(kind, new THREE.Vector3(m.x + 0.5, m.y, m.z + 0.5), { tier: m.tier, site: m.site, marker: m.id });
      if (!(a instanceof Creature)) continue;
      if (m.yaw !== undefined) a.yaw = m.yaw;
      if (m.kind === 'elite') a.crown();
      this.posted.set(m.id, a);
    }
  }

  /** Sends home whatever the player has left behind. */
  private retire() {
    const { player, actors, sky } = this.ctx, p = player.pos;
    for (const [id, a] of this.posted) if (!a.alive || a.pos.distanceTo(p) > SLEEP) { if (a.alive) actors.remove(a); this.posted.delete(id); }
    for (const [a, idle] of this.roamers) {
      const d = a.pos.distanceTo(p), bored = a.aware || a.march ? 0 : idle + 0.5;
      this.roamers.set(a, bored);
      if (!a.alive) this.roamers.delete(a);
      // Leaves unseen once its hour has passed, or when nothing came of it.
      else if (d > SLEEP || (bored > 0 && !this.seen(a.pos) && ((d > 44 && sky.isNight === (BEASTS.has(a.kind) && a.kind !== 'mournwolf')) || (d > 18 && bored > (BEASTS.has(a.kind) ? 120 : 40))))) { actors.remove(a); this.roamers.delete(a); }
    }
  }

  /** The dead get up again. Anything within `spare` blocks stays, so nothing vanishes in plain sight. */
  private reset(spare: number) {
    this.fallen.clear();
    const { player, actors } = this.ctx;
    for (const [id, a] of this.posted) if (a.pos.distanceTo(player.pos) > spare) { actors.remove(a); this.posted.delete(id); }
    for (const a of this.roamers.keys()) if (a.pos.distanceTo(player.pos) > spare) { actors.remove(a); this.roamers.delete(a); }
    this.calm(45);
  }
  private calm(seconds: number) { this.building = false; this.tide = 0; this.tideLeft = seconds; }
  private dismiss() { for (const a of this.roamers.keys()) this.ctx.actors.remove(a); this.roamers.clear(); }

  // --- Roaming ------------------------------------------------------------

  private sheltered() { const p = this.ctx.player.pos; return this.ctx.rpg.homestead.nearHearth(p.x, p.z, REST) || this.ctx.sites(p.x, p.z, 10).some((s) => s.kind === 'sanctuary' || s.kind === 'arena'); }
  private underground() { const p = this.ctx.player.pos; return this.ctx.world.lightAt(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z))[0] < 0.35; }
  /** Danger grows with distance from home, but never runs far ahead of the player's own strength. */
  private get tier() {
    const p = this.ctx.player.pos, home = this.ctx.world.gen.structures.spawn;
    return THREE.MathUtils.clamp(Math.min(1 + Math.floor(Math.hypot(p.x - home.x, p.z - home.z) / 170), 1 + Math.ceil(this.ctx.rpg.level / 4)), 1, 6);
  }
  private count(beast: boolean) { let n = 0; for (const a of this.roamers.keys()) if (BEASTS.has(a.kind) === beast) n++; return n; }

  private hunt() {
    // On an eclipse night they are always coming, more of them, and one step stronger.
    const { sky, combat, world, player } = this.ctx, red = eclipse.active, night = sky.isNight, tier = Math.min(6, this.tier + (red ? 1 : 0));
    const most = (night ? 4 + Math.round(this.tide * 4) + Math.floor(tier / 2) : 3) + (red ? 4 : 0);
    let angry = 0;
    for (const a of this.ctx.actors.list) if (a instanceof Creature && a.aware && a.team !== 'neutral') angry++;
    if ((!this.building && !red) || combat.dead || angry >= (red ? 5 : 3) || this.count(false) >= most) return;
    if (Math.random() > (red ? 0.8 : night ? 0.3 + this.tide * 0.35 : 0.16)) return;
    const at = this.place(24, 40);
    if (!at) return;
    const land = BIOMES[world.gen.column(Math.floor(player.pos.x), Math.floor(player.pos.z)).biome] ?? '';
    const table = Object.entries(LANDS.find(([r]) => r.test(land))?.[1] ?? LANDS[LANDS.length - 1][1]).filter(([k]) => tier >= (NEEDS_TIER[k] ?? 1) && (night || k !== 'mournwolf'));
    const kind = pick(table);
    const [few, many, escort, n] = GROUPS[kind];
    // By night they are looking for you: the group's way leads past where you stand.
    const p = player.pos, past = new THREE.Vector3(p.x + (Math.random() - 0.5) * 16, p.y, p.z + (Math.random() - 0.5) * 16), walk = (c: Creature) => { if (night) c.march = past.clone(); };
    this.group(kind, few + Math.floor(Math.random() * (many - few + 1)), at, tier, walk);
    if (escort && n) this.group(escort, n, at, tier, walk);
  }

  /** The Hollow of the land the player stands in, at the strength of its hunts. */
  private raidPlan() {
    const { world, player } = this.ctx, tier = this.tier, land = BIOMES[world.gen.column(Math.floor(player.pos.x), Math.floor(player.pos.z)).biome] ?? '';
    const kinds = Object.entries(LANDS.find(([r]) => r.test(land))?.[1] ?? LANDS[LANDS.length - 1][1]).filter(([k]) => tier >= (NEEDS_TIER[k] ?? 1) && !BEASTS.has(k));
    return { kinds, tier };
  }

  private beasts() {
    const night = this.ctx.sky.isNight;
    if (this.foxLeft <= 0) {
      this.foxLeft = 260 + Math.random() * 260;
      const at = this.place(15, 24);
      if (at && ![...this.roamers.keys()].some((a) => a.kind === 'emberfox')) { this.group('emberfox', 1, at, 1); return; }
    }
    if (this.beastLeft > 0 || this.count(true) >= (night ? 4 : 9)) return;
    this.beastLeft = 14 + Math.random() * 16;
    const at = this.place(28, 46);
    if (at) this.group(Math.random() < 0.5 ? 'ashdeer' : 'gravecrow', 2 + Math.floor(Math.random() * 3), at, 1);
  }

  private group(kind: string, n: number, at: THREE.Vector3, tier: number, each?: (c: Creature, i: number) => void): Creature[] {
    const out: Creature[] = [];
    for (let i = 0; i < n && this.ctx.actors.list.length < CAP; i++) {
      const spot = i ? this.floor(at.x + (Math.random() - 0.5) * 6, at.z + (Math.random() - 0.5) * 6, at.y) : at;
      if (!spot) continue;
      const a = this.ctx.actors.spawn(kind, spot, { tier });
      if (!(a instanceof Creature)) continue;
      this.roamers.set(a, 0); each?.(a, i); out.push(a);
    }
    return out;
  }

  /** Dry, open, unlit ground outside protected places, or null. */
  private floor(x: number, z: number, near: number): THREE.Vector3 | null {
    const { world, sites } = this.ctx, bx = Math.floor(x), bz = Math.floor(z);
    if (!world.isReady(bx, bz) || this.ctx.rpg.homestead.nearHearth(x, z, HOME)) return null;
    const y = world.topSolid(bx, bz), id = world.get(bx, y, bz);
    if (Math.abs(y - near) > 14 || BLOCKS[id]?.shape !== 'cube' || waterLevel(world.get(bx, y + 1, bz)) > 0 || world.lightAt(bx, y + 1, bz)[1] > 0.35) return null;
    if (sites(x, z, 10).some((s) => s.kind === 'sanctuary' || s.kind === 'arena' || s.kind === 'dungeon')) return null;
    return new THREE.Vector3(bx + 0.5, y + 1, bz + 0.5);
  }
  private place(near: number, far: number): THREE.Vector3 | null {
    const p = this.ctx.player.pos;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, r = near + Math.random() * (far - near), at = this.floor(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, p.y);
      if (at && !this.seen(at)) return at;
    }
    return null;
  }
  /** Whether the camera could catch something appearing there. */
  private seen(at: THREE.Vector3): boolean {
    const { camera, world } = this.ctx, eye = camera.position;
    _to.set(at.x - eye.x, at.y + 1.2 - eye.y, at.z - eye.z);
    const d = _to.length();
    if (_to.normalize().dot(camera.getWorldDirection(_look)) < 0.45) return false;
    for (let t = 1.5; t < d - 1; t += 1) if (world.isSolid(Math.floor(eye.x + _to.x * t), Math.floor(eye.y + _to.y * t), Math.floor(eye.z + _to.z * t))) return false;
    return true;
  }

  // --- Night events -------------------------------------------------------

  private nightEvent() {
    const r = Math.random();
    if (r < 0.45) this.procession(); else if (r < 0.75) this.hunted(); else this.rollingTide();
  }
  /** A path that passes the player at a distance: where it starts and where it leads. */
  private passing(side: number): { from: THREE.Vector3; to: THREE.Vector3 } | null {
    const p = this.ctx.player.pos, from = this.place(34, 42);
    if (!from) return null;
    const dx = p.x - from.x, dz = p.z - from.z, l = Math.hypot(dx, dz) || 1, to = new THREE.Vector3(p.x + (dx / l) * 32 - (dz / l) * side, p.y, p.z + (dz / l) * 32 + (dx / l) * side);
    return { from, to };
  }
  /** The dead walk in file behind a mourner, and mind their own business if you mind yours. */
  private procession() {
    const way = this.passing(26);
    if (!way) return;
    const tier = this.tier, walk = (c: Creature) => { c.march = way.to.clone(); c.marchPace = 0.34; c.sight = 9; };
    this.group('wailer', 1, way.from, tier, walk);
    this.group('husk', 6, way.from, tier, walk);
    if (tier >= 3) this.group('gravewarden', 1, way.from, tier, walk);
    this.ctx.audio.sfx('bell', { at: way.from, pitch: 0.5 });
    this.ctx.ui.subtitle('Vey', 'A procession. Heads down, or join it.', 4);
  }
  /** Wolves run past you. Then you see what they were running from. */
  private hunted() {
    const way = this.passing(9);
    if (!way) return;
    this.group('mournwolf', 4, way.from, this.tier, (c) => { c.march = way.to.clone(); c.marchPace = 1; c.sight = 4; });
    this.group('stalker', 1, way.from, this.tier, (c) => { c.crown(); c.march = way.to.clone(); c.marchPace = 0.75; });
    this.ctx.ui.subtitle('Vey', 'Wolves do not run like that for us.', 4);
  }
  private rollingTide() {
    const at = this.place(30, 40);
    if (!at) return;
    for (const c of this.group('mawling', 8, at, this.tier)) c.notice(false);
    this.ctx.ui.subtitle('Vey', 'Teeth. A great many teeth.', 3);
  }
}

const _to = new THREE.Vector3(), _look = new THREE.Vector3();
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
function pick(table: [string, number][]): string {
  let r = Math.random() * table.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of table) if ((r -= w) <= 0) return k;
  return table[0][0];
}
