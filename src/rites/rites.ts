import type { Ctx, RiteDef, RitesApi, RiteSlot } from '../core/contract';
import { fxOf } from '../fx/fx';
import type { Playing } from '../fx/timeline';
import { Cast, type Rite } from './kit';
import { makeDomains, type DomainHost } from './domains/domains';
import { DomainStage, type School } from './domains/stage';
import { CLEAVE } from './schools/cleave';
import { STORM } from './schools/storm';
import { EMBER } from './schools/ember';
import { FROST } from './schools/frost';
import { VOID } from './schools/void';
import { BLOOD } from './schools/blood';

const STARTER = 'crescent';
/** Seconds a key press is remembered while another cast finishes. */
const BUFFER = 0.3;
/** Presses during a finishing move or other cinematic wait this long for it to end. */
const CINEMATIC_BUFFER = 1.5;

interface Saved { known: string[]; equipped: (string | null)[]; domain: string | null; cooldowns?: [string, number][] }

/** The player's powers: learning, equipping, paying, charging and casting. What each one does lives in `schools/`. */
export class Rites implements RitesApi, DomainHost {
  readonly stage: DomainStage;
  private rites: Map<string, Rite>;
  readonly defs: readonly RiteDef[];
  readonly known = new Set<string>();
  readonly equipped: (string | null)[] = [null, null, null, null];
  domainRite: string | null = null;
  activeDomain: { school: School; left: number } | null = null;

  private cooldowns = new Map<string, number>();
  private charging: { slot: RiteSlot; rite: Rite; cast: Cast; time: number; released: boolean; full: boolean } | null = null;
  private casting: Playing[] = [];
  private lock = 0;
  private buffered: { slot: RiteSlot; left: number; released: boolean } | null = null;
  private aura = 0;
  private checkedLevel = 0;

  constructor(private ctx: Ctx) {
    this.stage = new DomainStage(ctx);
    const all = [...CLEAVE, ...STORM, ...EMBER, ...FROST, ...VOID, ...BLOOD, ...makeDomains(() => this)];
    this.rites = new Map(all.map((r) => [r.def.id, r]));
    this.defs = all.map((r) => r.def);
    if (ctx.mode === 'builder') for (const d of this.defs) this.add(d);
    else this.add(this.rites.get(STARTER)!.def);
    ctx.events.on('levelUp', () => this.unlock());
    ctx.events.on('sovereignSlain', ({ id }) => { for (const d of this.defs) if (d.unlock.sovereign === id) this.learn(d.id); });
    ctx.events.on('playerDeath', () => this.interrupt());
    ctx.events.on('respawn', () => this.interrupt());
  }

  // --- Learning and slots -------------------------------------------------

  private add(d: RiteDef) {
    this.known.add(d.id);
    if (d.domain) this.domainRite ??= d.id;
    else { const free = this.equipped.indexOf(null); if (free >= 0 && !this.equipped.includes(d.id)) this.equipped[free] = d.id; }
  }

  learn(id: string) {
    const rite = this.rites.get(id)?.def;
    if (!rite || this.known.has(id)) return;
    this.add(rite);
    this.ctx.events.emit('riteLearned', { rite });
  }

  /** Learns everything the current level allows. */
  private unlock() {
    const level = this.checkedLevel = this.ctx.rpg.level;
    for (const d of this.defs) if (d.unlock.level !== undefined && level >= d.unlock.level) this.learn(d.id);
  }

  equip(id: string, slot: RiteSlot) {
    const d = this.rites.get(id)?.def;
    if (!d || !this.known.has(id) || !!d.domain !== (slot === 'domain')) return;
    if (slot === 'domain') { this.domainRite = id; return; }
    // A rite already in another slot swaps places.
    const from = this.equipped.indexOf(id);
    if (from >= 0) this.equipped[from] = this.equipped[slot];
    this.equipped[slot] = id;
  }

  // --- Casting ------------------------------------------------------------

  /** Inside your own Domain every rite costs half. */
  private price(d: RiteDef) { return Math.round(d.cost * (this.activeDomain && !d.domain ? 0.5 : 1)); }
  get charge() { const c = this.charging; return c ? Math.min(1, c.time / (c.rite.chargeTime ?? 1)) : 0; }
  cooldown(id: string) { return this.cooldowns.get(id) ?? 0; }

  private refuse(text?: string) {
    this.ctx.audio.sfx('denied', { volume: text ? 1 : 0.4 });
    if (text) this.ctx.ui.toast(text);
  }

  press(slot: RiteSlot) {
    const { ctx } = this, id = slot === 'domain' ? this.domainRite : this.equipped[slot], rite = id ? this.rites.get(id) : undefined;
    if (ctx.combat.dead) return;
    if (ctx.cam.inCinematic) { this.buffered = { slot, left: CINEMATIC_BUFFER, released: false }; return; }
    if (!rite) return this.refuse(slot === 'domain' ? 'You have not opened a Domain yet' : 'No rite in this slot');
    if (this.charging) return;
    if (this.lock > 0) { this.buffered = { slot, left: BUFFER, released: false }; return; }
    if (rite.def.domain && this.stage.active) return this.refuse();
    if (this.cooldown(rite.def.id) > 0) return this.refuse();
    if (ctx.mode !== 'builder' && ctx.combat.dread < this.price(rite.def)) return this.refuse('Not enough Dread');
    const cast = new Cast(ctx, rite);
    if (rite.def.input === 'tap') return this.fire(cast);
    this.charging = { slot, rite, cast, time: 0, released: false, full: false };
    ctx.hero.play(rite.chargePose ?? 'castRaise', { speed: 0.35 });
    ctx.audio.sfx('charge');
  }

