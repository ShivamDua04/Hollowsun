import * as THREE from 'three';
import * as B from '../../blocks';
import type { Ctx } from '../../core/contract';
import { Creature } from '../../actors/mobs/creature';
import { ITEMS } from '../items';
import type { Homestead } from './homestead';
import type { OwedRaid } from './homestead';
import { assess, WEAK } from './safety';
import { eclipse } from '../../world/eclipse';

/** What the land around the hearth would send, and how strong. Weights per kind. */
export interface RaidPlan { kinds: [string, number][]; tier: number }

/** Raids happen only while the player is this close to the hearth. Farther than LEAVE, a raid is abandoned. */
const RANGE = 40, LEAVE = 64;
const WARN = 20, TICK = 0.25, ROLL = 5;
/** Seconds of presence before the first raid can come, for any hearth, and for one that is well hidden. */
const GRACE = 360, HIDDEN_GRACE = 5400;
/** Seconds the dead must have the fire to themselves to put it out. */
const SIEGE = 12;
/** After this long they give up. */
const GIVE_UP = 180;
const CROWD = 40;
/** Inside this distance of the fire the walls are the player's, and stone is meant to hold. Outside it is only land. */
const YARD = 12;
/** Seconds a raider will spend stuck against land it cannot dig before it goes under and comes up nearer. */
const BURROW = 3;
const RED = 0xff2e3c;
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

interface Raider {
  c: Creature; best: number; stuck: number; aware: boolean;
  /** Its own copy of the fire, to march to, and a place beside a wall to try instead. */
  goal: THREE.Vector3; side: THREE.Vector3;
  /** Seconds spent against something it cannot dig, and which way it last went round. */
  blocked: number; turn: number;
}
interface Raid {
  /** Where they come from, and the word for it. */
  from: THREE.Vector3; wind: string; angle: number;
  /** Seconds of warning left. Below zero they are here. */
  left: number;
  /** Still to come, per wave. */
  waves: number[]; wave: number; total: number;
  members: Raider[];
  siege: number; time: number; beacon: number;
  tier: number; told: Set<string>;
}

/**
 * The dead come for a hearth now and then, but only while its owner is there to see it.
 * How often depends on how safe the hearth is. They want the fire, and they will dig through dirt and wood to get to it.
 */
export class Raids {
  private raid: Raid | null = null;
  private judgeClock = 0; private rollClock = ROLL; private tickClock = 0;
  private dirty = false;
  /** Damage done to blocks so far, by cell. */
  private chips = new Map<number, number>();
  private fire = new THREE.Vector3();

  constructor(private ctx: Ctx, private plan: () => RaidPlan) {
    const near = (e: { x: number; z: number }) => { const h = this.home.hearth; if (h && Math.abs(e.x - h.x) < 12 && Math.abs(e.z - h.z) < 12) this.dirty = true; };
    ctx.events.on('blockPlaced', near);
    ctx.events.on('blockBroken', near);
    ctx.events.on('playerDeath', () => { if (this.raid && this.raid.left <= 0) this.lose(); else if (this.raid) this.end(); });
  }

  private get home() { return this.ctx.rpg.homestead as Homestead; }
  /** 'calm', 'warning' while they are on their way, or 'raid'. */
  get state() { return !this.raid ? 'calm' : this.raid.left > 0 ? 'warning' : 'raid'; }
  get raiders() { return this.raid?.members.map((m) => m.c) ?? []; }
  /** Seconds a raid takes on average, for a hearth of this score. */
  static mean(score: number) { return 600 * Math.pow(30, score / 100); }

