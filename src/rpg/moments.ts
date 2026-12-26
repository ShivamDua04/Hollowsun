import { ELEMENT_COLOR, type Ctx, type ItemDef, type ItemId, type Rarity } from '../core/contract';
import type { UI } from '../ui/ui';
import { RARITY_COLOR } from './economy';
import { howTo } from './guide';
import { edgeElement, TEMPER_LOOK, TEMPERS } from './tempering';

interface Beat { item: ItemId; kind: string; title: string; text: string; color: number; seconds: number; loud: boolean }

const PROUD = new Set<ItemDef['kind']>(['weapon', 'garb', 'charm']);
const KIND: Partial<Record<ItemDef['kind'], string>> = { weapon: 'weapon', garb: 'garb', charm: 'charm', key: 'relic' };
const RARITY: Record<Rarity, string> = { common: '', rare: 'Rare', cursed: 'Cursed', sovereign: 'Sovereign' };

/** True for things that get a moment of their own when first held. */
export const isProud = (d: ItemDef) => d.rarity === 'sovereign' || (d.rarity !== 'common' && PROUD.has(d.kind));

/** A short beat of light, sound and a card for the things worth being proud of. Waits until the fighting is over and never stops the game. */
export class Moments {
  private queue: Beat[] = [];
  private busy = 0;

  constructor(private ctx: Ctx, private duelling: () => boolean) {
    ctx.events.on('itemGained', ({ id }) => {
      const d = ctx.rpg.items.get(id), key = `moment:${id}`;
      if (!d || !isProud(d) || (d.rarity !== 'sovereign' && ctx.flags.has(key))) return;
      ctx.flags.add(key);
      const loud = PROUD.has(d.kind);
      const text = d.kind === 'garb' ? `${howTo(id)} Wear it from your bag.` : d.kind === 'charm' ? `${d.description} Wear it from your bag.` : d.description;
      this.queue.push({ kind: `${RARITY[d.rarity]} ${KIND[d.kind] ?? 'find'}`, title: d.name, text, item: id, color: RARITY_COLOR[d.rarity], seconds: loud ? 5 : 3.6, loud });
    });
    ctx.events.on('forged', ({ stack }) => {
      const at = TEMPERS.find((l) => l === stack.level), d = ctx.rpg.items.get(stack.id);
      if (!at || !d) return;
      this.queue.push({ kind: `Forged to +${at}`, title: d.name, text: `${TEMPER_LOOK[at].replace(/^./, (c) => c.toUpperCase())}.`, item: stack.id, color: ELEMENT_COLOR[edgeElement(ctx.rpg, stack) ?? 'cleave'], seconds: 3.6, loud: true });
    });
  }

  update(dt: number) {
    if (this.busy > 0) { this.busy -= dt; return; }
    const { ctx } = this;
    if (!this.queue.length || ctx.ui.screen !== 'play' || ctx.cam.inCinematic || ctx.combat.dead || ctx.combat.inCombat || this.duelling()) return;
    this.play(this.queue.shift()!);
  }

  private play(b: Beat) {
    const { fx, audio, player, hero, cam, ui } = this.ctx, at = player.pos.clone(), chest = at.clone().setY(at.y + 1.1);
    this.busy = b.seconds + 0.5;
    (ui as UI).notice({ kind: b.kind, title: b.title, text: b.text, icon: `<img src="${this.ctx.rpg.icon(b.item)}" alt="">`, color: `#${b.color.toString(16).padStart(6, '0')}`, seconds: b.seconds });
    if (!b.loud) { audio.sfx('loot', { pitch: 0.8 }); return; }
    audio.sfx('enchant', { pitch: 0.9 }); audio.sfx('bell', { volume: 0.5, pitch: 1.2 });
    hero.flare();
    fx.ring(at, { color: b.color, radius: 3.2, seconds: 0.6, width: 0.2 });
    fx.light(chest, { color: b.color, intensity: 1.2, radius: 5, seconds: 0.9 });
    fx.burst(at, { color: b.color, count: 26, speed: 2.6, size: 0.07, seconds: 1.3, gravity: -2.5 });
    // From inside your own head a pillar of light is just a blindfold.
    if (!cam.first) fx.beam(at, at.clone().setY(at.y + 6), { color: b.color, width: 0.22, seconds: 0.6 });
  }
}
