import * as THREE from 'three';
import type { World } from './world';
import * as B from './blocks';
import { always, Body, HALF, HEIGHT, LOW_HEIGHT } from './combat/body';
import { clamp, lerp } from './noise';

export interface MoveInput {
  forward: number; strafe: number; jump: boolean; sneak: boolean; sprint: boolean;
}
export interface DashOptions {
  /** Ignores gravity while it lasts. */
  float?: boolean;
  /** Refuses to go over a drop of more than two blocks. */
  careful?: boolean;
  /** Speed kept when it ends. */
  exit?: number;
}
/** A chain from the chest to a fixed or moving point. It pulls, never pushes. */
export interface Tether {
  readonly at: THREE.Vector3;
  /** Longest the chain may be. Shorten it to reel in. */
  length: number;
  /** Pulled straight in: gravity barely matters and the keys do not swing. */
  zip: boolean;
}

const GRAVITY = 29, FALL_GRAVITY = 36, JUMP = 9;
const RUN = 5.4, SPRINT = 8.4, SNEAK = 2.2, SWIM = 4, FLY = 11, FLY_FAST = 24;
const GROUND_ACCEL = 78, GROUND_BRAKE = 62, AIR_ACCEL = 30, OVERSPEED_BRAKE = 26;
const SLIDE_SPEED = 11, SLIDE_TIME = 0.75;
const MAX_SPEED = 70, STEP = 1 / 120;
/** Highest ledge the hands can reach, measured from the feet. */
const REACH = 2.05;
/** Where a chain is fastened to the body, above the feet. */
export const CHEST = 1.05;
const PUMP = 8, TAUT = 11, REEL_MAX = 30;
const WALL_TIME = 1.15, WALL_SPEED = 8.2;
/** The hardest a cushioned landing is felt: just below where falls start to hurt. */
const SOFT_LANDING = 18;

/** The player's body: running, jumping, climbing, sliding, dashing, swimming and flying. `pos` is at the feet. */
export class Player extends Body {
  yaw = 0;
  pitch = 0;
  onGround = false;
  inWater = false;
  headInWater = false;
  flying = false;
  sneaking = false;
  sprinting = false;
  /** Low, fast slide out of a sprint. */
  sliding = false;
  /** Kept for the settings menu. Single blocks are always climbed smoothly. */
  autoJump = false;
  canFly = false;
  canSprint = true;
  /** Multiplies ground speed (stats, slows, casting). */
  speedScale = 1;
  /** Multiplies ground speed while attacking or guarding. Set by combat. */
  actionScale = 1;
  gravityScale = 1;
  /** Extra jumps allowed in the air. */
  airJumps = 1;
  /** Set by the grave chain while it holds. */
  tether: Tether | null = null;
  /** May run along walls (a skill). */
  wallRun = false;
  /** Above 0 while running along a wall. */
  wallRunning = 0;
  /** Camera lean away from the wall being run on, in radians. */
  lean = 0;
  /** While above 0 the legs have little grip, so pushes carry. */
  slide = 0;
  /** What the movement keys ask for: +y forward, +x right. */
  readonly wish = new THREE.Vector2();
  /** Distance walked, which drives footsteps, view bobbing and leg swing. */
  stride = 0;
  /** 0..1, how much the player is walking right now. */
  walkAmount = 0;
  eyeHeight = 1.62;
  /** Camera dip after landing. */
  dip = 0;
  /** Sees mouse movement first; returns true to keep it from turning the view. */
  lookFilter: ((dx: number, dy: number) => boolean) | null = null;
  onLand: (speed: number) => void = () => {};
  onJump: () => void = () => {};
  /** Also called for the jumps that start in the air. */
  onAirJump: () => void = () => {};
  onSplash: (speed: number) => void = () => {};
  onStep: () => void = () => {};

