import { type ArmId, weaponIcon } from '../models/weapons';
import * as THREE from 'three';
import type { Actor, Ctx, Damage, GarbId, ItemDef, ItemId, ItemStack, Marker, PlayerStats, Rarity, Recipe, SovereignId } from '../core/contract';
import { SOVEREIGNS } from '../core/contract';
import { blockId } from '../blocks';
import { CHARM_BY_ID, type Condition } from './charms';
import { FLASK } from './consumables';
import { DUNGEON_BOSSES, FOES, Luck, SOVEREIGN_DROPS, foeAsh, foeXp, hasFinds, newCharm, rollBlock, rollChest, rollFoe, type ChestType, type Drop } from './drops';
import { DUPLICATE_ASH, FORGE_CAP, MAX_LEVEL, SOVEREIGN_REWARD, forgeCap, UPGRADE_DISCOUNT, enchantAsh, enchantReagents, ashScale, enchantSlots, salvageAsh, tierScale, upgradeAsh, upgradeNeeds, weaponPower, xpForLevel } from './economy';
import { ENCHANTS, ENCHANT_BY_ID } from './enchants';
import { GarbEffects } from './garb-effects';
import { FIRST_GARB, GARBS, isGarb, REMNANTS } from './garbs';
import type { RpgHost } from './host';
import { itemIcon } from './icons';
import { itemArt } from './art/paint';
import { Homestead, type SavedHomestead } from './home/homestead';
import { garbIcon } from '../models/mannequin';
import { HOTBAR, Inventory, SLOTS } from './inventory';
import { ITEMS, SOVEREIGN_RELIC, SOVEREIGN_WEAPON, blockItem } from './items';
import { Moments } from './moments';
import { noMods, type PartialMods } from './mods';
import { Procs } from './procs';
import { RECIPES } from './recipes';
import { SKILLS, SKILL_BY_ID } from './skills';
import { computeStats, newStats, type Buff, type StatSource } from './stats';
import { Glow } from './world/glow';
import { Pickups, type SavedPickup } from './world/pickups';
import { Graves, type Grave, type SavedGrave } from './world/graves';
import { PlacedProps } from './world/places';

type Slot = ItemStack | null;
/** Fields may be missing in saves from older versions, and unknown in saves from newer ones. */
interface Saved {
  version: number;
  slots: Slot[]; charms: Slot[]; garb: GarbId; garbs: GarbId[]; selected: number;
  level: number; xp: number; ash: number; bonusPoints: number; ranks: Record<string, number>;
  forged: number; crafted: string[]; slain: SovereignId[]; seen: ItemId[]; home: [number, number, number] | null;
  misses: Record<string, number>; placed: string[]; ground: SavedPickup[]; graves: SavedGrave[];
  /** The single ash pile of saves from before graves held materials. Read, never written. */
  remains?: { at: [number, number, number]; ash: number } | null;
  procs: { wickReady?: boolean };
  homestead: SavedHomestead;
  /** Items this version does not know, kept so a newer one can hand them back. */
  unknown: ItemStack[];
}

const STORY_START: [ItemId, number][] = [['gravebrand', 1], ['gravepick', 1], [FLASK, 1], [blockItem(blockId('dark_planks')), 24], [blockItem(blockId('soul_lantern')), 6]];
const STORY_BAG: [ItemId, number][] = [['headstone-chip', 1], ['homeward-candle', 1]];
const BUILDER_BLOCKS = ['blackstone_bricks', 'dark_planks', 'roof_tile', 'paper_screen', 'soul_lantern', 'crimson_log', 'gilded_brick'];
const BUILDER_BAG: ItemId[] = ['twinfangs', 'widowpike', 'mournweight', 'lastharvest', 'thousandcuts', 'stormpiercer', 'furnacemaul', 'choirglass', 'nullcrown', 'sixthmouth', FLASK, 'cinder-pot', 'frost-bell'];
const MAX_PLACED = 6000;

/** Inventory, crafting, enchanting, levels and loot. The rules live in the files next to this one. */
export class Rpg implements RpgHost, StatSource {
  readonly items = ITEMS;
  readonly recipes: readonly Recipe[] = RECIPES;
  readonly enchants = ENCHANTS;
  readonly skills = SKILLS;
  readonly charms: Slot[] = [null, null, null];
  garb: GarbId = FIRST_GARB;
  readonly garbs = new Set<GarbId>([FIRST_GARB]);
  readonly stats: PlayerStats = newStats();
  readonly buffs = new Map<string, Buff>();
  readonly homestead: Homestead;
  selected = 0; level = 1; xp = 0; ash = 0;
  home: THREE.Vector3 | null = null;
  /** Share of the ash a forge upgrade costs. A smith living at the hearth lowers it. */
  forgeRate = 1;