  update(dt: number) {
    const { ctx } = this, h = this.home.hearth;
    if (ctx.mode !== 'story' || !h) { if (this.raid) this.end(); return; }
    const p = ctx.player.pos, d = Math.hypot(p.x - h.x - 0.5, p.z - h.z - 0.5), here = d < RANGE && Math.abs(p.y - h.y) < 24;
    this.fire.set(h.x + 0.5, h.y, h.z + 0.5);
    if (here && ctx.world.isReady(h.x, h.z) && ((this.judgeClock -= dt) <= 0 || (this.dirty && this.judgeClock < 3.5))) {
      this.judgeClock = 4; this.dirty = false;
      this.home.judge(assess(ctx, h.x, h.y, h.z));
    }
    if (this.raid) { this.step(dt, d); return; }
    if (!here || this.home.doused) return;
    // A raid that was under way when the game was left comes back, with whoever was still coming.
    const owed = this.home.log.owed;
    if (owed) { if (ctx.world.isReady(h.x, h.z) && !ctx.actors.list.some((a) => a.isBoss && a.alive) && !this.start(owed)) this.home.log.owed = undefined; return; }
    this.home.log.calm += dt;
    if ((this.rollClock -= dt) > 0) return;
    this.rollClock = ROLL;
    const s = this.home.safety;
    if (!s || ctx.combat.inCombat || ctx.combat.dead || ctx.actors.list.some((a) => a.isBoss && a.alive)) return;
    if (this.home.log.calm < (s.word === 'Hidden' ? HIDDEN_GRACE : GRACE)) return;
    // An eclipse night brings them three times as often.
    if (Math.random() < (ROLL / Raids.mean(s.score)) * (ctx.sky.isNight ? 1.6 : 0.5) * (eclipse.active ? 3 : 1)) this.start();
  }

  /**
   * Sends a raid on its way. Returns false if there is no open ground for them to come from.
   * `owed` is one that was cut short by leaving the game: it comes from the same side, as many as were still coming.
   */
  start(owed?: OwedRaid): boolean {
    const h = this.home.hearth;
    if (!h || this.raid || this.home.doused) return false;
    const plan = this.plan(), base = owed?.angle ?? Math.random() * Math.PI * 2;
    for (let i = 0; i < 16; i++) {
      const angle = base + i * 2.4, from = this.ground(this.fire.x + Math.cos(angle) * 33, this.fire.z + Math.sin(angle) * 33);
      if (!from) continue;
      const s = this.home.safety?.score ?? 50, level = this.ctx.rpg.level, tier = owed?.tier ?? plan.tier;
      const total = owed ? THREE.MathUtils.clamp(Math.round(owed.count), 1, 12) : THREE.MathUtils.clamp(3 + plan.tier + Math.floor(level / 4) + (s < 30 ? 2 : s < 52 ? 1 : 0), 4, 12);
      const first = total >= 7 ? Math.ceil(total * 0.6) : total;
      const bearing = Math.round(((Math.atan2(from.x - this.fire.x, -(from.z - this.fire.z)) / (Math.PI * 2)) * 8 + 8)) % 8;
      this.raid = { from, wind: WINDS[bearing], angle, left: WARN, waves: first < total ? [first, total - first] : [total], wave: 0, total, members: [], siege: 0, time: 0, beacon: 0, tier, told: new Set() };
      this.home.log.owed = { angle, count: total, tier };
      const { audio, ui } = this.ctx;
      audio.sfx('raidBell', { at: this.fire });
      audio.sfx('raidApproach', { at: from });
      ui.subtitle('Vey', owed ? `They did not forget. ${total === 1 ? 'One is' : `${total} are`} still coming, from the ${this.raid.wind}.` : `Something is coming for the fire. From the ${this.raid.wind}.`, 5);
      ui.toast(owed ? `The raid is not over. About ${WARN} seconds.` : `A raid. About ${WARN} seconds. Get ready.`);
      return true;
    }
    return false;
  }

  // --- A raid in progress ---------------------------------------------------

