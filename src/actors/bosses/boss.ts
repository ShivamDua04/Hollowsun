import * as THREE from 'three';
import { ELEMENT_COLOR, SOVEREIGNS, type Actor, type Ctx, type Damage, type Element, type Projectile, type SovereignId, type StatusKind } from '../../core/contract';
import { Enemy, type EnemyStats } from '../enemy';
import { Arena } from './arena';
import { Cloth, type ClothSpec } from './kit/cloth';
import { Aura, Threads, Zone, type ZoneStyle } from './kit/props';
import { Rig, type Build, type Pose } from './kit/rig';
import { Runner, over, smooth, type Script } from './kit/script';
import { Skin } from './kit/skin';

/** Cuts in one run before a Sovereign answers: a full light string. Dodge after it and the answer misses. */
const PRESS_LIMIT = 4;
/** A pause this long between cuts ends the run. A dodge or a step back is enough. */
const PRESS_GAP = 1.1;
/** How long the answer glows before it bursts: long enough to read and dodge. */
export const ANSWER_WARN = 0.42;
/** What a cut past a full string still does, until the player steps out of the run. */
const GLANCE = 0.3;
/** Share of a light cut's stagger a Sovereign feels. */
const LIGHT_POISE = 0.4;
/** Each answer the player stands through, never stepping out, hits this much harder than the last. */
const ANSWER_GROWS = 0.35;
/** Seconds in a Sovereign's face, never stepping out, before it answers that too. */
const HUG_LIMIT = 4.5;
/** How close counts as in its face, past its own radius. */
const HUG_REACH = 2;
/** What the answer to standing close does, against 3.2 for cutting without pause. */
const HUG_K = 2;
/** A rite it saw this recently is braced for. Each recast in the window does less. */
const SEEN_TIME = 8, SEEN_K = [1, 0.5, 0.3];
/** How long a rite's damage belongs to the cast that made it. */
const SEEN_HOLD = 2.5;
/** A dodge this close to the blow is a read. */
const READ_EARLY = 0.4, READ_LATE = 0.45;
/** After a read dodge or a parry it stands open: cuts bite harder, shake it properly and do not count as pressing. */
const OPEN_TIME = 2.5, OPEN_K = 1.4;

export interface Move {
  id: string; run: () => Script;
  /** Distance to the player at which it makes sense, in blocks. */
  near?: number; far?: number;
  weight?: number; phases?: number[];
  /** Seconds before it may be used again. */
  rest?: number;
}
export interface Hit { reach?: number; angle?: number; parry?: boolean; push?: number; lift?: number; element?: Element; status?: Damage['status']; poise?: number }
export interface Lines { intro: string[]; phases: string[]; ultimate: string; taunt: string; farewell: string[] }

const UP = new THREE.Vector3(0, 1, 0);
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Horizontal direction for an angle, matching `Arena.at`. */
export const dirOf = (a: number) => v3(Math.sin(a), 0, Math.cos(a));
export const TAU = Math.PI * 2;

/**
 * A Sovereign: picks scripted attacks by distance without repeating itself, moves through phases at fixed
 * health gates, breaks when its poise runs out, and owns every hazard it leaves behind so that ending the
 * fight leaves nothing in the world.
 */
export abstract class Boss extends Enemy {
  readonly color: number;
  readonly element: Element;
  phase = 1;
  phases = 3;
  /** Between the glint and the blow. */
  get winding() { return this.fighting && Math.abs(this.ctx.time - this.glintAt - 0.09) < 0.29; }
  /** Name shown on the health bar. */
  title: { name: string; title: string };
  /** The fight is on: it thinks and can be hurt. */
  fighting = false;
  /** Holds the music back, for a Sovereign who uses silence. */
  quiet = false;
  arena: Arena;
  abstract readonly lines: Lines;
  abstract readonly moves: Move[];
  /** Everything that hangs in the world rather than on the body. */
  readonly stage = new THREE.Group();
  readonly body = new THREE.Group();
  readonly skin: Skin;
  readonly aura: Aura;
  readonly threads: Threads;
  rig!: Rig;

  protected gates = [0.66, 0.33];
  /** Distance it likes to keep while waiting. */
  protected range = 4.5;
  /** Turn rate towards the player, radians per second. 0 commits to a direction. */
  protected track = 5;
  /** Cannot be staggered. */
  protected steady = false;
  /** Height above the floor for floating bosses. */
  protected hover = 0;
  /** True once the last swing was parried; scripts clear it. */
  protected parried = false;
  /** Seconds of breathing room between attacks, per phase. */
  protected pauses = [1.05, 0.8, 0.6, 0.5];
  protected cloths: Cloth[] = [];
  protected fightTime = 0;

  private main = new Runner();
  private hazards = new Set<Runner>();
  private zones = new Set<Zone>();
  private volley = 0;
  private recent: string[] = [];
  private usedAt = new Map<string, number>();
  private ultAt = -1;
  /** The last attack ran straight into this one. Never twice in a row. */
  private chained = false;
  private ascending = false;
  private glintAt = -9;
  /** Cuts taken in one unbroken run, and when the last landed. A player who never stops swinging gets answered. */
  private pressure = 0;
  /** The same run, not cleared by the answer: only stepping out of it ends it. */
  private run = 0;
  private pressedAt = -9;
  private answerAt = -9;
  private answering = false;
  /** Answers in a row that the player stood through. */
  private stood = 0;
  /** Seconds the player has stood in its face since last stepping out. */
  private hug = 0;
  /** When it last saw each rite and how many times in a row; how much the current cast's damage is dulled, and until when. */
  private seen = new Map<string, { at: number; times: number }>();
  private riteK = 1; private riteUntil = -9;
  /** When the player last began a dodge, and last got hurt by this body. */
  private dodgedAt = -9; private hurtAt = -9; private wasDodging = false;
  /** The glint already judged as read or not. */
  private judged = -9;
  /** Open after being read, until this time. */
  private openUntil = -9;
  private ulting = false;
  private off: () => void;

