import * as THREE from 'three';
import type { Ctx, HomesteadApi, ItemId, ItemStack, Safety } from '../../core/contract';
import * as B from '../../blocks';
import { FLASK } from '../consumables';
import type { ChestType } from '../drops';
import { HOTBAR } from '../inventory';
import { ITEMS } from '../items';
import type { Glow } from '../world/glow';
import { FURNITURE, isFurnitureId, type FurnitureId } from './furniture';
import { HearthProp, PlainProp, StrongboxProp, TrophyProp, type Spot } from './pieces';
import { hasRoom, roomNear } from './room';
import { BOX_SLOTS, countIn, drain, pour, type Slot } from './store';

/** How far from the hearth a strongbox may stand and still be used by the forge and the altar. */
export const REACH = 16;

interface Piece extends Spot { kind: FurnitureId; /** Strongboxes only. */ slots: Slot[]; /** Trophy stands only. */ trophy: Slot }
type Prop = HearthProp | StrongboxProp | TrophyProp | PlainProp;
type V3 = [number, number, number];
export interface SavedHomestead {
  pieces: { kind: string; at: V3; yaw: number; slots?: Slot[]; trophy?: Slot }[];
  /** Index of the burning hearth, or -1. */
  hearth: number; stand: V3 | null; back: V3 | null; wakes: boolean;
  /** The burning hearth was put out by a raid and waits to be lit again. */
  cold?: boolean;
  raids?: RaidLog;
}
/** What the raids remember between sessions. */
export interface RaidLog {
  /** Seconds spent near the hearth since the last raid, or since it was lit. */
  calm: number;
  won: number; lost: number;
  /** A raid under way when the game was left: where they came from and how many were still coming. */
  owed?: OwedRaid;
}
export interface OwedRaid { angle: number; count: number; tier: number }

export interface HomesteadHooks {
  /** Heals, fills the flasks and lets the dead get up again. */
  rest(): void;
  /** Moves the place to wake. Returns where it was before. */
  wake(at: THREE.Vector3): THREE.Vector3;
  /** Takes the furniture out of the player's hand. */
  spend(id: ItemId): boolean;
  drop(id: ItemId, at: THREE.Vector3): void;
  /** The bag was changed from here. */
  changed(): void;
  /** Throws out what a chest of that kind would hold. */
  spoils(type: ChestType, tier: number, at: THREE.Vector3): void;
}

/** What the player has built to live in: where it stands, what is inside, and which hearth is burning. */
export class Homestead implements HomesteadApi {
  private pieces: Piece[] = [];
  private props = new Map<Piece, Prop>();
  private burning: Piece | null = null;
  private stand = new THREE.Vector3();
  /** Where the player would wake without a hearth. */
  private back: THREE.Vector3 | null = null;
  /** Whether the player wakes at the hearth. A road lantern takes that over until the next rest at home. */
  private wakes = false;
  private opened: Piece | null = null;
  private clock = 0; private hushed = -9;
  /** The burning hearth has been put out and waits to be lit again. It is still home. */
  private cold = false;
  safety: Safety | null = null;
  log: RaidLog = { calm: 0, won: 0, lost: 0 };

  constructor(private ctx: Ctx, private hooks: HomesteadHooks) {
    ctx.events.on('shrineRest', () => { this.wakes = false; });
  }

