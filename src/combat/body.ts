import * as THREE from 'three';
import type { World } from '../world';

export const HALF = 0.3, HEIGHT = 1.8, LOW_HEIGHT = 1.5;
/** Longest distance moved between two collision tests. Shorter than half a body, so nothing can be skipped. */
const MAX_MOVE = 0.28;
const EPS = 1e-4;

/** A box standing on `pos` that moves through blocks one axis at a time. */
export class Body {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  height = HEIGHT;
  /** Direction out of the wall that stopped the last move, or 0. */
  readonly wall = new THREE.Vector2();

  constructor(protected world: World) {}

  collides(x: number, y: number, z: number, h: number): boolean {
    const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF);
    const y0 = Math.floor(y), y1 = Math.floor(y + h);
    const z0 = Math.floor(z - HALF), z1 = Math.floor(z + HALF);
    for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++) {
      if (this.world.isSolid(bx, by, bz)) return true;
    }
    return false;
  }

  /** How many equal parts a move of `dt` seconds must be cut into to stay safe at the current speed. */
  protected partsFor(dt: number) {
    return Math.max(1, Math.ceil((Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt) / MAX_MOVE));
  }

  /** Moves sideways up to the first wall. Returns true if one was hit; `wall` then points away from it. */
  protected slideTo(nx: number, nz: number, safe: (x: number, z: number) => boolean): boolean {
    const p = this.pos, h = this.height;
    this.wall.set(0, 0);
    if (nx !== p.x) {
      if (this.collides(nx, p.y, p.z, h)) {
        const right = nx > p.x;
        p.x = right ? Math.max(p.x, Math.floor(nx + HALF) - HALF - EPS) : Math.min(p.x, Math.floor(nx - HALF) + 1 + HALF + EPS);
        this.wall.x = right ? -1 : 1;
      } else if (safe(nx, p.z)) p.x = nx; else this.vel.x = 0;
    }
    if (nz !== p.z) {
      if (this.collides(p.x, p.y, nz, h)) {
        const right = nz > p.z;
        p.z = right ? Math.max(p.z, Math.floor(nz + HALF) - HALF - EPS) : Math.min(p.z, Math.floor(nz - HALF) + 1 + HALF + EPS);
        this.wall.y = right ? -1 : 1;
      } else if (safe(p.x, nz)) p.z = nz; else this.vel.z = 0;
    }
    return this.wall.x !== 0 || this.wall.y !== 0;
  }

  /** Moves a little without touching velocity, stopping at walls. Used to keep bodies apart. */
  nudge(dx: number, dz: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / MAX_MOVE));
    for (let i = 0; i < n; i++) this.slideTo(this.pos.x + dx / n, this.pos.z + dz / n, always);
  }

  /** True if any cell the body touches has not loaded, so a collision says nothing about real walls. */
  private touchesUnloaded() {
    const p = this.pos, y = Math.min(127, Math.max(0, Math.floor(p.y)));
    for (const x of [p.x - HALF, p.x + HALF]) for (const z of [p.z - HALF, p.z + HALF]) if (this.world.get(Math.floor(x), y, Math.floor(z)) < 0) return true;
    return false;
  }

  /** If blocks appeared inside the body (or it was put into them), moves it to the closest free spot. */
  protected unstick(): boolean {
    const p = this.pos, h = this.height;
    if (!this.collides(p.x, p.y, p.z, h) || this.touchesUnloaded()) return false;
    for (let r = 0.2; r <= 1.4; r += 0.2) for (const [x, y, z] of NEAR) {
      if (!this.collides(p.x + x * r, p.y + y * r, p.z + z * r, h)) { p.set(p.x + x * r, p.y + y * r, p.z + z * r); return true; }
    }
    for (let y = Math.floor(p.y) + 1; y < 130; y++) if (!this.collides(p.x, y, p.z, h)) { p.y = y; return true; }
    return false;
  }
}

const NEAR = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, -1, 0]] as const;
export const always = () => true;
