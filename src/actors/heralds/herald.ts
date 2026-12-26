import * as THREE from 'three';
import { SOVEREIGNS, type Ctx, type Damage, type HumanoidLook, type StatusKind, type WeaponId } from '../../core/contract';
import { TRIAL } from '../../modes/trial';
import type { EnemyStats } from '../enemy';
import { Zone, type ZoneStyle } from '../bosses/kit/props';
import type { Script, SpawnOpts } from '../mobs/creature';
import { floorAt } from '../mobs/motion';
import { Walker } from '../mobs/walker';
import { HERALD_BY_KIND, type HeraldDef } from './roster';

interface Mark { at: THREE.Vector3; radius: number; left: number; mult: number; then?: () => void }
interface Wave { at: THREE.Vector3; r: number; reach: number; speed: number; mult: number; hit: boolean }
interface Pool { zone: Zone; age: number; seconds: number; warn: number; mult: number; bite: number; status?: { kind: StatusKind; seconds: number; power?: number } }

/**
 * Shared rules of the Heralds: a name on the health bar, a second half that fights harder, warnings that
 * always say parry or dodge, ground marks and rings that outlive the attack that made them, and a reward
 * the first time each one falls.
 */
export abstract class Herald extends Walker {
  readonly def: HeraldDef;
  /** 2 below half health. */
  phase = 1;
  /** Warnings given so far, for tests and the scripted player. */
  warnings = 0;
  /** The element colour every effect of this Herald uses. */
  protected abstract readonly color: number;
  private marks: Mark[] = [];
  private waves: Wave[] = [];
  private zones: Zone[] = [];
  private pools: Pool[] = [];
  private shown = false; private farewell = 0; private greeted = false;
  /** Cuts in the player's current unbroken run, and when the last one landed. */
  private inRun = 0; private lastCut = -9; private flaring = false;
  private offs: (() => void)[] = [];

  constructor(ctx: Ctx, kind: string, at: THREE.Vector3, stats: EnemyStats, o: SpawnOpts, look: HumanoidLook, weapon: WeaponId | null) {
    super(ctx, kind, at, stats, o, look, weapon);
    this.def = HERALD_BY_KIND.get(kind)!;
    this.isBoss = true; this.corpseTime = 3.2; this.riseTime = 0.01;
    this.sight = 20; this.leash = 26;
    this.act('idle');
    const step = () => { this.inRun = 0; };
    this.offs.push(ctx.events.on('parry', step), ctx.events.on('blocked', step), ctx.events.on('perfectDodge', step));
  }

  /**
   * The courts do not stand still for a flurry. Cuts in one unbroken run are counted: after the fourth the
   * Herald flares and bursts around itself, and any cut past four barely scratches. A dodge, a parry, a block
   * or a breath of 1.4 seconds starts the count again. String, then step out.
   */
  takeDamage(d: Damage): number {
    if (!this.alive || d.source !== this.ctx.combat.actor || d.kind !== 'melee') return super.takeDamage(d);
    const gap = this.age - this.lastCut;
    if (gap > STRING_BREAK) this.inRun = 0;
    this.lastCut = this.age;
    // Echoes and cleaves of one swing land together and count once.
    const n = gap > SAME_SWING ? ++this.inRun : this.inRun, poise = d.heavy ? d.poise : (d.poise ?? 10) * 0.4;
    return super.takeDamage({ ...d, amount: n > STRING ? d.amount * 0.3 : d.amount, poise: n > STRING ? 0 : poise });
  }
  private flare() {
    if (!this.alive) return;
    this.cancel();
    this.run(this.burst());
  }
  private *burst(): Script {
    this.flaring = true;
    try { yield* this.flareOut(); } finally { this.flaring = false; }
  }
  private *flareOut(): Script {
    const { ctx } = this;
    this.act('castSlam', { speed: 1.2 });
    this.warn(false);
    ctx.fx.telegraph(this.floor(this.pos.clone()), { color: this.color, radius: FLARE_REACH, seconds: FLARE_WAIT });
    if (!ctx.flags.has('herald:count')) { ctx.flags.add('herald:count'); ctx.ui.subtitle('Vey', 'It counts your cuts. Four, then step out.', 3.2); }
    yield* this.wait(FLARE_WAIT, (dt) => this.faceTowards(this.target.pos, 3, dt));
    this.inRun = 0;
    ctx.fx.explosion(this.centre(_a), { color: this.color, radius: FLARE_REACH, seconds: 0.35 }); ctx.cam.shake(0.35);
    this.burstHit(_a.set(this.pos.x, this.pos.y + 0.9, this.pos.z), FLARE_REACH, { mult: 3.2, parryable: false, push: 10, lift: 4, element: SOVEREIGNS[this.def.serves].element });
    yield* this.wait(0.55);
  }

