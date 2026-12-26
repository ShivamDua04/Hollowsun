import { SOVEREIGNS, type Ctx, type Damage, type SovereignId } from '../core/contract';
import { isProud } from '../rpg/moments';
import { READY, TELLS, bestBlade, foundOn, howTo, usedFor } from '../rpg/guide';
import type { UI } from '../ui/ui';
import type { Combat } from '../combat/combat';
import { foundCount } from '../combat/reactions/discovery';
import { chance, pair } from '../combat/reactions/hints';
import { hasChain } from '../combat/chain/chain';
import { ARTS } from '../combat/arts/table';

const FLASK = 'ember-flask';

/**
 * Says the one useful thing at the moment it is useful, and stops once the player has shown they know it.
 * Everything here can be switched off with "Fight hints".
 */
export class Coach {
  private left = 0; private gap = 0; private clock = 0;
  private last = new Map<string, number>();
  private duel: SovereignId | null = null; private lostTo: SovereignId | null = null;
  private wounds = 0; private unarmed = 0; private idleDread = 0; private flasks = -1; private tries = 0;

  constructor(private ctx: Ctx, private busy: () => boolean) {
    const { events } = ctx;
    events.on('sovereignEngaged', ({ id }) => {
      this.duel = id; this.wounds = 0;
      this.tip(`tell:${id}`, 1, [], TELLS[id][0], 6.5, true);
    });
    events.on('sovereignPhase', ({ id, phase }) => { const t = TELLS[id][phase]; if (t) this.tip(`tell:${id}:${phase}`, 1, [], t, 6.5, true); });
    events.on('sovereignSlain', () => { this.duel = null; });
    events.on('playerDeath', () => { this.lostTo = this.duel; this.duel = null; this.hush(); });
    events.on('damage', ({ target, info, dealt }) => { if (target === ctx.combat.actor && dealt > 0) this.hurt(info); });
    events.on('cast', () => { this.idleDread = 0; this.know('rite'); });
    events.on('itemGained', ({ id }) => this.found(id));
  }

  private get on() { return this.ctx.settings.hints && this.ctx.mode === 'story'; }
  private get ui() { return this.ctx.ui as UI; }
  private times(id: string) { let n = 0; while (this.ctx.flags.has(`tip:${id}:${n}`)) n++; return n; }
  private know(id: string) { if (this.on) for (let n = this.times(id); n < 6; n++) this.ctx.flags.add(`tip:${id}:${n}`); }

