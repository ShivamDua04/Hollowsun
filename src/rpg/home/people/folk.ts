import * as THREE from 'three';
import * as B from '../../../blocks';
import { SOVEREIGNS, type Actor, type Ctx, type Line, type SovereignId } from '../../../core/contract';
import { pair } from '../../../combat/reactions/hints';
import type { Story } from '../../../story/story';
import type { UI } from '../../../ui/ui';
import { eclipse } from '../../../world/eclipse';
import { PINS, type Pin } from '../../../world/pins';
import { TELLS } from '../../guide';
import { host } from '../../host';
import type { PartialMods } from '../../mods';
import type { Rpg } from '../../rpg';
import type { Homestead } from '../homestead';
import { WEAK } from '../safety';
import { EMPTY, missing, survey, type Base } from './needs';
import { Resident, standable, type Pose } from './resident';
import { FOLK, GRAN, MEALS, MEAL_SECONDS, type FolkDef, type FolkId, type Stage, type Tally } from './roster';

type State = 'unknown' | 'waiting' | 'home' | 'fled';
interface Soul {
  def: FolkDef; state: State;
  /** Where they wait while not at home. */
  at: THREE.Vector3;
  met: boolean;
  /** Seconds until they are well again, and until a frightened one comes home by itself. -1: only if asked. */
  hurt: number; away: number;
  errand: 'none' | 'open' | 'done'; count: number;
  /** Day of the last story, mark or meal. */
  served: number;
  body: Resident | null;
}
interface SavedSoul { id: FolkId; state: State; at: [number, number, number]; met: boolean; hurt: number; away: number; errand: Soul['errand']; count: number; served: number }
export interface SavedFolk { souls: SavedSoul[]; day: number; dungeons: number; fed: boolean; order: FolkId[] }

/** One line per person the player has met, for the handbook. */
export interface PersonView { name: string; role: string; where: string; gift: string; wants: string }
export const census: { view: () => readonly PersonView[] } = { view: () => [] };

const COURTS: readonly SovereignId[] = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil'];
const SEEN = 90, THINK = 0.5, HURT = 480, SPOTS = 28;
const GLASS = 'eclipse-glass';
/** The patch of world Daro remembers before a raid, around the hearth. */
const MEND_R = 12, MEND_LOW = -2, MEND_HIGH = 8, MEND_SIDE = MEND_R * 2 + 1, MEND_TALL = MEND_HIGH - MEND_LOW + 1;
const PELL: PartialMods = { flaskHeal: 0.2 }, BREW: PartialMods = { flasks: 1 };

/**
 * The living. People found out in the dark can be asked to live at the hearth, once it has what they need.
 * At home they keep busy, sleep at night, hide or fight when the dead come, and each gives something real.
 */
export class Folk {
  private souls: Soul[] = FOLK.map((def) => ({ def, state: 'unknown', at: new THREE.Vector3(), met: false, hurt: 0, away: 0, errand: 'none', count: 0, served: -1, body: null }));
  /** Who came home first sleeps in the nearest bed. */
  private order: FolkId[] = [];
  private base: Base = { ...EMPTY };
  private spots: THREE.Vector3[] = [];
  private spotCount = 0;
  private day = 0; private lastTime = -1; private dungeons = 0; private fed = false;
  private clock = 0; private surveyClock = 0;
  private won = -1; private lost = -1;
  private sieged = false;
  private pinList: Pin[] = [];
  /** Daro's memory of the walls, and what the player took down himself while the raid went on. */
  private before: Uint8Array | null = null; private origin = new THREE.Vector3(); private mine = new Set<number>(); private mend = 0;

  constructor(private ctx: Ctx) {
    PINS.add(() => this.pinList);
    census.view = () => this.view();
    (ctx.ui as UI).listening.add((dt) => this.animate(dt));
    for (let i = 0; i < SPOTS; i++) this.spots.push(new THREE.Vector3());
    if (ctx.mode !== 'story') return;
    const { events } = ctx;
    events.on('dungeonCleared', () => { this.dungeons++; this.trigger('dungeon'); });
    events.on('shrineRest', () => this.trigger('lantern'));
    events.on('siteEntered', ({ site }) => { if (site.kind === 'landmark') this.trigger('landmark'); });
    events.on('rested', () => { if (this.atHome()) this.fed = false; });
    events.on('chestOpened', () => this.tally('chest'));
    events.on('kill', ({ actor, byPlayer }) => this.killed(actor, byPlayer));
    events.on('blockBroken', ({ x, y, z }) => { if (this.before) { const k = this.cell(x, y, z); if (k >= 0) this.mine.add(k); } });
  }