  private bag = new Inventory();
  private mods = noMods();
  private ranks = new Map<string, number>();
  private bonusPoints = 0;
  /** Best weapon level ever forged. Reaching it again costs less. */
  private forged = 0;
  /** Seconds left in which a flask will be drunk once the hands are free. */
  private thirst = 0;
  /** Losing to a Sovereign leaves the grave at the arena's gate rather than in the ring. */
  private duelling = false;
  private gate: THREE.Vector3 | null = null;
  private crafted = new Set<string>();
  private fallen = new Set<SovereignId>();
  /** Charms, garbs and weapons ever held, so chests keep offering new ones even after old ones are sold. */
  private seen = new Set<ItemId>();
  /** Placed blocks that would otherwise pay out as if they were natural. */
  private placed = new Set<string>();
  private unknown: ItemStack[] = [];
  private luck = new Luck();
  private procs: Procs;
  private tricks: GarbEffects;
  private moments: Moments;
  private glow = new Glow();
  private pickups: Pickups;
  private props: PlacedProps;
  private graveyard: Graves;
  /** Last dry ground stood on, where a grave goes if the player died in water or fell out of the world. */
  private safe = new THREE.Vector3();
  /** What the last death cost for good, for the death screen. */
  private lost: Grave[] = [];
  private clock = 0;
  private free: boolean;

  constructor(private ctx: Ctx) {
    this.free = ctx.mode === 'builder';
    this.procs = new Procs(ctx);
    this.tricks = new GarbEffects(ctx, this.procs);
    this.moments = new Moments(ctx, () => this.duelling);
    this.pickups = new Pickups(ctx, {
      collect: (id, n) => this.collect(id, n), ash: (n) => { this.ash += n; },
      room: (id) => isGarb(id) || this.bag.room(id) > 0, range: () => 5.5 + this.mods.magnet,
    });
    this.props = new PlacedProps(ctx, {
      loot: (type, tier, at) => this.openChest(type, tier, at),
      found: (m) => this.lanternFound(m), rest: (m) => this.rest(m),
    });
    this.homestead = new Homestead(ctx, {
      rest: () => { this.recover(); ctx.save(); }, wake: (at) => this.wakeAt(at),
      spend: (id) => this.free || this.take(id), drop: (id, at) => this.pickups.item(id, 1, at, { force: 0.45, wait: 0.25 }), changed: () => this.refresh(),
      spoils: (type, tier, at) => this.openChest(type, tier, at),
    });
    this.graveyard = new Graves(ctx, (g) => this.reclaim(g));
    ctx.scene.add(this.glow.mesh);
    this.outfit();
    this.listen();
    this.refresh();
    if (import.meta.env.DEV) void import('./validate').then((v) => { for (const line of v.validateData()) console.error('Item data:', line); });
  }

  private outfit() {
    const put = (i: number, id: ItemId, count: number) => { this.slots[i] = { id, count }; };
    if (this.free) {
      for (const g of GARBS) this.garbs.add(g.id);
      put(0, 'gravebrand', 1); put(1, 'gravepick', 1);
      BUILDER_BLOCKS.forEach((k, i) => put(i + 2, blockItem(blockId(k)), 99));
      BUILDER_BAG.forEach((id, i) => put(HOTBAR + i, id, ITEMS.get(id)!.stack));
    } else {
      STORY_START.forEach(([id, n], i) => put(i, id, id === FLASK ? this.ctx.stakes.rules.flasks : n));
      STORY_BAG.forEach(([id, n], i) => put(HOTBAR + i, id, n));
    }
  }

  private listen() {
    const { events } = this.ctx;
    events.on('kill', (e) => { if (e.byPlayer) this.slew(e.actor); });
    events.on('blockBroken', (e) => { this.mined(e); this.homestead.broken(e.x, e.y, e.z); });
    events.on('blockPlaced', (e) => {
      if (!hasFinds(e.id) || this.free) return;
      if (this.placed.size >= MAX_PLACED) this.placed.delete(this.placed.values().next().value!);
      this.placed.add(`${e.x},${e.y},${e.z}`);
    });
    events.on('sovereignSlain', (e) => this.sovereignFell(e.id));
    events.on('dungeonCleared', (e) => this.dungeonCleared(e.site.id, e.site.tier));
    events.on('playerDeath', () => this.died());
    events.on('sovereignEngaged', (e) => { this.duelling = true; this.gate = e.gate?.clone() ?? null; });
    events.on('sovereignSlain', () => { this.duelling = false; });
    events.on('respawn', () => { this.duelling = false; this.lost = []; this.fillFlasks(); });
    // Pushing a Sovereign into its next form earns a mouthful back.
    events.on('sovereignPhase', () => { const f = this.slots.find((s) => s?.id === FLASK); if (f && f.count < this.flaskMax) { f.count++; this.ctx.ui.toast('One flask fills again.'); this.ctx.audio.sfx('heal', { volume: 0.5 }); } });
  }

  // --- Slots ----------------------------------------------------------------

  get slots() { return this.bag.slots; }
  get held(): Slot { return this.slots[this.selected]; }
  get heldDef(): ItemDef | null { const h = this.held; return h ? ITEMS.get(h.id) ?? null : null; }
  get flaskMax() { return this.ctx.stakes.rules.flasks + this.mods.flasks; }
  get graves() { return this.graveyard.list; }
  /** Highest + the forge can reach. Each New Game+ walk adds one, up to +12. */
  get forgeCap() { return forgeCap(this.ctx.stakes.cycle); }
  get flaskPower() { return Math.max(0.1, 1 + this.mods.flaskHeal); }
  get slain() { return this.fallen.size; }

  count(id: ItemId) { return isGarb(id) ? +this.garbs.has(id) : this.bag.count(id); }
  stock(id: ItemId) { return this.count(id) + this.homestead.stored(id); }
  owns(id: ItemId) { return this.count(id) > 0 || this.wears(id); }
  wears(id: string) { return this.garb === id || this.charms.some((c) => c?.id === id); }
  wardOff(d: Damage) { return this.tricks.wardOff(d); }