  /** Shows a tip, at most `most` times ever and not twice within 40 seconds. */
  private tip(id: string, most: number, keys: string[], text: string, seconds = 4.5, now = false): boolean {
    if (!this.on || this.busy() || (!now && (this.left > 0 || this.gap > 0)) || this.ctx.time - (this.last.get(id) ?? -99) < 40) return false;
    const n = this.times(id);
    if (n >= most) return false;
    this.ctx.flags.add(`tip:${id}:${n}`);
    this.last.set(id, this.ctx.time);
    this.left = seconds; this.gap = 3;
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

  /** First time something new goes into the bag: what it is for. */
  private found(id: string) {
    const { ctx } = this, d = ctx.rpg.items.get(id), key = `known:${id}`;
    if (!this.on || !d || d.kind === 'block' || d.kind === 'key' || isProud(d) || ctx.flags.has(key)) return;
    ctx.flags.add(key);
    const use = usedFor(id), from = foundOn(id), text = d.kind === 'material' ? [use && `For ${use}.`, from && `More from ${from}.`].filter(Boolean).join(' ') : `${d.kind === 'consumable' || d.kind === 'furniture' ? `${d.description} ` : ''}${howTo(id)}`;
    if (id !== FLASK && text) this.ui.notice({ kind: d.kind === 'material' ? 'New material' : d.kind === 'charm' ? 'Charm' : d.kind === 'weapon' ? 'New weapon' : d.kind === 'furniture' ? 'For your own place' : 'Supplies', title: d.name, text, icon: `<img src="${ctx.rpg.icon(id)}" alt="">`, color: '#cfc4b0', seconds: 5.5 });
  }

  update(dt: number) {
    if (!this.on || this.busy()) { this.left = 0; return; }
    if (this.left > 0 && (this.left -= dt) <= 0) this.ui.teach(null);
    this.gap -= dt;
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
      else if (ctx.flags.has('chain:given') && !this.duel) this.tip('chain:foe', 2, ['B'], 'Hook a small one to drag it in. A big one drags you to it');
      return;
    }
    // Maren's list already says so while it is being worked through.
    const told = (step: string) => ctx.flags.has(`prep:${step}`) || ctx.story.slain.size > 0;
    if (told('skill') && r.skillPoints > 0 && r.skills.some((s) => !s.needs && r.rank(s.id) < s.max)) if (this.tip('skill', 4, ['L'], `You have ${r.skillPoints === 1 ? 'a skill point' : `${r.skillPoints} skill points`} to spend`)) return;
    const slot = this.bestSlot(), cost = slot >= 0 ? r.upgradeCost(slot) : null;
    if (told('forge') && cost && cost.ash > 0 && r.ash >= cost.ash && cost.needs.every((n) => r.stock(n.id) >= n.count)) if (this.tip('forge', 6, [], `You can afford ${r.items.get(r.slots[slot]!.id)!.name} +${(r.slots[slot]!.level ?? 0) + 1}. Visit Maren’s forge`)) return;
    if (told('lamp') && !r.homestead.hearth && !r.count('hearth') && r.recipes.some((x) => x.out.id === 'hearth' && r.canCraft(x))) if (this.tip('hearth', 2, ['Tab'], 'You have the parts for a hearth. Make one, and wherever you put it is home', 6)) return;
    const safe = r.homestead.safety;
    if (safe && (safe.word === 'Exposed' || safe.word === 'Hunted') && this.tip('raid-risk', 1, ['E'], `The dead can find this hearth: ${safe.word}. They raid it while you are here. Look at the hearth to see what would help`, 7)) return;
    const two = foundCount(ctx) ? null : pair(ctx);
    if (two && this.tip('pair', 2, two.keys, two.text, 5.5)) return;
    if (r.charms.some((x) => !x) && r.slots.some((s) => s && r.items.get(s.id)?.kind === 'charm')) this.tip('charm', 3, ['Tab'], 'A charm in the bag does nothing. Double-click it to wear it');
    else if (r.garb === 'grave-coat' && r.garbs.size > 1) this.tip('garb', 2, ['Tab'], 'You have something better to wear than a burial coat. Pick it under Garb');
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
    return !!id && arts.ready && !this.ctx.flags.has('art:used') && this.tip('art', 3, ['Right click', 'Click'], `Hold guard and click: ${ARTS[id].name}. Or press H`, 5);
  }
  /** Maren's chain arrives with the first lit lantern. It is taught once, out of a fight. */
  private chain(): boolean {
    const { ctx } = this;
    if (!hasChain(ctx) || ctx.combat.inCombat) return false;
    if (!ctx.flags.has('chain:given')) {
      ctx.flags.add('chain:given');
      this.ui.notice({ kind: 'From Maren', title: 'The Grave Chain', text: 'Her coffin chain was in your pack. Lanterns are far apart, she says. Press B to throw it.', color: '#cfc4b0', seconds: 7 });
      ctx.audio.sfx('quest');
      this.gap = 4;
      return true;
    }
    if (!ctx.flags.has('chain:used')) return this.tip('chain', 3, ['B'], 'Throw the chain. Tap to be reeled in, hold to swing and let go to fling', 6);
    return this.tip('chain:swing', 1, ['B', 'Space'], 'While swinging, let go at the bottom of the arc to fly furthest. Space lets go with a jump', 6);
  }

  /** Points at a reaction within reach. Once a few are known, finding the rest is the player's own business. */
  private react(): boolean {
    if (foundCount(this.ctx) >= 3) return false;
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