  private get home() { return this.ctx.rpg.homestead as Homestead; }
  private get story() { return this.ctx.story as Story; }
  private get ui() { return this.ctx.ui as UI; }
  private soul(id: FolkId) { return this.souls.find((s) => s.def.id === id)!; }
  private get residents() { return this.order.map((id) => this.soul(id)).filter((s) => s.state === 'home'); }
  private atHome() { const h = this.home.hearth, p = this.ctx.player.pos; return !!h && Math.hypot(h.x - p.x, h.z - p.z) < 20; }
  /** After the Eclipse ending everybody leaves. */
  private get gone() { const f = this.ctx.flags; return f.has('eclipse-walk') || f.has('ending:eclipse'); }

  private get stage(): Stage {
    const f = this.ctx.flags, n = COURTS.filter((s) => this.ctx.story.slain.has(s)).length;
    return f.has('ending:dawn') || f.has('dawn-walk') ? 'over' : f.has('turned') ? 'turned' : n >= 5 ? 'late' : n >= 2 ? 'mid' : 'early';
  }

  // --- Being found -----------------------------------------------------------

  /** Something happened out in the world that might turn somebody up. */
  private trigger(kind: 'dungeon' | 'lantern' | 'landmark') {
    if (this.ctx.story.chapter < 1) return;
    const lit = this.story.lit.length, slain = this.ctx.story.slain.size;
    for (const s of this.souls) {
      if (s.state !== 'unknown') continue;
      const f = s.def.found;
      if ((kind === 'dungeon' && f.at === 'dungeon' && this.dungeons >= f.nth) || (kind === 'lantern' && f.at === 'lantern' && lit >= f.nth) || (kind === 'landmark' && f.at === 'landmark' && slain > 0)) { this.found(s, this.near(this.ctx.player.pos)); return; }
    }
  }

  /** Worlds that were already past the point where someone turns up, and errands done at the Last Lantern. */
  private catchUp() {
    if (this.ctx.story.chapter < 1) return;
    const cleared = [...this.ctx.flags].filter((f) => f.startsWith('cleared:')).length, lit = this.story.lit.length, done = (q: string) => this.ctx.story.quests.some((v) => v.id === q && v.done);
    for (const s of this.souls) {
      if (s.state !== 'unknown') continue;
      const f = s.def.found;
      const due = f.at === 'errand' ? done(f.quest) : f.at === 'dungeon' ? Math.max(this.dungeons, Math.floor(cleared / 2)) >= f.nth : f.at === 'lantern' ? lit > f.nth : false;
      if (due) this.found(s, this.lantern(s), 'Waiting at the Last Lantern. ');
    }
  }

  private found(s: Soul, at: THREE.Vector3, place = '') {
    s.state = 'waiting';
    s.at.copy(at);
    this.ui.notice({ kind: 'Someone alive', title: s.def.name, text: `${s.def.role}. ${place}Talk to them. If your hearth has what they need, they will come and live at it.`, color: '#f2d49a', seconds: 7 });
    this.ctx.audio.sfx('quest');
    this.ctx.save();
  }

  /** A spot beside the player, on the ground. */
  private near(p: THREE.Vector3): THREE.Vector3 {
    const w = this.ctx.world, out = p.clone();
    for (let i = 0; i < 12; i++) {
      const a = this.ctx.player.yaw + i * 0.9, x = p.x - Math.sin(a) * 3, z = p.z - Math.cos(a) * 3;
      for (let dy = 2; dy >= -3; dy--) if (standable(w, x, p.y + dy, z)) return out.set(x, Math.floor(p.y + dy), z);
    }
    return out;
  }

  /** Where each of them waits at the Last Lantern: in a ring, each in their own place. */
  private lantern(s: Soul): THREE.Vector3 {
    const h = this.ctx.world.gen.structures.major.find((v) => v.kind === 'sanctuary')!, i = FOLK.indexOf(s.def), a = 0.3 + i * 1.05, r = Math.max(8, h.radius * 0.5);
    return new THREE.Vector3(Math.round(h.x + Math.cos(a) * r) + 0.5, -1, Math.round(h.z + Math.sin(a) * r) + 0.5);
  }

  // --- The frame -------------------------------------------------------------

