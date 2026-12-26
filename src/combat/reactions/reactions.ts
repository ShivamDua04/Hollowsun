import type { Actor, Ctx, Damage, Element, ReactionsApi, StatusKind } from '../../core/contract';
import { ICE, waterLevel } from '../../blocks';
import type { Enemy } from '../../actors/enemy';
import { Casing } from './casing';
import { Discovery } from './discovery';
import { EFFECTS } from './effects';
import { Marks } from './marks';
import { Moment } from './moment';
import { signs } from './signs';
import { MARK_OF, REACTIONS, type ReactionDef, type ReactionId } from './table';

/** A reaction may set off one more, never a third. */
const LONGEST_CHAIN = 2;
/** Seconds an enemy is safe from the same reaction, and from any reaction. */
const AGAIN = { foe: 5, boss: 11 }, ANY = { foe: 0.7, boss: 4 };
/** Between the blow and what it causes, so an effect never re-enters the hit behind it. */
const DELAY = 0.05;

interface Due { left: number; def: ReactionDef; moment: Moment }

/**
 * Watches elements meet on enemies and answers with something new. Marks are spent, every enemy has a rest
 * afterwards, and chains are cut short, so nothing here can feed itself.
 */
export class Reactions implements ReactionsApi {
  private due: Due[] = [];
  private rest = new Map<ReactionId, number>();
  /** Game time until which an enemy ignores a reaction. */
  private safe = new WeakMap<Actor, Partial<Record<ReactionId | 'any', number>>>();
  /** How deep in a chain the running effect is. 0 outside of one. */
  private depth = 0;
  private marks: Marks;
  private casing: Casing;
  private signs = signs();

  constructor(private ctx: Ctx, private weaponDamage: () => number) {
    this.marks = new Marks(ctx);
    this.casing = new Casing(ctx);
    new Discovery(ctx);
  }

  struck(target: Enemy, d: Damage) {
    const cut = !!d.heavy || (d.element === 'cleave' && (d.kind === 'rite' || d.kind === 'projectile'));
    this.meet(target, d.element, cut, d.amount);
  }
  touched(target: Enemy, kind: StatusKind) {
    const element = MARK_OF[kind];
    if (element) this.meet(target, element, false, 0);
  }

  /** Still shaking off the last reaction. */
  spent(a: Actor) { return (this.safe.get(a)?.any ?? 0) > this.ctx.time; }

  private meet(target: Enemy, element: Element, cut: boolean, amount: number) {
    if (this.depth >= LONGEST_CHAIN || !target.alive || target.immune || this.spent(target)) return;
    const { time } = this.ctx, safe = this.safe.get(target);
    for (const def of REACTIONS) {
      if (!this.fits(def, target, element, cut) || (this.rest.get(def.id) ?? 0) > time || (safe?.[def.id] ?? 0) > time) continue;
      this.rest.set(def.id, time + def.rest);
      this.shield(target, def.id);
      const power = 0.5 * this.weaponDamage() * this.ctx.rpg.stats.attack + 12 * this.ctx.rpg.stats.rite;
      this.due.push({ left: DELAY, def, moment: new Moment(this.ctx, this, def, target, this.depth + 1, power, amount) });
      return;
    }
  }

  private fits(def: ReactionDef, a: Enemy, element: Element, cut: boolean): boolean {
    if (def.trigger === 'cut') return cut && this.carries(a, def.carried, element);
    return (element === def.trigger && this.carries(a, def.carried, element)) || (!!def.eitherWay && element === def.carried && this.carries(a, def.trigger, element));
  }

  private carries(a: Enemy, what: ReactionDef['carried'], against: Element): boolean {
    switch (what) {
      case 'ice': return a.ice > 0;
      case 'frost': return a.hasStatus('chill') || a.ice > 0 || (against === 'storm' && this.wet(a)) || (against === 'ember' && this.onIce(a));
      case 'ember': return a.hasStatus('burn');
      case 'storm': return a.hasStatus('shock');
      case 'blood': return a.hasStatus('bleed');
      case 'void': return a.hasStatus('gravity');
      default: return false;
    }
  }
  wet(a: Actor) { return waterLevel(this.under(a, 0.3)) > 0; }
  private onIce(a: Actor) { return this.under(a, -0.4) === ICE; }
  private under(a: Actor, y: number) { return this.ctx.world.get(Math.floor(a.pos.x), Math.floor(a.pos.y + y), Math.floor(a.pos.z)); }

  /** Everyone a reaction reaches rests from it, not only the one it began on. */
  shield(a: Actor, id: ReactionId) {
    const { time } = this.ctx, s = this.safe.get(a) ?? {}, who = a.isBoss ? 'boss' : 'foe';
    s[id] = time + AGAIN[who]; s.any = time + ANY[who];
    this.safe.set(a, s);
  }

  /** Runs part of an effect. Whatever it touches off counts as the next link of the chain. */
  within(depth: number, act: () => void) {
    const was = this.depth;
    this.depth = depth;
    try { act(); } finally { this.depth = was; }
  }

  update(dt: number) {
    this.marks.update();
    this.casing.update();
    this.signs(this.ctx, dt);
    if (!this.due.length) return;
    // Effects may add to the list while it is worked through.
    const batch = this.due;
    this.due = [];
    for (const d of batch) {
      if ((d.left -= dt) > 0) { this.due.push(d); continue; }
      d.moment.begin();
      d.moment.fx.play(EFFECTS[d.def.id](d.moment));
      this.ctx.events.emit('reaction', { id: d.def.id, target: d.moment.target });
    }
  }
}