  /** Where the face is during the last scene, in body heights. */
  readonly faceAt: number = 0.74;

  constructor(ctx: Ctx, readonly sovereign: SovereignId, at: THREE.Vector3, stats: Omit<EnemyStats, 'xp' | 'ash' | 'weight'>, aura: { width: number; height: number }) {
    super(ctx, sovereign, at, { ...stats, weight: 1, xp: 400, ash: 300 });
    const s = SOVEREIGNS[sovereign];
    this.element = s.element; this.color = ELEMENT_COLOR[s.element]; this.title = { name: s.name, title: s.title };
    this.isBoss = true; this.corpseTime = Infinity;
    this.skin = new Skin(this.color);
    this.aura = new Aura(this.color, aura.width, aura.height);
    this.threads = new Threads(160, this.color);
    this.arena = new Arena(ctx, at.clone(), 24);
    this.root.add(this.body);
    this.stage.add(this.aura.mesh, this.threads.mesh);
    ctx.scene.add(this.stage);
    const parried = ctx.events.on('parry', (e) => { if (e.attacker === this) { this.onParried(); this.pressure = this.run = 0; this.opened(); } });
    const blocked = ctx.events.on('blocked', (e) => { if (e.attacker === this) this.pressure = this.run = 0; });
    const dodged = ctx.events.on('perfectDodge', (e) => { if (e.attacker === this) this.opened(); });
    const hurt = ctx.events.on('damage', (e) => { if (e.target === ctx.combat.actor && e.dealt > 0 && e.info.source === this) this.hurtAt = ctx.time; });
    const cast = ctx.events.on('cast', (e) => this.saw(e.rite.id));
    this.off = () => { parried(); blocked(); dodged(); hurt(); cast(); };
  }

  // --- For subclasses -----------------------------------------------------

  /** One arena-wide opening move after a phase change. */
  protected abstract surge(phase: number): Script;
  /** Changes the look for a phase. Called while the camera watches. */
  abstract transform(phase: number): void;
  protected abstract ultimate(): Script;
  /** Body language of the death scene. The encounter speaks the lines. */
  abstract farewell(): Script;
  /** Body language of the entrance, around four seconds. */
  abstract entrance(): Script;
  /** Per-frame visuals: floating parts, faces, particles. World matrices of the body are current. */
  protected abstract dress(dt: number): void;
  protected readonly staggerPose: Pose = { spine: [-28, 0, 0], head: [-24, 0, 0], armL: [14, 0, -12], armR: [14, 0, 12], legL: [70, 0, 0], shinL: [-100, 0, 0], legR: [10, 0, 0], shinR: [-70, 0, 0], drop: 0.42 };

  protected makeRig(build: Build): Rig { this.rig = new Rig(build); this.body.add(this.rig.root); return this.rig; }
  /** Hangs cloth on a bone or any other object. */
  protected drape(spec: ClothSpec): Cloth { const c = new Cloth(spec); this.cloths.push(c); this.stage.add(c.mesh); return c; }
  protected undrape(c: Cloth) { c.mesh.removeFromParent(); c.dispose(); this.cloths = this.cloths.filter((x) => x !== c); }
  protected wear(parent: THREE.Object3D, geometry: THREE.BufferGeometry): THREE.Mesh { const m = this.skin.mesh(geometry); parent.add(m); return m; }

  // --- Fight flow ---------------------------------------------------------

  /** Starts fighting, optionally in a later phase (retries and tests always start at 1). */
  engage(phase = 1) {
    if (phase > 1) { this.phase = phase; this.hp = Math.round(this.maxHp * this.gates[phase - 2]); for (let p = 2; p <= phase; p++) this.transform(p); }
    this.fighting = true;
  }
  /** Stops everything it is doing and removes its hazards. */
  calm() { this.fighting = false; this.interrupt(); this.halt(1); this.track = 0; }

  protected interrupt() {
    this.main.stop();
    for (const h of this.hazards) h.stop();
    this.hazards.clear();
    for (const z of this.zones) z.dispose();
    this.zones.clear();
    this.threads.clear();
    this.volley++;
    this.steady = false; this.track = 5; this.parried = false;
    this.root.visible = true; this.ghost = false; this.immune = false;
    this.skin.u.uDissolve.value = 0;
    this.onInterrupt();
  }
  /** Undo anything an attack may have left half done. */
  protected onInterrupt(): void {}