  /** Called once, when it first crosses half health. */
  protected turn(): void {}
  /** Undoes whatever the current attack left half done. */
  protected abstract reset(): void;

  /** The cue before a blow: white for a parry, the Herald's colour with a low note for a dodge. */
  warn(parry: boolean, at?: THREE.Vector3) {
    this.warnings++;
    const p = at ?? this.centre(_a);
    if (this.distTo(this.target) < 14) this.ctx.ui.cue(parry ? 'parry' : 'dodge');
    this.ctx.audio.sfx('telegraph', { at: this.pos, pitch: parry ? 1.5 : 0.75 });
    this.ctx.fx.burst(p, { color: parry ? 0xffffff : this.color, count: parry ? 8 : 16, speed: parry ? 2.5 : 4, size: parry ? 0.1 : 0.15, seconds: 0.3 });
    this.ctx.fx.light(p, { color: parry ? 0xffffff : this.color, intensity: parry ? 2 : 3.5, radius: 5, seconds: 0.35 });
  }

  protected *surprise(): Script {
    if (!this.greeted) { this.greeted = true; this.ctx.ui.subtitle(this.def.name, this.def.greet, 3.4); }
    this.ctx.ui.banner({ title: this.def.name, subtitle: this.def.title, kind: 'place', seconds: 2.6 });
    this.act('taunt');
    yield* this.wait(1.2, (dt) => this.faceTowards(this.target.pos, 5, dt));
  }

  protected think(dt: number) {
    if (this.phase === 1 && this.aware && this.hp < this.maxHp * 0.5) { this.phase = 2; this.turn(); }
    super.think(dt);
  }
  protected interrupted() { this.reset(); }

  // --- Pieces of attacks --------------------------------------------------

  protected floor(at: THREE.Vector3) { at.y = floorAt(this.ctx.world, at.x, this.pos.y + 1, at.z); return at; }
  /** Ground ahead of the body, or to one side of it. Fresh, so scripts may keep it. */
  protected ahead(by = 0, side = 0): THREE.Vector3 {
    const f = this.forward(_a);
    return this.floor(new THREE.Vector3(this.pos.x + f.x * by - f.z * side, 0, this.pos.z + f.z * by + f.x * side));
  }
  /** Marks the ground, and hits it when the time is up. Several can wait at once. */
  protected mark(at: THREE.Vector3, radius: number, seconds: number, mult: number, then?: () => void) {
    this.ctx.fx.telegraph(at, { color: this.color, radius, seconds });
    this.marks.push({ at: at.clone(), radius, left: seconds, mult, then });
  }
  /** A ring along the ground. Jump it, or dodge through it. */
  protected ring(at: THREE.Vector3, reach: number, speed: number, mult: number) {
    this.ctx.fx.ring(at, { color: this.color, radius: reach, seconds: reach / speed, width: 0.6 });
    this.waves.push({ at: at.clone(), r: 0.5, reach, speed, mult, hit: false });
  }
  /** A patch of ground drawn by this Herald, gone with it. */
  protected zone(at: THREE.Vector3, radius: number, style: ZoneStyle, color = this.color): Zone {
    const z = new Zone(at.clone(), radius, style, color);
    this.ctx.scene.add(z.mesh); z.update(this.ctx.time);
    this.zones.push(z);
    return z;
  }
  protected unzone(z: Zone) { const i = this.zones.indexOf(z); if (i >= 0) this.zones.splice(i, 1); z.dispose(); }
  /** Ground that hurts to stand in. It glows for `warn` seconds before it bites. */
  protected pool(at: THREE.Vector3, radius: number, seconds: number, mult: number, style: ZoneStyle, o: { warn?: number; status?: Pool['status'] } = {}) {
    this.pools.push({ zone: this.zone(at, radius, style), age: 0, seconds, warn: o.warn ?? 0.8, mult, bite: 0, status: o.status });
  }
  protected boom(at: THREE.Vector3, radius: number, mult: number) {
    const { fx, audio, cam } = this.ctx;
    fx.ring(at, { color: this.color, radius: radius * 1.3, seconds: 0.4 });
    fx.burst(at, { color: this.color, count: 16, speed: 7, size: 0.1, seconds: 0.55, gravity: 12 });
    fx.smoke(at, { color: 0x221c24, count: 8, size: 0.8, seconds: 0.8, rise: 0.6 });
    audio.sfx('hitHeavy', { at, pitch: 0.7 });
    if (at.distanceTo(this.target.pos) < 12) cam.shake(0.2, 0.25);
    return mult > 0 && this.burstHit(_b.set(at.x, at.y + 0.6, at.z), radius, { mult, element: SOVEREIGNS[this.def.serves].element });
  }

