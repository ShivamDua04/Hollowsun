import * as THREE from 'three';
import type { Ctx, Marker } from '../core/contract';
import { NOTES } from './script/lore';
import type { Note } from './types';

const PAPER = new THREE.PlaneGeometry(0.36, 0.48), SEAL = new THREE.PlaneGeometry(0.1, 0.1), PIN = new THREE.BoxGeometry(0.05, 0.9, 0.05);
const paper = new THREE.MeshBasicMaterial({ color: 0xc9b89a, side: THREE.DoubleSide }), seal = new THREE.MeshBasicMaterial({ color: 0xc4102a, side: THREE.DoubleSide }), pin = new THREE.MeshBasicMaterial({ color: 0x120d12 });
const REACH = 5; // chunks

/** Pages left at `lore` markers. Which note a page holds is decided when it is read, so nothing repeats. */
export class Pages {
  /** Marker id to note id. */
  readonly read = new Map<string, string>();
  private near = new Map<string, THREE.Object3D>();
  private chunks = new Map<string, Marker[]>();
  private clock = 0;

  constructor(private ctx: Ctx, private open: (n: Note) => void) {}

  get found(): Note[] { const ids = new Set(this.read.values()); return NOTES.filter((n) => ids.has(n.id)); }

  update(dt: number) {
    if ((this.clock -= dt) > 0) return;
    this.clock = 0.7;
    const { ctx } = this, p = ctx.player.pos, px = Math.floor(p.x) >> 4, pz = Math.floor(p.z) >> 4, keep = new Set<string>(), known = new Set(this.read.values()), loose = NOTES.some((n) => !n.fixed && !known.has(n.id));
    for (const [cx, cz] of ctx.world.loaded()) {
      if (Math.abs(cx - px) > REACH || Math.abs(cz - pz) > REACH) continue;
      const key = `${cx},${cz}`;
      let list = this.chunks.get(key);
      if (!list) this.chunks.set(key, (list = ctx.world.gen.structures.markersIn(cx, cz).filter((m) => m.kind === 'lore')));
      for (const m of list) if (!this.read.has(m.id) && (loose || NOTES.some((n) => n.fixed && n.id === m.type))) { keep.add(m.id); if (!this.near.has(m.id)) this.place(m); }
    }
    for (const [id, g] of this.near) if (!keep.has(id)) { g.removeFromParent(); this.near.delete(id); ctx.interactables.delete(`lore:${id}`); }
  }

  private place(m: Marker) {
    const g = new THREE.Group(), sheet = new THREE.Mesh(PAPER, paper), wax = new THREE.Mesh(SEAL, seal), post = new THREE.Mesh(PIN, pin), id = `lore:${m.id}`;
    post.position.y = 0.45; sheet.position.set(0, 0.82, -0.05); sheet.rotation.set(-0.16, 0, 0.07); wax.position.set(0.04, 0.68, -0.09);
    g.add(post, sheet, wax);
    g.position.set(m.x, m.y, m.z);
    g.rotation.y = m.yaw ?? 0;
    this.ctx.scene.add(g);
    this.near.set(m.id, g);
    this.ctx.interactables.set(id, { id, pos: g.position, radius: 2.2, prompt: 'Read what was left here', use: () => this.take(m) });
  }

  private take(m: Marker) {
    const known = new Set(this.read.values()), left = NOTES.filter((n) => !known.has(n.id)), where = `${m.site} ${m.type ?? ''}`;
    // Pages about a place turn up in that place first. The rest wait their turn in order.
    const n = left.find((x) => x.id === m.type) ?? left.find((x) => x.near?.some((k) => where.includes(k))) ?? left.find((x) => !x.near && !x.fixed) ?? left.find((x) => !x.fixed);
    if (!n) return;
    this.read.set(m.id, n.id);
    this.clock = 0;
    this.open(n);
  }
}
