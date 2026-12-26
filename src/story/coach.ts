import { SOVEREIGNS, type Ctx, type Damage, type SovereignId } from '../core/contract';
import { isProud } from '../rpg/moments';
import { READY, TELLS, bestBlade, foundOn, howTo } from '../rpg/guide';
import { firstUse } from '../ui/panels/needed';
import type { UI } from '../ui/ui';
import type { Combat } from '../combat/combat';
import { foundCount } from '../combat/reactions/discovery';
import { chance, pair } from '../combat/reactions/hints';
import { hasChain } from '../combat/chain/chain';
import { ARTS } from '../combat/arts/table';
import type { Flame } from './types';

const FLASK = 'ember-flask';
/** Seconds of nothing new after a tip or a card, so that one idea lands at a time. */
const QUIET = 18;
/** Before the same reminder comes back, and between cards about things just picked up. */
const AGAIN = 90, SAMPLE = 20, CARD = 12;

/**
 * Says the one useful thing at the moment it is useful, and stops once the player has shown they know it.
 * Everything here can be switched off with "Fight hints".
 */
export class Coach {
  private left = 0; private gap = 0; private clock = 0;
  private last = new Map<string, number>();
  private duel: SovereignId | null = null; private lostTo: SovereignId | null = null;
  private wounds = 0; private unarmed = 0; private idleDread = 0; private flasks = -1; private tries = 0;
  /** Things picked up for the first time, waiting for a quiet moment to be explained. */
  private fresh: string[] = []; private sample = 0;
  /** When the chain became the player's, so that its card is not put off for ever. */
  private chainAt: number | null = null;
  /** Different rites cast. Reactions mean something once there are two. */
  private rites: number;

  constructor(private ctx: Ctx, private busy: () => boolean, private lit: readonly Flame[]) {
    const { events } = ctx;
    events.on('sovereignEngaged', ({ id }) => {
      this.duel = id; this.wounds = 0;
      this.tip(`tell:${id}`, 1, [], TELLS[id][0], 6.5, true);
    });
    events.on('sovereignPhase', ({ id, phase }) => { const t = TELLS[id][phase]; if (t) this.tip(`tell:${id}:${phase}`, 1, [], t, 6.5, true); });
    events.on('sovereignSlain', () => { this.duel = null; });
    events.on('playerDeath', () => { this.lostTo = this.duel; this.duel = null; this.hush(); });
    events.on('damage', ({ target, info, dealt }) => { if (target === ctx.combat.actor && dealt > 0) this.hurt(info); });
    events.on('cast', ({ rite }) => {
      this.idleDread = 0; this.know('rite');
      if (!ctx.flags.has(`cast:${rite.id}`)) { ctx.flags.add(`cast:${rite.id}`); this.rites++; }
    });
    events.on('itemGained', ({ id }) => this.found(id));
    this.rites = [...ctx.flags].filter((f) => f.startsWith('cast:')).length;
  }

  private get on() { return this.ctx.settings.hints && this.ctx.mode === 'story'; }
  private get ui() { return this.ctx.ui as UI; }
  private times(id: string) { let n = 0; while (this.ctx.flags.has(`tip:${id}:${n}`)) n++; return n; }
  private know(id: string) { if (this.on) for (let n = this.times(id); n < 6; n++) this.ctx.flags.add(`tip:${id}:${n}`); }

  /** Somebody is talking, or a card is up: anything said now would be said over it. */
  private get loud() { const u = this.ui; return u.carding || u.speaking || u.talking; }

  /**
   * Shows a tip, at most `most` times ever. `now` is for the moment in a fight when it matters, and cuts in;
   * everything else waits for a quiet stretch after the last new thing, and does not repeat for a minute and a half.
   */
  private tip(id: string, most: number, keys: string[], text: string, seconds = 4.5, now = false): boolean {
    if (!this.on || this.busy() || (!now && (this.left > 0 || this.gap > 0 || this.loud)) || this.ctx.time - (this.last.get(id) ?? -1e9) < (now ? 40 : AGAIN)) return false;
    const n = this.times(id);
    if (n >= most) return false;
    this.ctx.flags.add(`tip:${id}:${n}`);
    this.last.set(id, this.ctx.time);
    this.left = seconds; this.gap = now ? Math.max(this.gap, 3) : seconds + QUIET;
    this.ui.teach(keys, text);
    return true;
  }
  private hush() { if (this.left > 0) { this.left = 0; if (!this.busy()) this.ui.teach(null); } }

