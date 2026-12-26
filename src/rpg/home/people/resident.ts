import * as THREE from 'three';
import * as B from '../../../blocks';
import type { Actor, Ctx, Humanoid, HumanoidAnim, HumanoidLook, WeaponId } from '../../../core/contract';
import { makeHumanoid } from '../../../models/humanoid';
import type { World } from '../../../world';

/** What a person is doing once they get where they are going. */
export type Pose = 'stand' | 'sit' | 'kneel' | 'work' | 'sleep' | 'fight';
const ANIM: Record<Pose, HumanoidAnim> = { stand: 'idle', sit: 'sit', kneel: 'kneel', work: 'interact', sleep: 'idle', fight: 'idle' };
const WALK = 1.35, RUN = 3.4, REACH = 1.7, SWING = 1.15;

/** Room for a person at a cell: two free cells over something to stand on. */
export function standable(w: World, x: number, y: number, z: number) {
  const bx = Math.floor(x), bz = Math.floor(z), by = Math.floor(y);
  return !w.isSolid(bx, by, bz) && !w.isSolid(bx, by + 1, bz) && w.isSolid(bx, by - 1, bz) && !B.waterLevel(Math.max(0, w.get(bx, by, bz)));
}
/** Floor height near y, one step up or two down, or NaN. */
function step(w: World, x: number, z: number, y: number) {
  const top = Math.floor(y);
  for (let h = top + 1; h >= top - 2; h--) if (standable(w, x, h, z)) return h;
  return NaN;
}

/** One person at the hearth: a body, a place to be, and the walk there. Allocates nothing once made. */
export class Resident {
  readonly pos = new THREE.Vector3();
  readonly goal = new THREE.Vector3();
  readonly body: Humanoid;
  pose: Pose = 'stand';
  /** Yaw to hold on arrival, or NaN to face the player when near. */
  face = NaN;
  /** Seconds left on what they are doing, for whoever plans it. */
  left = 0;
  target: Actor | null = null;
  /** Seconds a raider has been on top of them. */
  pressed = 0;
  stuck = 0;
  private yaw = 0; private anim: HumanoidAnim | '' = ''; private swing = 0; private hold = 0; private lightClock = 0;
  private light = new THREE.Color();
  private armed = false;

  constructor(private ctx: Ctx, look: HumanoidLook, private weapon: WeaponId | undefined) {
    this.body = makeHumanoid(look);
    ctx.scene.add(this.body.root);
  }

  /** Straight there, for arrivals. */
  put(at: THREE.Vector3) { this.pos.copy(at); this.goal.copy(at); this.stuck = 0; }
  go(at: THREE.Vector3, pose: Pose, face = NaN) { this.goal.copy(at); this.pose = pose; this.face = face; this.stuck = 0; }
  get arrived() { return Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < 0.35; }
  set visible(v: boolean) { this.body.root.visible = v; }

  update(dt: number, me: THREE.Vector3) {
    const { ctx } = this, w = ctx.world, fight = this.pose === 'fight' && !!this.target?.alive;
    if (fight) this.goal.copy(this.target!.pos);
    if (this.armed !== fight) { this.armed = fight; this.body.setWeapon(fight ? this.weapon ?? null : null); }
    const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, d = Math.hypot(dx, dz), stop = fight ? REACH : 0.3;
    let speed = 0;
    if (d > stop) {
      const pace = fight || this.pose === 'kneel' ? RUN : WALK, s = Math.min(d - stop * 0.5, pace * dt), nx = this.pos.x + (dx / d) * s, nz = this.pos.z + (dz / d) * s, ny = step(w, nx, nz, this.pos.y + 0.3);
      if (Number.isNaN(ny)) this.stuck += dt;
      else { this.pos.x = nx; this.pos.z = nz; this.pos.y += (ny - this.pos.y) * Math.min(1, dt * 12); speed = s / dt; }
      this.turn(Math.atan2(-dx, -dz), dt);
    } else if (fight) {
      this.turn(Math.atan2(-dx, -dz), dt);
      if ((this.swing -= dt) <= 0) { this.swing = SWING; this.strike(this.target!); }
    } else {
      const mx = me.x - this.pos.x, mz = me.z - this.pos.z, near = mx * mx + mz * mz < 16 && this.pose === 'stand';
      if (near) this.turn(Math.atan2(-mx, -mz), dt); else if (!Number.isNaN(this.face)) this.turn(this.face, dt);
    }
    if ((this.hold -= dt) <= 0) this.play(speed > 0.1 ? 'idle' : ANIM[this.pose]);
    const root = this.body.root, lying = this.pose === 'sleep' && speed <= 0.1;
    if (lying) {
      // Feet towards the end of the bedroll, head on the pillow.
      root.position.set(this.goal.x + Math.sin(this.face) * 0.85, this.goal.y + 0.2, this.goal.z + Math.cos(this.face) * 0.85);
      root.rotation.set(Math.PI / 2, this.face + Math.PI, 0, 'YXZ');
    } else {
      root.position.copy(this.pos);
      root.rotation.set(0, this.yaw, 0, 'YXZ');
    }
    if ((this.lightClock -= dt) <= 0) { this.lightClock = 0.3; ctx.lightAt(this.pos, this.light); }
    this.body.update(dt, { speed, onGround: true, light: this.light, time: ctx.time });
  }

  /** While the world is paused for talk: turn to the player and keep breathing. Talks if `speaking`. */
  listen(dt: number, me: THREE.Vector3, speaking: boolean) {
    if (this.pose !== 'sleep') { this.turn(Math.atan2(-(me.x - this.pos.x), -(me.z - this.pos.z)), dt); this.body.root.rotation.y = this.yaw; }
    if (this.pose !== 'sleep') this.play(speaking ? 'talk' : ANIM[this.pose]);
    this.body.update(dt, { speed: 0, onGround: true, light: this.light, time: this.ctx.time });
  }

  private turn(to: number, dt: number) { this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * Math.min(1, dt * 6); }
  private play(a: HumanoidAnim) { if (a !== this.anim) { this.anim = a; this.body.play(a, { loop: true }); } }

  private strike(t: Actor) {
    const { ctx } = this;
    this.anim = 'slash1';
    this.hold = this.body.play('slash1', { speed: 1.1 });
    _v.copy(t.pos).sub(this.pos).setY(0).normalize().multiplyScalar(4);
    t.takeDamage({ amount: 9 + ctx.rpg.level * 1.6, element: 'steel', source: null, kind: 'melee', poise: 14, knockback: _v });
    ctx.audio.sfx('hit', { at: t.pos, volume: 0.5 });
  }

  dispose() { this.body.root.removeFromParent(); this.body.dispose(); }
}
const _v = new THREE.Vector3();