  update(dt: number) {
    if (dt <= 0 || this.ctx.mode !== 'story') return;
    const t = this.ctx.sky.time;
    if (this.lastTime >= 0 && t < this.lastTime - 0.5) this.day++;
    this.lastTime = t;
    if ((this.clock -= dt) <= 0) { this.clock = THINK; this.think(); }
    if (this.mend > 0 && (this.mend -= dt) <= 0) this.mended();
    const me = this.ctx.player.pos;
    for (const s of this.souls) if (s.body?.body.root.visible) s.body.update(dt, me);
  }

  /** Faces keep moving while the world is paused for talk. */
  private animate(dt: number) {
    const me = this.ctx.player.pos;
    for (const s of this.souls) if (s.body?.body.root.visible) s.body.listen(dt, me, s === this.speaking && me.distanceTo(s.body.pos) < 6);
  }
  private speaking: Soul | null = null;

  private think() {
    const { ctx } = this, home = this.home, h = home.hearth, gone = this.gone;
    if (this.won < 0) { this.won = home.log.won; this.lost = home.log.lost; }
    if ((this.surveyClock -= THINK) <= 0) { this.surveyClock = 3; this.catchUp(); survey(ctx, this.base); this.findSpots(); }
    this.raids();
    const pins: Pin[] = [];
    for (const s of this.souls) {
      if (s.hurt > 0) s.hurt = Math.max(0, s.hurt - THINK);
      if (s.state === 'fled' && s.away > 0 && (s.away -= THINK) <= 0) s.state = 'home';
      if ((s.state === 'waiting' || s.state === 'fled') && !gone) pins.push({ x: s.at.x, z: s.at.z, name: `${s.def.name}, waiting`, kind: 'survivor' });
      if (s.state === 'unknown' || gone) this.hide(s);
      else if (s.state === 'home' && h) this.live(s);
      else this.stand(s, s.state === 'home' ? this.lanternSpot(s) : s.at);
    }
    this.pinList = pins;
    this.perks();
  }

  /** Someone waiting, out in the world or at the Last Lantern. */
  private stand(s: Soul, at: THREE.Vector3) {
    const { ctx } = this, w = ctx.world, p = ctx.player.pos;
    if (at.y < 0) { if (!w.isReady(Math.floor(at.x), Math.floor(at.z))) return this.hide(s); at.y = w.topSolid(Math.floor(at.x), Math.floor(at.z)) + 1; }
    if (at.distanceTo(p) > SEEN || !w.isReady(Math.floor(at.x), Math.floor(at.z))) return this.hide(s);
    const r = this.show(s);
    if (r.goal.distanceTo(at) > 0.5) r.put(at);
    r.go(at, s.hurt > 0 ? 'sit' : 'stand');
    this.offer(s, `Talk to ${s.def.name}${s.met ? '' : `, ${s.def.role.toLowerCase()}`}`);
  }

  private lanternSpot(s: Soul) { if (s.at.y < 0 || !this.ctx.sites(s.at.x, s.at.z, 0).some((v) => v.kind === 'sanctuary')) s.at.copy(this.lantern(s)); return s.at; }

  private show(s: Soul): Resident {
    s.body ??= new Resident(this.ctx, s.def.look, s.def.brave);
    s.body.visible = true;
    return s.body;
  }
  private hide(s: Soul) { if (s.body) s.body.visible = false; this.ctx.interactables.delete(`folk:${s.def.id}`); }
  private offer(s: Soul, prompt: string) {
    const key = `folk:${s.def.id}`, i = this.ctx.interactables.get(key);
    if (i) i.prompt = prompt; else this.ctx.interactables.set(key, { id: key, pos: s.body!.pos, radius: 3, prompt, use: () => this.talk(s) });
  }

  // --- Life at home ----------------------------------------------------------

  /** Places to stand around the fire. Found again every few seconds, as the player builds. */
  private findSpots() {
    const h = this.home.hearth, w = this.ctx.world;
    this.spotCount = 0;
    if (!h || !w.isReady(h.x, h.z)) return;
    for (let r = 1.6; r <= 6.5 && this.spotCount < SPOTS; r += 0.8) for (let k = 0; k < 10 && this.spotCount < SPOTS; k++) {
      const a = (k / 10) * Math.PI * 2 + r, x = h.x + 0.5 + Math.cos(a) * r, z = h.z + 0.5 + Math.sin(a) * r;
      for (let dy = 1; dy >= -2; dy--) if (standable(w, x, h.y + dy, z) && !B.isFurniture(w.get(Math.floor(x), h.y + dy, Math.floor(z)))) { this.spots[this.spotCount++].set(Math.floor(x) + 0.5, h.y + dy, Math.floor(z) + 0.5); break; }
    }
  }

