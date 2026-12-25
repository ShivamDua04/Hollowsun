import * as THREE from 'three';
import type { World } from './world';
import * as B from './blocks';
import { clamp, lerp } from './noise';

export interface MoveInput {
  forward: number; strafe: number; jump: boolean; sneak: boolean; sprint: boolean;
}

const HALF = 0.3, HEIGHT = 1.8, SNEAK_HEIGHT = 1.5;
const GRAVITY = 29, JUMP = 8.6;
const WALK = 4.5, SPRINT = 6.6, SNEAK = 1.7, SWIM = 3.2, FLY = 11, FLY_FAST = 24;
const STEP = 1 / 120;

/** First-person body: collision, walking, swimming and flying. `pos` is at the feet. */
export class Player {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  inWater = false;
  headInWater = false;
  flying = false;
  sneaking = false;
  sprinting = false;
  autoJump = false;
  canFly = false;
  /** Multiplies ground speed (stats, slows, casting). */
  speedScale = 1;
  gravityScale = 1;
  /** Extra jumps allowed in the air. */
  airJumps = 1;
  /** While above 0 the legs have little grip, so pushes and dashes carry. */
  slide = 0;
  /** Distance walked, which drives footsteps, view bobbing and leg swing. */
  stride = 0;
  /** 0..1, how much the player is walking right now. */
  walkAmount = 0;
  eyeHeight = 1.62;
  /** Camera dip after landing. */
  dip = 0;
  onLand: (speed: number) => void = () => {};
  onJump: () => void = () => {};
  onSplash: (speed: number) => void = () => {};
  onStep: () => void = () => {};

  private jumpsUsed = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private lastStep = 0;

  constructor(private world: World) {}

  get height() { return this.sneaking ? SNEAK_HEIGHT : HEIGHT; }

  eye(out: THREE.Vector3) { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }

  look(dx: number, dy: number, sensitivity: number) {
    this.yaw -= dx * sensitivity;
    this.pitch = clamp(this.pitch - dy * sensitivity, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
  }

  pressJump() { this.jumpBuffer = 0.12; }

  /** Pushes the player. `hold` is how long the push resists being steered away. */
  impulse(v: THREE.Vector3, hold = 0.2) {
    this.vel.add(v);
    this.slide = Math.max(this.slide, hold);
    if (v.y > 0) this.onGround = false;
  }

  update(dt: number, input: MoveInput) {
    // Wait for the ground to load rather than falling through it.
    if (this.world.get(Math.floor(this.pos.x), clamp(Math.floor(this.pos.y), 0, 127), Math.floor(this.pos.z)) < 0) return;
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= STEP) this.step(Math.min(left, STEP), input);

    const target = this.sneaking ? 1.32 : 1.62;
    this.eyeHeight = lerp(this.eyeHeight, target, 1 - Math.exp(-dt * 16));
    this.dip = lerp(this.dip, 0, 1 - Math.exp(-dt * 9));
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const walking = this.onGround && speed > 0.4 ? Math.min(1, speed / WALK) : 0;
    this.walkAmount = lerp(this.walkAmount, walking, 1 - Math.exp(-dt * 10));
  }

