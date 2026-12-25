import * as THREE from 'three';
import type { Ctx } from '../core/contract';

/** STUB: keeps a few enemies around at night. Owned by the creatures agent. */
export class Director {
  private clock = 0;
  constructor(private ctx: Ctx) {}
  update(dt: number) {
    this.clock += dt;
    if (this.clock < 4 || this.ctx.mode === 'builder') return;
    this.clock = 0;
    const p = this.ctx.player.pos;
    for (const a of this.ctx.actors.list) if (!a.isBoss && a.pos.distanceTo(p) > 70) this.ctx.actors.remove(a);
    if (this.ctx.actors.list.length >= 5) return;
    const a = Math.random() * 6.28, x = Math.floor(p.x + Math.cos(a) * 26), z = Math.floor(p.z + Math.sin(a) * 26);
    if (this.ctx.world.isReady(x, z)) this.ctx.actors.spawn('husk', new THREE.Vector3(x + 0.5, this.ctx.world.topSolid(x, z) + 1, z + 0.5));
  }
}