  private step(dt: number, far: number) {
    const r = this.raid!, { ctx } = this;
    if (far > LEAVE) { if (r.left > 0) this.end(); else this.abandon(); return; }
    r.left -= dt;
    if ((r.beacon -= dt) <= 0) this.signal(r);
    if (r.left > 0) {
      ctx.ui.boss({ name: 'They Are Coming', title: `From the ${r.wind}`, hp: 1 - r.left / WARN, phase: 0, phases: r.waves.length, color: RED });
      return;
    }
    r.time += dt;
    if (r.wave === 0) {
      this.arrive(r);
      // Nowhere for them to stand after all.
      if (!r.members.length) { this.end(); return; }
      ctx.ui.subtitle('Vey', 'Here they are. Keep them off the fire.', 4);
    }
    if ((this.tickClock -= dt) > 0) return;
    this.tickClock = TICK;
    let alive = 0, near = false;
    for (const m of r.members) {
      if (!m.c.alive) continue;
      alive++;
      this.drive(m);
      if (Math.hypot(m.c.pos.x - this.fire.x, m.c.pos.z - this.fire.z) < 3 && Math.abs(m.c.pos.y - this.fire.y) < 3) near = true;
    }
    if (r.wave < r.waves.length && (alive <= r.members.length * 0.4 || r.time > 30 * r.wave)) {
      this.arrive(r);
      this.say(r, 'more', 'More behind them.');
    }
    const p = ctx.player.pos, held = Math.hypot(p.x - this.fire.x, p.z - this.fire.z) < 8;
    if (near && !held) { r.siege += TICK; this.say(r, 'fire', 'They are at the fire. Get back there.'); } else r.siege = Math.max(0, r.siege - TICK * 0.5);
    let left = alive;
    for (let i = r.wave; i < r.waves.length; i++) left += r.waves[i];
    if (this.home.log.owed) this.home.log.owed.count = left;
    ctx.ui.boss({ name: 'Raid', title: 'Keep them off the fire', hp: left / r.total, phase: r.wave, phases: r.waves.length, color: RED, stagger: r.siege / SIEGE });
    if (r.siege >= SIEGE) this.lose();
    else if (!left) this.win(false);
    else if (r.time > GIVE_UP && r.wave >= r.waves.length) this.win(true);
  }

  /** A pillar of red smoke where they will come from, so the player can look that way. */
  private signal(r: Raid) {
    const { fx } = this.ctx, top = _v.copy(r.from).setY(r.from.y + 28);
    r.beacon = r.left > 0 ? 1.2 : 99;
    // Their drums, louder as they come.
    if (r.left > 0) this.ctx.audio.sfx('raidApproach', { at: r.from, volume: 0.5 + 0.5 * (1 - r.left / WARN) });
    fx.beam(r.from, top, { color: RED, width: 1.6, seconds: 1.5 });
    fx.burst(r.from, { color: RED, count: 12, speed: 2.5, size: 0.12, seconds: 1.8, gravity: -5 });
    fx.light(_w.copy(r.from).setY(r.from.y + 1.5), { color: RED, intensity: 3, radius: 12, seconds: 1.3 });
    fx.smoke(r.from, { color: 0x2a0a10, count: 6, size: 1.4, seconds: 2.2, rise: 3 });
  }

  private arrive(r: Raid) {
    const n = r.waves[r.wave], plan = this.plan(), kinds = plan.kinds, actors = this.ctx.actors;
    const side = r.angle + (Math.random() < 0.5 ? 0.7 : -0.7), from = r.wave === 0 ? r.from : this.ground(this.fire.x + Math.cos(side) * 33, this.fire.z + Math.sin(side) * 33) ?? r.from;
    let fliers = r.members.filter((m) => m.c.flying).length;
    for (let i = 0; i < n && actors.list.length < CROWD; i++) {
      let kind = pick(kinds);
      if (kind === 'wailer' && fliers++ >= 1) kind = 'husk';
      const lead = r.wave === 0 && i === 0 && (plan.tier >= 3 || (this.home.safety?.word ?? '') === 'Hunted');
      if (lead) kind = kinds.some(([k]) => k === 'gravewarden') ? 'gravewarden' : 'husk';
      const at = this.ground(from.x + (Math.random() - 0.5) * 8, from.z + (Math.random() - 0.5) * 8, from.y) ?? from;
      const c = actors.spawn(kind, at, { tier: r.tier });
      if (!(c instanceof Creature)) continue;
      if (lead) c.crown();
      c.brand();
      c.sight = 30;
      const goal = this.fire.clone();
      c.march = goal; c.marchPace = 0.85;
      r.members.push({ c, best: Infinity, stuck: 0, aware: false, goal, side: new THREE.Vector3(), blocked: 0, turn: Math.random() < 0.5 ? 1 : -1 });
    }
    r.wave++;
  }

