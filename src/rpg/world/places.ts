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
