import * as THREE from 'three';
import type { Actor, Ctx, Marker } from '../../core/contract';
import { SOLID } from '../../blocks';
import type { ChestType } from '../drops';
import type { Glow } from './glow';
import * as M from './models';
import { propMaterial } from './sculpt';

export interface PropHooks {
  /** Rolls and throws out a chest's contents from `at`. */
  loot(type: ChestType, tier: number, at: THREE.Vector3): void;
  /** First time a lantern is lit. */
  found(marker: Marker): void;
  rest(marker: Marker): void;
}

const smooth = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
/** Markers may name a block or an exact point. */
const centre = (v: number) => (Number.isInteger(v) ? v + 0.5 : v);
const _v = new THREE.Vector3();

/** A model that stands in the world and can be used. Subclasses add meshes and behaviour. */
export abstract class Prop {
  readonly root = new THREE.Group();
  readonly pos: THREE.Vector3;
  protected readonly mat = propMaterial();
  private lightClock = Math.random() * 0.5;
  /** How far the player is kept from the middle. */
  protected solid = 0.75;

  constructor(protected ctx: Ctx, protected readonly key: string, at: { x: number; y: number; z: number; yaw?: number }) {
    this.pos = new THREE.Vector3(centre(at.x), at.y, centre(at.z));
    this.root.position.copy(this.pos);
    this.root.rotation.y = at.yaw ?? 0;
    ctx.scene.add(this.root);
    ctx.lightAt(this.pos, this.mat.uniforms.uLight.value as THREE.Color);
  }

  protected mesh(g: THREE.BufferGeometry, at?: readonly [number, number, number], parent: THREE.Object3D = this.root) {
    const m = new THREE.Mesh(g, this.mat);
    m.castShadow = true;
    if (at) m.position.set(...at);
    parent.add(m);
    return m;
  }
  protected offer(prompt: string, use: () => void, radius = 2.6, height = 0.4) {
    this.ctx.interactables.set(this.key, { id: this.key, pos: this.pos.clone().setY(this.pos.y + height), radius, prompt, use });
  }
  protected withdraw() { this.ctx.interactables.delete(this.key); }
  protected set glow(v: number) { this.mat.uniforms.uGlow.value = v; }
  /** Local point to world space. */
  protected world(p: readonly [number, number, number], out = _v) { return this.root.localToWorld(out.set(...p)); }

  update(dt: number, glow: Glow) {
    this.lightClock -= dt;
    if (this.lightClock <= 0) { this.lightClock = 0.5; this.ctx.lightAt(this.pos, this.mat.uniforms.uLight.value as THREE.Color); }
    const p = this.ctx.player, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    this.root.visible = d < this.ctx.settings.distance * 10;
    if (d < this.solid && d > 0.01 && Math.abs(p.pos.y - this.pos.y) < 1.2 && !p.flying) {
      // Pushing through velocity lets the player's own collision keep them out of walls.
      const nx = dx / d, nz = dz / d, out = Math.max(0, 2.4 - p.vel.x * nx - p.vel.z * nz);
      p.vel.x += nx * out; p.vel.z += nz * out;
    }
    if (d < this.ctx.settings.distance * 16) this.tick(dt, glow, d);
  }
  protected abstract tick(dt: number, glow: Glow, distance: number): void;
  dispose() { this.withdraw(); this.root.removeFromParent(); this.mat.dispose(); }
}

/** Furniture that the world generator asked for. */
abstract class Placed extends Prop {
  constructor(ctx: Ctx, readonly marker: Marker, protected hooks: PropHooks) { super(ctx, `${marker.kind}:${marker.id}`, marker); }
}

class Chest extends Placed {
  private type: ChestType;
  private lid: THREE.Mesh; private seals: THREE.Mesh;
  /** Seconds since the lid started to move, or -1 while shut. */
  private opening = -1;
  private paid = false;
  private guards: Actor[] | null = null;
  private seed = Math.random() * 9;

