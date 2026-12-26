import * as THREE from 'three';
import type { Ctx, ItemStack } from '../../core/contract';
import type { Glow } from './glow';
import { GRAVE_LANTERN, graveModel } from './models';
import { propMaterial } from './sculpt';

export interface Grave { readonly pos: THREE.Vector3; readonly ash: number; readonly items: readonly ItemStack[] }
export interface SavedGrave { at: [number, number, number]; ash: number; items: ItemStack[] }

/** Squared distance at which walking into a grave takes it back. */
const TOUCH = 2.9;
const RED = 0xff2036;

interface Marker { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; lantern: THREE.Vector3; light: number }

/**
 * What the player was carrying when they died: every bit of ash and every material, left in a marked grave where they
 * fell. Walk into it to take it all back. The world keeps only so many; dying with the limit out loses the oldest.
 */
export class Graves {
  readonly list: Grave[] = [];
  private marks = new Map<Grave, Marker>();
  private dirty = false;
  constructor(private ctx: Ctx, private collect: (g: Grave) => void) {}

  /** Makes room for one more under `keep`, then lays it down if it holds anything. Returns the graves lost. */
  leave(at: THREE.Vector3, ash: number, items: ItemStack[], keep: number): Grave[] {
    const lost = this.list.splice(0, Math.max(0, this.list.length - Math.max(1, keep) + 1));
    if (ash > 0 || items.length) this.list.push({ pos: at.clone(), ash, items });
    this.dirty = true;
    return lost;
  }

  /** Hands every grave over at once, for New Game+. */
  empty(): Grave[] { this.dirty = true; return this.list.splice(0); }

  update(dt: number, glow: Glow) {
    const { ctx } = this, t = ctx.time;
    if (this.dirty) this.mark();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i], m = this.marks.get(g)!, { x, y, z } = g.pos, l = m.lantern;
      if ((m.light -= dt) <= 0) { m.light = 0.5; ctx.lightAt(g.pos, m.mesh.material.uniforms.uLight.value as THREE.Color); }
      glow.flame(l.x, l.y - 0.06, l.z, 0.16, 0.26, 0xff9a60, 1, 7 + i);
      glow.orb(l.x, l.y, l.z, 1.6, RED, 0.34 + Math.sin(t * 3 + i) * 0.06);
      // Seen from far off, so the way back is never in doubt.
      glow.beam(x, y + 0.2, z, 1.5, 30, RED, 1, 3 + i);
      glow.beam(x, y + 0.2, z, 4, 14, RED, 0.2, 9 + i);
      if (ctx.combat.dead || ctx.player.pos.distanceToSquared(g.pos) > TOUCH) continue;
      this.list.splice(i, 1);
      this.dirty = true;
      this.collect(g);
    }
  }

  /** Gives every grave its marker, and takes them away from graves that are gone. */
  private mark() {
    this.dirty = false;
    for (const [g, m] of this.marks) if (!this.list.includes(g)) { m.mesh.removeFromParent(); m.mesh.material.dispose(); this.marks.delete(g); }
    for (const g of this.list) {
      if (this.marks.has(g)) continue;
      const mesh = new THREE.Mesh(graveModel(), propMaterial());
      // Each grave turns its own way, but always the same way for the same place.
      mesh.position.copy(g.pos);
      mesh.rotation.y = ((Math.floor(g.pos.x) * 73 + Math.floor(g.pos.z) * 151) % 628) / 100;
      mesh.updateMatrixWorld();
      this.ctx.scene.add(mesh);
      this.marks.set(g, { mesh, lantern: new THREE.Vector3(...GRAVE_LANTERN).applyMatrix4(mesh.matrixWorld), light: 0 });
    }
  }

  serialize(): SavedGrave[] { return this.list.map((g) => ({ at: [g.pos.x, g.pos.y, g.pos.z], ash: g.ash, items: g.items.map((s) => ({ ...s })) })); }
  restore(saved: readonly SavedGrave[]) {
    this.list.length = 0;
    for (const g of saved) this.list.push({ pos: new THREE.Vector3(...g.at), ash: g.ash, items: g.items });
    this.dirty = true;
  }
}