  private live(s: Soul) {
    const h = this.home.hearth!, p = this.ctx.player.pos, w = this.ctx.world;
    if (Math.hypot(h.x - p.x, h.z - p.z) > SEEN || !w.isReady(h.x, h.z) || !this.spotCount) return this.hide(s);
    const r = this.show(s);
    if (r.goal.distanceTo(h.stand) > 30) r.put(this.spots[FOLK.indexOf(s.def) % this.spotCount]);
    this.offer(s, `Talk to ${s.def.name}`);
    this.hint(s);
    if (this.sieged) return this.defend(s, r);
    r.target = null; r.pressed = 0;
    if (r.stuck > 1.5) r.left = 0;
    if ((r.left -= THINK) > 0) return;
    this.plan(s, r);
  }

  /** What to do next, for a while. */
  private plan(s: Soul, r: Resident) {
    const { ctx } = this, h = this.home.hearth!, i = this.residents.indexOf(s), beds = this.home.near('bedroll'), fire = _v.set(h.x + 0.5, h.y, h.z + 0.5);
    const spot = () => this.spots[Math.floor(Math.random() * this.spotCount)], facing = (at: THREE.Vector3) => Math.atan2(-(fire.x - at.x), -(fire.z - at.z));
    r.left = 8 + Math.random() * 14;
    if (ctx.sky.isNight && !eclipse.active) {
      const bed = beds[i];
      if (bed) { r.go(_w.set(bed.x + 0.5, bed.y, bed.z + 0.5), 'sleep', bed.yaw); r.left = 30; return; }
      const at = spot(); r.go(at, 'sit', facing(at)); return;
    }
    // A red night keeps everyone up. The brave watch the dark, the rest keep close to the fire.
    if (eclipse.active) { const at = spot(); r.go(at, s.def.brave ? 'stand' : 'sit', s.def.brave ? facing(at) + Math.PI : facing(at)); return; }
    const work = s.def.id === 'hesk' ? this.home.near('workbench')[0] : s.def.id === 'daro' ? this.home.near('strongbox')[0] : undefined, roll = Math.random();
    if (work && roll < 0.45) { const at = this.beside(work); r.go(at, 'work', Math.atan2(-(work.x + 0.5 - at.x), -(work.z + 0.5 - at.z))); return; }
    if (s.def.id === 'sabi' && roll < 0.4) { const at = this.closest(fire); r.go(at, 'kneel', facing(at)); return; }
    const at = spot(), pose: Pose = roll < 0.55 ? 'sit' : 'stand';
    r.go(at, pose, pose === 'sit' ? facing(at) : facing(at) + (Math.random() - 0.5) * 2);
  }

  /** The cleared spot nearest to a cell, to stand at while using it. */
  private beside(c: { x: number; z: number }) { return this.closest(_u.set(c.x + 0.5, 0, c.z + 0.5)); }
  private closest(to: THREE.Vector3) {
    let best = this.spots[0], d = Infinity;
    for (let i = 0; i < this.spotCount; i++) { const s = this.spots[i], e = Math.hypot(s.x - to.x, s.z - to.z); if (e < d) { d = e; best = s; } }
    return best;
  }

  /** A raid: the brave go out to meet it, the rest get behind something. */
  private defend(s: Soul, r: Resident) {
    const h = this.home.hearth!, fire = _v.set(h.x + 0.5, h.y, h.z + 0.5);
    if (s.def.brave && s.hurt <= 0 && r.pressed < 4) {
      if (!r.target?.alive) r.target = this.ctx.actors.hostiles('player', fire, 18).find((a) => a.alive && !a.isBoss) ?? null;
      if (r.target) {
        r.go(r.target.pos, 'fight');
        if (r.target.pos.distanceTo(r.pos) < 1.6) r.pressed += THINK;
        if (r.pressed >= 4) this.ctx.ui.subtitle(s.def.name, 'I am hit. I am going back in.', 3);
        return;
      }
    }
    r.target = null;
    const beds = this.home.near('bedroll'), bed = beds[this.residents.indexOf(s)], at = bed ? _w.set(bed.x + 0.5, bed.y, bed.z + 0.5) : this.closest(fire);
    r.go(bed ? this.closest(at) : at, 'kneel', Math.atan2(-(fire.x - at.x), -(fire.z - at.z)));
  }

  // --- Raids -------------------------------------------------------------------

