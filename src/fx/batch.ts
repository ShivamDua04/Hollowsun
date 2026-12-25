import * as THREE from 'three';
import { shared } from '../materials';
import { NOISE, OUTPUT } from './glsl';

export const STRIDE = 20;
export type Clock = { value: number };

export interface BatchOptions {
  geometry: THREE.BufferGeometry;
  capacity: number;
  /** Must define `void place()` and set gl_Position. `t` is 0..1 over the life, `age` is seconds. */
  vertex: string;
  /** Must define `vec4 shade()` returning premultiplied colour. */
  fragment: string;
  order: number;
  depthWrite?: boolean;
  side?: THREE.Side;
}

/** Blending that lets one material mix glowing light and covering ink. */
export const PREMULTIPLIED = {
  transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/**
 * One draw call for every effect of a kind. Each instance is 20 floats written once at birth, and the
 * shader animates it from there, so a live effect costs no work on the main thread.
 *
 * iA = position, birth | iB = direction or second point, life | iC = linear colour, seed | iP, iQ = parameters
 */
export class Batch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly data: Float32Array;
  private buffer: THREE.InstancedInterleavedBuffer;
  private death: Float32Array;
  private version: Uint32Array;
  private next = 0;
  private used = 0;
  private lastDeath = 0;

  constructor(private clock: Clock, private o: BatchOptions) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = o.geometry.index;
    for (const k of Object.keys(o.geometry.attributes)) g.setAttribute(k, o.geometry.attributes[k]);
    this.data = new Float32Array(o.capacity * STRIDE);
    this.death = new Float32Array(o.capacity);
    this.version = new Uint32Array(o.capacity);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iP', 'iQ'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      ...PREMULTIPLIED, depthWrite: o.depthWrite ?? false, side: o.side ?? THREE.DoubleSide,
      uniforms: { uClock: clock, uSkyLight: shared.uSkyLight, uSunDir: shared.uSunDir, uTiles: shared.uTiles },
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB, iC, iP, iQ;
        uniform float uClock;
        varying float vT, vAge; varying vec4 vC;
        float t, age;
        ${NOISE}
        ${o.vertex}
        void main() {
          age = uClock - iA.w; t = age / iB.w;
          vT = t; vAge = age; vC = iC;
          if (t < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
          place();
        }`,
      fragmentShader: /* glsl */ `
        uniform float uClock; uniform vec3 uSkyLight, uSunDir;
        varying float vT, vAge; varying vec4 vC;
        ${NOISE}
        ${o.fragment}
        void main() { gl_FragColor = shade(); ${OUTPUT} }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = o.order;
  }

  /** Reserves an instance and returns its offset into `data`. The caller fills everything but [3] and [7]. */
  alloc(life: number, delay = 0): number {
    const n = this.o.capacity, now = this.clock.value;
    let i = this.next;
    for (let k = 0; k < 12 && this.death[i] > now; k++) i = (i + 1) % n;
    this.next = (i + 1) % n;
    this.used = Math.max(this.used, i + 1);
    this.version[i]++;
    this.data[i * STRIDE + 3] = now + delay;
    this.data[i * STRIDE + 7] = life;
    this.death[i] = now + delay + life;
    this.lastDeath = Math.max(this.lastDeath, this.death[i]);
    this.dirty(i);
    return i * STRIDE;
  }

  /** Writes a whole instance. */
  add(life: number, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Color, p: readonly number[] = NONE, q: readonly number[] = NONE, delay = 0): Handle {
    const o = this.alloc(life, delay), d = this.data;
    d[o] = a.x; d[o + 1] = a.y; d[o + 2] = a.z;
    d[o + 4] = b.x; d[o + 5] = b.y; d[o + 6] = b.z;
    d[o + 8] = c.r; d[o + 9] = c.g; d[o + 10] = c.b; d[o + 11] = Math.random();
    for (let k = 0; k < 4; k++) { d[o + 12 + k] = p[k] ?? 0; d[o + 16 + k] = q[k] ?? 0; }
    const i = o / STRIDE;
    return new Handle(this, i, this.version[i]);
  }

  private dirty(i: number) {
    this.buffer.addUpdateRange(i * STRIDE, STRIDE);
    this.buffer.needsUpdate = true;
  }

  owns(i: number, version: number) { return this.version[i] === version && this.death[i] > this.clock.value; }

  /** Marks an edited instance for upload. With `phase`, its life is pinned at that fraction for this frame. */
  touch(i: number, phase?: number) {
    if (phase !== undefined) {
      const life = this.data[i * STRIDE + 7];
      this.data[i * STRIDE + 3] = this.clock.value - phase * life;
      this.death[i] = this.clock.value + (1 - phase) * life;
      this.lastDeath = Math.max(this.lastDeath, this.death[i]);
    }
    this.dirty(i);
  }

  kill(i: number) {
    this.death[i] = 0; this.data[i * STRIDE + 7] = 1e-4; this.dirty(i);
    // Holding an effect moves its end, so the latest one has to be found again.
    this.lastDeath = 0;
    for (const d of this.death) if (d > this.lastDeath) this.lastDeath = d;
  }

  get busy() { return this.lastDeath > this.clock.value; }

  /** `warm` keeps an empty batch drawing so its shader is compiled before the first fight. */
  sync(warm: boolean) {
    if (!this.busy) { this.used = this.next = 0; this.lastDeath = 0; }
    this.mesh.geometry.instanceCount = this.used;
    this.mesh.visible = warm || this.used > 0;
  }

  /** Called when the clock is wound back to zero, which only happens while nothing is alive. */
  reset() { this.death.fill(0); this.lastDeath = 0; }
}
const NONE: readonly number[] = [];

/** A live effect that can still be moved, held in place in time, or ended. Safe to use after the effect is gone. */
export class Handle {
  constructor(private batch: Batch, private i: number, private version: number) {}
  get alive() { return this.batch.owns(this.i, this.version); }
  /** Writes parameters: 0 position, 4 direction or end point, 8 colour, 12 and 16 the effect's own. */
  set(offset: number, x: number, y?: number, z?: number, w?: number): this {
    if (!this.alive) return this;
    const d = this.batch.data, o = this.i * STRIDE + offset;
    d[o] = x;
    if (y !== undefined) d[o + 1] = y;
    if (z !== undefined) d[o + 2] = z;
    if (w !== undefined) d[o + 3] = w;
    this.batch.touch(this.i);
    return this;
  }
  move(p: THREE.Vector3) { return this.set(0, p.x, p.y, p.z); }
  aim(d: THREE.Vector3) { return this.set(4, d.x, d.y, d.z); }
  /** Pins the effect at a fraction of its life. Call every frame; it plays on once you stop. */
  hold(phase: number): this { if (this.alive) this.batch.touch(this.i, phase); return this; }
  kill() { if (this.alive) this.batch.kill(this.i); }
}