  /** Whatever does not fit is laid at the player's feet, never lost. */
  give(id: ItemId, count = 1, silent = false) {
    if (!ITEMS.has(id) || !(count > 0)) return;
    if (isGarb(id)) { this.hang(id, silent); return; }
    const left = this.bag.add(id, Math.floor(count));
    if (left < count) this.note(id);
    if (left > 0) { this.pickups.item(id, left, this.ctx.player.pos.clone().setY(this.ctx.player.pos.y + 1)); if (!silent) this.ctx.ui.toast('Your bag is full. It fell at your feet.'); }
    if (left < count && !silent) this.ctx.events.emit('itemGained', { id, count: count - left });
  }
  /** Garbs go to the wardrobe. A second copy is only cloth. */
  private hang(id: GarbId, silent = false) {
    if (this.garbs.has(id)) { this.ash += DUPLICATE_ASH[ITEMS.get(id)!.rarity]; return; }
    this.garbs.add(id);
    if (!silent) this.ctx.events.emit('itemGained', { id, count: 1 });
  }
  take(id: ItemId, count = 1) { return this.bag.take(id, Math.floor(count), this.selected); }

  private note(id: ItemId) { const k = ITEMS.get(id)?.kind; if (k === 'charm' || k === 'weapon' || Object.values(REMNANTS).some((r) => r.id === id)) this.seen.add(id); }
  private hasSeen = (id: ItemId) => this.seen.has(id) || this.owns(id);

  private collect(id: ItemId, count: number): number {
    if (isGarb(id)) { this.hang(id); return 0; }
    const left = this.bag.add(id, count);
    if (left < count) this.note(id);
    if (left < count && !id.startsWith('block:')) this.ctx.events.emit('itemGained', { id, count: count - left });
    return left;
  }

  select(slot: number) {
    const next = ((Math.floor(slot) % HOTBAR) + HOTBAR) % HOTBAR;
    if (next === this.selected) return;
    this.selected = next;
    this.ctx.audio.sfx('equip', { volume: 0.5 });
    this.refresh();
  }
  /** Moving to -1 breaks the item down for ash. */
  move(from: number, to: number) {
    if (to === -1) { this.salvage(from); return; }
    this.bag.move(from, to);
    this.refresh();
  }
  sort() { this.bag.sort(); }

  /** Ash a slot would return, or -1 if it cannot be broken down. */
  salvageValue(slot: number) {
    const s = this.slots[slot], d = s && ITEMS.get(s.id);
    if (!s || !d || (d.kind === 'key' && d.rarity === 'sovereign') || d.kind === 'tool' || s.id === FLASK) return -1;
    if (d.kind === 'weapon' && this.slots.filter((x) => x && ITEMS.get(x.id)?.kind === 'weapon').length < 2) return -1;
    return salvageAsh(d.kind, d.rarity, s.count, s.level ?? 0);
  }
  salvage(slot: number): boolean {
    const ash = this.salvageValue(slot);
    if (ash < 0) { this.refuse('You cannot part with that.'); return false; }
    this.slots[slot] = null;
    this.ash += ash;
    this.ctx.audio.sfx(ash ? 'coin' : 'equip');
    this.refresh();
    return true;
  }

  /** Swaps a bag slot with a charm slot. An empty bag slot, or -1 for any free one, takes the charm off. */
  equipCharm(slot: number, index: number) {
    if (slot === -1) slot = this.bag.freeSlot(false);
    const { slots, charms } = this;
    if (slots[slot] === undefined || charms[index] === undefined) return;
    const next = slots[slot];
    if (next && ITEMS.get(next.id)?.kind !== 'charm') return;
    if (next && charms.some((c, i) => i !== index && c?.id === next.id)) return this.refuse('You are already wearing one.');
    slots[slot] = charms[index]; charms[index] = next;
    this.ctx.audio.sfx('equip');
    this.refresh();
  }

  equipGarb(id: GarbId): boolean {
    if (!this.garbs.has(id) || this.garb === id) return false;
    this.garb = id;
    this.ctx.audio.sfx('equip', { pitch: 0.8 });
    this.refresh();
    return true;
  }

  use(slot: number): boolean {
    const s = this.slots[slot], def = s && ITEMS.get(s.id);
    if (!s || !def?.use) return false;
    if (s.count <= 0) { this.refuse('Empty. A lantern will fill it.'); return false; }
    if (this.ctx.combat.dead || !def.use(this.ctx)) return false;
    if (s.id === FLASK) this.tricks.drank();
    if (!this.free) {
      s.count--;
      if (s.count <= 0 && s.id !== FLASK) { this.slots[slot] = null; this.bag.refill(slot, s.id); }
    }
    this.refresh();
    return true;
  }

  /** Drinks from the first flask, whatever is in hand. For a quick-heal key. */
  quickFlask(): boolean {
    const i = this.slots.findIndex((s) => s?.id === FLASK && s.count > 0);
    if (i < 0) { this.refuse('Your flasks are empty. Rest at a lantern to fill them.'); return false; }
    // Pressed in the middle of a swing: drink as soon as the hands are free.
    if (this.ctx.combat.busy && !this.ctx.combat.dead) { this.thirst = 1.2; return true; }
    this.thirst = 0;
    return this.use(i);
  }