  private raids() {
    const home = this.home, now = home.besieged() && !!home.hearth, here = this.residents;
    if (now && !this.sieged) {
      this.sieged = true;
      this.remember();
      const s = here[Math.floor(Math.random() * here.length)];
      if (s && this.atHome()) this.ctx.ui.subtitle(s.def.name, s.def.raid, 4);
      for (const r of here) if (r.body) r.body.pressed = 0;
    } else if (!now && this.sieged) {
      this.sieged = false;
      for (const r of here) if (r.body) r.body.left = 0;
      if (this.soul('daro').state === 'home' && this.content(this.soul('daro'))) this.mend = 6; else this.before = null;
    }
    const { won, lost } = home.log;
    if (lost > this.lost) this.routed();
    else if (won > this.won && here.length && this.atHome()) { const s = here[Math.floor(Math.random() * here.length)]; this.ctx.ui.subtitle(s.def.name, s.def.held, 4); }
    this.won = won; this.lost = lost;
  }

  /**
   * The fire went out. On Normal nobody dies: the brave are hurt for a while, the rest run to the Last Lantern and come back
   * by themselves. On Hard the ones who ran stay there until the player goes and asks them home again.
   */
  private routed() {
    const hard = this.ctx.stakes.difficulty === 'hard', ran: string[] = [];
    for (const s of this.residents) {
      s.hurt = HURT;
      if (s.def.brave) continue;
      s.state = 'fled'; s.away = hard ? -1 : HURT; s.at.copy(this.lantern(s));
      ran.push(s.def.name);
    }
    if (ran.length) this.ui.notice({ kind: 'The hearth went cold', title: `${ran.join(' and ')} ran`, text: hard ? 'To the Last Lantern. On Hard they stay there until you go and ask them home.' : 'To the Last Lantern. They will come back once the fear wears off.', color: '#ff7d78', seconds: 7 });
    this.ctx.save();
  }

  private cell(x: number, y: number, z: number) {
    const o = this.origin, i = x - o.x, j = y - o.y, k = z - o.z;
    return i < 0 || j < 0 || k < 0 || i >= MEND_SIDE || j >= MEND_TALL || k >= MEND_SIDE ? -1 : (j * MEND_SIDE + k) * MEND_SIDE + i;
  }
  /** Daro looks hard at the walls before they come. */
  private remember() {
    const h = this.home.hearth, w = this.ctx.world;
    this.mine.clear();
    if (!h || this.soul('daro').state !== 'home') { this.before = null; return; }
    this.origin.set(h.x - MEND_R, h.y + MEND_LOW, h.z - MEND_R);
    const b = (this.before ??= new Uint8Array(MEND_SIDE * MEND_SIDE * MEND_TALL)), o = this.origin;
    for (let j = 0; j < MEND_TALL; j++) for (let k = 0; k < MEND_SIDE; k++) for (let i = 0; i < MEND_SIDE; i++) b[(j * MEND_SIDE + k) * MEND_SIDE + i] = Math.max(0, w.get(o.x + i, o.y + j, o.z + k));
  }
  /** ...and puts back what they clawed through. Not what the player took down. */
  private mended() {
    const b = this.before, w = this.ctx.world, o = this.origin, put: [number, number, number, number][] = [];
    this.before = null;
    if (!b) return;
    for (let j = 0; j < MEND_TALL; j++) for (let k = 0; k < MEND_SIDE; k++) for (let i = 0; i < MEND_SIDE; i++) {
      const n = (j * MEND_SIDE + k) * MEND_SIDE + i, id = b[n];
      if (id && WEAK[id] && B.SOLID[id] && !this.mine.has(n) && w.get(o.x + i, o.y + j, o.z + k) === B.AIR) put.push([o.x + i, o.y + j, o.z + k, id]);
    }
    if (!put.length) return;
    w.setMany(put);
    this.ctx.audio.sfx('craft', { pitch: 0.8 });
    this.ctx.ui.toast(`Daro mended ${put.length} ${put.length === 1 ? 'hole' : 'holes'} in your walls.`);
  }

  /** Once per person: what is stopping them from helping. */
  private hint(s: Soul) {
    const { ctx } = this, key = `tip:folk:${s.def.id}`;
    if (!ctx.settings.hints || ctx.flags.has(key) || this.content(s) || !this.atHome() || ctx.combat.inCombat) return;
    ctx.flags.add(key);
    this.ui.notice({ kind: 'At your hearth', title: `${s.def.name} is not helping yet`, text: `Needs ${list(missing(this.base, s.def.needs, this.residents.indexOf(s) + 1))}. Talk to them to ask again.`, color: '#f2d49a', seconds: 7 });
  }

  // --- What they give ------------------------------------------------------------

