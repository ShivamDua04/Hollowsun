import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx } from '../core/contract';
import type { Enemy } from '../actors/enemy';
import type { Combat } from './combat';
import { Execution } from './execution';
import { Hits, type Zone } from './hits';
import { edgeElement, temper, TRAIL } from '../rpg/tempering';
import { AIR_FINISH, MOVESETS, PLUNGE, type Move, type Moveset } from './movesets';

type Kind = 'light' | 'heavy' | 'sprint' | 'launcher' | 'air' | 'charge' | 'plunge';
interface Swing {
  kind: Kind; move: Move; set: Moveset;
  t: number; length: number;
  /** Seconds since the impact frame, or -1 before it. */
  since: number;
  /** Echo hits already done. */
  echoes: number;
  /** 0..1, charge of a heavy attack. */
  power: number;
  target: Actor | null;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  crit: boolean;
  /** Seconds from the start to the impact frame. */
  contact: number;
  /** Its cuts have already opened their wounds. */
  bled: boolean;
}
/** Light cuts open a wound that the last cut of the string tears open. */
interface Wound { n: number; until: number }

/** Holding the button this long turns an attack into a heavy one. */
const HOLD = 0.24, BUFFER = 0.4, MAX_HOLD = 1.6;
const CHAIN_MEMORY = 0.55;
const HEAVY_COST = 14, SPRINT_COST = 8;
/**
 * Rhythm: a press that comes before the current cut lands is lost, and each one slows the next cut a little.
 * A press after the cut lands chains, and one with no lost press before it comes out a little quicker.
 */
const EARLY = 0.1, FUMBLE = 0.08, MOST_FUMBLE = 0.24, ON_BEAT = 0.9;
/** Wounds: most open at once, how long they stay open, bleed per wound and the finisher's tear, as shares of weapon damage. */
const WOUNDS = 3, WOUND_TIME = 3, WOUND_BLEED = 0.045, TEAR = 0.32;
/** Seconds a full heavy dazes or hobbles an ordinary enemy. A Sovereign gets about half. */
const DAZE = 2.4, HOBBLE = 4, COUNTER = 1.25;

/** Reads the attack button and runs swings: combos, heavies, launchers, air attacks, plunges and executions. */
export class Melee {
  readonly hits: Hits;
  readonly execution: Execution;
  private swing: Swing | null = null;
  private held = false;
  private heldFor = 0;
  /** Seconds a buffered attack stays wanted. */
  private wanted = 0;
  private step = 0;
  private memory = 0;
  private airStep = 0;
  /** Time left to follow a launched enemy into the air. */
  private follow = 0;
  /** Lets the next attack come out as a dash attack. */
  private dashWindow = 0;
  private sureCrit = false;
  private natural = new Map<string, { length: number; contact: number }>();
  /** Extra share of time the next cut takes, for pressing too early. */
  private fumble = 0;
  /** The next cut was asked for in rhythm. */
  private beat = false;
  /** Presses lost to mashing, for the coach. */
  fumbles = 0;
  private wounds = new WeakMap<Actor, Wound>();

  constructor(private ctx: Ctx, private combat: Combat) {
    this.hits = new Hits(ctx, combat);
    this.execution = new Execution(ctx, combat, this.hits);
  }