  get hearth() { const h = this.burning; return h && { x: h.x, y: h.y, z: h.z, stand: this.stand }; }
  /** True while the hearth is home but has been put out. */
  get doused() { return !!this.burning && this.cold; }
  get box() { return this.opened && { slots: this.opened.slots, linked: this.linked(this.opened) }; }
  nearHearth(x: number, z: number, radius: number) { const h = this.burning; return !!h && !this.cold && Math.hypot(h.x + 0.5 - x, h.z + 0.5 - z) < radius; }
  private linked(p: Piece) { const h = this.burning; return !!h && Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) <= REACH; }

  private refuse(why: string) { this.ctx.ui.toast(why); this.ctx.audio.sfx('denied'); return false; }

  // --- Building -------------------------------------------------------------

  place(x: number, y: number, z: number): boolean {
    const { ctx } = this, { world, player } = ctx, id = ctx.rpg.held?.id ?? '', there = world.get(x, y, z);
    if (!isFurnitureId(id) || there < 0 || y < 1) return false;
    if (ctx.mode === 'story' && (world.gen.structures.isProtected(x, y, z) || ctx.sites(x + 0.5, z + 0.5, 0).some((s) => s.kind === 'sanctuary' || s.kind === 'arena' || s.kind === 'dungeon'))) return this.refuse('Not here. This ground already belongs to someone.');
    if (id === 'hearth' && ctx.combat.inCombat) return this.refuse('Not with them watching. Finish this first.');
    if (!B.REPLACEABLE[there]) return false;
    if (B.waterLevel(there)) return this.refuse('It needs dry ground.');
    if (!B.SOLID[Math.max(0, world.get(x, y - 1, z))]) return this.refuse('It needs solid ground under it.');
    if (world.isSolid(x, y + 1, z)) return this.refuse('It needs more room above it.');
    if (player.overlapsCell(x, y, z)) return this.refuse('You are standing where it should go.');
    if (!this.hooks.spend(id)) return false;
    // Turned to face whoever set it down, in eighths.
    const eighth = Math.PI / 4, p: Piece = { kind: id, x, y, z, yaw: Math.round((player.yaw + Math.PI) / eighth) * eighth, slots: id === 'strongbox' ? Array<Slot>(BOX_SLOTS).fill(null) : [], trophy: null };
    this.pieces.push(p);
    this.settle(p);
    this.show(p);
    ctx.audio.place(B.BLOCKS[blockOf(id)].sound);
    ctx.hero.play('interact', { speed: 1.6 });
    if (id === 'hearth') { this.light(p); ctx.ui.banner({ title: 'Hearth Lit', subtitle: 'You wake here now', kind: 'place', seconds: 3.5 }); }
    ctx.save();
    return true;
  }

  /** Set by whoever runs raids: true while one is coming or under way. */
  besieged: () => boolean = () => false;

  mayBreak(x: number, y: number, z: number): boolean {
    const p = this.at(x, y, z);
    if (p && p.kind === 'hearth' && p === this.burning && this.besieged()) {
      if (this.ctx.time - this.hushed > 2.5) { this.hushed = this.ctx.time; this.refuse('Not now. They are coming for it.'); }
      return false;
    }
    const full = p && (p.trophy || p.slots.some((s) => s));
    if (!full) return true;
    // Asked every frame while the player keeps digging.
    if (this.ctx.time - this.hushed > 2.5) { this.hushed = this.ctx.time; this.refuse(p.trophy ? 'Take the weapon off it first.' : 'It is not empty. Take your things out first.'); }
    return false;
  }

  /** A cell that held furniture has been mined out. */
  broken(x: number, y: number, z: number) {
    const p = this.at(x, y, z);
    if (!p) return;
    this.pieces.splice(this.pieces.indexOf(p), 1);
    this.props.get(p)?.dispose();
    this.props.delete(p);
    if (this.ctx.mode === 'story') this.hooks.drop(p.kind, new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5));
    if (p === this.burning) {
      this.burning = null;
      if (this.wakes && this.back) { this.hooks.wake(this.back); this.ctx.ui.toast('The hearth is out. You will wake where you did before it.'); }
      this.wakes = false;
    }
    this.ctx.save();
  }

  private at(x: number, y: number, z: number) { return this.pieces.find((p) => p.x === x && p.y === y && p.z === z); }

  /** Makes sure that the world holds what it should here. Hearths may have gone out while they were far away. */
  private settle(p: Piece) {
    const { world } = this.ctx, want = p.kind === 'hearth' && (p !== this.burning || this.cold) ? B.COLD_HEARTH : blockOf(p.kind);
    if (world.get(p.x, p.y, p.z) !== want) world.set(p.x, p.y, p.z, want);
  }

  private show(p: Piece) {
    if (this.props.has(p)) return;
    const { ctx } = this;
    if (p.kind === 'hearth') this.props.set(p, new HearthProp(ctx, p, () => p === this.burning && !this.cold, () => this.label(p), () => this.restAt(p)));
    else if (p.kind === 'strongbox') { const box = new StrongboxProp(ctx, p, () => { box.open(); this.look(p); }); this.props.set(p, box); }
    else if (p.kind === 'trophy-stand') { const stand = new TrophyProp(ctx, p, () => this.swap(p, stand)); stand.show(p.trophy, false); this.props.set(p, stand); }
    else this.props.set(p, new PlainProp(ctx, p, p.kind));
  }

  // --- Hearth ---------------------------------------------------------------

  /** What the hearth offers, with how safe it is while it burns. */
  private label(p: Piece) {
    if (p !== this.burning) return 'Light this hearth instead';
    if (this.cold) return 'Light your hearth again';
    const s = this.safety;
    return s ? `Rest at your hearth · ${s.word}${s.fixes.length ? `. Safer with ${s.fixes.join(' and ')}` : ''}` : 'Rest at your hearth';
  }
  private relabel() { const h = this.burning && this.props.get(this.burning); if (h instanceof HearthProp) h.refresh(); }

  /** A new judgement of the burning hearth. */
  judge(s: Safety) {
    const was = this.safety;
    this.safety = s;
    if (was?.word !== s.word || String(was.fixes) !== String(s.fixes)) this.relabel();
  }

  /** A raid has put the fire out. It stays home, but nothing keeps away from it until it is lit again. */
  douse() {
    const h = this.burning;
    if (!h || this.cold) return;
    this.cold = true;
    this.settle(h);
    this.relabel();
    const at = new THREE.Vector3(h.x + 0.5, h.y + 0.4, h.z + 0.5);
    this.ctx.fx.smoke(at, { color: 0x1a1418, count: 26, size: 0.7, seconds: 2.4, rise: 1.6 });
    this.ctx.audio.sfx('void', { at, pitch: 0.6 });
    this.ctx.save();
  }

  /** Takes one stack of plain goods from a strongbox the forge can reach. Never weapons, charms or keepsakes. */
  steal(): ItemStack | null {
    const found: [Slot[], number][] = [];
    for (const p of this.pieces) if (p.kind === 'strongbox' && this.linked(p)) p.slots.forEach((s, i) => { const k = s && ITEMS.get(s.id); if (k && (k.kind === 'material' || k.kind === 'consumable' || k.kind === 'block') && k.rarity !== 'sovereign') found.push([p.slots, i]); });
    if (!found.length) return null;
    const [slots, i] = found[Math.floor(Math.random() * found.length)], s = slots[i];
    slots[i] = null;
    this.hooks.changed();
    this.ctx.save();
    return s;
  }

  /** Pays for a raid held off. */
  reward(type: ChestType, tier: number, at: THREE.Vector3) { this.hooks.spoils(type, tier, at); }

  private light(p: Piece) {
    const old = this.burning, { player, world, fx, audio } = this.ctx;
    this.burning = p;
    this.cold = false;
    this.safety = null;
    this.log.calm = 0;
    for (const h of [old, p]) if (h) { this.settle(h); (this.props.get(h) as HearthProp | undefined)?.refresh(); }
    this.stand.copy(player.pos);
    if (!hasRoom(world, this.stand)) roomNear(world, p, this.stand);
    this.wakeHere();
    (this.props.get(p) as HearthProp).flare();
    const at = new THREE.Vector3(p.x + 0.5, p.y + 0.4, p.z + 0.5);
    fx.ring(at, { color: 0xffa040, radius: 7, seconds: 1 });
    fx.burst(at, { color: 0xffb060, count: 34, speed: 3, size: 0.07, seconds: 0.9, gravity: -2 });
    fx.light(at, { color: 0xffa040, intensity: 4, radius: 13, seconds: 1.2 });
    audio.sfx('hearthLight', { at });
  }

  private wakeHere() {
    const before = this.hooks.wake(this.stand);
    if (!this.wakes) this.back = before;
    this.wakes = true;
  }

  private restAt(p: Piece) {
    const { ctx } = this;
    if (ctx.combat.inCombat) { this.refuse('They would follow the light. Finish this first.'); return; }
    if (p !== this.burning) { this.light(p); ctx.ui.toast('This is home now. The other hearth goes cold.'); } else if (this.cold) { this.cold = false; this.settle(p); this.relabel(); ctx.audio.sfx('hearthLight', { at: new THREE.Vector3(p.x + 0.5, p.y + 0.4, p.z + 0.5) }); }
    if (hasRoom(ctx.world, ctx.player.pos)) this.stand.copy(ctx.player.pos);
    this.wakeHere();
    this.hooks.rest();
    (this.props.get(p) as HearthProp).flare();
  }

  // --- Strongboxes ----------------------------------------------------------

  private look(p: Piece) {
    this.opened = p;
    this.ctx.ui.open('strongbox');
  }

  stash(slot: number): boolean {
    const { slots } = this.ctx.rpg, s = slots[slot];
    if (!this.opened || !s) return false;
    if (s.id === FLASK) return this.refuse('The flask stays with you.');
    const all = pour(slots, slot, this.opened.slots);
    this.hooks.changed();
    return all || this.refuse('No room left in here.');
  }
  unstash(index: number): boolean {
    if (!this.opened?.slots[index]) return false;
    const all = pour(this.opened.slots, index, this.ctx.rpg.slots, HOTBAR);
    this.hooks.changed();
    return all || this.refuse('Your bag is full.');
  }
  stashMaterials() {
    const { slots } = this.ctx.rpg, box = this.opened;
    if (!box) return;
    let all = true;
    for (let i = 0; i < slots.length; i++) if (slots[i] && ITEMS.get(slots[i]!.id)?.kind === 'material') all = pour(slots, i, box.slots) && all;
    this.hooks.changed();
    if (!all) this.refuse('No room left in here.');
  }
  unstashAll() {
    const box = this.opened;
    if (!box) return;
    let all = true;
    for (let i = 0; i < box.slots.length; i++) all = pour(box.slots, i, this.ctx.rpg.slots, HOTBAR) && all;
    this.hooks.changed();
    if (!all) this.refuse('Your bag is full. The rest stays here.');
  }

  /** Furniture of one kind within reach of the burning hearth, nearest first. */
  near(kind: FurnitureId): readonly Spot[] {
    const h = this.burning;
    if (!h) return [];
    return this.pieces.filter((p) => p.kind === kind && this.linked(p)).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
  }

  /** How much of an item the forge can reach in strongboxes near the hearth. */
  stored(id: ItemId): number { let n = 0; for (const p of this.pieces) if (p.kind === 'strongbox' && this.linked(p)) n += countIn(p.slots, id); return n; }
  draw(id: ItemId, count: number) { for (const p of this.pieces) if (count > 0 && p.kind === 'strongbox' && this.linked(p)) count = drain(p.slots, id, count); }

  // --- Trophies -------------------------------------------------------------

  private swap(p: Piece, prop: TrophyProp) {
    const { ctx } = this, { slots, selected, heldDef } = ctx.rpg;
    if (p.trophy) {
      const free = slots[selected] ? slots.indexOf(null) : selected;
      if (free < 0) { this.refuse('Your bag is full.'); return; }
      slots[free] = p.trophy; p.trophy = null;
    } else {
      if (heldDef?.kind !== 'weapon') { this.refuse('Hold the weapon you want to show.'); return; }
      p.trophy = slots[selected]; slots[selected] = null;
      ctx.fx.burst(new THREE.Vector3(p.x + 0.5, p.y + 1.2, p.z + 0.5), { color: 0xffb080, count: 22, speed: 2.2, size: 0.05, seconds: 0.7 });
    }
    prop.show(p.trophy);
    ctx.hero.play('interact', { speed: 1.4 });
    ctx.audio.sfx('equip', { pitch: 0.8 });
    this.hooks.changed();
    ctx.save();
  }

  // --- Frame ----------------------------------------------------------------

  update(dt: number, glow: Glow) {
    this.clock -= dt;
    if (this.clock <= 0) { this.clock = 0.4; this.scan(); }
    for (const p of this.props.values()) p.update(dt, glow);
  }

  /** Furniture is only modelled while the ground it stands on is loaded. */
  private scan() {
    const { world } = this.ctx;
    for (const p of this.pieces) {
      if (world.isReady(p.x, p.z)) { this.settle(p); this.show(p); } else if (this.props.has(p)) { this.props.get(p)!.dispose(); this.props.delete(p); }
    }
    // A wall may have gone up where the player would wake.
    const h = this.burning;
    if (h && world.isReady(h.x, h.z) && !hasRoom(world, this.stand)) { roomNear(world, h, this.stand); if (this.wakes) this.hooks.wake(this.stand); }
  }

  // --- Saving ---------------------------------------------------------------

  serialize(): SavedHomestead {
    return {
      pieces: this.pieces.map((p) => ({ kind: p.kind, at: [p.x, p.y, p.z], yaw: p.yaw, ...(p.kind === 'strongbox' && { slots: p.slots }), ...(p.trophy && { trophy: p.trophy }) })),
      hearth: this.burning ? this.pieces.indexOf(this.burning) : -1, stand: this.burning && this.stand.toArray(), back: this.back && this.back.toArray(), wakes: this.wakes,
      cold: this.cold, raids: { ...this.log, owed: this.log.owed && { ...this.log.owed } },
    };
  }

  /** `arrive` checks a stack the way the bag does. */
  restore(d: SavedHomestead | undefined, arrive: (s: Slot | undefined) => Slot) {
    for (const p of this.props.values()) p.dispose();
    this.props.clear();
    this.opened = null; this.clock = 0;
    this.pieces = [];
    this.burning = null;
    d?.pieces.forEach((s, i) => {
      if (!isFurnitureId(s.kind)) return;
      const trophy = arrive(s.trophy), p: Piece = { kind: s.kind, x: s.at[0], y: s.at[1], z: s.at[2], yaw: s.yaw, slots: s.kind === 'strongbox' ? Array.from({ length: BOX_SLOTS }, (_, k) => arrive(s.slots?.[k])) : [], trophy: trophy && ITEMS.get(trophy.id)?.kind === 'weapon' ? trophy : null };
      this.pieces.push(p);
      if (i === d.hearth && p.kind === 'hearth') this.burning = p;
    });
    if (d?.stand) this.stand.fromArray(d.stand);
    this.back = d?.back ? new THREE.Vector3(...d.back) : null;
    this.wakes = !!d?.wakes;
    this.cold = !!d?.cold && !!this.burning;
    this.safety = null;
    const o = d?.raids?.owed;
    this.log = { calm: d?.raids?.calm ?? 0, won: d?.raids?.won ?? 0, lost: d?.raids?.lost ?? 0, owed: o && [o.angle, o.count, o.tier].every(Number.isFinite) && o.count > 0 ? { ...o } : undefined };
  }
}

const blockOf = (id: ItemStack['id']) => FURNITURE.find((f) => f.id === id)!.block;