  private refuse(why: string) { this.ctx.ui.toast(why); this.ctx.audio.sfx('denied'); }

  // --- Crafting -------------------------------------------------------------

  private canPay(needs: readonly { id: ItemId; count: number }[]) { return this.free || needs.every((n) => this.stock(n.id) >= n.count); }
  /** The bag pays first, then the strongboxes at home. */
  private pay(needs: readonly { id: ItemId; count: number }[]) {
    if (!this.free) for (const n of needs) { const own = Math.min(n.count, this.count(n.id)); this.take(n.id, own); this.homestead.draw(n.id, n.count - own); }
  }
  /** "2 Ember Core, 40 ash", listing only what is still missing. */
  private missing(ash: number, needs: readonly { id: ItemId; count: number }[]) {
    const out = needs.filter((n) => this.stock(n.id) < n.count).map((n) => `${n.count - this.stock(n.id)} ${ITEMS.get(n.id)!.name}`);
    if (this.ash < ash) out.push(`${ash - this.ash} ash`);
    return `You still need ${out.join(', ')}.`;
  }

  canCraft(r: Recipe) { return (!r.unlocked || r.unlocked(this.ctx)) && this.canPay(r.needs); }

  /** The open panel decides which station's recipes are offered, so that is not checked again here. */
  craft(id: string): boolean {
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return false;
    if (r.unlocked && !r.unlocked(this.ctx)) { this.refuse('You do not know how to make that yet.'); return false; }
    if (!this.canPay(r.needs)) { this.refuse(this.missing(0, r.needs)); return false; }
    this.pay(r.needs);
    this.give(r.out.id, r.out.count);
    this.ctx.audio.sfx('craft');
    if (!this.crafted.has(id)) { this.crafted.add(id); this.addXp(ITEMS.get(r.out.id)!.kind === 'block' ? 4 : 15); }
    this.ctx.events.emit('crafted', { recipe: r });
    this.refresh();
    return true;
  }

  private weaponAt(slot: number) { const s = this.slots[slot], d = s && ITEMS.get(s.id); return s && d?.kind === 'weapon' ? { s, d } : null; }

  /** Level this enchantment would reach, or 0 if the weapon cannot take it. */
  private nextEnchant(slot: number, enchantId: string) {
    const w = this.weaponAt(slot), e = ENCHANT_BY_ID.get(enchantId);
    if (!w || !e) return 0;
    const list = w.s.enchants ?? [], now = list.find((x) => x.id === enchantId)?.level ?? 0;
    if (now >= e.maxLevel || (!now && list.length >= enchantSlots(w.d.rarity, w.s.level ?? 0))) return 0;
    return now + 1;
  }
  enchantSlots(slot: number) { const w = this.weaponAt(slot); return w ? enchantSlots(w.d.rarity, w.s.level ?? 0) : 0; }
  /** Ash for the next level. Materials are in `enchantNeeds`. */
  enchantCost(slot: number, enchantId: string) {
    const w = this.weaponAt(slot), next = Math.max(1, this.nextEnchant(slot, enchantId));
    if (!w || this.free || !ENCHANT_BY_ID.has(enchantId)) return 0;
    return enchantAsh(next, (w.s.enchants ?? []).filter((x) => x.id !== enchantId).length, ENCHANT_BY_ID.get(enchantId)!.ash);
  }
  enchantNeeds(slot: number, enchantId: string): { id: ItemId; count: number }[] {
    const e = ENCHANT_BY_ID.get(enchantId);
    return e ? [{ id: e.reagent, count: enchantReagents(Math.max(1, this.nextEnchant(slot, enchantId))) }] : [];
  }
  enchant(slot: number, enchantId: string): boolean {
    const w = this.weaponAt(slot), next = this.nextEnchant(slot, enchantId);
    if (!w) return false;
    if (!next) { this.refuse((w.s.enchants ?? []).some((x) => x.id === enchantId) ? 'It cannot hold any more of that.' : 'This blade has no room for another voice.'); return false; }
    const ash = this.enchantCost(slot, enchantId), needs = this.enchantNeeds(slot, enchantId);
    if (!this.free && (this.ash < ash || !this.canPay(needs))) { this.refuse(this.missing(ash, needs)); return false; }
    this.ash -= ash;
    this.pay(needs);
    const list = (w.s.enchants ??= []), old = list.find((x) => x.id === enchantId);
    if (old) old.level = next; else list.push({ id: enchantId, level: next });
    this.ctx.audio.sfx('enchant');
    this.ctx.events.emit('enchanted', { stack: w.s, enchant: enchantId });
    this.refresh();
    return true;
  }
  heldEnchant(id: string) { const list = this.held?.enchants; if (list) for (const e of list) if (e.id === id) return e.level; return 0; }