  get active() { return !!this.swing || this.execution.active || this.combat.arts.active; }
  get plunging() { return this.swing?.kind === 'plunge'; }
  get charge() { return this.swing?.kind === 'charge' ? this.swing.power : 0; }
  /** Past the point where a dodge, guard or rite may take over. Light cuts always are; a heavy cut is not, until it lands. */
  get cancellable() {
    const s = this.swing;
    if (this.execution.active || this.combat.arts.locked) return false;
    if (!s) return true;
    if (s.kind === 'charge') return s.set.commit.dodge;
    if (s.kind === 'plunge') return false;
    if (s.kind === 'heavy') return s.since >= s.set.commit.lock;
    return true;
  }
  /** A heavy cut has the body: no dodge and no guard. */
  get locked() { const s = this.swing; return this.combat.arts.locked || !!s && ((s.kind === 'charge' && !s.set.commit.dodge) || (s.kind === 'heavy' && s.since < s.set.commit.lock)); }
  /** Builders and rites have to wait while this is true. */
  get committed() { return this.active && !(this.swing && this.swing.since >= 0 && this.cancellable); }
  /** Small hits do not interrupt the current swing. */
  get armored() { const s = this.swing; return this.combat.arts.active || !!s && ((!!s.move.armor && s.since < 0) || s.kind === 'plunge' || (s.kind === 'charge' && !!s.move.armor) || this.unshaken); }
  /** The Penitent Plate: a heavy cut that has begun cannot be stopped. */
  get unshaken() { const s = this.swing; return !!s && this.ctx.rpg.wears('penitent-plate') && (s.kind === 'charge' || (s.kind === 'heavy' && s.since < 0)); }
  get moveScale() {
    const s = this.swing;
    if (this.execution.active || s?.kind === 'plunge') return 0;
    if (this.combat.arts.active) return this.combat.arts.moveScale;
    if (!s) return 1;
    const slow = s.set.commit.slow;
    if (s.kind === 'charge') return slow;
    if (s.kind === 'heavy') return s.since < 0 ? slow * 0.6 : THREE.MathUtils.clamp(s.since / Math.max(0.05, s.move.recover), slow, 1);
    return s.since < 0 ? 0.25 : THREE.MathUtils.clamp(s.since / Math.max(0.05, s.move.recover), 0.25, 1);
  }

  press() {
    this.held = true;
    this.heldFor = 0;
    const s = this.swing, rhythm = !!s && (s.kind === 'light' || s.kind === 'sprint' || s.kind === 'launcher' || s.kind === 'air');
    if (rhythm && s && s.since < 0 && s.t < s.contact - EARLY) {
      this.fumble = Math.min(MOST_FUMBLE, this.fumble + FUMBLE);
      this.beat = false;
      this.fumbles++;
      return;
    }
    this.beat = rhythm && !!s && s.since >= 0 && this.fumble === 0;
    this.wanted = BUFFER;
  }
  release() { this.held = false; }
  /** Called by the dodge. A perfect dodge makes the next hit a sure critical. */
  afterDodge(perfect: boolean) { this.dashWindow = perfect ? 0.9 : 0.42; if (perfect) this.sureCrit = true; }

  cancel() {
    this.combat.arts.cancel();
    if (!this.swing) return;
    const { hero } = this.ctx, { kind, move } = this.swing, anim = kind === 'charge' ? 'heavyCharge' : kind === 'plunge' ? 'plunge' : move.anim;
    this.swing = null;
    if (hero.current === anim) hero.stop(anim);
  }
  /** Hit out of the swing: everything buffered is lost. */
  interrupt() { this.cancel(); this.wanted = 0; this.held = false; this.step = 0; }

  update(dt: number) {
    const { ctx, combat } = this, p = ctx.player;
    this.memory = Math.max(0, this.memory - dt);
    this.dashWindow = Math.max(0, this.dashWindow - dt);
    this.follow = Math.max(0, this.follow - dt);
    this.wanted = Math.max(0, this.wanted - dt);
    if (this.held) this.heldFor += dt;
    if (p.onGround || p.inWater) this.airStep = 0;
    if (!this.swing && this.memory <= 0) { this.step = 0; this.fumble = 0; this.beat = false; }
    if (!combat.inCombat) this.fumbles = 0;
    this.execution.update(dt);

    if (this.swing) this.run(this.swing, dt);
    if (this.execution.active || combat.arts.active) return;
    if (!combat.canAct) { if (combat.helpless) this.interrupt(); return; }
    if (this.held && this.heldFor >= HOLD && this.swing?.kind !== 'charge' && this.canChange(true)) { this.hold(); return; }
    if (this.wanted > 0 && this.canChange(false)) this.next();
  }

  /** May a new attack replace the current one? */
  private canChange(holding: boolean) {
    const s = this.swing;
    if (!s) return true;
    if (s.kind === 'plunge' || s.kind === 'charge' || s.kind === 'heavy' && s.since < s.move.chain) return false;
    // A held button turns a slow swing into a charge before it lands, and a fast one right after.
    if (holding && s.since < 0) return s.t < HOLD + 0.05 && s.kind !== 'air';
    return s.since >= s.move.chain + (s.move.echo?.[s.move.echo.length - 1] ?? 0) * 0.5;
  }

  // --- Choosing the next attack -------------------------------------------

  private get set() { return MOVESETS[this.ctx.rpg.heldDef?.weapon?.class ?? 'katana']; }

