import type { Ctx, EnchantDef, ItemDef, ItemId, ItemStack, PlayerStats, Recipe, RpgApi, SkillDef } from '../core/contract';
import { BLOCKS } from '../blocks';
import { itemIcon } from './icons';

/** STUB: a sword, blocks and flat stats. Owned by the items agent. */
export class Rpg implements RpgApi {
  readonly items = new Map<ItemId, ItemDef>();
  readonly recipes: Recipe[] = []; readonly enchants: EnchantDef[] = []; readonly skills: SkillDef[] = [];
  readonly slots: (ItemStack | null)[] = Array(36).fill(null);
  selected = 0; readonly charms: (ItemStack | null)[] = [null, null, null];
  level = 1; xp = 0; xpNext = 100; ash = 0; skillPoints = 0;
  readonly stats: PlayerStats = { maxHp: 100, maxDread: 100, maxStamina: 100, attack: 1, rite: 1, defense: 1, speed: 1, critChance: 0.05, critDamage: 1.5, dreadGain: 1, lifesteal: 0 };
  constructor(private ctx: Ctx) {
    this.items.set('gravebrand', { id: 'gravebrand', name: 'Gravebrand', kind: 'weapon', rarity: 'common', description: 'The sword you were buried with.', stack: 1, weapon: { class: 'katana', damage: 14, speed: 1, poise: 12, element: 'steel' } });
    for (const b of BLOCKS) if (b && b.category) this.items.set(`block:${b.id}`, { id: `block:${b.id}`, name: b.name, kind: 'block', rarity: 'common', description: '', stack: 99 });
    this.slots[0] = { id: 'gravebrand', count: 1 };
    if (ctx.mode === 'builder') [55, 77, 25, 58, 69, 70, 62, 76].forEach((id, i) => { this.slots[i + 1] = { id: `block:${id}`, count: 99 }; });
    ctx.events.on('blockBroken', (e) => { if (ctx.mode === 'story' && this.items.has(`block:${e.id}`)) this.give(`block:${e.id}`, 1, true); });
    ctx.events.on('kill', (e) => { if (e.byPlayer) { this.ash += 5; this.addXp(10); } });
  }
  get held() { return this.slots[this.selected]; }
  get heldDef() { return this.held ? this.items.get(this.held.id) ?? null : null; }
  give(id: ItemId, count = 1, silent = false) {
    const s = this.slots.find((x) => x?.id === id) ?? null;
    if (s && (this.items.get(id)?.stack ?? 1) > 1) s.count += count;
    else { const i = this.slots.indexOf(null); if (i < 0) return; this.slots[i] = { id, count }; }
    if (!silent) this.ctx.events.emit('itemGained', { id, count });
  }
  take(id: ItemId, count = 1) { const i = this.slots.findIndex((s) => s?.id === id && s.count >= count); if (i < 0) return false; const s = this.slots[i]!; s.count -= count; if (s.count <= 0) this.slots[i] = null; return true; }
  count(id: ItemId) { return this.slots.reduce((a, s) => a + (s?.id === id ? s.count : 0), 0); }
  select(i: number) { this.selected = (i + 9) % 9; }
  move(a: number, b: number) { [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]; }
  equipCharm(_s: number, _i: number) {}
  use(slot: number) { const s = this.slots[slot], d = s && this.items.get(s.id); if (!d?.use?.(this.ctx)) return false; return this.take(d.id); }
  canCraft(_r: Recipe) { return false; } craft(_id: string) { return false; }
  enchant(_s: number, _e: string) { return false; } enchantCost(_s: number, _e: string) { return 0; }
  upgradeWeapon(_s: number) { return false; } upgradeCost(_s: number) { return { ash: 0, needs: [] }; }
  rank(_s: string) { return 0; } learnSkill(_id: string) { return false; }
  addXp(n: number) { this.xp += n; while (this.xp >= this.xpNext) { this.xp -= this.xpNext; this.level++; this.ctx.events.emit('levelUp', { level: this.level }); } }
  icon(id: ItemId) { return id.startsWith('block:') ? itemIcon(+id.slice(6)) : itemIcon(62); }
  update(_dt: number) {}
  serialize() { return { slots: this.slots, selected: this.selected, level: this.level, xp: this.xp, ash: this.ash }; }
  restore(d: unknown) { const s = d as { slots: (ItemStack | null)[]; selected: number; level: number; xp: number; ash: number }; s.slots.forEach((x, i) => { this.slots[i] = x; }); this.selected = s.selected; this.level = s.level; this.xp = s.xp; this.ash = s.ash; }
}
