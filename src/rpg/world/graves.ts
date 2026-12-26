import * as THREE from 'three';
import type { Ctx, ItemStack } from '../../core/contract';
import type { Glow } from './glow';

export interface Grave { readonly pos: THREE.Vector3; readonly ash: number; readonly items: readonly ItemStack[] }
export interface SavedGrave { at: [number, number, number]; ash: number; items: ItemStack[] }

/** Squared distance at which walking into a grave takes it back. */
const TOUCH = 2.9;

/**
 * What the player was carrying when they died: every bit of ash and every material, left in a red flame where they
 * fell. Walk into it to take it all back. The world keeps only so many; dying with the limit out loses the oldest.
 */
export class Graves {
  readonly list: Grave[] = [];
  constructor(private ctx: Ctx, private collect: (g: Grave) => void) {}

  /** Makes room for one more under `keep`, then lays it down if it holds anything. Returns the graves lost. */
  leave(at: THREE.Vector3, ash: number, items: ItemStack[], keep: number): Grave[] {
    const lost = this.list.splice(0, Math.max(0, this.list.length - Math.max(1, keep) + 1));
    if (ash > 0 || items.length) this.list.push({ pos: at.clone(), ash, items });
    return lost;
  }

  /** Hands every grave over at once, for New Game+. */
  empty(): Grave[] { return this.list.splice(0); }

  update(glow: Glow) {
    const { ctx } = this, t = ctx.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i], { x, y, z } = g.pos;
      glow.flame(x, y, z, 0.95, 1.5, 0xff2036, 1.1, 2 + i); glow.flame(x, y + 0.05, z, 0.5, 0.9, 0xff9a60, 1, 7 + i);
      glow.orb(x, y + 0.6, z, 2.8, 0xff2036, 0.4 + Math.sin(t * 3 + i) * 0.08);
      glow.beam(x, y + 0.4, z, 0.6, 22, 0xff2036, 0.6, 3 + i);
      if (ctx.combat.dead || ctx.player.pos.distanceToSquared(g.pos) > TOUCH) continue;
      this.list.splice(i, 1);
      this.collect(g);
    }
  }

  serialize(): SavedGrave[] { return this.list.map((g) => ({ at: [g.pos.x, g.pos.y, g.pos.z], ash: g.ash, items: g.items.map((s) => ({ ...s })) })); }
  restore(saved: readonly SavedGrave[]) {
    this.list.length = 0;
    for (const g of saved) this.list.push({ pos: new THREE.Vector3(...g.at), ash: g.ash, items: g.items });
  }
}