  private next() {
    const { ctx, combat } = this, p = ctx.player, set = this.set;
    this.wanted = 0;
    if (this.execution.tryStart()) { this.swing = null; return; }
    if (!p.onGround && !p.inWater) {
      if (this.wantsPlunge()) return this.plunge();
      if (this.airStep >= 4) return;
      const finish = this.airStep === 3;
      this.airStep++;
      return this.begin('air', finish ? { ...set.air, ...AIR_FINISH } : { ...set.air, roll: this.airStep % 2 ? 0.7 : -0.7 }, set);
    }
    if (this.follow > 0) { this.follow = 0; p.launch(9.8); this.airStep = 1; return this.begin('air', set.air, set); }
    if (this.dashWindow > 0) { this.dashWindow = 0; return this.begin('sprint', { ...set.sprint, time: set.sprint.time * 0.85, step: set.sprint.step * 0.75 }, set); }
    if (p.sprinting || p.sliding) { combat.spendStamina(SPRINT_COST); return this.begin('sprint', set.sprint, set); }
    if (p.wish.y < 0 && !p.wish.x) { this.step = 0; return this.begin('launcher', set.launcher, set); }
    const move = set.light[this.step];
    this.step = (this.step + 1) % 4;
    this.begin('light', move, set);
  }

  private wantsPlunge() {
    const p = this.ctx.player, height = p.clearance(5);
    return (p.vel.y < -8 && height >= 3) || (p.pitch < -0.85 && height >= 2);
  }

  private hold() {
    const { ctx, combat } = this, p = ctx.player, set = this.set;
    if (!p.onGround && !p.inWater) { if (p.clearance(2) >= 1.5) this.plunge(); return; }
    if (!combat.spendStamina(HEAVY_COST)) { this.held = false; return; }
    this.wanted = 0; this.fumble = 0; this.beat = false;
    this.cancel();
    this.swing = this.make('charge', set.heavy, set);
    ctx.hero.play('heavyCharge');
    ctx.audio.sfx('heavyCharge', { pitch: set.pitch });
    // The feet plant: from here the cut has the body.
    if (!set.commit.dodge) ctx.fx.smoke(p.pos, { color: 0x4a4048, count: 4, size: 0.45, seconds: 0.35, rise: 0.2 });
  }

  private plunge() {
    this.wanted = 0;
    this.cancel();
    const set = this.set, s = this.swing = this.make('plunge', set.heavy, set);
    s.start.copy(this.ctx.player.pos);
    this.ctx.player.launch(4.5);
    this.ctx.hero.play('plunge');
    this.ctx.audio.sfx('swingHeavy', { pitch: 0.8 });
    this.trail(s);
  }

  // --- Running a swing ----------------------------------------------------

  private make(kind: Kind, move: Move, set: Moveset): Swing {
    const s: Swing = { kind, move, set, t: 0, length: 9, since: -1, echoes: 0, power: 0, target: this.assist(move), start: this.ctx.player.pos.clone(), dir: new THREE.Vector3(), crit: false, contact: 9, bled: false };
    this.face(s);
    return s;
  }

  private begin(kind: Kind, move: Move, set: Moveset, power = 0) {
    const { ctx } = this, p = ctx.player, s = this.swing = this.make(kind, move, set);
    s.power = power;
    s.crit = this.sureCrit; this.sureCrit = false;
    this.memory = 9;
    const beat = this.beat && kind !== 'heavy', pace = kind === 'heavy' ? 1 : (1 + this.fumble) * (beat ? ON_BEAT : 1);
    this.fumble = 0; this.beat = false;
    const contact = s.contact = this.playTimed(s, (move.time / this.rate) * pace);
    if (beat) this.onBeat();
    // Step in just far enough to be in reach when the blade lands.
    const wants = p.wish.y > 0 || p.wish.x !== 0, reachOut = move.step * (1 + power * 0.35);
    const gap = s.target ? Math.hypot(s.target.pos.x - p.pos.x, s.target.pos.z - p.pos.z) - s.target.radius : 0;
    const step = move.shape === 'pass' ? (s.target ? Math.min(reachOut, gap + s.target.radius * 2 + 1.4) : reachOut)
      : s.target ? THREE.MathUtils.clamp(gap - Math.min(1.1, move.range * 0.4), 0, reachOut) : wants || kind !== 'light' ? reachOut * 0.7 : reachOut * 0.25;
    if (step > 0.05) p.dash(s.dir, step / contact, contact, { careful: true, float: kind === 'air', exit: 0 });
    if (kind === 'air') {
      if (s.target) p.vel.y = THREE.MathUtils.clamp((s.target.pos.y - p.pos.y) * 4, -3, 7); else p.vel.y = Math.max(p.vel.y, 2.4);
      p.hang(0.34, 0.28);
    }
    const big = move.damage >= 1.5 || kind === 'heavy';
    ctx.audio.sfx(big ? 'swingHeavy' : 'swing', { pitch: set.pitch * (0.95 + Math.random() * 0.1) * (1 + this.step * 0.03) });
    this.trail(s);
  }

