import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type ItemStack, type WeaponId } from '../../core/contract';
import { makeWeapon, type WeaponModel } from '../../models/weapons';
import { toonUniforms } from '../../models/toon';
import { RARITY_COLOR } from '../economy';
import { ENCHANT_BY_ID } from '../enchants';
import { ITEMS } from '../items';
import type { Glow } from '../world/glow';
import { Prop } from '../world/props';
import * as M from './models';

export interface Spot { x: number; y: number; z: number; yaw: number }
const keyOf = (kind: string, p: Spot) => `${kind}:${p.x},${p.y},${p.z}`;
/** Small variations between neighbours, the same every time. */
const seedOf = (p: Spot) => Math.abs(p.x * 7.3 + p.z * 3.1 + p.y) % 20;

export class HearthProp extends Prop {
  protected override solid = 0.7;
  private kettle: THREE.Mesh;
  private seed: number;
  private lit = 0; private kick = 0;

  constructor(ctx: Ctx, at: Spot, private burning: () => boolean, private label: () => string, private use: () => void) {
    super(ctx, keyOf('hearth', at), at);
    this.seed = seedOf(at);
    this.lit = burning() ? 1 : 0;
    this.mesh(M.hearthBase());
    this.kettle = this.mesh(M.kettle(), M.KETTLE_HOOK);
    (this.mat.uniforms.uRim.value as THREE.Color).setRGB(0.6, 0.24, 0.08);
    this.refresh();
  }

  refresh() { this.offer(this.label(), this.use); }
  flare() { this.kick = 1; }

  protected tick(dt: number, glow: Glow) {
    const time = this.ctx.time + this.seed, { x, y, z } = this.pos;
    this.lit = THREE.MathUtils.clamp(this.lit + (this.burning() ? dt * 1.4 : -dt), 0, 1);
    this.kick = Math.max(0, this.kick - dt * 0.6);
    this.kettle.rotation.set(Math.sin(time * 1.1) * (0.03 + this.kick * 0.2), 0, Math.sin(time * 0.8 + 1) * (0.04 + this.kick * 0.25));
    const l = this.lit * (0.92 + Math.sin(time * 9) * 0.04 + Math.sin(time * 6.1) * 0.05);
    this.glow = l;
    if (l <= 0.01) return;
    const high = 1 + this.kick * 1.1;
    glow.flame(x, y + 0.12, z, 0.6, 0.86 * high, 0xff4a0c, 1.1 * l, this.seed); glow.flame(x + 0.14, y + 0.12, z - 0.1, 0.36, 0.58 * high, 0xff6a1a, 0.8 * l, this.seed + 4); glow.flame(x - 0.15, y + 0.12, z + 0.1, 0.34, 0.5 * high, 0xff6a1a, 0.8 * l, this.seed + 9);
    glow.orb(x, y + 0.35, z, 2.8 + this.kick, 0xff6a1a, 0.3 * l);
    for (let i = 0; i < 5; i++) { const t = (time * 0.24 + i / 5) % 1; glow.orb(x + Math.sin(i * 2.3 + time * 0.9) * (0.08 + t * 0.3), y + 0.35 + t * 1.9, z + Math.cos(i * 1.7 + time * 0.7) * (0.08 + t * 0.3), 0.07, 0xffb050, Math.sin(t * Math.PI) * l); }
  }
}

export class StrongboxProp extends Prop {
  protected override solid = 0.65;
  private lid: THREE.Mesh;
  /** 1 wide open, 0 shut. It falls shut once the player looks away. */
  private ajar = 0;

  constructor(ctx: Ctx, at: Spot, use: () => void) {
    super(ctx, keyOf('strongbox', at), at);
    this.mesh(M.strongboxBody());
    this.lid = this.mesh(M.strongboxLid(), M.LID_HINGE);
    this.glow = 0;
    this.offer('Open the strongbox', use, 2.4);
  }

  open() { this.ajar = 1; this.pose(); }
  private pose() { this.lid.rotation.x = 1.75 * this.ajar * this.ajar; this.glow = this.ajar; }

  protected tick(dt: number, glow: Glow) {
    if (this.ajar <= 0) return;
    this.ajar = Math.max(0, this.ajar - dt * 1.8);
    this.pose();
    glow.orb(this.pos.x, this.pos.y + 0.7, this.pos.z, 1.6, 0xffb45a, 0.5 * this.ajar);
  }
}