  /** What kind of blow got through says what to practise. */
  private hurt(d: Damage) {
    const { ctx } = this;
    if (d.kind === 'dot' || d.kind === 'fall' || !d.source) return;
    if (ctx.combat.stamina <= 0 && ctx.combat.actor.hasStatus('stagger')) { this.tip('guardbreak', 3, [], 'Holding your guard costs stamina, the thin bar. Tap it for each blow instead', 5, true); return; }
    if (ctx.hero.current === 'guard') return;
    if (ctx.combat.locked) { this.tip('locked', 2, ['Hold click'], 'A heavy cut cannot dodge or guard. Start it when they are open, or as they wind up', 5, true); return; }
    const parryable = d.parryable ?? (d.kind === undefined || d.kind === 'melee' || d.kind === 'projectile');
    this.wounds++;
    if (!parryable && ctx.hero.current !== 'dash') this.tip('unblockable', 2, ['Shift'], 'That one cannot be parried. Dodge when you see DODGE, or a mark on the ground');
    else if (this.wounds >= 3) { this.wounds = 0; this.tip('parry', 3, ['Right click'], 'Guard the moment PARRY flashes. It throws them off balance'); }
  }

  /** First time something new goes into the bag. It is explained later, when nothing is going on. */
  private found(id: string) {
    const { ctx } = this, d = ctx.rpg.items.get(id);
    if (!this.on || !d || id === FLASK || d.kind === 'block' || d.kind === 'key' || isProud(d) || ctx.flags.has(`known:${id}`) || this.fresh.includes(id)) return;
    this.fresh.push(id);
  }
  /** What one new thing is for, in a line. Only the first use and the two best places to find more. */
  private explain(): boolean {
    const { ctx } = this, id = this.fresh.shift();
    if (!id) return false;
    const d = ctx.rpg.items.get(id)!, use = firstUse(id), from = foundOn(id, 2);
    ctx.flags.add(`known:${id}`);
    const text = d.kind === 'material' ? [use && `For ${use}.`, from && `More from ${from}.`].filter(Boolean).join(' ') : `${d.kind === 'consumable' || d.kind === 'furniture' ? `${d.description} ` : ''}${howTo(id)}`;
    if (!text) return false;
    this.ui.notice({ kind: d.kind === 'material' ? 'New material' : d.kind === 'charm' ? 'Charm' : d.kind === 'weapon' ? 'New weapon' : d.kind === 'furniture' ? 'For your own place' : 'Supplies', title: d.name, text, icon: `<img src="${ctx.rpg.icon(id)}" alt="">`, color: '#cfc4b0', seconds: 5.5 });
    this.sample = SAMPLE; this.gap = Math.max(this.gap, 6);
    return true;
  }