  protected think(dt: number) {
    // A blinded Sovereign still swings, but turns too slowly to follow a player who keeps moving.
    // Dazed, everything it does comes a little late.
    const dazed = this.hasStatus('dazed');
    if (this.track > 0) this.faceTowards(this.target.pos, this.track * (this.hasStatus('blind') ? 0.2 : 1) * (dazed ? 0.5 : 1), dt);
    // A dodge ends the run: the player is reading the fight, not leaning on the button.
    this.watch(dt);
    // Mid-move too: a Sovereign drops what it was doing to answer someone who will not stop cutting.
    if (this.fighting && this.main.busy && this.pressed && this.staggered <= 0 && !this.ascending && !this.ulting && !this.answering) { this.interrupt(); this.main.run(this.answer()); }
    if (this.fighting && !this.main.busy) this.main.run(this.nextTurn());
    this.main.tick(dazed ? dt * 0.55 : dt);
    if (!this.main.busy && !this.fighting) this.halt(dt);
  }

  private *nextTurn(): Script {
    if (this.hp <= this.gate + 1 && this.phase < this.phases) { yield* this.ascend(); return; }
    this.track = 5;
    const wild = this.hp < this.maxHp * 0.12 ? 0.6 : 1;
    const rules = this.ctx.stakes.rules;
    // On Hard it sometimes goes straight from one attack into the next, with no opening between.
    if (this.pressed || this.hugged) { yield* this.answer(); return; }
    if (!this.chained && Math.random() < rules.chain) this.chained = true;
    else { this.chained = false; yield* this.prowl((this.pauses[this.phase - 1] ?? 0.6) * rules.recovery * wild * (0.8 + Math.random() * 0.4)); }
    if (this.phase === this.phases && (this.ultAt < 0 ? this.hp < this.maxHp * (this.gates[this.phases - 2] * 0.8) : this.fightTime - this.ultAt > rules.ultimateEvery)) {
      this.ultAt = this.fightTime;
      this.steady = true;
      this.say(this.lines.ultimate, 3);
      this.ulting = true;
      try { yield* this.ultimate(); } finally { this.ulting = false; }
      this.steady = false;
      return;
    }
    const m = this.choose();
    if (!m) return;
    this.recent = [m.id, ...this.recent].slice(0, 2);
    this.usedAt.set(m.id, this.fightTime);
    yield* m.run();
    this.rig.pose({}, 0.45);
  }

  /** Runs one named attack now. Used by tests. */
  perform(id: string) { this.main.run(id === 'ultimate' ? this.ultimate() : id === 'surge' ? this.surge(this.phase) : this.moves.find((m) => m.id === id)!.run()); }

  private choose(): Move | null {
    const d = this.distTo(this.target);
    let fit = this.moves.filter((m) => (!m.phases || m.phases.includes(this.phase)) && d >= (m.near ?? 0) && d <= (m.far ?? 99) && this.fightTime - (this.usedAt.get(m.id) ?? -99) > (m.rest ?? 0));
    const other = fit.filter((m) => !this.recent.includes(m.id));
    if (other.length) fit = other;
    let r = Math.random() * fit.reduce((a, m) => a + (m.weight ?? 1), 0);
    for (const m of fit) if ((r -= m.weight ?? 1) <= 0) return m;
    return fit[0] ?? null;
  }

  /** Counts the cuts of one unbroken run. Several blades of one swing count once. */
  private pressedBy() {
    const t = this.ctx.time;
    if (t - this.pressedAt < 0.12) return;
    if (t - this.pressedAt > PRESS_GAP) this.pressure = this.run = 0;
    this.pressedAt = t; this.run++;
    if (this.staggered <= 0 && !this.ascending && !this.ulting) this.pressure++;
  }
  /** Too many cuts in a row: it stops caring about them and answers. */
  private get pressed() { return this.pressure >= PRESS_LIMIT && this.ctx.time - this.pressedAt < PRESS_GAP && this.ctx.time - this.answerAt > 1.2; }
  /** Someone who never leaves its face gets answered between moves, cutting or not. */
  private get hugged() { return this.hug > HUG_LIMIT && this.ctx.time - this.answerAt > 1.2; }
  /** Open after a read: cuts bite harder, shake it properly and do not count as pressing. */
  get open() { return this.ctx.time < this.openUntil && this.staggered <= 0; }

  /** Reads the player each frame: dodges end runs and close stands, and a dodge on the beat opens it up. */
  private watch(dt: number) {
    const { ctx } = this, t = ctx.time, dodging = ctx.combat.dodging;
    if (dodging && !this.wasDodging) { this.dodgedAt = t; this.pressure = this.run = 0; this.hug = 0; this.stood = 0; }
    this.wasDodging = dodging;
    const close = this.fighting && this.staggered <= 0 && this.distTo(this.target) < this.radius + HUG_REACH;
    this.hug = close ? this.hug + dt : Math.max(0, this.hug - dt * 2);
    // The blow has passed: was it read?
    const g = this.glintAt;
    if (g !== this.judged && t > g + READ_LATE && this.fighting) {
      this.judged = g;
      if (this.dodgedAt > g - READ_EARLY && this.dodgedAt < g + READ_LATE && this.hurtAt < this.dodgedAt) this.opened();
    }
  }
  /** Read: it stands open for a moment. */
  private opened() {
    const { ctx } = this;
    if (!this.fighting || this.open || this.ascending || this.ulting) return;
    this.openUntil = ctx.time + OPEN_TIME; this.pressure = this.run = 0;
    ctx.ui.damage(this.centre().setY(this.pos.y + this.height + 0.3), 0, { text: 'OPEN', element: 'steel' });
    ctx.fx.ring(v3(this.pos.x, this.arena.floor(this.pos.x, this.pos.z) + 0.12, this.pos.z), { color: 0xfff2d8, radius: this.radius + 1.6, seconds: 0.35, width: 0.5 });
    ctx.audio.sfx('ready', { at: this.pos, pitch: 0.8, volume: 0.6 });
    if (!ctx.flags.has('tip:open')) { ctx.flags.add('tip:open'); ctx.ui.toast('Dodge on the blow and it stands open. Cut now.'); }
  }
  /** It braces for a rite it saw a moment ago. */
  private saw(id: string) {
    if (!this.fighting) return;
    const t = this.ctx.time, last = this.seen.get(id), times = last && t - last.at < SEEN_TIME ? last.times + 1 : 0;
    this.seen.set(id, { at: t, times });
    this.riteK = SEEN_K[Math.min(times, SEEN_K.length - 1)]; this.riteUntil = t + SEEN_HOLD;
    if (times === 1 && !this.ctx.flags.has('tip:seen')) { this.ctx.flags.add('tip:seen'); this.ctx.ui.toast('It has seen that rite. Wait, or use another.'); }
  }