/** Furniture that only has to be there: a bed to sleep in, a bench to work at. People at the hearth use them. */
export class PlainProp extends Prop {
  constructor(ctx: Ctx, at: Spot, kind: 'bedroll' | 'workbench') {
    super(ctx, keyOf(kind, at), at);
    this.solid = kind === 'bedroll' ? 0 : 0.6;
    this.mesh(kind === 'bedroll' ? M.bedroll() : M.workbench());
    this.glow = 0;
  }
  protected tick() {}
}

/** The tallest a weapon may stand, so that spears fit under a ceiling. */
const TALLEST = 1.85;

export class TrophyProp extends Prop {
  protected override solid = 0.65;
  private light = toonUniforms(null, 0xffb0a0);
  private rack = new THREE.Group();
  private model: WeaponModel | null = null;
  private color = 0; private rare = false; private seed: number; private kick = 0;

  constructor(ctx: Ctx, at: Spot, private use: () => void) {
    super(ctx, keyOf('trophy', at), at);
    this.seed = seedOf(at);
    this.mesh(M.trophyBase());
  }

  show(s: ItemStack | null, sudden = true) {
    this.model?.dispose();
    this.model = null;
    this.kick = s && sudden ? 1 : 0;
    const def = s && ITEMS.get(s.id);
    if (!s || !def) { this.offer('Set your weapon on the stand', this.use); return; }
    const element = s.enchants?.length ? ENCHANT_BY_ID.get(s.enchants[0].id)!.element : null, own = def.weapon!.element, m = (this.model = makeWeapon(s.id as WeaponId, element, this.light));
    this.rare = def.rarity !== 'common' || !!element;
    this.color = element ? ELEMENT_COLOR[element] : own === 'steel' ? RARITY_COLOR[def.rarity] : ELEMENT_COLOR[own];
    // The broad side of a blade is its X side. Turn that to the front. Pairs cross, so that both can be seen.
    const { rack } = this, lean = m.offhand ? 0.3 : 0;
    for (const [half, side] of [[m.root, -1], [m.offhand, 1]] as const) if (half) { half.rotation.set(0, Math.PI / 2, side * lean, 'ZYX'); half.position.x = -side * lean * 0.3; rack.add(half); }
    // Measured on its own, away from the stand.
    rack.removeFromParent(); rack.scale.setScalar(1); rack.position.y = 0; rack.updateMatrixWorld(true);
    const box = _box.setFromObject(rack, true), scale = Math.min(1, TALLEST / (box.max.y - box.min.y));
    rack.scale.setScalar(scale);
    rack.position.y = M.PLINTH - box.min.y * scale + 0.02;
    this.root.add(rack);
    this.offer(`Take back ${def.name}${s.level ? ` +${s.level}` : ''}`, this.use);
  }

  protected tick(dt: number, glow: Glow) {
    const time = this.ctx.time + this.seed, { x, y, z } = this.pos, shown = !!this.model;
    this.light.uLight.value.copy(this.mat.uniforms.uLight.value as THREE.Color);
    this.kick = Math.max(0, this.kick - dt * 1.4);
    this.light.uFlash.value = this.kick * this.kick;
    const pulse = 0.8 + Math.sin(time * 1.6) * 0.2;
    this.glow = shown ? pulse : 0.12;
    if (!shown) return;
    for (let i = 0; i < M.TROPHY_CANDLES.length; i++) { const c = this.world(M.TROPHY_CANDLES[i]); glow.flame(c.x, c.y - 0.03, c.z, 0.07, 0.14, 0xffa040, 1.2, i * 3.3 + this.seed); }
    glow.orb(x, y + 1.2, z, 2.1, this.color, (this.rare ? 0.2 : 0.09) * pulse + this.kick * 0.4);
    if (this.rare) for (let i = 0; i < 4; i++) { const t = (time * 0.18 + i / 4) % 1, a = i * 1.7 + time * 0.5; glow.orb(x + Math.cos(a) * 0.33, y + 0.5 + t * 1.7, z + Math.sin(a) * 0.33, 0.07, this.color, Math.sin(t * Math.PI) * 0.9); }
  }

  override dispose() { this.model?.dispose(); super.dispose(); }
}
const _box = new THREE.Box3();
