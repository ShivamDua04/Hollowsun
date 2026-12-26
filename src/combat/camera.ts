import * as THREE from 'three';
import type { CameraApi, Ctx } from '../core/contract';
import { castSolid } from './cast';
import { TitleShot } from './title';

type Shot = NonNullable<Parameters<CameraApi['cinematic']>[0]>;

const HEAD = 1.55, SHOULDER = 0.78, DISTANCE = 3.5, LOCK_DISTANCE = 4;
/** Space kept between the lens and a wall, so the near plane never cuts into blocks. */
const SKIN = 0.22;
/** Rays around the view line notice a wall before it is in the way, so the camera can ease in instead of jumping: right, up, weight. */
const WHISKERS = [[0.42, 0, 1], [-0.42, 0, 1], [0, 0.4, 1], [0, -0.35, 1], [0.95, 0, 0.45], [-0.95, 0, 0.45]] as const;
const BLEND_BACK = 0.4;

const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const ease = (t: number) => t * t * (3 - 2 * t);

export class CameraRig implements CameraApi {
  first = false;
  private trauma = 0; private calmDown = 3;
  private kick = 0;
  private fovShift = 0;
  private shot: Shot | null = null; private shotTime = 0;
  /** Eases back from a cutscene pose to the normal camera. */
  private back = 0;
  private readonly backPos = new THREE.Vector3(); private readonly backQuat = new THREE.Quaternion(); private backFov = 75;
  private readonly head = new THREE.Vector3(); private started = false;
  private lift = 0;
  private dist = DISTANCE; private want = DISTANCE; private side = SHOULDER;
  private lock = 0; private rise = 0; private readonly focus = new THREE.Vector3();
  private deadFor = 0;
  private clock = 0; private last = performance.now();
  private hidden = false;
  private readonly title: TitleShot;

  constructor(private ctx: Ctx) { this.title = new TitleShot(ctx); }

  get inCinematic() { return !!this.shot; }

  /** `strength` 0..1. Small shakes add up, so many hits feel heavier than one. */
  shake(strength: number, seconds = 0.35) {
    this.trauma = Math.min(1, Math.max(this.trauma, strength) + Math.min(this.trauma, strength) * 0.35);
    this.calmDown = this.trauma / Math.max(0.05, seconds);
  }
  /** Negative narrows the view, positive widens it. */
  punch(degrees: number) { this.kick = THREE.MathUtils.clamp(this.kick + degrees, -14, 18); }

  cinematic(s: Shot | null) {
    if (!s) { if (this.shot) this.leaveShot(); return; }
    this.shot = { ...s, from: s.from.clone(), to: s.to.clone() };
    this.shotTime = 0;
  }
  private leaveShot() {
    const c = this.ctx.camera;
    this.shot = null;
    this.back = 1;
    this.backPos.copy(c.position); this.backQuat.copy(c.quaternion); this.backFov = c.fov;
  }

  update(dt: number) {
    const { ctx } = this, { camera: c, ui, settings } = ctx;
    // The game slows down for hitstop, but the lens must keep moving at full speed or every hit would look like a stutter.
    const now = performance.now(), real = dt > 0 ? THREE.MathUtils.clamp((now - this.last) / 1000, 0, 0.05) : 0;
    this.last = now;
    this.clock += real;
    c.rotation.order = 'YXZ';
    if (ui.screen === 'title') { this.setFov(this.title.update(dt, c)); this.started = false; return; }
    this.title.leave();
    if (dt <= 0 && this.started) return;

    if (this.shot) this.runShot(this.shot, dt);
    else {
      this.deadFor = ctx.combat.dead ? this.deadFor + real : 0;
      if (ctx.combat.dead) this.deathView(); else if (this.first) this.firstPerson(dt); else this.thirdPerson(dt, real);
      let fov = settings.fov + this.speedFov(real) + this.kick;
      if (this.back > 0) {
        this.back = Math.max(0, this.back - real / BLEND_BACK);
        const t = ease(this.back);
        c.position.lerp(this.backPos, t); c.quaternion.slerp(this.backQuat, t);
        fov += (this.backFov - fov) * t;
      }
      this.setFov(fov);
    }
    this.kick = damp(this.kick, 0, 9, real);
    this.applyShake(real);
    this.hideHero();
    this.started = true;
  }

  private setFov(fov: number) {
    const c = this.ctx.camera;
    if (Math.abs(c.fov - fov) < 0.01) return;
    c.fov = fov;
    c.updateProjectionMatrix();
  }

  /** The view widens with speed. */
  private speedFov(dt: number) {
    const p = this.ctx.player, v = Math.hypot(p.vel.x, p.vel.z);
    const want = (p.sliding ? 9 : p.sprinting && v > 6 ? 6.5 : 0) + ((p.inDash || p.tether) && v > 9 ? 4 : 0) + THREE.MathUtils.clamp((-p.vel.y - 16) * 0.35, 0, 8);
    return (this.fovShift = damp(this.fovShift, want, 8, dt));
  }