  /** The answer to a player who will not stop swinging: a short flare, then a burst around the body that only a dodge escapes. Afterwards it is open for a moment, so stepping out and back in pays. */
  private *answer(): Script {
    const pressed = this.pressure >= PRESS_LIMIT;
    this.pressure = 0; this.hug = 0; this.answerAt = this.ctx.time; this.answering = true;
    try {
    this.steady = true; this.track = 0;
    const { ctx } = this, reach = Math.max(3.8, this.radius + 3), caught = this.ctx.combat.hp;
    // Patience runs out: each answer stood through without stepping out lands harder. Standing close is shoved, not punished.
    yield* this.rebuke(reach, (pressed ? 3.2 : HUG_K) * (1 + ANSWER_GROWS * Math.min(3, this.stood++)));
    this.steady = false;
    // Caught by it, the next attack follows with no opening. Dodged, it stands open.
    if (this.ctx.combat.hp < caught) {
      this.chained = true;
      if (!ctx.flags.has('tip:answer')) { ctx.flags.add('tip:answer'); ctx.ui.toast('Four cuts, then step out. It answers anyone who keeps swinging.'); }
    } else yield 0.55;
    this.track = 5;
    } finally { this.answering = false; }
  }

  /**
   * The answer itself, in the Sovereign's own manner: a warning the colour of a dodge for ANSWER_WARN
   * seconds, then a blow around the body that only stepping out escapes. `k` scales its damage.
   */
  protected *rebuke(reach: number, k: number): Script {
    const { ctx } = this, at = this.feet();
    this.rig.pose(this.staggerPose, 0.12);
    this.glint(false, this.centre());
    this.warnCircle(at, reach, ANSWER_WARN);
    yield ANSWER_WARN;
    this.rig.pose({}, 0.08);
    ctx.audio.sfx('hitHeavy', { at: this.pos }); ctx.cam.shake(0.45);
    ctx.fx.ring(v3(at.x, at.y + 0.15, at.z), { color: this.color, radius: reach, seconds: 0.3, width: 1.2 });
    ctx.fx.burst(this.centre(), { color: this.color, count: 36, speed: 10, size: 0.14, seconds: 0.5 });
    this.blast(this.centre(), reach, k, { push: 10, lift: 3, poise: 60 });
  }

  /** Health at which the next phase begins. */
  private get gate() { return this.phase < this.phases ? Math.round(this.gates[this.phase - 1] * this.maxHp) : 0; }

  private *ascend(): Script {
    this.ascending = true; this.immune = true; this.steady = true;
    this.halt(1);
    // An execution on a broken boss has its own camera. Let it finish before taking over.
    for (let t = 0; this.ctx.cam.inCinematic && t < 2.5;) t += yield;
    this.phase++;
    const { ctx } = this, p = this.phase;
    ctx.hitstop(0.12); ctx.slowmo(0.25, 0.7); ctx.post.flash(this.color, 0.5, 0.4); ctx.post.impact(1); ctx.cam.shake(0.6);
    ctx.audio.sfx('hitHeavy', { at: this.pos }); ctx.audio.sfx('roar', { at: this.pos, pitch: 0.8 });
    this.rig.pose(this.staggerPose, 0.15);
    yield 0.35;
    // The player stands still for the shot, so nothing may be left in the air.
    ctx.combat.freeze(2.6);
    const far = Math.max(4.4, this.height * 1.9);
    this.place(0.1, far + 3);
    this.shot({ a: 0.5, d: far, h: 0.35 }, { a: -0.25, d: far * 0.72, h: 0.75 }, 2.5, 46);
    this.say(this.lines.phases[p - 2], 3.2);
    yield 0.9;
    this.transform(p);
    ctx.events.emit('sovereignPhase', { id: this.sovereign, phase: p });
    ctx.audio.sfx('roar', { at: this.pos }); ctx.post.flash(this.color, 0.6, 0.5); ctx.cam.shake(0.8, 0.8);
    ctx.fx.ring(v3(this.pos.x, this.arena.floor(this.pos.x, this.pos.z) + 0.1, this.pos.z), { color: this.color, radius: 12, seconds: 0.7 });
    ctx.fx.burst(this.centre(), { color: this.color, count: 60, speed: 11, size: 0.16, seconds: 0.9 });
    yield 1.65;
    this.immune = false; this.ascending = false;
    yield 0.5;
    yield* this.surge(p);
    this.steady = false;
    this.rig.pose({}, 0.5);
  }