  /** A cut asked for in rhythm: a spark off the blade and a small bright tick. */
  private onBeat() {
    const { ctx } = this, at = ctx.hero.hand('R', _a);
    ctx.fx.burst(at, { color: 0xfff4dc, count: 5, speed: 2.5, size: 0.05, seconds: 0.18 });
    ctx.audio.sfx('lightTick', { pitch: 1 + this.step * 0.06 });
  }

  /** Weapon speed matters, but class timings already carry most of the difference. */
  private get rate() { return Math.sqrt(THREE.MathUtils.clamp(this.ctx.rpg.heldDef?.weapon?.speed ?? 1, 0.5, 2)); }

  /** Plays an animation in exactly `seconds` and returns when its impact frame should come. */
  private playTimed(s: Swing, seconds: number): number {
    const { hero, rpg } = this.ctx, key = `${s.move.anim}/${rpg.held?.id ?? ''}`;
    let n = this.natural.get(key);
    if (!n) this.natural.set(key, (n = { length: hero.play(s.move.anim), contact: 0.4 }));
    s.length = hero.play(s.move.anim, { speed: n.length / seconds, onHit: () => {
      if (this.swing !== s) return;
      n.contact = THREE.MathUtils.clamp(s.t / s.length, 0.1, 0.9);
      this.contact(s);
    } });
    return Math.max(0.05, s.length * n.contact);
  }

  private trail(s: Swing) {
    const { fx, hero } = this.ctx, imbue = this.hits.imbues[0];
    const { rpg } = this.ctx, tier = temper(rpg.held?.level), look = TRAIL[tier], own = tier ? edgeElement(rpg, rpg.held) : null;
    const element = imbue?.element ?? (s.power >= 1 ? 'cleave' : own ?? 'steel');
    fx.trail((b, t) => { hero.blade(b, t); if (tier) t.sub(b).multiplyScalar(look.reach).add(b); }, { color: ELEMENT_COLOR[element], boost: look.boost, seconds: (0.12 + s.move.damage * 0.03) * look.linger, alive: () => this.swing === s && s.since < 0.07 + (s.move.echo?.length ?? 0) * 0.07 });
  }

  private run(s: Swing, dt: number) {
    const { ctx } = this;
    s.t += dt;
    if (ctx.hero.current?.startsWith('cast')) { this.swing = null; return; }
    if (s.kind === 'charge') return this.runCharge(s, dt);
    if (s.kind === 'plunge') return this.runPlunge(s);
    if (s.since < 0) {
      this.face(s);
      this.turn(s, dt);
      if (s.t > s.length + 0.05) this.finish(); // the animation was replaced before it landed
      return;
    }
    s.since += dt;
    const echo = s.move.echo;
    while (echo && s.echoes < echo.length && s.since >= echo[s.echoes]) { s.echoes++; this.land(s, s.echoes === echo.length); }
    if (s.since >= s.move.recover + (echo?.[echo.length - 1] ?? 0) * 0.5) this.finish();
  }

  private finish() { this.swing = null; this.memory = CHAIN_MEMORY; }