  /** Work Maren has done before is half price and needs only iron. */
  upgradeCost(slot: number): { ash: number; needs: { id: ItemId; count: number }[] } {
    const w = this.weaponAt(slot), level = w?.s.level ?? 0;
    if (!w || this.free || level >= this.forgeCap) return { ash: 0, needs: [] };
    if (level < this.forged) return { ash: Math.round(upgradeAsh(level) * UPGRADE_DISCOUNT * this.forgeRate), needs: upgradeNeeds(level).slice(0, 1) };
    return { ash: Math.round(upgradeAsh(level) * this.forgeRate), needs: upgradeNeeds(level) };
  }
  /** Damage before stats at the weapon's own level, or at another one for an upgrade preview. */
  weaponDamage(slot: number, level?: number) {
    const w = this.weaponAt(slot);
    return w ? Math.round(w.d.weapon!.damage * weaponPower(level ?? w.s.level ?? 0) * 10) / 10 : 0;
  }
  upgradeWeapon(slot: number): boolean {
    const w = this.weaponAt(slot);
    if (!w) return false;
    const level = w.s.level ?? 0, cost = this.upgradeCost(slot);
    if (level >= this.forgeCap) { this.refuse(this.forgeCap < FORGE_CAP ? 'There is nothing left in it to wake. Not on this walk.' : 'There is nothing left in it to wake.'); return false; }
    if (!this.free && (this.ash < cost.ash || !this.canPay(cost.needs))) { this.refuse(this.missing(cost.ash, cost.needs)); return false; }
    this.ash -= cost.ash;
    this.pay(cost.needs);
    w.s.level = level + 1;
    this.forged = Math.max(this.forged, level + 1);
    this.ctx.audio.sfx('craft', { pitch: 1 + level * 0.03 });
    this.ctx.events.emit('forged', { stack: w.s });
    if (level + 1 === 5 || level + 1 === this.forgeCap) { this.ctx.audio.sfx('levelUp'); this.ctx.ui.toast(level + 1 === 5 ? 'The blade opens. It can hold one more enchantment.' : `${w.d.name} has nothing left to prove.`); }
    this.refresh();
    return true;
  }

  // --- Levels and skills ----------------------------------------------------

  get xpNext() { return xpForLevel(this.level); }
  /** Always derived, so changing the tree between versions cannot strand points. */
  get skillPoints() {
    let spent = 0;
    for (const [id, rank] of this.ranks) { const s = SKILL_BY_ID.get(id)!; for (let r = 0; r < rank; r++) spent += s.cost(r); }
    return this.free ? 99 : this.level - 1 + this.bonusPoints - spent;
  }
  rank(skill: string) { return this.ranks.get(skill) ?? 0; }

  learnSkill(id: string): boolean {
    const s = SKILL_BY_ID.get(id), rank = this.rank(id);
    if (!s || rank >= s.max) return false;
    if (s.needs && !this.rank(s.needs)) { this.refuse(`Learn ${SKILL_BY_ID.get(s.needs)!.name} first.`); return false; }
    if (!this.free && this.skillPoints < s.cost(rank)) { this.refuse('Not enough skill points.'); return false; }
    this.ranks.set(id, rank + 1);
    this.ctx.audio.sfx('ready');
    this.refresh();
    return true;
  }

  addXp(n: number) {
    if (this.level >= MAX_LEVEL || !(n > 0)) return;
    this.xp += Math.round(n * (1 + this.mods.xp));
    let rose = false;
    while (this.level < MAX_LEVEL && this.xp >= this.xpNext) {
      this.xp -= this.xpNext; this.level++; rose = true;
      this.refresh();
      this.ctx.events.emit('levelUp', { level: this.level });
    }
    if (this.level >= MAX_LEVEL) this.xp = 0;
    if (rose) this.celebrate();
  }

  private celebrate() {
    const { ctx } = this, at = ctx.player.pos;
    ctx.combat.heal(Math.round(this.stats.maxHp * 0.35));
    ctx.audio.sfx('levelUp');
    ctx.fx.ring(at, { color: 0xffc46a, radius: 4, seconds: 0.7 });
    // From inside your own head a pillar of light is just a blindfold.
    if (!ctx.cam.first) ctx.fx.beam(at.clone(), at.clone().setY(at.y + 9), { color: 0xffc46a, width: 0.5, seconds: 0.7 });
    ctx.fx.burst(at.clone().setY(at.y + 1), { color: 0xffd9a0, count: 40, speed: 4, size: 0.08, seconds: 1, gravity: -2 });
    ctx.ui.toast(`Level ${this.level}. ${this.skillPoints} skill point${this.skillPoints === 1 ? '' : 's'} to spend.`);
  }

  buff(id: string, mods: PartialMods, seconds: number, maxStacks = 1) {
    const b = this.buffs.get(id);
    if (b) { b.mods = mods; b.left = seconds; b.stacks = Math.min(maxStacks, b.stacks + 1); } else this.buffs.set(id, { mods, left: seconds, stacks: 1 });
    this.refresh();
  }
  dropBuff(id: string) { if (this.buffs.delete(id)) this.refresh(); }

  is(c: Condition) {
    const k = this.ctx.combat;
    if (!k) return false;
    return c === 'hurt' ? k.hp < this.stats.maxHp * 0.35 : c === 'unhurt' ? k.hp > this.stats.maxHp * 0.9 : k.dread > this.stats.maxDread * 0.9;
  }

  private refresh() {
    computeStats(this, this.stats, this.mods);
    this.ctx.player.airJumps = 1 + this.mods.airJumps;
  }

  // --- Loot -----------------------------------------------------------------

  private throwOut(drops: readonly Drop[], at: THREE.Vector3, force = 1) { for (const d of drops) this.pickups.item(d.id, d.count, at, { force }); }