  /** Follows the head. Climbing a block is spread over a few frames so stairs never jolt the view. */
  private followHead(dt: number, height: number) {
    const p = this.ctx.player, y = p.pos.y;
    if (!this.started || Math.abs(y - this.head.y) > 4 || Math.hypot(p.pos.x - this.head.x, p.pos.z - this.head.z) > 6) this.lift = 0;
    else if (p.onGround) this.lift = THREE.MathUtils.clamp(this.lift + this.head.y - y, -1.1, 1.1);
    this.lift = damp(this.lift, 0, 16, dt);
    this.head.set(p.pos.x, y, p.pos.z);
    return _pivot.set(p.pos.x, y + this.lift + height - p.dip, p.pos.z);
  }

  private firstPerson(dt: number) {
    const { player: p, camera: c, settings } = this.ctx, eye = this.followHead(dt, p.eyeHeight);
    let roll = -THREE.MathUtils.clamp(p.wish.x * (p.inDash ? 0.05 : 0.012), -0.05, 0.05) + p.lean;
    if (settings.bobbing && p.onGround) {
      const phase = p.stride * 1.5, a = p.walkAmount * (p.sprinting ? 0.075 : 0.045);
      eye.y -= Math.abs(Math.cos(phase)) * a;
      eye.x += Math.cos(p.yaw) * Math.sin(phase) * a * 0.7; eye.z -= Math.sin(p.yaw) * Math.sin(phase) * a * 0.7;
      roll += Math.sin(phase) * a * 0.06;
    }
    this.side = damp(this.side, roll, 10, dt);
    c.position.copy(eye);
    c.rotation.set(p.pitch, p.yaw, this.side);
    this.dist = 0.6; this.lock = this.rise = 0;
  }

  /** Over the shoulder. While locked on it pulls back and turns so both fighters stay in the picture. */
  private thirdPerson(dt: number, real: number) {
    const { player: p, camera: c, combat, world: w } = this.ctx, t = combat.lockOn;
    this.lock = damp(this.lock, t ? 1 : 0, t ? 6 : 7, real);
    const speed = Math.hypot(p.vel.x, p.vel.z), size = t ? Math.max(0, t.height - 1.9) : 0;
    const gap = t ? Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) : 0;
    // Up close the hero would hide a target of the same size, so the camera climbs and moves further aside.
    const near = t ? THREE.MathUtils.clamp((4.5 - gap) / 3, 0, 1) : 0;
    this.rise = damp(this.rise, t ? 0.28 + near * 0.42 : 0, 5, real);
    const want = t ? LOCK_DISTANCE + Math.min(6, size * 0.75 + t.radius * 0.5) + Math.min(1.5, gap * 0.08)
      : DISTANCE + THREE.MathUtils.clamp((speed - 5) * 0.16, 0, 0.9) + (p.flying ? 0.8 : 0);
    this.want = damp(this.want, want, 4, real);
    this.side = damp(this.side, t ? 1.15 + size * 0.1 + near * 0.3 : p.sprinting ? 0.45 : SHOULDER, 5, real);

    const pivot = this.followHead(dt, HEAD * (p.eyeHeight / 1.62));
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    // The shoulder itself must not poke into a wall.
    const room = castSolid(w, pivot.x, pivot.y, pivot.z, cos, 0, -sin, this.side + SKIN) - SKIN;
    const side = Math.max(0, Math.min(this.side, room));
    _eye.set(pivot.x + cos * side, pivot.y, pivot.z - sin * side);

    let pitch = p.pitch;
    if (t) pitch = THREE.MathUtils.lerp(p.pitch, THREE.MathUtils.clamp(p.pitch, -0.75, 0.55) - 0.13, this.lock);
    const cp = Math.cos(pitch);
    _back.set(sin * cp, -Math.sin(pitch), cos * cp);
    this.dist = this.freeDistance(_eye, _back, this.want, real);
    c.position.copy(_eye).addScaledVector(_back, this.dist);
    c.position.y += Math.min(this.rise * Math.min(1, this.dist / 3), Math.max(0, castSolid(w, c.position.x, c.position.y, c.position.z, 0, 1, 0, 1.2) - SKIN));
    // Squeezed against a wall: look over the shoulder from a little higher instead of into the hero's neck.
    const squeeze = THREE.MathUtils.clamp((1.7 - this.dist) / 1.4, 0, 1);
    if (squeeze > 0) c.position.y += Math.min(0.35 * squeeze, Math.max(0, castSolid(w, c.position.x, c.position.y, c.position.z, 0, 1, 0, 0.8) - SKIN));
    c.rotation.set(pitch, p.yaw, 0);