  /** Circles and closes in while waiting for the next attack. */
  protected *prowl(seconds: number): Script {
    const side = Math.random() < 0.5 ? -1 : 1, d = v3();
    for (let t = 0; t < seconds || (this.distTo(this.target) > this.range + 7 && t < seconds + 1.4);) {
      const dt = yield; t += dt;
      if (this.pressed || this.hugged) return;
      const gap = this.distTo(this.target), k = THREE.MathUtils.clamp((gap - this.range) / 2, -0.8, 1), fast = gap > this.range + 5 ? 1.9 : 1;
      this.dirTo(this.target, d);
      this.walk(d.x * k - d.z * side * 0.45, d.z * k + d.x * side * 0.45, this.stats.speed * fast, dt);
    }
  }

  // --- Being hurt ---------------------------------------------------------

  /** Scales incoming damage, for armour and guards. */
  protected soak(_d: Damage): number { return 1; }

  takeDamage(d: Damage): number {
    if (!this.fighting || this.immune || this.ascending) return 0;
    const mine = d.kind === 'melee' && d.source === this.ctx.combat.actor, read = mine && this.open;
    const open = this.staggered > 0 ? 1.25 : read ? OPEN_K : 1, mark = this.hasStatus('marked') ? 1.3 : 1;
    let amount = d.amount * this.soak(d) * open;
    // A rite it has just seen is braced for.
    if (d.kind === 'rite' && d.source === this.ctx.combat.actor && this.ctx.time < this.riteUntil) amount *= this.riteK;
    // Cuts past a full string, without ever stepping out, glance off.
    if (mine && !read && this.run >= PRESS_LIMIT && this.staggered <= 0) { amount *= GLANCE; d.glanced = true; this.ctx.fx.burst(this.centre(), { color: 0x9a948a, count: 5, speed: 3, size: 0.07, seconds: 0.2 }); }
    // A single huge hit may not skip a phase.
    if (this.phase < this.phases) amount = Math.min(amount, Math.max(1, (this.hp - this.gate) / mark));
    // Light cuts barely shake a Sovereign. It breaks to parries, heavy cuts, rites and reactions: to reading it, not to clicking.
    const poise = this.steady ? 0 : d.kind === 'melee' && !d.heavy && !read ? (d.poise ?? 10) * LIGHT_POISE : d.poise;
    const dealt = super.takeDamage({ ...d, amount, poise });
    if (dealt > 0 && mine && !read) this.pressedBy();
    if (this.alive && this.phase < this.phases && this.hp <= this.gate + 1) { this.interrupt(); this.staggered = 0; }
    return dealt;
  }
  applyStatus(kind: StatusKind, seconds: number, power = 1) {
    // Laid bare by a stance or a knot, it stands open as if read.
    if (kind === 'bared') this.opened();
    // Bosses are pushed towards breaking instead of being stunned outright.
    if (kind === 'stagger') {
      // An execution on a broken boss holds it down until the blow lands.
      if (this.staggered > 0) this.staggered = Math.max(this.staggered, Math.min(seconds, 2)); else if (!this.steady) this.poiseLeft = Math.max(1, this.poiseLeft - seconds * 12);
      return;
    }
    super.applyStatus(kind, seconds, power);
  }
  protected onStagger() {
    this.interrupt();
    this.staggered = 3; this.track = 0;
    this.stats.poise *= 1.15; this.poiseLeft = this.stats.poise;
    this.rig.pose(this.staggerPose, 0.18);
    const { ctx } = this;
    ctx.hitstop(0.14); ctx.slowmo(0.35, 0.35); ctx.cam.shake(0.5); ctx.audio.sfx('parry', { at: this.pos, pitch: 0.7 }); ctx.audio.sfx('hitHeavy', { at: this.pos });
    ctx.fx.ring(this.centre(), { color: 0xffffff, radius: 4, seconds: 0.35 });
    ctx.fx.burst(this.centre(), { color: 0xffffff, count: 40, speed: 9, size: 0.12, seconds: 0.6 });
    ctx.ui.damage(this.centre().setY(this.pos.y + this.height), 0, { text: 'BROKEN', crit: true });
    this.main.run(this.rise());
  }
  private *rise(): Script { this.track = 3; this.rig.pose({}, 0.4); yield 0.45; }
  protected onParried() { this.parried = true; }
  protected onDeath() { this.interrupt(); this.fighting = false; this.flying = false; this.halt(1); this.track = 0; }

  // --- Frame --------------------------------------------------------------

  private act = new Runner();
  /** Plays a cutscene script, which runs even when dead or not fighting. */
  play(s: Script) { this.act.run(s); }