  /** Whether the hearth has everything this person needs, their own bed included. */
  private content(s: Soul) { const i = this.residents.indexOf(s); return i >= 0 && this.base.beds > i && s.def.needs.every((n) => this.base[n]); }
  private helps(s: Soul) { return s.state === 'home' && s.hurt <= 0 && !!this.home.hearth && this.content(s); }

  private perks() {
    const rpg = this.ctx.rpg as Rpg, hesk = this.soul('hesk'), pell = this.soul('pell');
    rpg.forgeRate = this.helps(hesk) ? (hesk.errand === 'done' ? 0.75 : 0.85) : 1;
    if (this.helps(pell)) host(this.ctx).buff('folk:pell', PELL, 2);
    if (pell.errand === 'done') host(this.ctx).buff('folk:brew', BREW, 2);
  }

  private tally(kind: Tally) {
    for (const s of this.souls) if (s.errand === 'open' && s.def.errand.tally === kind && !s.def.errand.give && s.count < s.def.errand.goal) {
      s.count++;
      if (s.count >= s.def.errand.goal) { this.ui.notice({ kind: s.def.name, title: s.def.errand.title, text: `Go home and tell ${s.def.name}.`, color: '#f2d49a' }); this.ctx.audio.sfx('quest'); }
    }
  }
  private killed(a: Actor, byPlayer: boolean) {
    if (!byPlayer || a.team === 'neutral' || a.team === 'beast') return;
    if (a.kind === 'stalker') this.tally('stalker');
    if (this.ctx.sky.isNight) this.tally('night');
  }

  // --- Talking ---------------------------------------------------------------------

  /** Eyes of whoever is speaking, for the camera. */
  private look = (who: string, out: THREE.Vector3) => {
    const s = this.souls.find((x) => x.def.name === who);
    if (!s?.body?.body.root.visible) return false;
    out.copy(s.body.pos).y += s.def.look.height * 0.9;
    return true;
  };
  private say(lines: Line[], done?: (choice: number) => void) { this.ui.dialogue(lines, done ?? (() => {}), { look: this.look }); }

  private talk(s: Soul) {
    const name = s.def.name, r = s.body;
    // Whoever is spoken to stops what they are doing and turns round, unless they are asleep.
    if (r && r.pose !== 'sleep' && !this.sieged) { r.go(r.pos, 'stand'); r.left = 8; }
    this.speaking = s;
    if (s.state === 'waiting' || s.state === 'fled' || (s.state === 'home' && !this.home.hearth)) {
      const intro: Line[] = s.met ? [] : s.def.meet.map(([who, text]) => ({ who, text }));
      s.met = true;
      const opener = s.state === 'fled' ? s.def.fled : s.state === 'home' ? 'There is no fire to live by. I will wait here until there is one.' : intro.length ? '' : s.def.want;
      const lines = [...intro, ...(opener ? [{ who: name, text: opener }] : [])], ask = lines.pop() ?? { who: name, text: s.def.want };
      lines.push({ ...ask, choices: ['Come and live at my hearth.', 'Not yet.'] });
      this.say(lines, (c) => { if (c === 0) this.invite(s); });
      return;
    }
    const opts: [string, () => void][] = [], content = this.content(s), e = s.def.errand;
    if (s.hurt <= 0 && content) opts.push(...this.services(s));
    if (!content) opts.push(['What do you need?', () => this.needs(s)]);
    else if (s.errand === 'none') opts.push(['Is there anything I can do?', () => this.offerErrand(s)]);
    else if (s.errand === 'open') opts.push([e.give && this.ctx.rpg.count(e.give) >= e.goal ? 'I have what you asked for.' : e.give || s.count < e.goal ? `About ${e.title.toLowerCase()}.` : 'It is done.', () => this.errand(s)]);
    opts.push(['I should go.', () => {}]);
    this.say([{ who: name, text: this.line(s), choices: opts.map((o) => o[0]) }], (c) => opts[c]?.[1]());
  }

  /** Today's line, or what is on their mind. */
  private line(s: Soul) {
    if (s.hurt > 0) return s.def.hurt;
    if (eclipse.active) return s.def.red;
    if (!this.content(s)) return `${s.def.want}`;
    const lines = s.def.lines[this.stage];
    return lines[(this.day + FOLK.indexOf(s.def)) % lines.length];
  }