  private step(dt: number, input: MoveInput) {
    this.updateWater();
    const wantSneak = input.sneak && !this.flying && !this.inWater;
    if (wantSneak) this.sneaking = true;
    else if (this.sneaking && !this.collides(this.pos.x, this.pos.y, this.pos.z, HEIGHT)) this.sneaking = false;

    // Direction of travel in world space
    const len = Math.hypot(input.forward, input.strafe) || 1;
    const f = input.forward / len, s = input.strafe / len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = -sin * f + cos * s, wz = -cos * f - sin * s;
    const moving = input.forward !== 0 || input.strafe !== 0;
    this.sprinting = input.sprint && input.forward > 0 && !this.sneaking;

    const swimming = this.inWater && !this.flying;
    const speed = this.flying ? (this.sprinting ? FLY_FAST : FLY)
      : swimming ? SWIM * (this.sprinting ? 1.5 : 1)
        : (this.sneaking ? SNEAK : this.sprinting ? SPRINT : WALK) * this.speedScale;
    this.slide = Math.max(0, this.slide - dt);
    const grip = this.slide > 0 ? 0.6 : this.flying ? 7 : swimming ? 5 : this.onGround ? 16 : moving ? 4.5 : 1.2;
    const k = 1 - Math.exp(-grip * dt);
    this.vel.x += ((moving ? wx * speed : 0) - this.vel.x) * k;
    this.vel.z += ((moving ? wz * speed : 0) - this.vel.z) * k;

    this.coyote = this.onGround ? 0.09 : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.flying) {
      const v = (input.jump ? 1 : 0) - (input.sneak ? 1 : 0);
      this.vel.y += (v * (this.sprinting ? 16 : 9) - this.vel.y) * (1 - Math.exp(-9 * dt));
    } else if (swimming) {
      const v = input.jump ? 3.6 : input.sneak ? -3.6 : -1.1;
      this.vel.y += (v - this.vel.y) * (1 - Math.exp(-4.5 * dt));
    } else {
      this.vel.y = Math.max(-58, this.vel.y - GRAVITY * this.gravityScale * dt);
      if (this.onGround) this.jumpsUsed = 0;
      if ((this.jumpBuffer > 0 || input.jump) && this.coyote > 0) this.jump();
      else if (this.jumpBuffer > 0 && this.jumpsUsed < this.airJumps && this.coyote <= 0) { this.jumpsUsed++; this.jump(); }
    }
    this.move(dt, moving, wx, wz);
  }

  private jump() {
    this.vel.y = JUMP;
    this.coyote = this.jumpBuffer = 0;
    this.onGround = false;
    this.onJump();
  }

  private move(dt: number, moving: boolean, wx: number, wz: number) {
    const p = this.pos, h = this.height;
    const wasOnGround = this.onGround;

    // Vertical
    const fall = this.vel.y;
    const ny = p.y + fall * dt;
    this.onGround = false;
    if (this.collides(p.x, ny, p.z, h)) {
      if (fall < 0) {
        p.y = Math.floor(ny) + 1;
        // Tiny overlaps can leave the feet a hair inside the next block.
        if (this.collides(p.x, p.y, p.z, h)) p.y = Math.round(p.y);
        this.onGround = true;
        if (!wasOnGround && fall < -5) { this.dip = Math.min(0.28, -fall * 0.014); this.onLand(-fall); }
        if (this.flying) this.flying = false;
      } else {
        p.y = Math.max(p.y, Math.floor(ny + h) - h - 1e-4);
      }
      this.vel.y = 0;
    } else p.y = ny;

    // Sneaking stops you from stepping off an edge.
    const guard = this.sneaking && wasOnGround && this.onGround;
    const safe = (x: number, z: number) => !guard || this.collides(x, p.y - 0.6, z, 0.5);

    let blocked = false;
    const nx = p.x + this.vel.x * dt;
    if (this.collides(nx, p.y, p.z, h)) {
      p.x = this.vel.x > 0 ? Math.max(p.x, Math.floor(nx + HALF) - HALF - 1e-4) : Math.min(p.x, Math.floor(nx - HALF) + 1 + HALF + 1e-4);
      this.vel.x = 0; blocked = true;
    } else if (safe(nx, p.z)) p.x = nx; else this.vel.x = 0;

    const nz = p.z + this.vel.z * dt;
    if (this.collides(p.x, p.y, nz, h)) {
      p.z = this.vel.z > 0 ? Math.max(p.z, Math.floor(nz + HALF) - HALF - 1e-4) : Math.min(p.z, Math.floor(nz - HALF) + 1 + HALF + 1e-4);
      this.vel.z = 0; blocked = true;
    } else if (safe(p.x, nz)) p.z = nz; else this.vel.z = 0;

    if (blocked && moving) {
      const ax = p.x + wx * 0.45, az = p.z + wz * 0.45;
      const clear = !this.collides(p.x, p.y + 1.02, p.z, h) && !this.collides(ax, p.y + 1.02, az, h);
      // Climb out of water onto the bank, or hop up single blocks if auto-jump is on.
      if (clear && this.inWater && !this.flying && this.vel.y > -1) this.vel.y = Math.max(this.vel.y, 6.2);
      else if (clear && this.autoJump && this.onGround && !this.sneaking) this.jump();
    }

    if (this.onGround) {
      this.stride += Math.hypot(this.vel.x, this.vel.z) * dt;
      if (this.stride - this.lastStep > (this.sprinting ? 2.5 : 1.95)) {
        this.lastStep = this.stride;
        if (!this.sneaking) this.onStep();
      }
    }
    if (p.y < -20) { p.y = 125; this.vel.set(0, 0, 0); }
  }

  private updateWater() {
    const x = Math.floor(this.pos.x), z = Math.floor(this.pos.z);
    const wet = (y: number) => B.waterLevel(this.world.get(x, Math.floor(y), z)) > 0;
    const was = this.inWater;
    this.inWater = wet(this.pos.y + 0.45);
    if (this.inWater && !was && this.vel.y < -4) this.onSplash(-this.vel.y);
    const eye = this.pos.y + this.eyeHeight;
    this.headInWater = wet(eye) && (wet(eye + 0.13) || eye % 1 < 0.87);
  }

  collides(x: number, y: number, z: number, h: number): boolean {
    const x0 = Math.floor(x - HALF), x1 = Math.floor(x + HALF);
    const y0 = Math.floor(y), y1 = Math.floor(y + h);
    const z0 = Math.floor(z - HALF), z1 = Math.floor(z + HALF);
    for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++) {
      if (this.world.isSolid(bx, by, bz)) return true;
    }
    return false;
  }

  /** True if a block placed at this cell would overlap the body. */
  overlapsCell(x: number, y: number, z: number): boolean {
    const p = this.pos, e = 0.001;
    return x + 1 > p.x - HALF + e && x < p.x + HALF - e && z + 1 > p.z - HALF + e && z < p.z + HALF - e
      && y + 1 > p.y + e && y < p.y + this.height - e;
  }
}