  private jumpsUsed = 0;
  private wallKicks = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private jumpHeld = false;
  private rising = false;
  private lastStep = 0;
  private sneakHeld = false;
  private slideLeft = 0;
  private slideRest = 0;
  private readonly slideDir = new THREE.Vector2();
  private climb = { y: 0, left: 0 };
  private descending = false;
  private mantle: { x: number; y: number; z: number; speed: number } | null = null;
  private dashing = { left: 0, total: 1, speed: 0, x: 0, z: 0, float: false, careful: false, exit: 0 };
  private hanging = { left: 0, scale: 1 };
  private wallLeft = WALL_TIME;
  /** While above 0 a landing is soft, whatever the height. */
  private cushion = 0;
  private readonly wallNormal = new THREE.Vector2();

  constructor(world: World) { super(world); }

  eye(out: THREE.Vector3) { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }

  look(dx: number, dy: number, sensitivity: number) {
    if (this.lookFilter?.(dx, dy)) return;
    this.yaw -= dx * sensitivity;
    this.pitch = clamp(this.pitch - dy * sensitivity, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
  }

  pressJump() { this.jumpBuffer = 0.14; }

  /** Pushes the player. `hold` is how long the push resists being steered away. */
  impulse(v: THREE.Vector3, hold = 0.2) {
    this.dashing.left = 0;
    this.mantle = null;
    this.vel.add(v);
    this.slide = Math.max(this.slide, hold);
    if (v.y > 0) this.leaveGround();
  }

  /** Moves at a set speed for a set time, ignoring the keys. */
  dash(dir: THREE.Vector3, speed: number, seconds: number, o: DashOptions = {}) {
    const len = Math.hypot(dir.x, dir.z) || 1;
    Object.assign(this.dashing, { left: seconds, total: seconds, speed, x: dir.x / len, z: dir.z / len, float: !!o.float, careful: !!o.careful, exit: o.exit ?? 0 });
    this.mantle = null;
    this.slideLeft = 0;
    if (o.float && this.vel.y < 0) this.vel.y = 0;
  }
  get inDash() { return this.dashing.left > 0; }
  stopDash() { this.dashing.left = 0; }

  /** Throws the player upwards, or down with a negative speed. */
  launch(vy: number) {
    this.vel.y = vy;
    this.dashing.left = 0;
    this.mantle = null;
    this.leaveGround();
  }
  /** Lands softly from any height for a while, as after letting go of the chain. */
  soften(seconds: number) { this.cushion = Math.max(this.cushion, seconds); }
  /** Gives back the jumps and wall kicks spent in the air. */
  refreshAir() { this.jumpsUsed = this.wallKicks = 0; this.wallLeft = WALL_TIME; }
  /** Falls more slowly for a moment, for fighting in the air. */
  hang(seconds: number, scale: number) { this.hanging.left = seconds; this.hanging.scale = scale; }
  /** Free height under the feet, up to `max`. */
  clearance(max: number): number {
    for (let d = 0; d < max; d += 0.5) if (this.collides(this.pos.x, this.pos.y - d - 0.5, this.pos.z, 0.4)) return d;
    return max;
  }

  private leaveGround() { this.onGround = false; this.coyote = 0; this.climb.left = 0; this.descending = false; }

  update(dt: number, input: MoveInput) {
    this.wish.set(input.strafe, input.forward);
    // Wait for the ground to load rather than falling through it.
    if (this.world.get(Math.floor(this.pos.x), clamp(Math.floor(this.pos.y), 0, 127), Math.floor(this.pos.z)) < 0) return;
    if (!Number.isFinite(this.vel.x + this.vel.y + this.vel.z)) this.vel.set(0, 0, 0);
    if (dt > 0 && this.unstick()) this.vel.set(0, 0, 0);
    this.jumpHeld = input.jump;
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= STEP) this.step(Math.min(left, STEP), input);

    this.eyeHeight = lerp(this.eyeHeight, this.sliding ? 1.05 : this.sneaking ? 1.32 : 1.62, 1 - Math.exp(-dt * 16));
    this.dip = lerp(this.dip, 0, 1 - Math.exp(-dt * 9));
    this.cushion = Math.max(0, this.cushion - dt);
    if (!this.wallRunning) this.lean = lerp(this.lean, 0, 1 - Math.exp(-dt * 8));
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const walking = this.onGround && !this.sliding && speed > 0.4 ? Math.min(1, speed / 4.5) : 0;
    this.walkAmount = lerp(this.walkAmount, walking, 1 - Math.exp(-dt * 12));
  }

