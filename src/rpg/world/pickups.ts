import * as THREE from 'three';
import type { Ctx, ItemId, Rarity } from '../../core/contract';
import { itemMaterial } from '../../materials';
import { iconCanvas } from '../art/paint';
import { itemGeometry, isFlat } from '../icons';
import { RARITY_COLOR } from '../economy';
import { ITEMS } from '../items';
import type { Glow } from './glow';

interface Pickup {
  /** Null for ash. */
  id: ItemId | null; count: number; rarity: Rarity;
  pos: THREE.Vector3; vel: THREE.Vector3;
  age: number; wait: number; spin: number;
  /** Fast enough to be on its way to the player. */
  chase: number;
  mesh: THREE.Object3D | null;
}
export interface SavedPickup { id: ItemId; count: number; at: [number, number, number] }

const MAX = 110;
const BEAM: Record<Rarity, number> = { common: 0, rare: 3.2, cursed: 5.5, sovereign: 9 };

/** Loot on the ground. It pops out, settles, then flies to the player. Nothing is ever lost: what cannot be shown is handed over. */
export class Pickups {
  private live: Pickup[] = [];
  private sprites = new Map<ItemId, THREE.SpriteMaterial>();
  private blockMat = itemMaterial();
  readonly group = new THREE.Group();
  private chime = 0; private chimeFor = 0;
  private grumble = 0;
  private aim = new THREE.Vector3();

  constructor(
    private ctx: Ctx,
    private hooks: { collect(id: ItemId, count: number): number; ash(n: number): void; room(id: ItemId): boolean; range(): number },
  ) {
    ctx.scene.add(this.group);
  }

  /** `force` is how hard it pops out, `wait` how long it lies there before it may fly. */
  item(id: ItemId, count: number, at: THREE.Vector3, o: { force?: number; wait?: number } = {}) {
    const def = ITEMS.get(id);
    if (!def || count <= 0) return;
    const near = this.live.find((p) => p.id === id && def.stack > 1 && !p.chase && p.pos.distanceToSquared(at) < 2.5);
    if (near) { near.count += count; return; }
    this.spawn(id, count, def.rarity, at, o.force ?? 1, o.wait ?? (def.rarity === 'common' ? 0.45 : 1.1));
  }

  /** Splits ash into a handful of motes. */
  ash(total: number, at: THREE.Vector3) {
    if (total <= 0) return;
    const n = Math.min(9, 2 + Math.floor(Math.sqrt(total) / 2), total);
    for (let i = 0; i < n; i++) this.spawn(null, Math.floor(total / n) + (i < total % n ? 1 : 0), 'common', at, 1.25, 0.35 + i * 0.05);
  }

  private spawn(id: ItemId | null, count: number, rarity: Rarity, at: THREE.Vector3, force: number, wait: number) {
    if (this.live.length >= MAX) this.settle(this.live.find((p) => p.rarity === 'common') ?? this.live[0]);
    const a = Math.random() * Math.PI * 2, out = (1 + Math.random() * 1.8) * force;
    const p: Pickup = {
      id, count, rarity, pos: at.clone(), vel: new THREE.Vector3(Math.cos(a) * out, (3.6 + Math.random() * 2.2) * Math.min(1.5, force), Math.sin(a) * out),
      age: 0, wait, spin: Math.random() * 6, chase: 0, mesh: id ? this.model(id) : null,
    };
    if (p.mesh) { p.mesh.position.copy(at); this.group.add(p.mesh); }
    this.live.push(p);
  }

  private model(id: ItemId): THREE.Object3D {
    if (id.startsWith('block:')) {
      const n = +id.slice(6), m = new THREE.Mesh(itemGeometry(n), this.blockMat);
      m.scale.setScalar(isFlat(n) ? 0.34 : 0.26);
      return m;
    }
    let mat = this.sprites.get(id);
    if (!mat) {
      const map = new THREE.CanvasTexture(iconCanvas(id));
      map.colorSpace = THREE.SRGBColorSpace;
      this.sprites.set(id, (mat = new THREE.SpriteMaterial({ map, alphaTest: 0.05 })));
    }
    const s = new THREE.Sprite(mat);
    // Over its own halo, so the light frames the picture instead of washing it out.
    s.renderOrder = 5;
    s.scale.setScalar(ITEMS.get(id)!.kind === 'weapon' ? 1 : 0.62);
    return s;
  }

  /** Gives it to the player right away. Whatever does not fit stays on the ground. */
  private settle(p: Pickup) {
    if (p.id) { const left = this.hooks.collect(p.id, p.count); if (left > 0) { p.count = left; return; } } else this.hooks.ash(p.count);
    this.drop(p);
  }
  private drop(p: Pickup) {
    p.mesh?.removeFromParent();
    const i = this.live.indexOf(p);
    if (i >= 0) this.live.splice(i, 1);
  }