  update(dt: number) {
    if (!this.on || this.busy()) { this.left = 0; return; }
    if (this.left > 0 && (this.left -= dt) <= 0) this.ui.teach(null);
    this.gap -= dt; this.sample -= dt;
    // A tip waits after a card or a voice has finished, rather than arriving on its heels. A card is more to take in.
    if (this.ui.carding) { this.gap = Math.max(this.gap, CARD); this.sample = Math.max(this.sample, CARD); } else if (this.loud) this.gap = Math.max(this.gap, 4);
    const { ctx } = this, { combat: c, rpg: r } = ctx, flasks = r.count(FLASK);
    if (flasks < this.flasks && this.left > 0) this.hush();
    this.flasks = flasks;
    this.unarmed = c.inCombat && r.heldDef?.kind !== 'weapon' ? this.unarmed + dt : 0;
    this.idleDread = c.inCombat && c.dread >= 40 ? this.idleDread + dt : 0;
    if ((this.clock -= dt) > 0 || c.dead || ctx.cam.inCinematic) return;
    this.clock = 0.25;
    if (this.chain()) return;

    if (c.inCombat) {
      const open = ctx.interactables.has('execute');
      if (open) this.tip('finish', 3, ['E'], 'They are broken. Finish them now', 2.5, true);
      else if (c.hp < c.maxHp * 0.45 && flasks > 0) this.tip('heal', 6, ['Z'], `Drink. ${flasks} left`, 4, true);
      else if (c.hp < c.maxHp * 0.3 && !flasks) this.tip('dry', 2, [], this.duel ? 'No flasks left. Finishing moves heal you, and every new form gives one flask back' : 'No flasks left. Finishing moves heal you, or run and rest at a lantern', 5);
      else if (this.unarmed > 1.5) this.tip('unarmed', 5, [String(Math.max(0, r.slots.findIndex((s) => s && r.items.get(s.id)?.kind === 'weapon')) + 1)], 'That is not a sword. Switch back to it');
      else if (this.mashed()) return;
      else if (this.art()) return;
      else if (this.react()) return;
      else if (this.idleDread > 18) { this.idleDread = 0; this.tip('rite', 3, ['Q'], 'Your red bar has enough for a rite'); }
      else if (!c.lockOn && this.duel) this.tip('lock', 2, ['T'], 'Lock on, so you never lose sight of them');
      else if (ctx.flags.has('chain:given') && ctx.flags.has('chain:used') && !this.duel) this.tip('chain:foe', 2, ['B'], 'Hook a small one to drag it in. A big one drags you to it');
      return;
    }
    // Maren's list already says so while it is being worked through.
    const told = (step: string) => ctx.flags.has(`prep:${step}`) || ctx.story.slain.size > 0;
    if (told('skill') && r.skillPoints > 0 && r.skills.some((s) => !s.needs && r.rank(s.id) < s.max)) if (this.tip('skill', 4, ['L'], `You have ${r.skillPoints === 1 ? 'a skill point' : `${r.skillPoints} skill points`} to spend`)) return;
    const slot = this.bestSlot(), cost = slot >= 0 ? r.upgradeCost(slot) : null;
    if (told('forge') && cost && cost.ash > 0 && r.ash >= cost.ash && cost.needs.every((n) => r.stock(n.id) >= n.count)) if (this.tip('forge', 4, [], `You can afford ${r.items.get(r.slots[slot]!.id)!.name} +${(r.slots[slot]!.level ?? 0) + 1}. Visit Maren’s forge`)) return;
    // Homes come up once the player has been out on the road and come back.
    if (ctx.flags.has('home:back') && !r.homestead.hearth && !r.count('hearth')) {
      const can = r.recipes.some((x) => x.out.id === 'hearth' && r.canCraft(x));
      if (can ? this.tip('hearth', 2, ['Tab'], 'You have the parts for a hearth. Make one, and wherever you put it is home', 6) : this.tip('home', 1, ['Tab'], 'A hearth makes anywhere home: you rest and wake beside it. Your bag shows what it needs, under Home', 7)) return;
    }
    const safe = r.homestead.safety;
    if (safe && (safe.word === 'Exposed' || safe.word === 'Hunted') && this.tip('raid-risk', 1, ['E'], `The dead can find this hearth: ${safe.word}. They raid it while you are here. Look at the hearth to see what would help`, 7)) return;
    const two = foundCount(ctx) || this.rites < 2 ? null : pair(ctx);
    if (two && this.tip('pair', 2, two.keys, two.text, 5.5)) return;
    if (r.charms.some((x) => !x) && r.slots.some((s) => s && r.items.get(s.id)?.kind === 'charm')) { if (this.tip('charm', 3, ['Tab'], 'A charm in the bag does nothing. Double-click it to wear it')) return; }
    else if (r.garb === 'grave-coat' && r.garbs.size > 1) { if (this.tip('garb', 2, ['Tab'], 'You have something better to wear than a burial coat. Pick it under Garb')) return; }
    if (this.sample <= 0 && this.gap <= 0 && this.left <= 0 && !this.loud) this.explain();
  }
  /** Clicking faster than the cuts only loses clicks. */
  private mashed(): boolean {
    const melee = (this.ctx.combat as Combat).melee;
    if (melee.fumbles < 10) return false;
    melee.fumbles = 0;
    return this.tip('rhythm', 2, ['Click'], 'Clicks before a cut lands are lost and slow you down. Click as each one lands', 5);
  }
  /** A weapon art that has never been used, ready in the middle of a fight. */
  private art(): boolean {
    const arts = (this.ctx.combat as Combat).arts, id = arts.current;
    return !!id && arts.ready && this.ctx.flags.has('art:told') && !this.ctx.flags.has('art:used') && this.tip('art', 3, ['Right click', 'Click'], `Hold guard and click: ${ARTS[id].name}. Or press H`, 5);
  }
  /** Maren's chain arrives with the first lit lantern, and is handed over on the way out from it. It is taught once, out of a fight. */
  private chain(): boolean {
    const { ctx } = this;
    if (!hasChain(ctx) || ctx.combat.inCombat) return false;
    if (!ctx.flags.has('chain:given')) {
      // On the way out from the lantern, or after a little while beside it.
      const p = ctx.player.pos, resting = this.lit.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < 14);
      this.chainAt ??= ctx.time;
      if (this.loud || this.gap > 0 || (resting && ctx.time - this.chainAt < 25)) return true;
      ctx.flags.add('chain:given');
      this.ui.notice({ kind: 'From Maren', title: 'The Grave Chain', text: 'Her coffin chain was in your pack. Lanterns are far apart, she says. Press B to throw it.', color: '#cfc4b0', seconds: 7 });
      ctx.audio.sfx('quest');
      this.gap = 7;
      return true;
    }
    if (!ctx.flags.has('chain:used')) return this.tip('chain', 3, ['B'], 'Throw the chain. Tap to be reeled in, hold to swing and let go to fling', 6);
    return this.tip('chain:swing', 1, ['B', 'Space'], 'While swinging, let go at the bottom of the arc to fly furthest. Space lets go with a jump', 6);
  }

  /** Points at a reaction within reach. Once a few are known, finding the rest is the player's own business. */
  private react(): boolean {
    if (foundCount(this.ctx) >= 3 || this.rites < 2) return false;
    const c = chance(this.ctx);
    return !!c && this.tip('react', 5, c.keys, c.text, 4);
  }
  private bestSlot() { const { rpg: r } = this.ctx, best = bestBlade(this.ctx); return r.slots.findIndex((s) => s && r.items.get(s.id)?.kind === 'weapon' && (s.level ?? 0) === best); }

  /** For the death screen: one thing to do differently. */
  lastWords(): string {
    const { ctx } = this, id = this.lostTo, r = ctx.rpg;
    this.tries++;
    if (!id) return ['Lanterns are safe. A strongbox at home is safer: what is in it is never left in a grave.', 'Lanterns on the road refill your flasks and move the place you wake up.', 'Two of them at once? Step to one side, so that one is always in the other’s way.', 'Tap Shift through a blow, not away from it. Nothing touches you halfway.'][this.tries % 4];
    const want = READY[id], blade = bestBlade(ctx), weak = [r.level < want.level ? `level ${want.level} (you are ${r.level})` : '', blade < want.blade ? `a +${want.blade} weapon (yours is +${blade})` : ''].filter(Boolean);
    // Advice about strength first, then every tell in turn.
    if (weak.length && this.tries % 2) return `${SOVEREIGNS[id].name} is a fair fight at ${weak.join(' and ')}. Pick up your grave at the gate, then come back stronger.`;
    return TELLS[id][Math.floor(this.tries / (weak.length ? 2 : 1)) % TELLS[id].length];
  }
}