  private step(dt: number, input: MoveInput) {
    this.updateWater();
    if (this.mantle) return this.pullUp(dt);

    const swimming = this.inWater && !this.flying;
    const moving = input.forward !== 0 || input.strafe !== 0;
    const len = Math.hypot(input.forward, input.strafe) || 1;
    const f = input.forward / len, s = input.strafe / len, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = -sin * f + cos * s, wz = -cos * f - sin * s;

    this.stance(dt, input, swimming, wx, wz);
    this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.slide = Math.max(0, this.slide - dt);
    this.hanging.left = Math.max(0, this.hanging.left - dt);
    this.slideRest = Math.max(0, this.slideRest - dt);

    const hanging = !!this.tether && !this.onGround && !swimming && !this.flying;
    if (this.dashing.left > 0) this.stepDash(dt);
    else if (hanging) this.pump(dt, moving, wx, wz);
    else if (this.slideLeft > 0) this.stepSlide(dt, wx, wz, moving);
    else this.steer(dt, moving, wx, wz, swimming);

    if (this.flying) this.fly(dt, input);
    else if (swimming) this.swim(dt, input, f);
    else if (hanging) this.hangOn(dt);
    else this.fall(dt, moving, wx, wz);
    if (hanging || swimming || this.flying) this.wallRunning = 0;
    if (this.tether) this.taut();

    this.vel.x = clamp(this.vel.x, -MAX_SPEED, MAX_SPEED);
    this.vel.y = clamp(this.vel.y, -58, MAX_SPEED);
    this.vel.z = clamp(this.vel.z, -MAX_SPEED, MAX_SPEED);
    for (let i = 0, n = this.partsFor(dt); i < n && !this.mantle; i++) this.move(dt / n, moving, wx, wz);
    this.footsteps(dt);
  }

  // --- Deciding how to move -----------------------------------------------

  private stance(dt: number, input: MoveInput, swimming: boolean, wx: number, wz: number) {
    const low = input.sneak && !this.flying && !swimming;
    if (low && !this.sneakHeld && this.sprinting && this.onGround && this.slideRest <= 0) {
      this.slideLeft = SLIDE_TIME;
      this.slideRest = SLIDE_TIME + 0.25;
      this.slideDir.set(wx, wz);
      this.onStep();
    }
    this.sneakHeld = input.sneak;
    if (this.slideLeft > 0) {
      this.slideLeft -= dt;
      if (!this.onGround && this.coyote <= 0) this.slideLeft = 0;
    }
    this.sliding = this.slideLeft > 0;
    if (low || this.sliding) this.sneaking = true;
    else if (this.sneaking && !this.collides(this.pos.x, this.pos.y, this.pos.z, HEIGHT)) this.sneaking = false;
    this.height = this.sneaking ? LOW_HEIGHT : HEIGHT;
    this.sprinting = input.sprint && this.canSprint && input.forward > 0 && !this.sneaking && this.actionScale > 0.9;
  }