  /** Keeps a raider on its way to the fire, and lets it dig when a wall is in the way. */
  private drive(m: Raider) {
    const c = m.c, goal = c.aware ? this.ctx.player.pos : this.fire;
    if (!c.aware && !c.acting && !c.march && Math.hypot(c.pos.x - this.fire.x, c.pos.z - this.fire.z) > 3.2) { c.march = m.goal; c.marchPace = 0.85; }
    const d = Math.hypot(goal.x - c.pos.x, goal.z - c.pos.z);
    if (m.aware !== c.aware) { m.aware = c.aware; m.best = d; m.stuck = 0; }
    if (d < m.best - 0.4) { m.best = d; m.stuck = 0; m.blocked = 0; } else m.stuck += TICK;
    if (m.stuck < 1.2 || d <= 2.6 || c.flying) return;
    const met = this.claw(m, goal, d);
    if (met !== 'dug') this.around(m, goal, d, met === 'stone');
  }

  /**
   * Nothing to dig, or only stone. At the player's walls they try along the wall for a weaker place, since stone is meant
   * to hold. Out on the land, a cliff or a boulder is not a defence, so after a while they go under it and come up nearer.
   */
  private around(m: Raider, goal: THREE.Vector3, d: number, stone: boolean) {
    const c = m.c, home = Math.hypot(c.pos.x - this.fire.x, c.pos.z - this.fire.z) < YARD;
    // In the yard with nothing in front, it is only finding its feet in a hole it dug.
    if (home && !stone) return;
    m.blocked += TICK;
    if (!home && m.blocked >= BURROW) {
      const back = Math.max(YARD + 2, d - 12), ax = (c.pos.x - goal.x) / d, az = (c.pos.z - goal.z) / d;
      for (const lean of [0, 0.35, -0.35, 0.7, -0.7]) {
        const cos = Math.cos(lean), sin = Math.sin(lean), at = this.ground(this.fire.x + (ax * cos - az * sin) * back, this.fire.z + (az * cos + ax * sin) * back);
        if (!at) continue;
        c.resurface(at);
        m.best = Infinity; m.stuck = 0; m.blocked = 0;
        return;
      }
      return;
    }
    if (c.march === m.side || m.blocked < 1.2) return;
    // Five blocks along the wall, the other way from last time.
    m.turn = -m.turn;
    const dx = (goal.x - c.pos.x) / d, dz = (goal.z - c.pos.z) / d;
    m.side.set(c.pos.x - dz * 5 * m.turn, c.pos.y, c.pos.z + dx * 5 * m.turn);
    c.march = m.side; c.marchPace = 0.85;
  }

  /** Digs at whatever weak block stands in the way. Says whether it dug, met stone, or found nothing in front. */
  private claw(m: Raider, goal: THREE.Vector3, d: number): 'dug' | 'stone' | 'clear' {
    const c = m.c, { world, audio, fx } = this.ctx, dx = (goal.x - c.pos.x) / d, dz = (goal.z - c.pos.z) / d;
    for (const reach of [c.radius + 0.5, c.radius + 1.2]) for (let h = 0; h < 2; h++) {
      const x = Math.floor(c.pos.x + dx * reach), y = Math.floor(c.pos.y + 0.2) + h, z = Math.floor(c.pos.z + dz * reach), id = world.get(x, y, z);
      if (id <= 0 || !B.SOLID[id]) continue;
      // Stone holds. They look for another way, which the walls may not have.
      if (!WEAK[id] || B.isFurniture(id) || world.gen.structures.isProtected(x, y, z)) return 'stone';
      c.yaw = Math.atan2(-dx, -dz);
      const key = ((x + 0x8000) * 0x10000 + (z + 0x8000)) * 128 + y, done = (this.chips.get(key) ?? 0) + TICK / (1.2 + B.BLOCKS[id].hardness * 5);
      const at = _v.set(x + 0.5, y + 0.5, z + 0.5);
      if (done < 1) {
        this.chips.set(key, done);
        audio.sfx('hit', { at, volume: 0.35, pitch: 0.6 + Math.random() * 0.2 });
        fx.burst(at, { color: 0x6b5a50, count: 4, speed: 1.6, size: 0.06, seconds: 0.5, gravity: 6 });
        return 'dug';
      }
      this.chips.delete(key);
      world.set(x, y, z, B.AIR);
      this.ctx.debris(x, y, z, id);
      audio.sfx('hitHeavy', { at, volume: 0.7, pitch: 0.7 });
      this.say(this.raid!, 'wall', 'They are through the wall.');
      m.stuck = 0; m.best = Infinity; m.blocked = 0;
      return 'dug';
    }
    return 'clear';
  }

