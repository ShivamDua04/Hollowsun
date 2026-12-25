import * as THREE from 'three';
import { itemMaterial } from './materials';
import type { World } from './world';
import { BLOCKS, SOLID, type Block } from './blocks';

const MAX = 700;

export const isCutout = (b: Block) => b.shape !== 'cube' && b.shape !== 'liquid';
export const itemLayer = (b: Block, face: number) => b.faces[face] + (isCutout(b) ? 0.25 : 0);

/** Little textured squares that fly out of broken blocks. */
export class Debris {
  readonly mesh: THREE.Mesh;
  private pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private tile = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private next = 0;
  private live = false;

  constructor(private world: World) {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('position', q.getAttribute('position'));
    g.setAttribute('uv', q.getAttribute('uv'));
    g.setIndex(q.getIndex());
    g.setAttribute('iPos', this.pos);
    g.setAttribute('iTile', this.tile);
    g.setAttribute('iTint', this.tint);
    g.instanceCount = MAX;
    this.mesh = new THREE.Mesh(g, itemMaterial({ instanced: true }));
    this.mesh.frustumCulled = false;
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, id: number, tint: number[], size: number) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    const b = BLOCKS[id];
    const [sky, lamp] = this.world.lightAt(Math.floor(x), Math.floor(y), Math.floor(z));
    this.pos.setXYZW(i, x, y, z, size);
    this.tile.setXYZW(i, Math.random() * 0.75, Math.random() * 0.75, itemLayer(b, b.tint === 'grass' && b.shape === 'cube' ? 3 : 0), 0.35 + 0.65 * Math.max(sky, lamp));
    this.tint.setXYZ(i, tint[0], tint[1], tint[2]);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = 0.5 + Math.random() * 0.6;
    this.size[i] = size;
    this.live = true;
    this.tile.needsUpdate = this.tint.needsUpdate = true;
  }

  burst(x: number, y: number, z: number, id: number, tint: number[]) {
    const small = BLOCKS[id].shape === 'plant' || BLOCKS[id].shape === 'torch';
    for (let k = 0; k < (small ? 12 : 34); k++) {
      const a = Math.random(), b = Math.random(), c = Math.random();
      this.spawn(x + a, y + b * (small ? 0.6 : 1), z + c, (a - 0.5) * 4, b * 3.4 + 0.6, (c - 0.5) * 4, id, tint, 0.07 + Math.random() * 0.09);
    }
  }

  /** A few chips from the face being mined. */
  chip(p: THREE.Vector3, n: THREE.Vector3, id: number, tint: number[]) {
    for (let k = 0; k < 2; k++) {
      const j = () => (Math.random() - 0.5) * 0.7;
      this.spawn(p.x + n.x * 0.06 + (n.x ? 0 : j()), p.y + n.y * 0.06 + (n.y ? 0 : j()), p.z + n.z * 0.06 + (n.z ? 0 : j()),
        n.x * 1.6 + j() * 2, n.y * 1.6 + 1.3, n.z * 1.6 + j() * 2, id, tint, 0.05 + Math.random() * 0.05);
    }
  }

  update(dt: number) {
    if (!this.live) return;
    const p = this.pos.array as Float32Array, v = this.vel;
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { p[i * 4 + 3] = 0; continue; }
      any = true;
      v[i * 3 + 1] -= 17 * dt;
      for (let a = 0; a < 3; a++) {
        const old = p[i * 4 + a];
        p[i * 4 + a] += v[i * 3 + a] * dt;
        const id = this.world.get(Math.floor(p[i * 4]), Math.floor(p[i * 4 + 1]), Math.floor(p[i * 4 + 2]));
        if (id < 0 || SOLID[id]) {
          p[i * 4 + a] = old;
          if (a === 1) { v[i * 3] *= 0.7; v[i * 3 + 2] *= 0.7; }
          v[i * 3 + a] *= -0.15;
        }
      }
      p[i * 4 + 3] = this.size[i] * Math.min(1, this.life[i] * 4);
    }
    this.live = any;
    this.pos.needsUpdate = true;
  }
}
