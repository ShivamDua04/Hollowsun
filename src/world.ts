import * as THREE from 'three';
import * as B from './blocks';
import { CH, CHUNK_VOLUME, CS, WorldGen, cellIndex } from './worldgen';
import { MAX_QUADS, UNITS, type MeshData } from './mesher';
import { cutoutDepthMaterial, cutoutMaterial, solidMaterial, waterMaterial } from './materials';
import type { Job, Result } from './worker';

const OFFSET = 1 << 20, SPAN = 1 << 21;
export const chunkKey = (cx: number, cz: number) => (cx + OFFSET) * SPAN + (cz + OFFSET);

export type Edits = Map<number, number>;

class Chunk {
  /** Height of the highest thing in it. */
  top = 0;
  blocks: Uint8Array | null = null;
  light: Uint8Array | null = null;
  requested = false;
  dirty = true;
  meshing = false;
  /** Part of a recent player edit: meshed first and swapped in together with its neighbours. */
  urgent = false;
  hasMesh = false;
  meshes: THREE.Mesh[] = [];
  constructor(readonly cx: number, readonly cz: number, readonly key: number) {}
}

/** Every quad uses the same index pattern, so all chunks share one buffer. */
const sharedIndex = (() => {
  const a = new Uint32Array(MAX_QUADS * 6);
  for (let q = 0, i = 0, v = 0; q < MAX_QUADS; q++, i += 6, v += 4) a.set([v, v + 1, v + 2, v, v + 2, v + 3], i);
  return new THREE.BufferAttribute(a, 1);
})();

export class World {
  readonly group = new THREE.Group();
  readonly gen: WorldGen;
  radius = 10;
  private chunks = new Map<number, Chunk>();
  private workers: { w: Worker; busy: number }[] = [];
  private spare: Uint8Array<ArrayBuffer>[] = [];
  private spiral: [number, number][] = [];
  private spiralRadius = -1;
  private inbox: Extract<Result, { type: 'mesh' }>[] = [];
  private heldSince = 0;
  /** Called after any block changes, with world coordinates. */
  onChange: (x: number, y: number, z: number) => void = () => {};
  /** Called with the key of a chunk whose saved edits changed. */
  onEdit: (chunk: number) => void = () => {};