  private runCharge(s: Swing, dt: number) {
    const { ctx } = this, before = s.power;
    s.power = Math.min(1, s.power + dt / s.set.charge);
    this.face(s);
    this.turn(s, dt);
    if (ctx.hero.current === null) ctx.hero.play('heavyCharge');
    ctx.cam.punch(-42 * s.power * dt); // slowly closes in while the charge builds
    if (before < 1 && s.power >= 1) {
      ctx.audio.sfx('heavyFull', { pitch: s.set.pitch });
      const at = ctx.hero.hand('R', _a);
      ctx.fx.burst(at, { color: ELEMENT_COLOR.cleave, count: 18, speed: 5, size: 0.08, seconds: 0.35 });
      ctx.fx.light(at, { color: ELEMENT_COLOR.cleave, intensity: 3, radius: 5, seconds: 0.25 });
      ctx.cam.shake(0.18);
    }
    if (!ctx.player.onGround && !ctx.player.inWater) { this.cancel(); return; }
    if (this.held && s.t < MAX_HOLD + s.set.charge) return;
    this.held = false;
    ctx.hero.stop('heavyCharge');
    this.step = 0;
    this.begin('heavy', s.move, s.set, s.power);
  }

  private runPlunge(s: Swing) {
    const { ctx } = this, p = ctx.player;
    if (s.t > 0.13 && !p.onGround) p.vel.y = Math.min(p.vel.y, -36);
    if (ctx.hero.current === null) ctx.hero.play('plunge');
    if (s.t > 0.13 && (p.onGround || p.inWater)) {
      const fallen = Math.max(0, s.start.y - p.pos.y), power = Math.min(1, fallen / 12);
      const zone: Zone = { shape: 'slam', from: this.chest(new THREE.Vector3()), dir: s.dir, range: 0.6, angle: PLUNGE.radius + power * 2, start: s.start };
      const damage = Math.min(PLUNGE.maxDamage, PLUNGE.damage + fallen * PLUNGE.perBlock);
      this.slamFx(zone, 0.6 + 0.4 * power, ELEMENT_COLOR.steel);
      this.hits.chip(zone, true);
      const victims = this.hits.gather(zone), landed = this.hits.strike(victims, { damage, poise: PLUNGE.poise, push: 8, lift: 7, weight: 0.7 + 0.3 * power, heavy: true }, zone);
      ctx.events.emit('swung', { kind: 'plunge', from: zone.from, dir: zone.dir, range: zone.angle, landed, victims });
      ctx.cam.shake(0.4 + 0.4 * power, 0.4);
      ctx.hero.stop('plunge');
      this.finish();
      this.combat.recover(0.2);
    } else if (s.t > 4) this.finish();
  }

  // --- Contact ------------------------------------------------------------

  private contact(s: Swing) {
    s.since = 0;
    this.face(s);
    this.land(s, true);
  }

  private zone(s: Swing): Zone {
    const m = s.move, grow = 1 + s.power * 0.25;
    return { shape: m.shape, from: this.chest(new THREE.Vector3()), dir: s.dir.clone(), range: m.range * (m.shape === 'slam' ? 1 : grow), angle: m.shape === 'slam' ? m.angle * grow : m.angle, start: s.start };
  }

  private land(s: Swing, last: boolean) {
    const m = s.move, zone = this.zone(s), heavy = s.kind === 'heavy' || m.damage * m.poise >= 3;
    this.paint(s, zone);
    const victims = this.hits.gather(zone);
    // A heavy that meets an enemy in its wind-up, or one laid bare, is a counter.
    const counter = s.kind === 'heavy' && s.echoes === 0 && victims.some((a) => (a as Enemy).winding || a.hasStatus('bared'));
    const charge = s.kind === 'heavy' ? (1 + s.power * s.set.commit.power) * (counter ? COUNTER : 1) : 1;
    const weight = THREE.MathUtils.clamp((m.damage * charge - 0.5) / 3 + (this.set.pitch < 0.9 ? 0.12 : 0) + (counter ? 0.3 : 0), 0.05, 1);
    for (let i = 0; i < victims.length; i++) _hp[i] = victims[i].hp;
    const landed = this.hits.strike(victims, {
      damage: m.damage * charge, poise: m.poise * charge * (counter ? 1.2 : 1), push: last ? m.push * (1 + s.power * 0.4) : 0.4, lift: last ? m.lift : 0.6, weight,
      heavy, crit: s.crit, critBonus: s.set.critBonus + (s.power >= 1 ? 0.15 : 0), juggle: s.kind === 'air' && m.lift >= 0,
    }, zone, s.target && victims.includes(s.target) ? s.target : undefined);
    if (landed && s.kind === 'heavy' && s.echoes === 0) this.afterHeavy(s, victims, counter);
    if (landed && s.kind === 'light' && !s.bled) { s.bled = true; this.wound(s, victims); }
    if (last) this.ctx.events.emit('swung', { kind: s.kind, from: zone.from, dir: zone.dir, range: zone.range, landed, victims });
    if (landed && s.kind === 'launcher') this.follow = 0.6;
    if (!victims.length) this.hits.scrape(zone);
    this.hits.chip(zone, heavy);
    if (heavy && !landed) this.ctx.cam.shake(0.2 + 0.2 * s.power);
    if (s.kind === 'air' && landed) this.ctx.player.hang(0.34, 0.2);
  }