  protected animate(dt: number) {
    const { ctx } = this;
    if (this.fighting) this.fightTime += dt;
    this.act.tick(dt);
    for (const h of this.hazards) { h.tick(dt); if (!h.busy) this.hazards.delete(h); }
    if (this.alive && this.arena.clamp(this.pos, 1.2)) { this.vel.x *= 0.2; this.vel.z *= 0.2; }
    // Knocked off a ledge: back onto the stage.
    if (this.alive && this.pos.y < this.arena.centre.y - 6) { this.pos.copy(this.arena.at(Math.atan2(this.pos.x - this.arena.centre.x, this.pos.z - this.arena.centre.z), this.arena.radius * 0.55)); this.vel.set(0, 0, 0); }
    if (this.flying) { const want = this.arena.floor(this.pos.x, this.pos.z) + (this.staggered > 0 ? 0.05 : this.hover); this.vel.y = THREE.MathUtils.clamp((want - this.pos.y) * 4, -30, 24); }
    for (const z of this.zones) z.update(ctx.time);
    const t = this.target, local = Math.atan2(-(t.pos.x - this.pos.x), -(t.pos.z - this.pos.z)) - this.yaw, eye = this.pos.y + this.height * 0.9;
    const look = this.alive && this.staggered <= 0 ? 1 : 0, k = 1 - Math.exp(-6 * dt);
    this.rig.look += (look * Math.atan2(Math.sin(local), Math.cos(local)) - this.rig.look) * k;
    this.rig.lookUp += (look * Math.atan2(t.pos.y + 1.5 - eye, Math.max(1.5, this.distTo(t))) - this.rig.lookUp) * k;
    this.rig.update(dt, ctx.time, this.flying ? 0 : Math.hypot(this.vel.x, this.vel.z));
    // The larger the body, the softer the flash, or a giant would blind.
    this.skin.update(ctx, this.light, this.flash * Math.min(1, 1.5 / this.height), this.pos, this.height * 1.2);
    this.root.updateMatrixWorld(true);
    this.dress(dt);
    this.root.updateMatrixWorld(true);
    const floor = this.arena.floor(this.pos.x, this.pos.z) + 0.04;
    for (const c of this.cloths) { c.mesh.visible = this.root.visible; c.floor = floor; c.update(dt); }
    this.aura.update(dt, ctx.time, this.pos, ctx.camera);
    this.aura.mesh.visible &&= this.root.visible;
  }

  dispose() {
    this.interrupt(); this.act.stop(); this.off();
    this.stage.removeFromParent();
    for (const c of this.cloths) c.dispose();
    this.aura.dispose(); this.threads.dispose(); this.skin.dispose();
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
  }

  // --- Words, warnings and cameras ----------------------------------------

  say(text: string, seconds = 3) { if (text) this.ctx.ui.subtitle(this.title.name, text, seconds); }