  private invite(s: Soul) {
    const name = s.def.name, h = this.home.hearth;
    if (!h) { this.say([{ who: name, text: 'You do not have a hearth. Make one, light it, and ask me again.' }]); return; }
    survey(this.ctx, this.base);
    const counted = this.residents.includes(s) ? this.residents.length : this.residents.length + 1, lack = missing(this.base, s.def.needs, counted);
    if (lack.length) { this.say([{ who: name, text: s.def.want }, { who: '', text: `Your hearth still needs ${list(lack)}.` }]); return; }
    s.state = 'home'; s.away = 0;
    if (!this.order.includes(s.def.id)) this.order.push(s.def.id);
    this.say([{ who: name, text: s.def.yes }], () => {
      this.ui.notice({ kind: 'Lives at your hearth', title: s.def.name, text: s.def.gift, color: '#f2d49a', seconds: 7 });
      this.ctx.audio.sfx('bell', { volume: 0.6 });
      this.ctx.save();
    });
  }

  private needs(s: Soul) {
    survey(this.ctx, this.base);
    const lack = missing(this.base, s.def.needs, this.residents.indexOf(s) + 1);
    this.say([{ who: s.def.name, text: s.def.want }, { who: '', text: lack.length ? `Still needed: ${list(lack)}. ${s.def.name} will not help until then.` : 'You have it all now. Give it a moment.' }]);
  }

  private services(s: Soul): [string, () => void][] {
    const { ctx } = this, name = s.def.name, today = s.served < this.day;
    switch (s.def.id) {
      case 'hesk': return [['Let me use your forge.', () => ctx.ui.open('forge')]];
      case 'sabi': return [['Is there something to eat?', () => this.meal(s)]];
      case 'pell': return [['How is my flask?', () => this.say([{ who: name, text: `Better than it was. ${s.errand === 'done' ? 'One more of them, too. ' : ''}Twenty in a hundred better, while I am here to keep it.` }])]];
      case 'noa': return [['Anything out there?', () => (today ? this.scout(s) : this.say([{ who: name, text: 'Tomorrow. I have to sleep sometime.' }]))]];
      case 'kit': return [['Tell me a story.', () => (today ? this.tell(s) : this.say([{ who: name, text: 'One a day. Gran said more than that rots your teeth.' }]))]];
      case 'daro': return [['How are the walls?', () => { const f = this.home.safety; this.say([{ who: name, text: f ? `${f.word}. ${f.fixes.length ? `It wants ${list(f.fixes)}.` : 'I would not change a thing. I would, but I will not.'} If they dig through, I patch it after.` : 'Ask me when the fire has been lit a while.' }]); }]];
    }
  }

  private meal(s: Soul) {
    const { ctx } = this, name = s.def.name;
    if (this.fed) { this.say([{ who: name, text: 'You have eaten. Rest by the fire first, then eat again.' }]); return; }
    const menu = MEALS.filter((m) => !m.glass || (s.errand === 'done' && ctx.rpg.count(GLASS) > 0));
    this.say([{ who: name, text: 'What will it be?', choices: [...menu.map((m) => `${m.name}: ${m.text}${m.glass ? ', 1 Eclipse Glass' : ''}`), 'Nothing.'] }], (c) => {
      const m = menu[c];
      if (!m || (m.glass && !ctx.rpg.take(GLASS, 1))) return;
      host(ctx).buff('meal', m.mods, MEAL_SECONDS);
      this.fed = true;
      ctx.audio.sfx('heal', { pitch: 0.8 });
      ctx.ui.toast(`${m.name}. ${m.text}, for ten minutes.`);
    });
  }

  /** Noa marks a place on the map that the player has not found. */
  private scout(s: Soul, all = false) {
    const { ctx } = this, h = this.home.hearth!, seen = this.story.seen, list = ctx.sites(h.x, h.z, all ? 500 : 700).filter((v) => (v.kind === 'dungeon' || v.kind === 'landmark') && !seen.has(v.id));
    s.served = this.day;
    if (!list.length) { this.say([{ who: s.def.name, text: 'Nothing around here you have not seen. Go further. Not tonight.' }]); return; }
    for (const v of all ? list : list.slice(0, 1)) seen.add(v.id);
    const v = list[0], dx = v.x - h.x, dz = v.z - h.z, way = COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
    ctx.audio.sfx('open', { pitch: 1.2 });
    if (!all) this.say([{ who: s.def.name, text: `${v.name}. About ${Math.round(Math.hypot(dx, dz) / 10) * 10} paces ${way}. It is on your map.` }]);
  }

