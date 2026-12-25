import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { chunkKey } from '../../world';
import type { Glow } from './glow';
import { makeProp, type Prop, type PropHooks } from './props';

/** Keeps a prop alive for every chest, shrine, forge and altar marker in the loaded chunks. */
export class PlacedProps {
  private chunks = new Map<number, Prop[]>();
  private clock = 0;
  constructor(private ctx: Ctx, private hooks: PropHooks) {}

  update(dt: number, glow: Glow) {
    this.clock -= dt;
    if (this.clock <= 0) { this.clock = 0.4; this.scan(); }
    for (const list of this.chunks.values()) for (const p of list) p.update(dt, glow);
  }

  private scan() {
    const { world } = this.ctx, seen = new Set<number>();
    for (const [cx, cz] of world.loaded()) {
      const key = chunkKey(cx, cz);
      seen.add(key);
      if (this.chunks.has(key)) continue;
      const list: Prop[] = [];
      for (const m of world.gen.structures.markersIn(cx, cz)) { const p = makeProp(this.ctx, m, this.hooks); if (p) list.push(p); }
      this.chunks.set(key, list);
    }
    for (const [key, list] of this.chunks) if (!seen.has(key)) { for (const p of list) p.dispose(); this.chunks.delete(key); }
  }
}

export interface SavedRemains { at: [number, number, number]; ash: number }

/** The ash you dropped where you died. One pile at a time; dying again replaces it. */
export class Remains {
  private pile: { pos: THREE.Vector3; ash: number } | null = null;
  constructor(private ctx: Ctx, private collect: (ash: number, at: THREE.Vector3) => void) {}

  leave(at: THREE.Vector3, ash: number) { this.pile = ash > 0 ? { pos: at.clone(), ash } : null; }

  update(glow: Glow) {
    const p = this.pile;
    if (!p) return;
    const { x, y, z } = p.pos, t = this.ctx.time;
    glow.flame(x, y, z, 0.95, 1.5, 0xff2036, 1.1, 2); glow.flame(x, y + 0.05, z, 0.5, 0.9, 0xff9a60, 1, 7);
    glow.orb(x, y + 0.6, z, 2.8, 0xff2036, 0.4 + Math.sin(t * 3) * 0.08);
    glow.beam(x, y + 0.4, z, 0.6, 22, 0xff2036, 0.6, 3);
    if (this.ctx.combat.dead || this.ctx.player.pos.distanceToSquared(p.pos) > 2.9) return;
    this.pile = null;
    this.collect(p.ash, p.pos);
  }

  serialize(): SavedRemains | null { return this.pile && { at: [this.pile.pos.x, this.pile.pos.y, this.pile.pos.z], ash: this.pile.ash }; }
  restore(d: SavedRemains | null | undefined) { this.pile = d ? { pos: new THREE.Vector3(...d.at), ash: d.ash } : null; }
}