  /** Moves the player to a spot around the boss, looking at it, so a scene has its picture. Hide it behind a cut. */
  place(a: number, d: number) {
    const p = this.ctx.player, at = v3();
    for (const s of [1, -1]) {
      const dir = dirOf(this.yaw + Math.PI + a * s);
      at.copy(this.pos).addScaledVector(dir, d); this.arena.clamp(at, 2); this.arena.ground(at, at);
      if (this.arena.free(at, 2, 0.4)) { p.pos.copy(at).y += 0.02; p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(this.pos.x - at.x), -(this.pos.z - at.z)); p.pitch = 0; return; }
    }
  }
  /** Camera move around the boss. `a` is the angle from its front, `d` the distance in blocks, `h` the height in body heights. */
  shot(from: { a: number; d: number; h: number }, to: { a: number; d: number; h: number }, seconds: number, fov = 50, lookH = 0.68) {
    const spot = (s: { a: number; d: number; h: number }) => {
      const a = this.yaw + Math.PI + s.a, floor = this.arena.floor(this.pos.x, this.pos.z), eye = v3(this.pos.x, floor + this.height * s.h, this.pos.z), p = eye.clone();
      // Stop short of walls so the lens never ends up inside a block.
      for (let k = 0.2; k <= 1; k += 0.05) {
        const q = v3(eye.x + Math.sin(a) * s.d * k, eye.y, eye.z + Math.cos(a) * s.d * k);
        if (k > 0.3 && this.ctx.world.isSolid(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) break;
        p.copy(q);
      }
      return p;
    };
    this.ctx.cam.cinematic({ from: spot(from), to: spot(to), look: () => v3(this.pos.x, this.pos.y + this.height * lookH, this.pos.z), seconds, fov });
  }

  /** The glint before a blow. White can be parried, the boss's own colour (with a low bell) must be dodged. `wait` holds the written cue back when the blow is far off. */
  protected glint(parry = true, at?: THREE.Vector3, wait = 0) {
    const p = at ?? this.handAt();
    this.glintAt = this.ctx.time + wait;
    if (wait > 0) this.later(wait, () => this.ctx.ui.cue('parry')); else this.ctx.ui.cue(parry ? 'parry' : 'dodge');
    this.ctx.audio.sfx('telegraph', { at: this.pos, pitch: parry ? 1.5 : 0.75 });
    this.ctx.fx.burst(p, { color: parry ? 0xffffff : this.color, count: parry ? 8 : 18, speed: parry ? 2.5 : 4, size: parry ? 0.1 : 0.16, seconds: 0.3 });
    this.ctx.fx.light(p, { color: parry ? 0xffffff : this.color, intensity: parry ? 2 : 4, radius: 5, seconds: 0.35 });
  }
  protected handAt(): THREE.Vector3 { return this.rig.bone.handR.getWorldPosition(v3()); }
  protected warnCircle(at: THREE.Vector3, radius: number, seconds: number, color = this.color) { this.ctx.fx.telegraph(at, { color, radius, seconds }); }
  protected warnLine(from: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, seconds: number, color = this.color) { this.ctx.fx.telegraph(from, { color, radius: width, seconds, dir, length }); }
  protected warnCone(range: number, angle: number, seconds: number, color = this.color) { this.ctx.fx.telegraph(this.feet(), { color, radius: range, seconds, dir: this.forward(), angle }); }
  protected feet() { return v3(this.pos.x, this.arena.floor(this.pos.x, this.pos.z), this.pos.z); }

  // --- Dealing damage -----------------------------------------------------

  protected blow(k: number, h: Hit = {}, dir?: THREE.Vector3): Damage {
    const push = h.push ?? 5;
    return {
      amount: this.power * k, element: h.element ?? this.element, source: this, kind: 'melee', parryable: h.parry ?? true, poise: h.poise ?? 20 * k, status: h.status,
      knockback: dir ? dir.clone().multiplyScalar(push).setY(h.lift ?? 2) : undefined,
    };
  }
  /** Swing in front of the body. Returns true if it connected. */
  protected cut(k: number, h: Hit = {}): boolean {
    const dir = this.forward(), at = v3(this.pos.x, this.arena.floor(this.pos.x, this.pos.z) + 1, this.pos.z);
    const before = this.ctx.combat.hp;
    this.ctx.actors.damageCone(this.team, at, dir, h.reach ?? 3.6, h.angle ?? 1.1, this.blow(k, h, dir));
    return this.ctx.combat.hp < before;
  }
  protected blast(at: THREE.Vector3, radius: number, k: number, h: Hit = {}) { this.ctx.actors.damageArea(this.team, at, radius, { ...this.blow(k, { parry: false, ...h }), kind: 'rite' }); }
  protected lance(a: THREE.Vector3, b: THREE.Vector3, radius: number, k: number, h: Hit = {}) { this.ctx.actors.damageLine(this.team, a, b, radius, { ...this.blow(k, { parry: false, ...h }, v3().subVectors(b, a).setY(0).normalize()), kind: 'rite' }); }

  /** Fires a projectile that vanishes if the attack is interrupted. */
  protected fire(p: Omit<Projectile, 'team' | 'damage'> & { k: number; hit?: Hit }) {
    const volley = this.volley, { onUpdate } = p;
    this.ctx.actors.shoot({ ...p, team: this.team, damage: { ...this.blow(p.k, p.hit ?? {}, p.vel.clone().setY(0).normalize()), kind: 'projectile' }, onUpdate: (q, dt) => { if (volley !== this.volley) { q.life = 0; return; } onUpdate?.(q, dt); } });
  }

  // --- Hazards that outlive the move that made them -----------------------

  protected hazard(s: Script) { this.hazards.add(new Runner(s)); }
  protected later(seconds: number, fn: () => void) { this.hazard((function* () { yield seconds; fn(); })()); }

  protected zone(at: THREE.Vector3, radius: number, style: ZoneStyle, color = this.color, inner = 0): Zone {
    const z = new Zone(at.clone(), radius, style, color, inner);
    this.zones.add(z); this.stage.add(z.mesh); z.update(this.ctx.time);
    return z;
  }
  protected drop(z: Zone) { this.zones.delete(z); z.dispose(); }

  /** Ground that hurts to stand in. Fades in as a warning before it burns. */
  protected *burning(at: THREE.Vector3, radius: number, seconds: number, k: number, o: { style: ZoneStyle; warn?: number; hit?: Hit; color?: number }): Script {
    const z = this.zone(at, radius, o.style, o.color);
    try {
      yield* over(o.warn ?? 0.9, (t) => { z.power = 0.4 * t; });
      let bite = 0;
      for (let t = 0; t < seconds;) {
        const dt = yield; t += dt; bite -= dt;
        z.power = Math.min(1, z.power + dt * 4, (seconds - t) * 2);
        if (bite <= 0 && z.holds(this.target.pos)) { bite = 0.6; this.target.takeDamage({ ...this.blow(k, { parry: false, push: 0, ...o.hit }), kind: 'dot' }); }
      }
    } finally { this.drop(z); }
  }

  /** Shock ring along the ground. Jump over it, or dodge through as it passes. */
  protected *wave(at: THREE.Vector3, o: { radius?: number; speed?: number; k?: number; color?: number; hit?: Hit; height?: number }): Script {
    const reach = o.radius ?? 18, speed = o.speed ?? 12, z = this.zone(at, 0.5, 'safe', o.color ?? this.color), t = this.target;
    this.ctx.fx.ring(v3(at.x, at.y + 0.2, at.z), { color: o.color ?? this.color, radius: reach, seconds: reach / speed, width: 1 });
    try {
      let r = 0.5;
      while (r < reach) {
        const dt = yield, d = Math.hypot(t.pos.x - at.x, t.pos.z - at.z), was = r;
        r += speed * dt;
        z.radius = r; z.setInner(Math.max(0, r - 1.1)); z.power = Math.min(1, (reach - r) * 0.5);
        if (was < d && r >= d && t.pos.y - this.arena.floor(t.pos.x, t.pos.z) < (o.height ?? 0.6)) t.takeDamage({ ...this.blow(o.k ?? 1, { parry: false, ...o.hit }, v3(t.pos.x - at.x, 0, t.pos.z - at.z).normalize()), kind: 'rite' });
      }
    } finally { this.drop(z); }
  }

  /** A cut that has been made but has not happened yet: a hanging thread that opens after `delay`. */
  protected *slit(a: THREE.Vector3, b: THREE.Vector3, delay: number, k: number, o: { high?: number; width?: number; color?: number } = {}): Script {
    const id = this.threads.take(), h = o.high ?? 1, color = o.color ?? this.color, up = v3(0, h, 0), p = a.clone().add(up), q = b.clone().add(up), dir = v3().subVectors(b, a).setY(0), len = dir.length(), mid = v3();
    this.warnLine(a, dir.normalize(), len, 0.5, delay, color);
    try {
      yield* over(delay, (t) => { mid.lerpVectors(p, q, Math.min(1, t * 4)); this.threads.set(id, p, mid, 0.018 + 0.02 * t, 0.7 + (t > 0.75 ? 5 : t * 1.5)); });
      mid.lerpVectors(p, q, 0.5);
      this.ctx.fx.beam(p, q, { color, width: 0.3, seconds: 0.22 });
      this.ctx.fx.slash(mid, dir, { color: 0xffffff, size: len * 0.32, roll: 1.57, seconds: 0.18 });
      this.ctx.audio.sfx('cleave', { at: mid, volume: 0.55, pitch: 1.2 + Math.random() * 0.3 });
      this.lance(p, q, o.width ?? 0.45, k);
      yield* over(0.12, (t) => { this.threads.set(id, p, q, 0.16 * (1 - t), 6 * (1 - t)); });
    } finally { this.threads.free(id); }
  }

  /** Marked circle that goes off after `delay`. */
  protected *mine(at: THREE.Vector3, radius: number, delay: number, k: number, o: { hit?: Hit; color?: number; boom?: (at: THREE.Vector3) => void } = {}): Script {
    this.warnCircle(at, radius, delay, o.color);
    yield delay;
    if (o.boom) o.boom(at); else this.ctx.fx.explosion(v3(at.x, at.y + 0.6, at.z), { color: o.color ?? this.color, radius, seconds: 0.5 });
    this.blast(v3(at.x, at.y + 0.8, at.z), radius, k, o.hit);
  }

  // --- Movement -----------------------------------------------------------

  /** Moves in a straight line, stopping at walls. `each` runs every frame. */
  protected *rush(dir: THREE.Vector3, distance: number, seconds: number, each?: (dt: number) => void): Script {
    const speed = (distance / seconds) * this.limp * this.limp;
    for (let t = 0; t < seconds;) { const dt = yield; t += dt; this.vel.x = dir.x * speed; this.vel.z = dir.z * speed; each?.(dt); }
    this.vel.x *= 0.15; this.vel.z *= 0.15;
  }
  protected *hold(seconds: number): Script { for (let t = 0; t < seconds;) { const dt = yield; t += dt; this.halt(dt); } }
  /** Puts the body somewhere else at once, facing the player. */
  protected warp(p: THREE.Vector3) {
    this.arena.clamp(p, 2.5);
    // Step towards the middle until there is room, so pillars never swallow the boss.
    for (let i = 0; i < 12; i++) { p.y = this.arena.floor(p.x, p.z); if (this.arena.free(p, this.height, this.radius)) break; p.lerp(this.arena.centre, 0.15); }
    this.pos.copy(p).y += this.hover; this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(-(this.target.pos.x - p.x), -(this.target.pos.z - p.z));
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
  }
  /** Spot at a distance from the player: angle 0 is behind their back. */
  protected around(angle: number, r: number): THREE.Vector3 { const a = this.ctx.player.yaw + angle; return v3(this.target.pos.x + Math.sin(a) * r, this.target.pos.y, this.target.pos.z + Math.cos(a) * r); }
  protected *dissolve(to: number, seconds: number): Script { const u = this.skin.u.uDissolve, from = u.value; yield* over(seconds, (k) => { u.value = from + (to - from) * smooth(k); }); }

  /** Ribbon behind a weapon segment while `seconds` last. */
  protected smear(base: THREE.Object3D, tip: THREE.Object3D, seconds: number, color = this.color) {
    const until = this.ctx.time + seconds;
    this.ctx.fx.trail((a, b) => { base.getWorldPosition(a); tip.getWorldPosition(b); }, { color, seconds: 0.22, alive: () => this.ctx.time < until && this.alive });
  }
  /** Crescent in front of the body. */
  protected arcFx(size: number, roll: number, o: { color?: number; h?: number; ahead?: number; seconds?: number } = {}) {
    const dir = this.forward(), at = v3(this.pos.x, this.arena.floor(this.pos.x, this.pos.z) + (o.h ?? 1.2), this.pos.z).addScaledVector(dir, o.ahead ?? 0.5);
    this.ctx.fx.slash(at, dir, { color: o.color ?? this.color, size, roll, seconds: o.seconds ?? 0.24, thickness: 0.5 });
  }
  protected facing(p: THREE.Vector3, out = v3()) { return out.set(p.x - this.pos.x, 0, p.z - this.pos.z).normalize(); }
  protected side(dir: THREE.Vector3) { return v3().crossVectors(dir, UP); }
}

/** Sub-actors (clones, rods, masks) belong to a boss and vanish with it. */
export abstract class Minion extends Enemy {
  owner: Boss | null = null;
  protected think() {}
  get source(): Actor { return this.owner ?? this; }
}