  constructor(readonly seed: number, readonly edits: Map<number, Edits>) {
    this.gen = new WorldGen(seed);
    const n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      const slot = { w, busy: 0 };
      w.onmessage = (e: MessageEvent<Result>) => { slot.busy--; this.receive(e.data); };
      w.onerror = (e) => console.error('World worker failed:', e.message);
      w.postMessage({ type: 'init', seed } satisfies Job);
      this.workers.push(slot);
    }
  }

  // --- Block access -------------------------------------------------------

  private find(x: number, z: number) { return this.chunks.get(chunkKey(x >> 4, z >> 4)); }

  /** Block id, or -1 where the world is not loaded yet. */
  get(x: number, y: number, z: number): number {
    if (y < 0) return B.BEDROCK;
    if (y >= CH) return B.AIR;
    const c = this.find(x, z);
    return c?.blocks ? c.blocks[cellIndex(x & 15, y, z & 15)] : -1;
  }

  isSolid(x: number, y: number, z: number): boolean {
    const id = this.get(x, y, z);
    return id < 0 || B.SOLID[id] === 1;
  }

  /** Light at a cell as [sky, lamp], each 0..1. */
  lightAt(x: number, y: number, z: number): [number, number] {
    if (y >= CH) return [1, 0];
    const c = this.find(x, z);
    if (!c?.light || y < 0) return [1, 0];
    const v = c.light[cellIndex(x & 15, y, z & 15)];
    return [(v >> 4) / 15, (v & 15) / 15];
  }

  set(x: number, y: number, z: number, id: number): boolean {
    const c = this.write(x, y, z, id);
    if (!c) return false;
    this.touch(c, x & 15, z & 15);
    this.onChange(x, y, z);
    return true;
  }

  /** Changes many blocks at once (craters, slashes, arena effects). Much cheaper than calling `set` in a loop. */
  setMany(cells: Iterable<[x: number, y: number, z: number, id: number]>): number {
    const touched = new Map<Chunk, boolean[]>(), changed: [number, number, number][] = [];
    for (const [x, y, z, id] of cells) {
      const c = this.write(x, y, z, id);
      if (!c) continue;
      changed.push([x, y, z]);
      let edges = touched.get(c);
      if (!edges) touched.set(c, (edges = [false, false, false, false]));
      const lx = x & 15, lz = z & 15;
      if (lx === 0) edges[0] = true; else if (lx === 15) edges[1] = true;
      if (lz === 0) edges[2] = true; else if (lz === 15) edges[3] = true;
    }
    for (const [c, [w, e, n, s]] of touched) {
      this.touch(c, 8, 8);
      for (const [hit, lx, lz] of [[w, 0, 8], [e, 15, 8], [n, 8, 0], [s, 8, 15], [w && n, 0, 0], [e && n, 15, 0], [w && s, 0, 15], [e && s, 15, 15]] as [boolean, number, number][]) {
        if (hit) this.touch(c, lx, lz);
      }
    }
    // Only the rim of a big change can disturb water, sand or plants.
    for (const [x, y, z] of changed) {
      if (this.get(x, y + 1, z) > 0 || this.get(x + 1, y, z) > 0 || this.get(x - 1, y, z) > 0 || this.get(x, y, z + 1) > 0 || this.get(x, y, z - 1) > 0) this.onChange(x, y, z);
    }
    return changed.length;
  }

  private write(x: number, y: number, z: number, id: number): Chunk | null {
    if (y < 0 || y >= CH) return null;
    const c = this.find(x, z);
    if (!c?.blocks) return null;
    const i = cellIndex(x & 15, y, z & 15);
    if (c.blocks[i] === id) return null;
    c.blocks[i] = id;
    let e = this.edits.get(c.key);
    if (!e) this.edits.set(c.key, (e = new Map()));
    e.set(i, id);
    this.onEdit(c.key);
    return c;
  }

  /** Light reaches 15 blocks, so all neighbours may change. Those touching the block are redrawn first. */
  private touch(c: Chunk, lx: number, lz: number) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = this.chunks.get(chunkKey(c.cx + dx, c.cz + dz));
        if (!n?.blocks) continue;
        n.dirty = true;
        if ((dx === 0 || (dx < 0 ? lx === 0 : lx === 15)) && (dz === 0 || (dz < 0 ? lz === 0 : lz === 15))) n.urgent = true;
      }
    }
  }

  topSolid(x: number, z: number): number {
    for (let y = CH - 1; y > 0; y--) if (this.isSolid(x, y, z)) return y;
    return 0;
  }

  /** Chunk coordinates that have terrain, for spawning things at markers. */
  *loaded(): Iterable<[cx: number, cz: number]> { for (const c of this.chunks.values()) if (c.hasMesh) yield [c.cx, c.cz]; }

  isReady(x: number, z: number): boolean { return !!this.find(x, z)?.hasMesh; }

  /** Share of chunks near a point that are ready to draw, 0..1. */
  progress(x: number, z: number, radius: number): number {
    let ready = 0, total = 0;
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        total++;
        if (this.chunks.get(chunkKey((x >> 4) + dx, (z >> 4) + dz))?.hasMesh) ready++;
      }
    }
    return ready / total;
  }

  stats() { return { chunks: this.chunks.size, busy: this.workers.reduce((a, w) => a + w.busy, 0) }; }

  // --- Streaming ----------------------------------------------------------

  update(px: number, pz: number) {
    const pcx = Math.floor(px) >> 4, pcz = Math.floor(pz) >> 4;
    if (this.spiralRadius !== this.radius) this.buildSpiral();
    this.applyResults();

    for (const c of this.chunks.values()) {
      if (c.urgent && c.dirty && !c.meshing) this.tryMesh(c, 4);
    }
    const genRadius = (this.radius + 1.5) ** 2, meshRadius = this.radius ** 2;
    for (const [dx, dz] of this.spiral) {
      if (!this.freeWorker(2)) break;
      const d = dx * dx + dz * dz;
      const cx = pcx + dx, cz = pcz + dz, key = chunkKey(cx, cz);
      let c = this.chunks.get(key);
      if (!c) this.chunks.set(key, (c = new Chunk(cx, cz, key)));
      if (!c.requested && d <= genRadius) {
        c.requested = true;
        this.send(this.freeWorker(2)!, { type: 'gen', cx, cz }, []);
      } else if (c.blocks && c.dirty && !c.meshing && d <= meshRadius) this.tryMesh(c, 2);
    }
    this.unload(pcx, pcz);
  }

  private buildSpiral() {
    this.spiralRadius = this.radius;
    this.spiral = [];
    const r = this.radius + 2;
    for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= (this.radius + 1.5) ** 2) this.spiral.push([x, z]);
    this.spiral.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  }

  private freeWorker(limit: number) {
    let best = this.workers[0];
    for (const w of this.workers) if (w.busy < best.busy) best = w;
    return best.busy < limit ? best : null;
  }

  private send(slot: { w: Worker; busy: number }, job: Job, transfer: Transferable[]) {
    slot.busy++;
    slot.w.postMessage(job, transfer);
  }

  private tryMesh(c: Chunk, limit: number) {
    const slot = this.freeWorker(limit);
    if (!slot) return;
    const around: Uint8Array[] = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = this.chunks.get(chunkKey(c.cx + dx, c.cz + dz));
        if (!n?.blocks) return;
        around.push(n.blocks);
      }
    }
    const buf = this.spare.pop() ?? new Uint8Array(CHUNK_VOLUME * 9);
    around.forEach((b, i) => buf.set(b, i * CHUNK_VOLUME));
    c.dirty = false;
    c.meshing = true;
    this.send(slot, { type: 'mesh', cx: c.cx, cz: c.cz, chunks: buf }, [buf.buffer]);
  }

  private receive(r: Result) {
    if (r.type === 'gen') {
      const c = this.chunks.get(chunkKey(r.cx, r.cz));
      if (!c) return;
      const e = this.edits.get(c.key);
      if (e) for (const [i, id] of e) r.blocks[i] = id;
      c.blocks = r.blocks;
    } else {
      if (this.spare.length < 16) this.spare.push(r.chunks);
      const c = this.chunks.get(chunkKey(r.cx, r.cz));
      if (!c) return;
      c.meshing = false;
      this.inbox.push(r);
    }
  }

  private applyResults() {
    if (!this.inbox.length) { this.heldSince = 0; return; }
    // Swap edited neighbours in the same frame, or a hole flashes at the chunk border.
    const now = performance.now();
    let waiting = false;
    for (const c of this.chunks.values()) if (c.urgent && (c.meshing || c.dirty)) { waiting = true; break; }
    if (waiting && !this.heldSince) this.heldSince = now;
    if (!waiting) this.heldSince = 0;
    const hold = waiting && now - this.heldSince < 120;

    const later: typeof this.inbox = [];
    let budget = 5;
    for (const r of this.inbox) {
      const c = this.chunks.get(chunkKey(r.cx, r.cz));
      if (!c) continue;
      if (c.urgent ? hold : budget <= 0) { later.push(r); continue; }
      if (!c.urgent) budget--;
      this.applyMesh(c, r);
    }
    this.inbox = later;
  }

  private applyMesh(c: Chunk, r: Extract<Result, { type: 'mesh' }>) {
    this.clearMeshes(c);
    c.light = r.light;
    c.top = r.top + 2;
    c.hasMesh = true;
    if (!c.dirty && !c.meshing) c.urgent = false;
    const add = (d: MeshData | null, mat: THREE.Material, near = 0) => {
      if (!d) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.position, 4));
      g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 4, true));
      g.setAttribute('aTex', new THREE.BufferAttribute(d.tex, 4));
      g.setAttribute('aLight', new THREE.BufferAttribute(d.light, 4, true));
      g.setAttribute('aTint', new THREE.BufferAttribute(d.tint, 4, true));
      g.setIndex(sharedIndex);
      g.setDrawRange(0, d.quads * 6);
      const h = (r.top + 2) * UNITS, half = (CS * UNITS) / 2;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(half, h / 2, half), Math.hypot(half, h / 2, half) + UNITS);
      const m = new THREE.Mesh(g, mat);
      m.position.set(c.cx * CS, 0, c.cz * CS);
      m.scale.setScalar(1 / UNITS);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      m.receiveShadow = true;
      m.castShadow = false; // see cull()
      m.userData = { quads: d.quads, fixed: d.fixed, lit: d.quads * 6, shaded: d.quads * 6, near } satisfies Drawn;
      if (mat === cutoutMaterial) {
        m.customDepthMaterial = cutoutDepthMaterial;
        m.onBeforeShadow = () => { g.setDrawRange(0, (m.userData as Drawn).shaded); };
        m.onAfterShadow = () => { g.setDrawRange(0, (m.userData as Drawn).lit); };
      }
      if (mat === waterMaterial) m.renderOrder = 2;
      this.group.add(m);
      c.meshes.push(m);
    };
    add(r.solid, solidMaterial);
    add(r.cutout, cutoutMaterial);
    add(r.water, waterMaterial);
    add(r.deep, solidMaterial, DEEP_RANGE);
    add(r.inner, cutoutMaterial, INNER_RANGE);
  }

  /**
   * Trims what is drawn, once per frame. Only chunks inside the light's box cast shadows, tested as boxes because the
   * bounding spheres of tall chunks reach far outside it. Fields of plants thin out with distance.
   */
  cull(eye: THREE.Vector3, light: THREE.DirectionalLight) {
    const cam = light.shadow.camera, span = cam.right;
    _dir.subVectors(light.position, light.target.position).normalize();
    _right.crossVectors(_up.set(0, 1, 0), _dir).normalize(); _up.crossVectors(_dir, _right);
    const reach = light.position.distanceTo(light.target.position), half = CS / 2;
    const buried = this.lightAt(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z))[0] < 0.3;
    for (const c of this.chunks.values()) {
      if (!c.meshes.length) continue;
      const tall = c.top / 2;
      _to.set(c.cx * CS + half, tall, c.cz * CS + half).sub(light.target.position);
      const inside = (axis: THREE.Vector3, low: number, high: number) => {
        const d = _to.dot(axis), r = half * (Math.abs(axis.x) + Math.abs(axis.z)) + tall * Math.abs(axis.y);
        return d + r > low && d - r < high;
      };
      const casts = inside(_right, -span, span) && inside(_up, -span, span) && inside(_dir, reach - cam.far, reach);
      const far = Math.max(0, Math.hypot(c.cx * CS + half - eye.x, c.cz * CS + half - eye.z) - half);
      const keep = far < 40 ? 1 : far < 80 ? 0.6 : far < 120 ? 0.35 : 0.2;
      for (const m of c.meshes) {
        if (m.material === waterMaterial) continue;
        const d = m.userData as Drawn;
        // Without sky light there is no eclipse light either, so these never need to cast shadows.
        if (d.near) { m.visible = far < d.near * (buried && d.near === DEEP_RANGE ? 2 : 1); continue; }
        m.castShadow = casts;
        if (d.quads === d.fixed) continue;
        d.lit = Math.round(d.fixed + (d.quads - d.fixed) * keep) * 6;
        d.shaded = (far < 24 ? d.quads : d.fixed) * 6;
        m.geometry.setDrawRange(0, d.lit);
      }
    }
  }

  private clearMeshes(c: Chunk) {
    for (const m of c.meshes) {
      this.group.remove(m);
      m.geometry.setIndex(null); // the index is shared, so it must outlive this geometry
      m.geometry.dispose();
    }
    c.meshes = [];
  }

  private unload(pcx: number, pcz: number) {
    const limit = (this.radius + 3.5) ** 2;
    for (const c of this.chunks.values()) {
      if ((c.cx - pcx) ** 2 + (c.cz - pcz) ** 2 > limit) {
        this.clearMeshes(c);
        this.chunks.delete(c.key);
      }
    }
  }

  dispose() {
    for (const { w } of this.workers) w.terminate();
    for (const c of this.chunks.values()) this.clearMeshes(c);
    this.chunks.clear();
    this.group.removeFromParent();
  }
}

/** How many quads a chunk mesh has, and how many indices are drawn in the view and in the shadow map. */
interface Drawn { quads: number; fixed: number; lit: number; shaded: number; near: number }
/** How far away unlit caves and the insides of canopies are drawn, in blocks. Caves are seen twice as far from within. */
const DEEP_RANGE = 64, INNER_RANGE = 36;
const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _to = new THREE.Vector3();