  // --- How it ends ----------------------------------------------------------

  private win(tired: boolean) {
    const r = this.raid!, { ui, audio } = this.ctx, big = r.total >= 9 || (this.home.safety?.word ?? '') === 'Hunted';
    this.end();
    this.home.log.won++;
    this.home.reward(tired ? 'common' : big ? 'rare' : 'common', r.tier, this.fire.clone().setY(this.fire.y + 1.4));
    ui.banner({ title: 'Raid Held Off', subtitle: tired ? 'They gave up and went back into the dark' : 'The fire still burns', kind: 'victory', seconds: 4 });
    audio.sfx('quest');
    this.ctx.save();
  }

  /** They had the fire to themselves for long enough: it goes out, and one thing leaves with them. */
  private lose() {
    const { ui } = this.ctx;
    this.end();
    this.home.log.lost++;
    this.home.douse();
    const s = this.home.steal(), name = s && ITEMS.get(s.id)?.name;
    ui.banner({ title: 'The Hearth Is Cold', subtitle: s ? `They took ${s.count > 1 ? `${s.count} ` : ''}${name} from a strongbox` : 'They found nothing worth taking', kind: 'death', seconds: 4.5 });
    ui.subtitle('Vey', 'Light it again. Then build better walls.', 5);
  }

  /** The player walked away from a raid. They have the place, but take nothing. */
  private abandon() {
    this.end();
    this.home.log.lost++;
    this.home.douse();
    this.ctx.ui.subtitle('Vey', 'You left them the fire. It is out now.', 5);
  }

  /** The dead that are left sink back into the ground. */
  private end() {
    for (const m of this.raid?.members ?? []) if (m.c.alive) m.c.crumble();
    this.raid = null;
    this.home.log.owed = undefined;
    this.chips.clear();
    this.home.log.calm = 0;
    this.ctx.ui.boss(null);
  }

  private say(r: Raid, id: string, text: string) {
    if (r.told.has(id)) return;
    r.told.add(id);
    this.ctx.ui.subtitle('Vey', text, 3.5);
  }

  /** Open, dry ground outside any guarded place, near a height. */
  private ground(x: number, z: number, near = this.fire.y): THREE.Vector3 | null {
    const { world, sites } = this.ctx, bx = Math.floor(x), bz = Math.floor(z);
    if (!world.isReady(bx, bz)) return null;
    const y = world.topSolid(bx, bz);
    if (Math.abs(y + 1 - near) > 14 || B.BLOCKS[world.get(bx, y, bz)]?.shape !== 'cube' || B.waterLevel(world.get(bx, y + 1, bz)) > 0) return null;
    if (sites(x, z, 6).some((s) => s.kind === 'sanctuary' || s.kind === 'arena' || s.kind === 'dungeon')) return null;
    return new THREE.Vector3(bx + 0.5, y + 1, bz + 0.5);
  }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
function pick(table: [string, number][]): string {
  let r = Math.random() * table.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of table) if ((r -= w) <= 0) return k;
  return table[0]?.[0] ?? 'husk';
}