  /** A full heavy dazes or hobbles, depending on the weapon. A counter always dazes. */
  private afterHeavy(s: Swing, victims: Actor[], counter: boolean) {
    const { ctx } = this, c = s.set.commit, blow = counter ? 'dazed' : s.power >= 1 ? c.blow : null;
    if (!blow) return;
    const seconds = (blow === 'dazed' ? DAZE : HOBBLE) * c.hold + (counter ? 0.6 : 0);
    let shown = false;
    for (let i = 0; i < victims.length; i++) {
      const a = victims[i];
      if (!a.alive || a.hp >= _hp[i]) continue;
      a.applyStatus(blow, seconds);
      if (shown) continue;
      shown = true;
      _b.set(a.pos.x, a.pos.y + a.height + 0.5, a.pos.z);
      ctx.ui.damage(_b, 0, { text: counter ? 'COUNTER' : blow === 'dazed' ? 'DAZED' : 'HOBBLED', crit: counter });
      ctx.audio.sfx(blow === 'dazed' ? 'daze' : 'hobble', { at: a.pos });
      if (counter) {
        ctx.hitstop(0.08); ctx.slowmo(0.3, 0.32); ctx.post.flash(0xfff4dc, 0.22, 0.2);
        ctx.audio.sfx('parry', { at: a.pos, pitch: 0.7 });
        ctx.fx.ring(_b.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), { color: 0xfff4dc, radius: 2.6, seconds: 0.3 });
      }
    }
  }

  /** Each light cut opens a wound that bleeds; the last cut of the string tears every open wound at once. */
  private wound(s: Swing, victims: Actor[]) {
    const { ctx, combat } = this, time = ctx.time, w = this.hits.weapon.damage * s.set.bleed, tear = s.move === s.set.light[3];
    for (let i = 0; i < victims.length; i++) {
      const a = victims[i];
      if (!a.alive || a.hp >= _hp[i]) continue;
      let wound = this.wounds.get(a);
      if (!wound) this.wounds.set(a, (wound = { n: 0, until: 0 }));
      if (time > wound.until) wound.n = 0;
      if (!tear) {
        wound.n = Math.min(WOUNDS, wound.n + 1); wound.until = time + WOUND_TIME;
        a.applyStatus('bleed', WOUND_TIME, Math.max(1, Math.round(w * WOUND_BLEED * wound.n)));
        continue;
      }
      if (!wound.n) continue;
      const e = a as Enemy, bleed = e.statuses.get('bleed'), owed = bleed ? (bleed.left / 0.5) * bleed.power : 0, amount = w * ctx.rpg.stats.attack * TEAR * wound.n + owed;
      wound.n = 0;
      e.clearStatus('bleed');
      combat.after(0.07, () => {
        if (!a.alive) return;
        const at = _a.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
        ctx.fx.burst(at, { color: ELEMENT_COLOR.blood, count: 30, speed: 7, size: 0.1, seconds: 0.5, gravity: 14 });
        ctx.fx.slash(at, s.dir, { color: ELEMENT_COLOR.blood, size: 2.2, roll: 1.2, seconds: 0.2 });
        ctx.audio.sfx('bleedTear', { at, volume: 0.75 });
        a.takeDamage({ amount, element: 'blood', source: combat.actor, kind: 'dot', crit: true, point: at.clone() });
      });
    }
  }

  /** Draws the swing itself: crescents, thrust lines and ground impacts. */
  private paint(s: Swing, z: Zone) {
    const { fx } = this.ctx, m = s.move, imbue = this.hits.imbues[0];
    const color = imbue ? ELEMENT_COLOR[imbue.element] : s.power >= 1 ? ELEMENT_COLOR.cleave : ELEMENT_COLOR.steel;
    const roll = m.roll + s.echoes * 1.3, seconds = 0.14 + 0.05 * m.damage;
    if (m.shape === 'thrust') {
      _a.copy(z.from).addScaledVector(z.dir, 0.7).y += (s.echoes % 3 - 1) * 0.14;
      _b.copy(_a).addScaledVector(z.dir, z.range - 0.7);
      fx.beam(_a, _b, { color, width: 0.05 + 0.05 * m.damage, seconds: 0.12 });
      fx.burst(_b, { color, count: 6, speed: 5, size: 0.05, seconds: 0.2, dir: z.dir, spread: 0.5 });
    } else if (m.shape === 'slam') this.slamFx(z, 0.4 + 0.5 * s.power, color);
    else if (m.shape === 'spin') {
      fx.slash(z.from, z.dir, { color, size: z.range, roll, seconds, thickness: 0.9 });
      fx.slash(z.from, _a.copy(z.dir).negate(), { color, size: z.range, roll: -roll, seconds, thickness: 0.9 });
    } else if (m.shape === 'pass') {
      _a.copy(z.start).y += 1.1;
      fx.beam(_a, _b.copy(z.from).addScaledVector(z.dir, z.range * 0.6), { color, width: 0.09, seconds: 0.2 });
      fx.slash(z.from, z.dir, { color, size: z.range * 1.2, roll, seconds, thickness: 1 });
    } else fx.slash(z.from, z.dir, { color, size: z.range, roll, seconds, thickness: 0.5 + 0.3 * m.damage });
  }

  private slamFx(z: Zone, power: number, color: number) {
    const { fx, audio } = this.ctx, at = z.from.clone().addScaledVector(z.dir, z.range * 0.7);
    at.y = this.ctx.player.pos.y + 0.06;
    fx.ring(at, { color, radius: z.angle * 1.15, seconds: 0.35, width: 0.3 });
    fx.smoke(at, { color: 0x3a3238, count: 8 + Math.round(10 * power), size: 0.8, seconds: 0.7, rise: 1 });
    fx.burst(at, { color: 0xffb070, count: 14 + Math.round(20 * power), speed: 8, size: 0.08, seconds: 0.5, gravity: 18 });
    audio.sfx('explosion', { at, volume: 0.35 + 0.35 * power, pitch: 0.8 });
  }

  // --- Aim assist ---------------------------------------------------------

  private chest(out: THREE.Vector3) { const p = this.ctx.player.pos; return out.set(p.x, p.y + 1.1, p.z); }

  /** The enemy the player most likely means: the locked one, or a close one near the crosshair. */
  private assist(m: Move): Actor | null {
    const { ctx, combat } = this, p = ctx.player.pos, lock = combat.lockOn, reach = m.range + m.step + 1.2;
    if (lock?.alive && lock.pos.distanceTo(p) - lock.radius < reach + 4) return lock;
    combat.aim(_a, _b).setY(0).normalize();
    let best: Actor | null = null, low = Infinity;
    for (const a of ctx.actors.hostiles('player', this.chest(_a), reach)) {
      const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz) || 0.01, angle = Math.acos(THREE.MathUtils.clamp((dx * _b.x + dz * _b.z) / d, -1, 1));
      if (angle > (d < 1.8 ? 1.5 : 0.95)) continue;
      const score = angle * 1.3 + d / reach + (a.team === 'hollow' ? 0 : 0.6);
      if (score < low) { low = score; best = a; }
    }
    return best;
  }

  /** Points the swing at its target, or where the player aims. */
  private face(s: Swing) {
    if (s.target?.alive) {
      s.dir.set(s.target.pos.x - this.ctx.player.pos.x, 0, s.target.pos.z - this.ctx.player.pos.z);
      if (s.dir.lengthSq() > 0.04) { s.dir.normalize(); return; }
    }
    this.combat.aim(_a, s.dir).setY(0).normalize();
  }

  /** Eases the third-person view towards the target so the hero really faces it. First person is left alone. */
  private turn(s: Swing, dt: number) {
    const { ctx, combat } = this, p = ctx.player;
    if (!s.target?.alive || combat.lockOn || ctx.cam.first) return;
    const want = Math.atan2(-s.dir.x, -s.dir.z), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
    if (Math.abs(d) < 1.6) p.yaw += d * (1 - Math.exp(-dt * 5));
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** Health of each victim before a blow, to tell who it really hurt. */
const _hp: number[] = [];