  constructor(ctx: Ctx, marker: Marker, hooks: PropHooks) {
    super(ctx, marker, hooks);
    const t = marker.type;
    this.type = t === 'rare' || t === 'cursed' ? t : 'common';
    this.mesh(M.chestBody(this.type));
    this.lid = this.mesh(M.chestLid(this.type), [0, 0.58, 0.37]);
    this.seals = this.mesh(M.chestSeals(this.type));
    if (this.type !== 'common') this.root.scale.setScalar(1.14);
    if (ctx.flags.has(this.key)) { this.paid = true; this.opening = 99; this.seals.visible = false; this.lid.rotation.x = 1.9; this.glow = 0; } else this.close();
  }

  private close() { this.offer(this.type === 'cursed' ? 'Break the seal' : 'Open the reliquary', () => this.use()); }

  private use() {
    this.withdraw();
    this.ctx.hero.play('interact');
    if (this.type === 'cursed' && this.wake()) return;
    this.open();
  }

  private open() {
    this.guards = null;
    this.opening = 0;
    this.ctx.audio.sfx('open', { at: this.pos, pitch: this.type === 'common' ? 1 : 0.8 });
    if (this.type !== 'common') { this.ctx.audio.sfx('charge', { at: this.pos }); this.ctx.cam.punch(-4); }
  }

  /** A cursed chest makes you earn it. Returns false if nothing answers. */
  private wake(): boolean {
    const { ctx } = this, known = new Set(ctx.actors.kinds());
    const wave = (this.marker.tier >= 3 ? ['stalker', 'mawling', 'mawling', 'husk', 'mawling'] : ['mawling', 'mawling', 'husk', 'mawling']).filter((k) => known.has(k));
    const guards: Actor[] = [];
    wave.forEach((kind, i) => {
      const a = (i / wave.length) * Math.PI * 2 + this.seed, at = this.ground(this.pos.x + Math.cos(a) * 3.6, this.pos.z + Math.sin(a) * 3.6);
      const g = at && ctx.actors.spawn(kind, at, { tier: this.marker.tier });
      if (!g) return;
      guards.push(g);
      ctx.fx.ring(at, { color: 0xb44dff, radius: 1.4, seconds: 0.4 });
      ctx.fx.smoke(at, { color: 0x1a0a26, count: 12, size: 0.8, seconds: 1 });
    });
    if (!guards.length) return false;
    this.guards = guards;
    ctx.audio.sfx('whisper', { at: this.pos }); ctx.audio.sfx('roar', { at: this.pos, volume: 0.6, pitch: 1.3 });
    ctx.cam.shake(0.4, 0.4); ctx.post.flash(0x5a10a0, 0.4, 0.5);
    ctx.ui.toast('It was not locked to keep you out.');
    return true;
  }

  /** Nearest standing room at the chest's own height, so ambushes work underground. */
  private ground(x: number, z: number): THREE.Vector3 | null {
    const w = this.ctx.world, bx = Math.floor(x), bz = Math.floor(z);
    for (const dy of [0, 1, -1, 2, -2, -3]) {
      const y = Math.floor(this.pos.y) + dy, below = w.get(bx, y - 1, bz);
      if (below > 0 && SOLID[below] && !w.isSolid(bx, y, bz) && !w.isSolid(bx, y + 1, bz)) return new THREE.Vector3(bx + 0.5, y, bz + 0.5);
    }
    return null;
  }