  // --- Frame ----------------------------------------------------------------

  protected animate(dt: number) {
    for (const m of this.marks) if ((m.left -= dt) <= 0) { this.boom(m.at, m.radius, m.mult); m.then?.(); }
    if (this.marks.length) this.marks = this.alive ? this.marks.filter((m) => m.left > 0) : [];
    const t = this.target;
    for (const w of this.waves) {
      w.r += w.speed * dt;
      const d = Math.hypot(t.pos.x - w.at.x, t.pos.z - w.at.z);
      if (!w.hit && Math.abs(d - w.r) < 0.6 && t.pos.y - w.at.y < 0.75) { w.hit = true; t.takeDamage({ ...this.blow({ mult: w.mult, parryable: false, push: 6, lift: 4 }, _a.set(t.pos.x - w.at.x, 0, t.pos.z - w.at.z).normalize()), point: t.pos.clone() }); }
    }
    if (this.waves.length) this.waves = this.alive ? this.waves.filter((w) => w.r < w.reach) : [];
    for (const p of this.pools) {
      p.age += dt; p.bite -= dt;
      p.zone.power = Math.min(p.age < p.warn ? 0.4 * (p.age / p.warn) : 1, (p.seconds - p.age) * 2);
      if (p.age > p.warn && p.bite <= 0 && p.zone.holds(t.pos)) { p.bite = 0.6; t.takeDamage({ ...this.blow({ mult: p.mult, parryable: false, push: 0, lift: 0, status: p.status }, null), kind: 'dot', point: t.pos.clone() }); }
      if (p.age >= p.seconds) this.unzone(p.zone);
    }
    if (this.pools.length) this.pools = this.pools.filter((p) => p.age < p.seconds);
    for (const z of this.zones) z.update(this.ctx.time);
    if (this.ctx.combat.dodging || this.age - this.lastCut > STRING_BREAK) this.inRun = 0;
    // Even down on one knee it keeps count, and answers as soon as it is up.
    if (this.inRun >= STRING && !this.flaring && this.staggered <= 0 && this.alive) this.flare();
    super.animate(dt);
    this.bar(dt);
  }

  private bar(dt: number) {
    const { ui } = this.ctx;
    if (!this.alive) { this.farewell += dt; if (this.shown && this.farewell > 1.5) { this.shown = false; ui.boss(null); } return; }
    if (this.aware) { this.shown = true; ui.boss({ name: this.def.name, title: this.def.title, hp: this.hp / this.maxHp, phase: this.phase, phases: 2, color: this.color, stagger: this.strain, broken: this.staggered > 0 }); return; }
    if (!this.shown) return;
    // It lost its prey: the wound closes and the fight starts over.
    this.shown = false; ui.boss(null);
    this.cancel();
    this.hp = this.maxHp; this.phase = 1; this.clear();
  }
  private clear() { this.marks = []; this.waves = []; this.pools = []; for (const z of this.zones) z.dispose(); this.zones = []; this.reset(); }

  protected onDeath() {
    super.onDeath();
    this.clear();
    const { ctx } = this, c = this.centre(_a);
    ctx.slowmo(0.3, 0.8); ctx.audio.sfx('bossDown'); ctx.cam.shake(0.5, 0.8);
    ctx.fx.explosion(c, { color: this.color, radius: 3.4, seconds: 0.7 });
    ctx.fx.light(c, { color: this.color, intensity: 4, radius: 14, seconds: 1.4 });
    ctx.ui.subtitle(this.def.name, this.def.last, 3.6);
    if (ctx.flags.has(TRIAL)) return;
    ctx.flags.add(`known:${this.kind}`);
    const { rpg } = ctx, charm = this.def.charm;
    if (rpg.count(charm) > 0 || rpg.wears(charm)) { const ash = Math.round(150 * this.tier * ctx.stakes.rewards); rpg.ash += ash; ctx.ui.toast(`${ash} ash. You already carry what it guarded.`); } else rpg.give(charm);
    ctx.ui.banner({ title: this.def.name, subtitle: 'is silent', kind: 'victory', seconds: 3 });
    ctx.save();
  }
  dispose() { if (this.shown) this.ctx.ui.boss(null); for (const z of this.zones) z.dispose(); for (const off of this.offs) off(); super.dispose(); }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** Cuts in a run before the flare, the pause that ends a run, and the flare itself. */
const STRING = 4, STRING_BREAK = 1.4, SAME_SWING = 0.15, FLARE_WAIT = 0.5, FLARE_REACH = 3.4;