  private slew(actor: Actor) {
    // Enemies made by systems other than ours carry their own worth; zero means "summoned, worth nothing".
    const own = actor as Actor & { stats?: { xp?: number; ash?: number }; tier?: number }, tier = own.tier ?? 1;
    if (actor.kind in SOVEREIGN_REWARD || own.stats?.xp === 0) return;
    const known = actor.kind in FOES, xp = known ? foeXp(actor.kind, tier) : (own.stats?.xp ?? 5) * tierScale(tier), ash = known ? foeAsh(actor.kind, tier) : (own.stats?.ash ?? 2) * ashScale(tier);
    const at = actor.pos.clone().setY(actor.pos.y + actor.height * 0.6), boss = DUNGEON_BOSSES.has(actor.kind), pay = this.ctx.stakes.rewards;
    this.pickups.ash(Math.round(ash * pay * (1 + this.mods.ash)), at);
    this.throwOut(rollFoe(actor.kind, tier, this.luckBonus, this.luck), at, boss ? 1.7 : 1);
    if (boss) this.charmOrAsh(tier >= 3 ? ['rare', 'cursed'] : ['common', 'rare'], at);
    this.addXp(Math.round(xp * pay));
  }

  /** A free slot, even in a full bag: the last stack of blocks or materials is laid on the ground instead. */
  private clearSlot(): number {
    const free = this.bag.freeSlot(true);
    if (free >= 0) return free;
    const kinds = ['block', 'material', 'consumable'], { slots } = this;
    for (const kind of kinds) for (let i = SLOTS - 1; i >= 0; i--) {
      const s = slots[i];
      if (!s || s.id === FLASK || ITEMS.get(s.id)!.kind !== kind) continue;
      slots[i] = null;
      this.pickups.item(s.id, s.count, this.ctx.player.pos.clone().setY(this.ctx.player.pos.y + 1));
      return i;
    }
    this.salvage(SLOTS - 1);
    return SLOTS - 1;
  }

  private charmOrAsh(rarities: readonly Rarity[], at: THREE.Vector3) {
    const id = newCharm(rarities, this.hasSeen, this.luck);
    if (id) this.pickups.item(id, 1, at, { force: 1.6 }); else this.pickups.ash(DUPLICATE_ASH[rarities[rarities.length - 1]], at);
  }

  private mined({ id, x, y, z }: { id: number; x: number; y: number; z: number }) {
    if (this.free) return;
    const placed = this.placed.delete(`${x},${y},${z}`);
    const bonus = this.mods.luck, at = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
    for (const d of rollBlock(id, placed, bonus + this.ctx.stakes.luck, this.luck)) this.pickups.item(d.id, d.count, at, { force: 0.45, wait: 0.25 });
  }

  private openChest(type: ChestType, tier: number, at: THREE.Vector3) {
    const r = rollChest(type, tier, this.luckBonus, this.hasSeen, this.luck), pay = this.ctx.stakes.rewards;
    this.pickups.ash(Math.round(r.ash * pay * (1 + this.mods.ash)) + (r.duplicate ? DUPLICATE_ASH[r.duplicate] : 0), at);
    this.throwOut(r.drops, at, 1.35);
    this.addXp(Math.round((type === 'common' ? 15 : 35) * tierScale(tier) * pay));
  }

  private sovereignFell(id: SovereignId) {
    if (this.fallen.has(id)) return;
    this.fallen.add(id);
    const { ctx } = this, weapon = SOVEREIGN_WEAPON[id], relic = SOVEREIGN_RELIC[id], remnant = REMNANTS[id], reward = SOVEREIGN_REWARD[id];
    const boss = ctx.actors.list.find((a) => a.kind === id), at = (boss?.pos ?? ctx.player.pos).clone();
    at.y += 1.6;
    // The weapon arrives close to what you already carry, so it is a choice and not a chore. A later walk pays its worth instead.
    if (this.owns(weapon)) this.pickups.ash(Math.round(DUPLICATE_ASH.sovereign * this.ctx.stakes.rewards), at);
    else {
      this.slots[this.clearSlot()] = { id: weapon, count: 1, level: Math.max(0, this.forged - 1) };
      ctx.events.emit('itemGained', { id: weapon, count: 1 });
    }
    this.give('sun-shard');
    if (relic) this.give(relic);
    if (remnant) this.give(remnant.id);
    this.throwOut(SOVEREIGN_DROPS[id], at, 2);
    this.pickups.ash(Math.round(reward.ash * this.ctx.stakes.rewards), at);
    this.bonusPoints += 2;
    this.addXp(Math.round(reward.xp * this.ctx.stakes.rewards));
    ctx.ui.toast(`${SOVEREIGNS[id].name} is gone. 2 skill points.`);
    this.refresh();
  }

  private dungeonCleared(site: string, tier: number) {
    const key = `rpg:cleared:${site}`, { ctx } = this;
    if (ctx.flags.has(key)) return;
    ctx.flags.add(key);
    this.bonusPoints++;
    this.pickups.ash(Math.round(90 * ashScale(tier) * ctx.stakes.rewards), ctx.player.pos.clone().setY(ctx.player.pos.y + 2.5));
    this.pickups.item('sun-splinter', 1, ctx.player.pos.clone().setY(ctx.player.pos.y + 2.5), { force: 1.4 });
    if (!this.garbs.has('penitent-plate')) this.pickups.item('penitent-plate', 1, ctx.player.pos.clone().setY(ctx.player.pos.y + 2.5), { force: 1.6 });
    this.addXp(Math.round(120 * tierScale(tier) * ctx.stakes.rewards));
    ctx.ui.toast('Dungeon cleared. 1 skill point.');
  }