  protected tick(dt: number, glow: Glow, distance: number) {
    const look = M.CHEST_LOOK[this.type], { x, y, z } = this.pos, time = this.ctx.time + this.seed;
    if (this.guards) {
      glow.orb(x, y + 0.6, z, 2.4 + Math.sin(time * 7) * 0.3, look.light, 0.7);
      for (const g of this.guards) if (g.alive) { const t = (time * 0.9 + g.id) % 1; glow.orb(g.pos.x + (x - g.pos.x) * t, g.pos.y + 1 + (y + 0.7 - g.pos.y - 1) * t, g.pos.z + (z - g.pos.z) * t, 0.35, look.light, 0.9); }
      this.lid.rotation.x = Math.max(0, Math.sin(time * 31)) * 0.07;
      if (this.guards.every((g) => !g.alive)) this.open();
      else if (distance > 45 || this.ctx.combat.dead) { for (const g of this.guards) this.ctx.actors.remove(g); this.guards = null; this.lid.rotation.x = 0; this.close(); }
      return;
    }
    if (this.opening < 0) {
      const pulse = 0.75 + Math.sin(time * 1.8) * 0.25;
      this.glow = pulse;
      glow.orb(x, y + 0.62, z, this.type === 'common' ? 1.3 : 2.1, look.light, 0.24 * pulse);
      if (this.type !== 'common') for (let i = 0; i < 4; i++) { const t = (time * 0.22 + i / 4) % 1, a = i * 2.4 + time * 0.5; glow.orb(x + Math.cos(a) * 0.62, y + 0.2 + t * 1.5, z + Math.sin(a) * 0.62, 0.12, look.light, Math.sin(t * Math.PI)); }
      return;
    }
    if (this.opening > 5) return;
    const before = this.opening, t = (this.opening += dt);
    // Seals burn first, then the lid flies up, overshoots and settles.
    this.seals.visible = t < 0.35;
    if (t < 0.4) {
      if (before === 0) this.ctx.fx.burst(this.world([0, 0.55, -0.45]), { color: 0xffb060, count: 20, speed: 1.6, size: 0.06, seconds: 0.7, gravity: -2 });
      this.lid.rotation.x = Math.sin(t * 60) * 0.02;
    } else { const k = Math.min(1, (t - 0.4) / 0.55); this.lid.rotation.x = 1.9 * (1 - Math.pow(1 - k, 3) * Math.cos(k * 5)); }
    const light = smooth((t - 0.35) / 0.3) * (1 - smooth((t - 2.4) / 1.8));
    this.glow = Math.max(0, t < 0.4 ? 1 : light * 1.6);
    glow.beam(x, y + 0.5, z, 1.5, 5.5, look.light, light * (this.type === 'common' ? 0.5 : 0.8), this.seed);
    glow.orb(x, y + 0.75, z, 3.4, look.light, light * 0.6);
    if (!this.paid && t > 0.62) {
      this.paid = true;
      this.ctx.flags.add(this.key);
      const at = this.pos.clone().setY(y + 0.95);
      this.hooks.loot(this.type, this.marker.tier, at);
      this.ctx.fx.burst(at, { color: look.light, count: 40, speed: 5, size: 0.09, seconds: 0.9, dir: UP, spread: 0.7 });
      this.ctx.fx.light(at, { color: look.light, intensity: 3, radius: 8, seconds: 1.2 });
      this.ctx.audio.sfx('loot', { at, pitch: 0.9 });
      this.ctx.events.emit('chestOpened', { marker: this.marker });
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);

class Shrine extends Placed {
  protected override solid = 0.95;
  private lantern: THREE.Mesh;
  private lit: number;
  private seed = Math.random() * 20;
  private kick = 0;

  constructor(ctx: Ctx, marker: Marker, hooks: PropHooks) {
    super(ctx, marker, hooks);
    this.mesh(M.shrineBase());
    this.lantern = this.mesh(M.shrineLantern(), M.LANTERN_HOOK);
    (this.mat.uniforms.uRim.value as THREE.Color).setRGB(0.55, 0.22, 0.08);
    this.lit = this.known ? 1 : 0;
    this.offerUse();
  }
  private get known() { return this.ctx.flags.has(this.key); }
  private offerUse() { this.offer(this.known ? 'Rest at the lantern' : 'Light the lantern', () => this.use(), 3); }

  private use() {
    const { ctx } = this;
    if (!this.known) {
      ctx.flags.add(this.key);
      this.kick = 1;
      const at = this.world([...M.LANTERN_HOOK]).clone().setY(this.pos.y + 2.25);
      ctx.fx.explosion(at, { color: 0xffa040, radius: 1.6, seconds: 0.5 });
      ctx.fx.ring(this.pos.clone().setY(this.pos.y + 0.3), { color: 0xffa040, radius: 9, seconds: 1.1 });
      ctx.fx.light(at, { color: 0xffa040, intensity: 5, radius: 16, seconds: 1.4 });
      ctx.audio.sfx('bell', { at: this.pos }); ctx.audio.sfx('fire', { at: this.pos });
      this.hooks.found(this.marker);
      this.offerUse();
    } else if (ctx.combat.inCombat) { ctx.ui.toast('They would follow the light. Finish this first.'); ctx.audio.sfx('denied'); return; }
    this.kick = Math.max(this.kick, 0.4);
    this.hooks.rest(this.marker);
  }

  protected tick(dt: number, glow: Glow) {
    const time = this.ctx.time + this.seed, { x, y, z } = this.pos;
    if (this.known) this.lit = Math.min(1, this.lit + dt * 0.9);
    this.kick = Math.max(0, this.kick - dt * 0.5);
    this.lantern.rotation.set(Math.sin(time * 1.3) * (0.05 + this.kick * 0.3), 0, Math.sin(time * 0.9 + 1) * (0.06 + this.kick * 0.35));
    const flicker = 0.9 + Math.sin(time * 11) * 0.04 + Math.sin(time * 7.3) * 0.06, l = this.lit * flicker;
    this.glow = l;
    const at = this.lantern.localToWorld(_v.set(0, -0.55, 0));
    if (l <= 0.01) {
      // An unlit lantern still calls, faintly.
      glow.orb(at.x, at.y, at.z, 0.5 + Math.sin(time * 2) * 0.1, 0xc01830, 0.5);
      glow.beam(x, y + 3, z, 0.35, 9, 0xc01830, 0.22, this.seed);
      return;
    }
    glow.orb(at.x, at.y, at.z, 3.6, 0xffa040, 0.5 * l);
    glow.orb(at.x, at.y, at.z, 1.1, 0xffc070, 0.7 * l);
    glow.beam(at.x, at.y + 0.5, at.z, 0.9, 16, 0xffa040, 0.3 * l, this.seed);
    for (let i = 0; i < M.CANDLES.length; i++) { const c = this.world(M.CANDLES[i]); glow.flame(c.x, c.y - 0.03, c.z, 0.1, 0.19, 0xffa040, 1.4 * l, i * 3.7); glow.orb(c.x, c.y + 0.05, c.z, 0.45, 0xff9030, 0.3 * l); }
    for (let i = 0; i < 6; i++) { const t = (time * 0.13 + i / 6) % 1, a = i * 1.9 + time * 0.3, r = 0.5 + t * 0.7; glow.orb(x + Math.cos(a) * r, y + 0.3 + t * 3.2, z + Math.sin(a) * r, 0.08, 0xffb050, Math.sin(t * Math.PI) * l); }
  }
}

class Forge extends Placed {
  protected override solid = 1.1;
  private seed = Math.random() * 20;
  private spark = 1;
  constructor(ctx: Ctx, marker: Marker, hooks: PropHooks) {
    super(ctx, marker, hooks);
    this.mesh(M.forgeModel());
    (this.mat.uniforms.uRim.value as THREE.Color).setRGB(0.6, 0.18, 0.05);
    this.offer('Work the forge', () => openPanel(ctx, 'forge'), 3.2, 0.6);
  }
  protected tick(dt: number, glow: Glow, distance: number) {
    const time = this.ctx.time + this.seed, breath = 0.82 + Math.sin(time * 1.7) * 0.16;
    this.glow = breath;
    const m = this.world([0, 0.42, -0.62]);
    glow.orb(m.x, m.y + 0.15, m.z, 2.6, 0xff6a1a, 0.55 * breath);
    for (let i = 0; i < 4; i++) { const f = this.world([-0.24 + i * 0.16, 0.36, -0.53]); glow.flame(f.x, f.y, f.z, 0.24, 0.42 + (i % 2) * 0.12, 0xff6a1a, 0.95 * breath, i * 5.1); }
    const top = this.world([0, 2.62, 0.5]);
    for (let i = 0; i < 7; i++) { const t = (time * 0.28 + i / 7) % 1; glow.orb(top.x + Math.sin(i * 2.3 + time) * t * 0.6, top.y + t * 2.4, top.z + Math.cos(i * 1.7 + time) * t * 0.5, 0.09, 0xff8a30, (1 - t) * 1.2); }
    this.spark -= dt;
    if (this.spark <= 0 && distance < 26) { this.spark = 1.4 + Math.random() * 2.6; this.ctx.fx.burst(this.world([1.12, 0.82, -0.55]).clone(), { color: 0xffa040, count: 9, speed: 2.6, size: 0.04, seconds: 0.5, gravity: 9 }); }
  }
}

class Altar extends Placed {
  protected override solid = 1.05;
  private heart: THREE.Mesh; private halo: THREE.Mesh; private outer: THREE.Mesh;
  private seed = Math.random() * 20;
  constructor(ctx: Ctx, marker: Marker, hooks: PropHooks) {
    super(ctx, marker, hooks);
    this.mesh(M.altarBase());
    this.heart = this.mesh(M.altarHeart(), [0, 1.75, 0]);
    this.halo = this.mesh(M.altarHalo(), [0, 1.75, 0]);
    this.outer = this.mesh(M.altarHalo(), [0, 1.75, 0]);
    this.outer.scale.setScalar(1.45);
    (this.mat.uniforms.uRim.value as THREE.Color).setRGB(0.3, 0.08, 0.5);
    this.offer('Kneel at the altar', () => openPanel(ctx, 'altar'), 3.2, 0.8);
  }
  protected tick(_dt: number, glow: Glow) {
    const time = this.ctx.time + this.seed, y = 1.75 + Math.sin(time * 1.1) * 0.07, pulse = 0.85 + Math.sin(time * 2.2) * 0.15;
    this.glow = pulse;
    this.heart.position.y = this.halo.position.y = this.outer.position.y = y;
    this.heart.rotation.y = time * 0.8;
    this.halo.rotation.set(0.5, time * 0.6, 0.2); this.outer.rotation.set(-0.35, -time * 0.35, 0.3);
    const h = this.world([0, y, 0]);
    glow.orb(h.x, h.y, h.z, 2.4, 0x9a4dff, 0.55 * pulse);
    for (let i = 0; i < M.ALTAR_CANDLES.length; i++) { const c = this.world(M.ALTAR_CANDLES[i]); glow.flame(c.x, c.y - 0.03, c.z, 0.1, 0.2, 0xa45cff, 1.5, i * 3.1); glow.orb(c.x, c.y + 0.05, c.z, 0.4, 0x9a4dff, 0.35); }
    for (let i = 0; i < 6; i++) { const t = (time * 0.16 + i / 6) % 1, a = i * 1.05 + time * 0.4, r = 0.95 - t * 0.7; glow.orb(this.pos.x + Math.cos(a) * r, this.pos.y + 0.2 + t * 1.55, this.pos.z + Math.sin(a) * r, 0.09, 0xb765ff, Math.sin(t * Math.PI) * 1.1); }
  }
}

function openPanel(ctx: Ctx, panel: 'forge' | 'altar') {
  ctx.audio.sfx(panel === 'forge' ? 'fire' : 'whisper', { volume: 0.5 });
  ctx.ui.open(panel);
  // Panels need the mouse back. Tab does this in main.ts, but this path starts here.
  if (document.pointerLockElement) document.exitPointerLock();
}

export function makeProp(ctx: Ctx, m: Marker, hooks: PropHooks): Prop | null {
  switch (m.kind) {
    case 'chest': return new Chest(ctx, m, hooks);
    case 'shrine': return new Shrine(ctx, m, hooks);
    case 'forge': return new Forge(ctx, m, hooks);
    case 'altar': return new Altar(ctx, m, hooks);
    default: return null;
  }
}
