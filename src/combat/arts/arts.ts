import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Damage, type WeaponId } from '../../core/contract';
import type { UI } from '../../ui/ui';
import type { Combat } from '../combat';
import { burialDraw, heldNote, redWhirl, sayYourName, seventhBlade } from './blades';
import { Kit, type Run } from './kit';
import { Mastery } from './mastery';
import { ART_STAMINA, ARTS, HONED_COOL, OPEN_TIME } from './table';
import { abdication, earthsplitter, gleaning, saintKeepsWarm, thrownNotGiven, widowsVault } from './weights';

type Maker = (k: Kit, honed: boolean, refund: (share: number) => void) => Run;
const MAKERS: Record<WeaponId, Maker> = {
  gravebrand: burialDraw, thousandcuts: seventhBlade, sixthmouth: sayYourName, twinfangs: redWhirl, choirglass: heldNote,
  mournweight: earthsplitter, nullcrown: abdication, furnacemaul: saintKeepsWarm, lastharvest: gleaning, widowpike: widowsVault, stormpiercer: thrownNotGiven,
};
/** A press waits this long for the hands to be free. */
const BUFFER = 0.3;

/**
 * Weapon arts: one signature move per weapon, learned by fighting with it. Guard and click, or H.
 * One cooldown is shared by all of them, so swapping weapons does not chain arts.
 */
export class Arts {
  readonly mastery: Mastery;
  private readonly kit: Kit;
  private run: Run | null = null;
  private cool = 0;
  private coolTotal = 1;
  private wanted = 0;
  /** Tiers reached in a fight, shown once it is over. */
  private news: { id: WeaponId; tier: 1 | 2 }[] = [];

  constructor(private ctx: Ctx, private combat: Combat) {
    this.kit = new Kit(ctx, combat);
    this.mastery = new Mastery(ctx);
    this.mastery.onTier = (id, tier) => this.news.push({ id, tier });
    const opening = () => { this.kit.openUntil = ctx.time + OPEN_TIME; };
    ctx.events.on('parry', opening);
    ctx.events.on('perfectDodge', opening);
  }

  /** The art of the weapon in hand, once it is learned. */
  get current(): WeaponId | null { const id = this.mastery.held; return id && this.mastery.tier(id) > 0 ? id : null; }
  /** 0..1 of the shared cooldown still to go. */
  get cooling() { return this.cool > 0 ? this.cool / this.coolTotal : 0; }
  get cooldown() { return this.cool; }
  get ready() { return !!this.current && this.cool <= 0; }
  /** The art has the body: no other attack. */
  get active() { return !!this.run?.holds; }
  /** No dodge and no guard either. */
  get locked() { return !!this.run?.locked; }
  get moveScale() { return this.run?.holds ? this.run.move : 1; }

  press() {
    if (this.combat.dead || this.ctx.rpg.heldDef?.kind !== 'weapon') return;
    const id = this.current;
    if (!id || this.cool > 0) { this.ctx.audio.sfx('denied', { volume: 0.4 }); return; }
    this.wanted = BUFFER;
  }

  /** Drops an art that still has the body, as a hit or a dodge does. The tail of one already free keeps going. */
  cancel() { if (this.run?.holds) this.run = null; }
  /** A blow meant for the player. True when the art took it instead. */
  intercept(d: Damage) { return !!this.run?.catch(d); }

  update(dt: number) {
    if (dt <= 0) return;
    this.cool = Math.max(0, this.cool - dt);
    this.wanted = Math.max(0, this.wanted - dt);
    if (this.run && (this.combat.dead || this.combat.helpless || !this.run.update(dt))) this.run = null;
    if (this.wanted > 0 && !this.run) this.tryStart();
    if (this.news.length && !this.combat.inCombat && this.ctx.ui.screen === 'play' && !this.ctx.cam.inCinematic) this.announce(this.news.shift()!);
  }

  private tryStart() {
    const { combat, ctx } = this, id = this.current;
    if (!id || this.cool > 0) { this.wanted = 0; return; }
    if (!combat.canAct || combat.melee.execution.active || combat.melee.locked || combat.defence.committed || combat.chain.active) return;
    if (!combat.spendStamina(ART_STAMINA)) { this.wanted = 0; return; }
    this.wanted = 0;
    combat.defence.stopGuard();
    combat.melee.cancel();
    const honed = this.mastery.tier(id) === 2;
    this.coolTotal = this.cool = ARTS[id].cooldown * (honed ? HONED_COOL : 1);
    this.kit.told = false;
    this.run = MAKERS[id](this.kit, honed, (share) => { this.cool *= 1 - share; });
    ctx.flags.add('art:used');
    combat.engage();
    ctx.hero.flare();
  }

  /** Learning an art gets its own moment, once the fight is over. */
  private announce({ id, tier }: { id: WeaponId; tier: 1 | 2 }) {
    const { ctx } = this, art = ARTS[id], def = ctx.rpg.items.get(id), color = ELEMENT_COLOR[def?.weapon?.element === 'steel' || !def?.weapon ? 'cleave' : def.weapon.element];
    ctx.flags.add('art:told');
    const text = tier === 1 ? `${art.text} Hold guard and click, or press H.` : `${art.honed} It comes back sooner.`;
    (ctx.ui as UI).notice({ kind: tier === 1 ? 'Weapon art learned' : 'Weapon art honed', title: art.name, text, icon: `<img src="${ctx.rpg.icon(id)}" alt="">`, color: `#${color.toString(16).padStart(6, '0')}`, seconds: 6 });
    ctx.audio.sfx('enchant', { pitch: 1.1 }); ctx.audio.sfx('bell', { volume: 0.4, pitch: 0.9 });
    ctx.hero.flare();
    const at = ctx.player.pos;
    ctx.fx.ring(at, { color, radius: 3, seconds: 0.6, width: 0.2 });
    ctx.fx.burst(_a.copy(at).setY(at.y + 1.1), { color, count: 24, speed: 2.4, size: 0.07, seconds: 1.2, gravity: -2.5 });
  }

  serialize() { return this.mastery.serialize(); }
  restore(data: unknown) { this.mastery.restore(data); }
}

const _a = new THREE.Vector3();