    if (t) this.focus.set(t.pos.x, t.pos.y + t.height * 0.55, t.pos.z);
    if (this.lock > 0.01) {
      // Aim between the two fighters, closer to the enemy.
      _look.copy(_eye).lerp(this.focus, 0.62);
      _m.lookAt(c.position, _look, UP);
      c.quaternion.slerp(_q.setFromRotationMatrix(_m), this.lock * 0.85);
    }
  }

  /** Distance the camera may move back: eases in before a wall, never passes through it, and drifts out slowly. */
  private freeDistance(from: THREE.Vector3, dir: THREE.Vector3, want: number, dt: number): number {
    const w = this.ctx.world, hard = Math.max(0.02, castSolid(w, from.x, from.y, from.z, dir.x, dir.y, dir.z, want + SKIN) - SKIN);
    let soft = hard;
    _right.set(dir.z, 0, -dir.x).normalize();
    _up.crossVectors(dir, _right);
    for (const [x, y, weight] of WHISKERS) {
      _tip.copy(dir).multiplyScalar(want).addScaledVector(_right, x).addScaledVector(_up, y);
      const len = _tip.length();
      _tip.divideScalar(len);
      const free = Math.max(0.02, castSolid(w, from.x, from.y, from.z, _tip.x, _tip.y, _tip.z, len + SKIN) - SKIN);
      soft = Math.min(soft, want + (Math.min(want, free) - want) * weight);
    }
    const eased = damp(this.dist, Math.max(soft, Math.min(hard, 0.9)), soft < this.dist ? 18 : 4.5, dt);
    if (eased <= hard) return eased;
    // Something thin swept between the camera and the hero. Gliding past it looks better than a jump,
    // as long as the lens itself stays in open air.
    const quick = damp(this.dist, hard, 30, dt);
    return quick - hard > 0.05 && this.openAir(from, dir, quick) ? quick : hard;
  }

  private openAir(from: THREE.Vector3, dir: THREE.Vector3, d: number) {
    const w = this.ctx.world, x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d, r = 0.12;
    for (const a of [-r, r]) for (const b of [-r, r]) for (const c of [-r, r]) if (w.isSolid(Math.floor(x + a), Math.floor(y + b), Math.floor(z + c))) return false;
    return true;
  }

  /** Rises slowly above the fallen hero. */
  private deathView() {
    const { player: p, camera: c } = this.ctx, t = Math.min(1, this.deadFor / 3), k = ease(t), a = p.yaw + 0.5 + k * 0.7;
    _eye.set(p.pos.x, p.pos.y + 0.7, p.pos.z);
    _back.set(Math.sin(a), 0.55 + k * 0.7, Math.cos(a)).normalize();
    const want = 2.6 + k * 2.6, free = castSolid(this.ctx.world, _eye.x, _eye.y, _eye.z, _back.x, _back.y, _back.z, want + SKIN) - SKIN;
    _look.copy(_eye).addScaledVector(_back, Math.max(0.6, free));
    c.position.lerp(_look, this.deadFor < 0.5 ? this.deadFor * 0.5 : 0.25);
    _m.lookAt(c.position, _eye, UP);
    c.quaternion.slerp(_q.setFromRotationMatrix(_m), 0.2);
    this.dist = c.position.distanceTo(_eye);
  }

  private runShot(s: Shot, dt: number) {
    const c = this.ctx.camera, t = Math.min(1, (this.shotTime += dt) / s.seconds);
    c.position.lerpVectors(s.from, s.to, ease(t));
    c.lookAt(typeof s.look === 'function' ? s.look() : s.look);
    this.setFov((s.fov ?? this.ctx.settings.fov) + this.kick);
    if (t >= 1) this.leaveShot();
  }

  private applyShake(dt: number) {
    if (this.trauma <= 0) return;
    const c = this.ctx.camera, power = this.trauma * this.trauma, t = this.clock * 34;
    c.rotateX(wobble(t, 1.3) * 0.045 * power);
    c.rotateY(wobble(t, 4.1) * 0.045 * power);
    c.rotateZ(wobble(t, 7.7) * 0.06 * power);
    if (!this.first) { c.position.x += wobble(t, 2.2) * 0.12 * power; c.position.y += wobble(t, 5.9) * 0.12 * power; }
    this.trauma = Math.max(0, this.trauma - this.calmDown * dt);
  }

  /** With the camera inside the body there is nothing good to see, so the body steps aside. */
  private hideHero() {
    const { hero, player: p, camera: c } = this.ctx;
    const inside = !this.first && !this.shot && !this.ctx.combat.dead && Math.hypot(c.position.x - p.pos.x, c.position.z - p.pos.z) < 0.55 && Math.abs(c.position.y - p.pos.y - 1) < 1.3;
    if (inside === this.hidden) return;
    this.hidden = inside;
    hero.root.visible = !inside;
  }
}

/** Smooth noise, -1..1. */
const wobble = (t: number, seed: number) => (Math.sin(t + seed) + Math.sin(t * 1.73 + seed * 2.1) * 0.7 + Math.sin(t * 2.91 + seed * 3.7) * 0.4) / 2.1;

const UP = new THREE.Vector3(0, 1, 0);
const _pivot = new THREE.Vector3(), _eye = new THREE.Vector3(), _back = new THREE.Vector3(), _look = new THREE.Vector3(), _tip = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