  /** Kit's gran knew something about all of them. */
  private tell(s: Soul) {
    const { ctx } = this, next = COURTS.find((c) => !ctx.story.slain.has(c)) ?? (ctx.flags.has('turned') && !ctx.story.slain.has('vey') ? 'vey' : null);
    s.served = this.day;
    ctx.rpg.addXp(30);
    if (next) {
      const tells = TELLS[next], tell = tells[this.day % tells.length];
      this.say([{ who: s.def.name, text: GRAN[next] }], () => this.ui.notice({ kind: 'Kit’s story', title: SOVEREIGNS[next].name, text: tell, color: '#f2d49a', seconds: 8 }));
      return;
    }
    const mix = pair(ctx);
    this.say([{ who: s.def.name, text: mix ? `Gran said some powers do not get on. ${mix.text}.` : 'Gran said the end of a story is just a place to sit down. So sit down.' }]);
  }

  private offerErrand(s: Soul) {
    const e = s.def.errand;
    this.say([...e.offer.map(([who, text]) => ({ who, text })), { who: '', text: `${e.detail}.`, choices: ['I will do it.', 'Not now.'] }], (c) => {
      if (c !== 0) return;
      s.errand = 'open'; s.count = 0;
      this.ui.notice({ kind: s.def.name, title: e.title, text: e.detail, color: '#f2d49a' });
      this.ctx.audio.sfx('quest');
    });
  }

  private errand(s: Soul) {
    const { ctx } = this, e = s.def.errand, have = e.give ? ctx.rpg.count(e.give) : s.count;
    if (have < e.goal) { this.say([{ who: s.def.name, text: `${e.detail}. ${have} of ${e.goal} so far.` }]); return; }
    if (e.give && !ctx.rpg.take(e.give, e.goal)) return;
    s.errand = 'done';
    this.say(e.done.map(([who, text]) => ({ who, text })), () => {
      ctx.rpg.addXp(150);
      if (s.def.id === 'noa') { ctx.rpg.ash += 250; this.scout(s, true); }
      if (s.def.id === 'kit') ctx.rpg.ash += 300;
      if (s.def.id === 'daro') ctx.rpg.ash += 400;
      this.ui.notice({ kind: 'Done', title: e.title, text: s.def.gift, color: '#ffcf6b' });
      ctx.audio.sfx('quest');
      ctx.save();
    });
  }

  private view(): PersonView[] {
    survey(this.ctx, this.base);
    return this.souls.filter((s) => s.state !== 'unknown').map((s) => {
      const i = this.residents.indexOf(s), lack = missing(this.base, s.def.needs, i >= 0 ? i + 1 : this.residents.length + 1);
      const where = this.gone ? 'Gone' : s.state === 'fled' ? (s.away < 0 ? 'Ran to the Last Lantern. Go and ask them home' : 'Ran to the Last Lantern, for now') : s.state === 'waiting' ? 'Waiting to be asked' : !this.home.hearth ? 'Waiting for a hearth, at the Last Lantern' : s.hurt > 0 ? 'At home, hurt' : lack.length ? 'At home, but not helping' : 'At home';
      return { name: s.def.name, role: s.def.role, where, gift: s.def.gift, wants: lack.length ? `Needs ${list(lack)}.` : '' };
    });
  }

  // --- Saving --------------------------------------------------------------------

  serialize(): SavedFolk {
    return {
      souls: this.souls.filter((s) => s.state !== 'unknown').map((s) => ({ id: s.def.id, state: s.state, at: [s.at.x, s.at.y, s.at.z], met: s.met, hurt: s.hurt, away: s.away, errand: s.errand, count: s.count, served: s.served })),
      day: this.day, dungeons: this.dungeons, fed: this.fed, order: [...this.order],
    };
  }

  restore(data: unknown) {
    const d = (data ?? {}) as Partial<SavedFolk>;
    for (const s of this.souls) {
      const v = d.souls?.find((x) => x.id === s.def.id);
      s.state = v && ['waiting', 'home', 'fled'].includes(v.state) ? v.state : 'unknown';
      s.at.set(...(v?.at ?? [0, -1, 0]));
      s.met = !!v?.met; s.hurt = Math.max(0, v?.hurt ?? 0); s.away = v?.away ?? 0;
      s.errand = v?.errand === 'open' || v?.errand === 'done' ? v.errand : 'none';
      s.count = Math.max(0, v?.count ?? 0); s.served = v?.served ?? -1;
      if (s.body) this.hide(s);
    }
    this.day = d.day ?? 0; this.dungeons = d.dungeons ?? 0; this.fed = !!d.fed;
    this.order = (d.order ?? []).filter((id) => FOLK.some((f) => f.id === id));
    for (const s of this.souls) if ((s.state === 'home' || s.state === 'fled') && !this.order.includes(s.def.id)) this.order.push(s.def.id);
    this.won = this.lost = -1;
  }
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const list = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