  release(slot: RiteSlot) {
    if (this.buffered?.slot === slot) this.buffered.released = true;
    if (this.charging?.slot === slot) this.charging.released = true;
  }

  private fire(cast: Cast) {
    const { ctx } = this, { rite } = cast, d = rite.def;
    this.charging = null;
    if (!ctx.combat.spendDread(this.price(d))) return this.refuse('Not enough Dread');
    if (rite.blood && ctx.mode !== 'builder') ctx.combat.hp = Math.max(1, ctx.combat.hp - ctx.combat.maxHp * rite.blood);
    if (ctx.mode !== 'builder') this.cooldowns.set(d.id, d.cooldown);
    this.lock = rite.lock;
    cast.refresh();
    // The cast faces its aim, so the pose and the effect agree in third person.
    ctx.player.yaw = Math.atan2(-cast.flat.x, -cast.flat.z);
    this.glow(cast.color, 1);
    this.casting.push(cast.fx.play(rite.run(cast)));
    ctx.events.emit('cast', { rite: d, charge: cast.charge });
  }

  /** Ends everything in progress, for death and respawn. */
  private interrupt() {
    if (this.charging) this.drop();
    for (const c of this.casting) c.cancel();
    this.casting = []; this.buffered = null; this.lock = 0;
    fxOf(this.ctx).veil(0, { strength: 0, seconds: 0, attack: 0.001, release: 0.2 });
  }

  /** Lets a charge go without firing. */
  private drop() {
    const { cast } = this.charging!;
    this.charging = null;
    for (const p of cast.props.values()) if (p && typeof (p as { kill?: unknown }).kill === 'function') (p as { kill(): void }).kill();
    cast.fx.smoke(cast.hand(), { color: 0x2a2530, count: 5, size: 0.4 });
    this.ctx.sky.setCastMood(null);
    this.ctx.hero.stop();
  }

  private glow(color: number, amount: number) { this.aura = amount; this.auraColor = color; this.ctx.hero.setAura(color, amount); }
  private auraColor = 0;

  domainOpen(school: School | null, seconds: number) { this.activeDomain = school ? { school, left: seconds } : null; }

  update(dt: number) {
    const { ctx } = this;
    if (dt <= 0) return;
    if (this.checkedLevel !== ctx.rpg.level) this.unlock();
    const rate = this.activeDomain ? 2 : 1;
    for (const [id, left] of this.cooldowns) if (left <= dt * rate) this.cooldowns.delete(id); else this.cooldowns.set(id, left - dt * rate);
    this.lock = Math.max(0, this.lock - dt);
    this.casting = this.casting.filter((c) => !c.done);
    if (this.activeDomain) this.activeDomain.left = Math.max(0, this.activeDomain.left - dt);
    this.stage.update(dt);

    if (this.buffered) {
      const b = this.buffered;
      b.left -= dt;
      if (this.lock <= 0 && !ctx.cam.inCinematic) { this.buffered = null; this.press(b.slot); if (b.released) this.release(b.slot); }
      else if (b.left <= 0) this.buffered = null;
    }
    if (this.charging) this.chargeUp(dt);
    else if (this.aura > 0) this.glow(this.auraColor, this.lock > 0 ? this.aura : 0); // combat drives the aura between casts
  }

  private chargeUp(dt: number) {
    const { ctx } = this, c = this.charging!, { rite, cast } = c, full = rite.chargeTime ?? 1;
    c.time += dt; cast.time = c.time; cast.charge = this.charge;
    ctx.combat.freeze(0.1);
    // Heavy with power: the caster can only drift.
    const grip = Math.exp(-6 * dt);
    ctx.player.vel.x *= grip; ctx.player.vel.z *= grip;
    this.glow(cast.color, 0.25 + 0.75 * cast.charge);
    if (c.time >= full && !c.full) {
      c.full = true;
      ctx.audio.sfx('ready'); ctx.cam.punch(-3);
      cast.fx.flare(cast.hand(), { color: cast.color, size: 2.2, seconds: 0.3 }); cast.fx.ring(cast.feet, { color: cast.color, radius: 2.4, seconds: 0.35, strength: 0.6 });
    }
    rite.charging?.(cast, cast.charge, dt);
    if (!c.released) return;
    if (cast.charge >= (rite.minCharge ?? 0)) this.fire(cast);
    else if (rite.mustHold) { this.drop(); ctx.ui.toast(`Hold to shape ${rite.def.name}`); }
  }

  // --- Saving -------------------------------------------------------------

  serialize(): Saved { return { known: [...this.known], equipped: [...this.equipped], domain: this.domainRite, cooldowns: [...this.cooldowns] }; }
  restore(data: unknown) {
    const s = data as Saved, valid = (id: string | null) => (id && this.rites.has(id) ? id : null);
    for (const id of s.known) if (this.rites.has(id)) this.known.add(id);
    for (let i = 0; i < 4; i++) this.equipped[i] = valid(s.equipped[i] ?? null);
    this.domainRite = valid(s.domain);
    this.cooldowns = new Map(s.cooldowns ?? []);
  }
}