  private steer(dt: number, moving: boolean, wx: number, wz: number, swimming: boolean) {
    const v = this.vel;
    if (this.flying || swimming) {
      const speed = this.flying ? (this.sprinting ? FLY_FAST : FLY) : SWIM * (this.sprinting ? 1.5 : 1) * (this.headInWater ? Math.max(0.25, Math.cos(this.pitch)) : 1);
      const k = 1 - Math.exp(-(this.flying ? 7 : 5) * dt);
      v.x += ((moving ? wx * speed : 0) - v.x) * k;
      v.z += ((moving ? wz * speed : 0) - v.z) * k;
      return;
    }
    const wading = B.waterLevel(this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.3), Math.floor(this.pos.z))) > 0;
    const top = (this.sneaking ? SNEAK : this.sprinting ? SPRINT : RUN) * this.speedScale * this.actionScale * (wading ? 0.75 : 1);
    const now = Math.hypot(v.x, v.z), over = now > top + 0.05;
    if (!this.onGround && !moving) { const k = Math.exp(-0.9 * dt); v.x *= k; v.z *= k; return; }
    // Carried speed (dash, slide, wall kick) bleeds off slowly in the air instead of hitting an invisible brake.
    const aim = over && !this.onGround ? now - 5 * dt : top;
    const rate = this.slide > 0 ? 9 : this.onGround ? (over && moving ? OVERSPEED_BRAKE + Math.min(60, now * 3) : moving ? GROUND_ACCEL : GROUND_BRAKE) : AIR_ACCEL;
    const dx = (moving ? wx * aim : 0) - v.x, dz = (moving ? wz * aim : 0) - v.z, gap = Math.hypot(dx, dz);
    const k = gap > 0 ? Math.min(1, (rate * dt) / gap) : 0;
    v.x += dx * k; v.z += dz * k;
  }

  private stepDash(dt: number) {
    const d = this.dashing;
    d.left -= dt;
    if (d.left <= 0) { this.vel.x = d.x * d.exit; this.vel.z = d.z * d.exit; return; }
    // Fast start, softer end.
    const speed = d.speed * (0.72 + 0.56 * (d.left / d.total));
    this.vel.x = d.x * speed; this.vel.z = d.z * speed;
  }

  private stepSlide(dt: number, wx: number, wz: number, moving: boolean) {
    const t = 1 - this.slideLeft / SLIDE_TIME, speed = (SLIDE_SPEED * (1 - t * t) + SNEAK * t * t) * this.speedScale;
    if (moving) this.slideDir.lerp(_v2.set(wx, wz), Math.min(1, dt * 2.2)).normalize();
    this.vel.x = this.slideDir.x * speed; this.vel.z = this.slideDir.y * speed;
  }

  private fly(dt: number, input: MoveInput) {
    const v = +input.jump - +input.sneak;
    this.vel.y += (v * (this.sprinting ? 16 : 9) - this.vel.y) * (1 - Math.exp(-9 * dt));
    this.leaveGround();
  }

  /** Swims where the player looks, floats with the head out, and leaps from the surface. */
  private swim(dt: number, input: MoveInput, f: number) {
    this.leaveGround();
    this.jumpsUsed = 0;
    const dive = f * Math.sin(this.pitch), speed = SWIM * (this.sprinting ? 1.5 : 1);
    let want = this.wet(this.pos.y + 1.35) ? 1.1 : -0.9;
    if (this.headInWater || dive < -0.35) want = dive * speed + (f ? 0 : 0.4);
    if (input.jump) want = 4.2;
    if (input.sneak) want = -4;
    if (this.jumpBuffer > 0 && !this.headInWater) { this.jumpBuffer = 0; this.vel.y = 8; this.onJump(); return; }
    this.vel.y += (want - this.vel.y) * (1 - Math.exp(-6 * dt));
  }

  private fall(dt: number, moving: boolean, wx: number, wz: number) {
    if (this.onGround) { this.jumpsUsed = this.wallKicks = 0; this.wallLeft = WALL_TIME; }
    if (this.jumpBuffer > 0 && this.actionScale > 0.05) {
      if (this.coyote > 0) this.jump();
      else if (this.kickOff(moving, wx, wz)) { /* pushed off a wall */ }
      else if (this.jumpsUsed < this.airJumps) {
        this.jumpsUsed++;
        this.jump();
        this.onAirJump();
        // The second jump can change direction at once, which makes it useful for dodging.
        if (moving) { const v = Math.max(RUN, Math.hypot(this.vel.x, this.vel.z)); this.vel.x = wx * v; this.vel.z = wz * v; }
      }
    }
    if (this.dashing.left > 0 && this.dashing.float) { this.vel.y = Math.max(0, this.vel.y); return; }
    if (this.climb.left > 0) return;
    if (this.runWall(dt, moving)) return;
    const y = this.vel.y;
    let g = y > 0 ? GRAVITY : FALL_GRAVITY;
    if (this.rising && y > 2 && !this.jumpHeld && this.slide <= 0) g *= 1.7;
    if (Math.abs(y) < 1.6 && !this.onGround) g *= 0.72;
    if (this.hanging.left > 0) g *= this.hanging.scale;
    this.vel.y = y - g * this.gravityScale * dt;
  }

  private jump() {
    if (this.sliding) { this.slideLeft = 0; this.slide = 0.1; }
    this.vel.y = JUMP;
    this.jumpBuffer = 0;
    this.rising = true;
    this.leaveGround();
    this.onJump();
  }

  // --- On the chain and on walls -------------------------------------------

  /** In the air on the chain the keys only lean into the swing, so momentum is kept. */
  private pump(dt: number, moving: boolean, wx: number, wz: number) {
    if (!moving || this.tether!.zip) return;
    this.vel.x += wx * PUMP * dt; this.vel.z += wz * PUMP * dt;
  }

  /** Gravity on the chain. Jumping lets go with a kick. */
  private hangOn(dt: number) {
    const v = this.vel;
    if (this.jumpBuffer > 0) {
      this.tether = null;
      this.refreshAir();
      v.y = Math.max(v.y * 0.6 + JUMP * 0.7, JUMP * 0.85);
      this.jumpBuffer = 0; this.rising = true;
      this.leaveGround();
      this.onJump();
      return;
    }
    v.y -= GRAVITY * this.gravityScale * (this.tether!.zip ? 0.18 : 1) * dt;
  }

  /** A chain only pulls: speed away from the anchor is taken out, and slack beyond its length is drawn in. */
  private taut() {
    const t = this.tether!, p = this.pos, v = this.vel;
    const dx = p.x - t.at.x, dy = p.y + CHEST - t.at.y, dz = p.z - t.at.z, d = Math.hypot(dx, dy, dz);
    if (d <= t.length || d < 1e-3) return;
    const nx = dx / d, ny = dy / d, nz = dz / d, out = v.x * nx + v.y * ny + v.z * nz;
    const want = Math.min((d - t.length) * TAUT, REEL_MAX), fix = out + want;
    if (fix <= 0) return;
    v.x -= nx * fix; v.y -= ny * fix; v.z -= nz * fix;
    if (v.y > 0.5) this.leaveGround();
  }

  /** Runs along a wall for a moment when sprinting into the air beside one. Jumping kicks off it. */
  private runWall(dt: number, moving: boolean): boolean {
    const p = this.pos, v = this.vel, n = this.wallNormal;
    const was = this.wallRunning > 0;
    this.wallRunning = 0;
    if (!this.wallRun || this.tether || !moving || this.wallLeft <= 0 || v.y > 7 || this.inWater) return false;
    n.set(0, 0);
    if (this.collides(p.x + 0.16, p.y + 0.3, p.z, 1.2)) n.x = -1; else if (this.collides(p.x - 0.16, p.y + 0.3, p.z, 1.2)) n.x = 1;
    else if (this.collides(p.x, p.y + 0.3, p.z + 0.16, 1.2)) n.y = -1; else if (this.collides(p.x, p.y + 0.3, p.z - 0.16, 1.2)) n.y = 1;
    if (!n.x && !n.y) return false;
    // Only along the wall, and fast: running straight at it is a climb, not a run.
    const along = n.x ? v.z : v.x;
    if (Math.abs(along) < (was ? 3 : 5.2) || this.clearance(1) < 0.5) return false;
    this.wallLeft -= dt;
    this.wallRunning = 1;
    if (!was) { v.y = THREE.MathUtils.clamp(v.y, 2, 4.5); this.onStep(); }
    const keep = Math.sign(along) * Math.max(Math.abs(along), WALL_SPEED * this.speedScale);
    if (n.x) { v.z = keep; v.x = -n.x * 0.6; } else { v.x = keep; v.z = -n.y * 0.6; }
    // Light at first, then the wall lets go.
    const tired = 1 - this.wallLeft / WALL_TIME;
    v.y = Math.max(v.y - GRAVITY * (0.12 + tired * tired * 0.9) * dt, -2.5);
    this.jumpsUsed = 0;
    this.stride += Math.abs(keep) * dt;
    if (this.stride - this.lastStep > 2.3) { this.lastStep = this.stride; this.onStep(); }
    const right = Math.cos(this.yaw) * n.x - Math.sin(this.yaw) * n.y;
    this.lean = -right * 0.13;
    return true;
  }

  /** Springs off a wall that is within touch. Climbing the same wall keeps the double jump instead. */
  private kickOff(moving: boolean, wx: number, wz: number): boolean {
    if (this.wallKicks >= 3) return false;
    const p = this.pos;
    let nx = 0, nz = 0;
    if (this.collides(p.x + 0.16, p.y + 0.3, p.z, 1)) nx = -1; else if (this.collides(p.x - 0.16, p.y + 0.3, p.z, 1)) nx = 1;
    if (this.collides(p.x, p.y + 0.3, p.z + 0.16, 1)) nz = -1; else if (this.collides(p.x, p.y + 0.3, p.z - 0.16, 1)) nz = 1;
    if (!nx && !nz) return false;
    const into = moving && wx * nx + wz * nz < -0.35;
    if (into && this.jumpsUsed < this.airJumps) return false;
    this.wallKicks++;
    this.vel.x = nx * 6.6 + (moving && !into ? wx * 3 : 0);
    this.vel.z = nz * 6.6 + (moving && !into ? wz * 3 : 0);
    this.slide = Math.max(this.slide, 0.16);
    this.jump();
    return true;
  }

  // --- Moving through the world -------------------------------------------

  private move(dt: number, moving: boolean, wx: number, wz: number) {
    const p = this.pos, v = this.vel, wasOnGround = this.onGround, swimming = this.inWater && !this.flying;
    if (moving && wasOnGround && !this.sneaking && !swimming) this.findStep(wx, wz);

    if (this.climb.left > 0) {
      this.climb.left -= dt;
      p.y = Math.min(this.climb.y, p.y + Math.max(8, Math.hypot(v.x, v.z) * 1.6) * dt);
      v.y = 0;
      if (!moving || (p.y >= this.climb.y && this.collides(p.x, p.y - 0.05, p.z, 0.4))) this.climb.left = 0;
    } else this.moveDown(dt, wasOnGround, moving);

    const cautious = wasOnGround && this.onGround && !this.descending;
    const drop = cautious && this.dashing.left > 0 && this.dashing.careful ? 2.4 : cautious && this.sneaking && !this.sliding ? 0.6 : 0;
    const blocked = this.slideTo(p.x + v.x * dt, p.z + v.z * dt, drop ? (x, z) => this.supported(x, z, drop) : always);
    if (!blocked || this.climb.left > 0) return;
    if (moving && (!this.onGround || swimming) && !this.flying && v.y < 6 && this.grabLedge(wx, wz)) return;
    if (this.wall.x) v.x = 0;
    if (this.wall.y) v.z = 0;
  }

  private moveDown(dt: number, wasOnGround: boolean, moving: boolean) {
    const p = this.pos, v = this.vel, h = this.height;
    // Walking down a single block follows the ground instead of falling off it.
    if (wasOnGround && v.y <= 0 && moving && !this.sneaking && !this.flying && !this.collides(p.x, p.y - 0.05, p.z, h)) {
      this.descending = !this.supported(p.x, p.z, 0.05) && this.supported(p.x, p.z, 1.04);
      if (this.descending) v.y = -Math.max(6.5, Math.hypot(v.x, v.z) * 1.4);
    } else this.descending = false;
    const fall = v.y, ny = p.y + fall * dt;
    if (!this.collides(p.x, ny, p.z, h)) { p.y = ny; this.onGround = this.descending; if (fall < 0) this.rising = false; return; }
    this.onGround = this.rising = this.descending = false;
    if (fall < 0) {
      p.y = Math.floor(ny) + 1;
      this.onGround = true;
      if (!wasOnGround && fall < -5) { this.dip = Math.min(0.32, -fall * 0.015); this.onLand(this.cushion > 0 ? Math.min(-fall, SOFT_LANDING) : -fall); }
      if (this.flying) this.flying = false;
    } else p.y = Math.max(p.y, Math.floor(ny + h) - h - 1e-4);
    v.y = 0;
  }

  private supported(x: number, z: number, depth: number) { return this.collides(x, this.pos.y - depth, z, depth * 0.9); }

  /** Starts rising before a one-block step is reached, so stairs feel like a ramp. */
  private findStep(wx: number, wz: number) {
    const p = this.pos, v = this.vel, speed = Math.hypot(v.x, v.z);
    if (this.climb.left > 0 && p.y < this.climb.y) return;
    const ahead = 0.06 + speed * 0.075, x = p.x + wx * ahead, z = p.z + wz * ahead;
    if (!this.collides(x, p.y + 0.01, z, 0.5)) return;
    const top = Math.floor(p.y + 0.02) + 1;
    if (this.collides(x, top + 0.01, z, this.height) || this.collides(p.x, top + 0.01, p.z, this.height)) return;
    this.climb.y = top;
    this.climb.left = 0.34;
  }

  /** Pulls the player onto a ledge up to two blocks above the feet. */
  private grabLedge(wx: number, wz: number): boolean {
    const p = this.pos, sx = -this.wall.x, sz = -this.wall.y;
    const dx = sx && wx * sx > 0.3 ? sx : 0, dz = !dx && sz && wz * sz > 0.3 ? sz : 0;
    if (!dx && !dz) return false;
    const x = p.x + dx * 0.36, z = p.z + dz * 0.36;
    for (let top = Math.floor(p.y + 0.05) + 1; top <= p.y + REACH; top++) {
      if (this.collides(p.x, top - 0.9, p.z, 0.85) || this.collides(p.x, top + 0.01, p.z, LOW_HEIGHT)) return false;
      if (!this.collides(x, top - 0.5, z, 0.3) || this.collides(x, top + 0.01, z, HEIGHT)) continue;
      this.mantle = { x, y: top, z, speed: 7.5 + Math.max(0, 1 - (top - p.y)) * 3 };
      this.vel.set(0, this.mantle.speed, 0);
      this.dashing.left = 0;
      this.jumpsUsed = this.wallKicks = 0;
      return true;
    }
    return false;
  }

  private pullUp(dt: number) {
    const m = this.mantle!, p = this.pos;
    if (p.y < m.y) { p.y = Math.min(m.y, p.y + m.speed * dt); return; }
    const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), go = RUN * 1.1 * dt;
    if (d <= go || this.collides(p.x + (dx / d) * go, p.y, p.z + (dz / d) * go, LOW_HEIGHT)) {
      this.mantle = null;
      this.onGround = true;
      this.vel.set(d ? (dx / d) * 3 : 0, 0, d ? (dz / d) * 3 : 0);
      return;
    }
    p.x += (dx / d) * go; p.z += (dz / d) * go;
  }

  private footsteps(dt: number) {
    if (!this.onGround || this.sliding) return;
    this.stride += Math.hypot(this.vel.x, this.vel.z) * dt;
    if (this.stride - this.lastStep <= (this.sprinting ? 2.7 : 2.05)) return;
    this.lastStep = this.stride;
    if (!this.sneaking) this.onStep();
  }

  private wet(y: number) { return B.waterLevel(this.world.get(Math.floor(this.pos.x), Math.floor(y), Math.floor(this.pos.z))) > 0; }

  private updateWater() {
    const was = this.inWater;
    this.inWater = this.wet(this.pos.y + 0.95);
    if (this.inWater && !was && this.vel.y < -4) { this.onSplash(-this.vel.y); this.vel.y *= 0.45; }
    const eye = this.pos.y + this.eyeHeight;
    this.headInWater = this.wet(eye) && (this.wet(eye + 0.13) || eye % 1 < 0.87);
  }

  /** True if a block placed at this cell would overlap the body. */
  overlapsCell(x: number, y: number, z: number): boolean {
    const p = this.pos, e = 0.001;
    return x + 1 > p.x - HALF + e && x < p.x + HALF - e && z + 1 > p.z - HALF + e && z < p.z + HALF - e
      && y + 1 > p.y + e && y < p.y + this.height - e;
  }
}

const _v2 = new THREE.Vector2();