  // --- Death and rest -------------------------------------------------------

  /** Every bit of ash and every material stays where you fell. Weapons, garbs, charms, keys, flasks, supplies and blocks stay with you. */
  private died() {
    if (this.free) return;
    this.thirst = 0;
    this.buffs.clear();
    const items: ItemStack[] = [], { slots } = this;
    for (let i = 0; i < SLOTS; i++) { const s = slots[i]; if (s && ITEMS.get(s.id)?.kind === 'material') { items.push(s); slots[i] = null; } }
    const ash = this.ash;
    this.ash = 0;
    this.lost = this.graveyard.leave(this.duelling && this.gate ? this.gate : this.safe, ash, items, this.ctx.stakes.rules.graves);
    this.refresh();
  }
  private reclaim(g: Grave) {
    const { ctx } = this, at = g.pos, n = g.items.reduce((k, s) => k + s.count, 0);
    this.ash += g.ash;
    for (const s of g.items) this.give(s.id, s.count, true);
    ctx.audio.sfx('loot', { pitch: 0.7 }); ctx.audio.sfx('coin');
    ctx.fx.ring(at, { color: 0xff2036, radius: 4, seconds: 0.5 });
    ctx.fx.burst(at.clone().setY(at.y + 1), { color: 0xff5a3a, count: 40, speed: 5, seconds: 0.8 });
    ctx.ui.toast(`You take back ${worth(g.ash, n)}.`);
  }
  /** For the death screen: where your things are, what was lost, and what the next death would cost. */
  graveNote(): string {
    const list = this.graves, keep = this.ctx.stakes.rules.graves, last = list.at(-1), out: string[] = [];
    for (const g of this.lost) out.push(`The grave you never reached is gone for good: ${worth(g.ash, g.items.reduce((k, s) => k + s.count, 0))}.`);
    if (!last) return out.join(' ') || 'You carried nothing worth leaving behind.';
    out.push(`Your ${worth(last.ash, last.items.reduce((k, s) => k + s.count, 0))} lie where you fell, in a red flame on your compass and map.`);
    out.push(list.length >= keep ? (list.length > 1 ? 'Die again before you reach one and the older grave is lost for good.' : 'Die again before you reach it and it is lost for good.') : `It waits for you. Die ${keep - list.length + 1 === 2 ? 'twice' : `${keep - list.length + 1} times`} more before you reach it and it is lost.`);
    return out.join(' ');
  }
  /** Luck on every drop: the player's own, and what a later walk adds. */
  private get luckBonus() { return this.mods.luck + this.ctx.stakes.luck; }

  /** New Game+. Sovereigns can fall and pay again, and graves still out in the world come home. */
  newCycle() {
    this.fallen.clear();
    for (const g of this.graveyard.empty()) { this.ash += g.ash; for (const s of g.items) this.give(s.id, s.count, true); }
    this.lost = [];
    this.refresh();
  }

  private lanternFound(m: Marker) {
    const site = this.ctx.sites(m.x, m.z, 0)[0];
    this.ctx.ui.banner({ title: 'Lantern Lit', subtitle: site?.name, kind: 'place', seconds: 3.5 });
    this.addXp(Math.round(30 * tierScale(m.tier)));
  }
  private rest(m: Marker) {
    this.recover();
    this.wakeAt(this.ctx.player.pos);
    this.ctx.events.emit('shrineRest', { id: m.id });
    this.ctx.save();
  }
  private wakeAt(at: THREE.Vector3) { this.home = at.clone(); return this.ctx.respawnAt(this.home); }
  /** Everything that a rest does, wherever it is taken. */
  private recover() {
    const { ctx } = this;
    ctx.combat.freeze(0.7);
    ctx.hero.play('interact', { speed: 0.6 });
    ctx.combat.heal(ctx.combat.maxHp);
    this.fillFlasks();
    ctx.post.flash(0xffa040, 0.35, 0.8);
    ctx.audio.sfx('shrine'); ctx.audio.sfx('heal');
    ctx.events.emit('rested', {});
  }
  private fillFlasks() {
    const extra = this.slots.filter((s) => s?.id === FLASK);
    // Flasks split across slots count as one supply.
    extra.forEach((s, i) => { if (i === 0) s!.count = this.flaskMax; else this.slots[this.slots.indexOf(s)] = null; });
    if (!extra.length) this.give(FLASK, this.flaskMax, true);
  }

  // --- Frame ----------------------------------------------------------------

  icon(id: ItemId) {
    if (id.startsWith('block:')) return itemIcon(+id.slice(6));
    // Weapons show their real model; the painted version covers a failed render.
    const arm = ITEMS.get(id)?.kind === 'weapon' || id === 'gravepick';
    if (isGarb(id)) return garbIcon(id) || itemArt(id);
    return (arm && weaponIcon(id as ArmId)) || itemArt(id);
  }