  update(dt: number, glow: Glow) {
    this.chimeFor -= dt; this.grumble -= dt;
    if (this.chimeFor <= 0) this.chime = 0;
    const { player, world, time } = this.ctx, to = this.aim.set(player.pos.x, player.pos.y + 1, player.pos.z), range = this.hooks.range();
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i], v = p.vel;
      p.age += dt;
      const d = p.pos.distanceTo(to), rare = p.rarity !== 'common';
      const wants = p.age > p.wait && (!p.id || d < range + (rare ? 6 : 0) || d > 48);
      if (wants && p.id && !this.hooks.room(p.id)) {
        p.chase = 0;
        if (d < 2.2 && this.grumble <= 0) { this.grumble = 6; this.ctx.ui.toast('Your bag is full.'); this.ctx.audio.sfx('denied'); }
      } else if (wants) p.chase += dt;
      if (p.chase > 0) {
        const speed = Math.min(30, 4 + p.chase * 26);
        v.subVectors(to, p.pos).normalize().multiplyScalar(speed);
        // A short orbit before it lands reads as being drawn in, not dragged.
        const curl = Math.max(0, 1 - p.chase * 2.2) * 5;
        v.x += Math.cos(p.spin * 7) * curl; v.y += curl * 0.5; v.z += Math.sin(p.spin * 7) * curl;
        p.pos.addScaledVector(v, dt);
        if (d < Math.max(0.7, speed * dt)) { this.collected(p); continue; }
      } else {
        v.y -= 17 * dt;
        const floor = p.pos.y - 0.25;
        for (const axis of ['x', 'y', 'z'] as const) {
          const old = p.pos[axis];
          p.pos[axis] += v[axis] * dt;
          if (world.isSolid(Math.floor(p.pos.x), Math.floor(axis === 'y' ? floor + v.y * dt : p.pos.y), Math.floor(p.pos.z))) {
            p.pos[axis] = old; v[axis] *= axis === 'y' ? -0.32 : -0.4;
            if (axis === 'y') { v.x *= 0.72; v.z *= 0.72; }
          }
        }
      }
      this.draw(p, glow, time);
    }
  }

  private draw(p: Pickup, glow: Glow, time: number) {
    const { x, y, z } = p.pos;
    if (!p.id) {
      const pulse = 0.85 + Math.sin(time * 9 + p.spin * 5) * 0.15;
      glow.orb(x, y, z, 0.3 * pulse, 0xffa860, 1.5);
      if (p.chase) glow.orb(x - p.vel.x * 0.022, y - p.vel.y * 0.022, z - p.vel.z * 0.022, 0.2, 0xff5a3a, 0.8);
      return;
    }
    const m = p.mesh!, bob = Math.sin(time * 2.4 + p.spin) * 0.07 + 0.1;
    m.position.set(x, y + bob, z);
    if (m instanceof THREE.Mesh) m.rotation.y = time * 1.6 + p.spin;
    if (p.rarity === 'common') { if (!(m instanceof THREE.Mesh)) glow.orb(x, y + bob, z, 1, RARITY_COLOR.common, 0.22); return; }
    const color = RARITY_COLOR[p.rarity], rise = Math.min(1, p.age * 2);
    glow.orb(x, y + bob, z, 1.7, color, 0.6);
    if (!p.chase) glow.beam(x, y - 0.35, z, 0.7, BEAM[p.rarity] * rise, color, 0.9, p.spin);
  }

  private collected(p: Pickup) {
    const { audio, fx } = this.ctx;
    if (!p.id) {
      // Each mote rings a little higher than the last.
      audio.sfx('coin', { volume: 0.35, pitch: 1 + Math.min(12, this.chime++) * 0.06 });
      this.chimeFor = 0.5;
    } else if (p.rarity === 'common') audio.sfx('loot', { volume: 0.3, pitch: 1.3 });
    else {
      audio.sfx('loot', { pitch: p.rarity === 'rare' ? 1.1 : p.rarity === 'cursed' ? 0.8 : 0.95 });
      fx.burst(p.pos, { color: RARITY_COLOR[p.rarity], count: 16, speed: 3, size: 0.07, seconds: 0.5 });
    }
    this.settle(p);
  }

  /** Items still lying around, so reloading never eats them. Ash is paid out instead. */
  serialize(): SavedPickup[] {
    return this.live.filter((p) => p.id).map((p) => ({ id: p.id!, count: p.count, at: [p.pos.x, p.pos.y, p.pos.z] }));
  }
  /** Ash currently in the air. */
  get pendingAsh() { return this.live.reduce((n, p) => n + (p.id ? 0 : p.count), 0); }
  restore(list: readonly SavedPickup[]) {
    for (const p of [...this.live]) this.drop(p);
    for (const s of list) this.item(s.id, s.count, new THREE.Vector3(...s.at), { force: 0.2 });
  }
}