  update(dt: number) {
    const { player } = this.ctx;
    if (player.onGround && !player.inWater) this.safe.copy(player.pos);
    if (this.thirst > 0) { this.thirst -= dt; if (!this.ctx.combat.busy) this.quickFlask(); }
    let changed = false;
    for (const [id, b] of this.buffs) if ((b.left -= dt) <= 0) { this.buffs.delete(id); changed = true; }
    this.clock -= dt;
    // Conditional charms follow health and Dread, and other systems may change slots directly.
    if (changed || this.clock <= 0) { this.clock = 0.1; this.refresh(); }
    this.procs.update();
    this.tricks.update(dt);
    this.moments.update(dt);
    this.glow.begin(this.ctx.time);
    this.pickups.update(dt, this.glow);
    this.props.update(dt, this.glow);
    this.homestead.update(dt, this.glow);
    this.graveyard.update(this.glow);
    this.glow.end();
    this.procs.observe();
  }

  // --- Saving ---------------------------------------------------------------

  serialize(): Saved {
    return {
      version: 1, slots: this.slots, charms: this.charms, garb: this.garb, garbs: [...this.garbs], selected: this.selected,
      level: this.level, xp: this.xp, ash: this.ash + this.pickups.pendingAsh, bonusPoints: this.bonusPoints, ranks: Object.fromEntries(this.ranks),
      forged: this.forged, crafted: [...this.crafted], slain: [...this.fallen], seen: [...this.seen], home: this.home ? [this.home.x, this.home.y, this.home.z] : null,
      misses: this.luck.misses, placed: [...this.placed], ground: this.pickups.serialize(), graves: this.graveyard.serialize(),
      procs: this.procs.serialize(), unknown: this.unknown, homestead: this.homestead.serialize(),
    };
  }

  restore(data: unknown) {
    const d = structuredClone(data ?? {}) as Partial<Saved>;
    this.unknown = [];
    const arrive = (s: Slot | undefined): Slot => {
      if (!s) return null;
      if (!ITEMS.has(s.id)) { this.unknown.push(s); return null; }
      const level = clampInt(s.level, 0, FORGE_CAP), enchants = s.enchants?.filter((e) => ENCHANT_BY_ID.has(e.id)).map((e) => ({ id: e.id, level: clampInt(e.level, 1, ENCHANT_BY_ID.get(e.id)!.maxLevel) }));
      const out: ItemStack = { id: s.id, count: clampInt(s.count, s.id === FLASK ? 0 : 1, 9999) };
      if (level) out.level = level;
      if (enchants?.length) out.enchants = enchants;
      return out;
    };
    for (let i = 0; i < SLOTS; i++) this.slots[i] = arrive(d.slots?.[i]);
    for (let i = 0; i < 3; i++) { const c = arrive(d.charms?.[i]); this.charms[i] = c && CHARM_BY_ID.has(c.id) ? c : null; }
    this.garbs.clear();
    for (const id of [FIRST_GARB, ...(d.garbs ?? [])]) if (isGarb(id)) this.garbs.add(id);
    this.garb = d.garb && this.garbs.has(d.garb) ? d.garb : FIRST_GARB;
    this.selected = clampInt(d.selected, 0, HOTBAR - 1);
    this.level = clampInt(d.level, 1, MAX_LEVEL); this.xp = clampInt(d.xp, 0, 1e9); this.ash = clampInt(d.ash, 0, 1e9);
    this.bonusPoints = clampInt(d.bonusPoints, 0, 1000); this.forged = clampInt(d.forged, 0, FORGE_CAP);
    this.crafted = new Set(d.crafted); this.fallen = new Set(d.slain); this.seen = new Set(d.seen); this.placed = new Set(d.placed);
    this.home = d.home ? new THREE.Vector3(...d.home) : null;
    this.luck.misses = d.misses ?? {};
    this.ranks.clear();
    for (const [id, r] of Object.entries(d.ranks ?? {})) { const s = SKILL_BY_ID.get(id); if (s && r > 0) this.ranks.set(id, clampInt(r, 1, s.max)); }
    if (this.skillPoints < 0) this.ranks.clear();
    this.buffs.clear();
    this.procs.restore(d.procs);
    this.pickups.restore((d.ground ?? []).filter((g) => ITEMS.has(g.id)));
    const graves = (d.graves ?? []).map((g) => ({ at: g.at, ash: clampInt(g.ash, 0, 1e9), items: g.items.map(arrive).filter((s): s is ItemStack => !!s) }));
    if (d.remains) graves.push({ at: d.remains.at, ash: clampInt(d.remains.ash, 0, 1e9), items: [] });
    this.graveyard.restore(graves);
    this.homestead.restore(d.homestead, arrive);
    // Items unknown when this was saved may be known now.
    for (const s of d.unknown ?? []) {
      const i = ITEMS.has(s.id) ? this.bag.freeSlot(false) : -1;
      if (i >= 0) this.slots[i] = arrive(s); else this.unknown.push(s);
    }
    // Sovereigns beaten before there were garbs still owe their remnant.
    for (const id of this.fallen) { const r = REMNANTS[id]; if (r && ![r.id, r.garb].some(this.hasSeen)) this.give(r.id, 1, true); }
    this.refresh();
  }
}

const worth = (ash: number, items: number) => [ash ? `${ash} ash` : '', items ? `${items} material${items === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ') || 'nothing';
const clampInt = (v: number | undefined, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(v) ? v! : lo)));
