import * as THREE from 'three';
import type { HeroMotion } from '../core/contract';
import type { Animator } from '../models/animator';
import { Aura, handFlame, type Flames } from '../models/aura';
import { at, Clip, type Key } from '../models/clip';
import { Figure } from '../models/figure';
import { blend, newPose, P, unwind, type Pose } from '../models/pose';
import { BONE, DIM } from '../models/skeleton';
import type { Style } from '../models/stance';
import { HERO_LOOK } from './look';

const FOV = 60;
const stance = (k: Omit<Key, 't'>) => new Clip({ dur: 1, keys: [{ t: 0, elR: 0, elL: 0, grip: 0, gripAt: 0.2, slide: 0, fR: 'grip', fL: 'relax', ...k }] });
const AWAY = at(-0.34, -0.52, -0.2, [0.3, 0.6, -0.5], [0.3, -0.2, -1]);
/** How things are carried in front of the camera; the walk cycle's hands would hang out of sight. */
const CARRY: Record<Style, Clip> = {
  unarmed: stance({ R: at(0.25, -0.24, -0.42, [-0.5, 0.8, -0.1], [-0.25, 0.35, -1]), L: at(-0.23, -0.28, -0.44, [0.5, 0.8, -0.1], [0.25, 0.35, -1]), fR: 'claw', fL: 'claw' }),
  block: stance({ R: at(0.31, -0.31, -0.44, [-0.95, 0.15, -0.1], [0, 0.35, -1]), L: AWAY, fR: 'open' }),
  katana: stance({ R: at(0.25, -0.25, -0.42, [-0.14, 0.78, -0.6], [-0.1, -0.6, -0.78]), L: AWAY }),
  greatsword: stance({ R: at(0.29, -0.27, -0.38, [-0.16, 0.86, -0.42], [-0.3, -0.42, -0.86]), L: AWAY, grip: 1, gripAt: 0.2, fL: 'grip' }),
  twin: stance({ R: at(0.29, -0.23, -0.42, [-0.35, 0.6, -0.72], [0, -0.75, -0.6]), L: at(-0.29, -0.23, -0.42, [0.35, 0.6, -0.72], [0, -0.75, -0.6]), fL: 'grip' }),
  spear: stance({ R: at(0.29, -0.26, -0.26, [-0.2, 0.2, -0.96], [0, -1, -0.2]), L: AWAY, grip: 1, gripAt: -0.36, fL: 'grip' }),
  scythe: stance({ R: at(0.29, -0.26, -0.36, [-0.02, 0.86, -0.5], [-0.95, 0.05, -0.3]), L: AWAY, grip: 1, gripAt: 0.24, fL: 'grip' }),
  hammer: stance({ R: at(0.29, -0.27, -0.38, [-0.1, 0.84, -0.52], [-0.4, -0.5, -0.8]), L: AWAY, grip: 1, gripAt: 0.22, fL: 'grip' }),
  rapier: stance({ R: at(0.24, -0.24, -0.4, [-0.2, 0.34, -0.92], [0, -0.92, -0.34]), L: AWAY }),
};

/** A value on a spring, for sway and landing dips. */
class Spring {
  x = 0; v = 0;
  constructor(private k: number, private damp: number) {}
  update(dt: number, target = 0) {
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.012) {
      const h = Math.min(left, 0.012);
      this.v += ((target - this.x) * this.k - this.v * this.damp) * h; this.x += this.v * h;
    }
    return this.x;
  }
}

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const Y = new THREE.Vector3(0, 1, 0);

/**
 * Arms and weapon seen from the hero's own eyes. They live in a scene of their own, centred on the eye
 * so far-away coordinates cost no precision, and follow the same clips as the body.
 */
export class FirstPersonView {
  readonly figure = new Figure(HERO_LOOK, true);
  readonly aura = new Aura(this.figure, false);
  readonly flames: Record<'L' | 'R', Flames> = { L: handFlame(), R: handFlame() };
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 12);
  private local = new THREE.Matrix4(); private turn = new THREE.Matrix4();
  private pose = newPose(); private base = newPose(); private from = newPose();
  private age = 1;
  private yaw = 0; private pitch = 0; private vy = 0; private grounded = true;
  private swayX = new Spring(120, 14); private swayY = new Spring(120, 14); private dip = new Spring(170, 15);
  private run = 0; private walk = 0;

  constructor() {
    this.scene.add(this.figure.root, this.flames.L.mesh, this.flames.R.mesh);
    this.figure.root.matrixAutoUpdate = false;
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    // Seen this close, a full ink line would be heavy.
    this.figure.body.castShadow = false;
  }

  /** A new move starts from wherever the arms are now. */
  play() { this.from.set(this.pose); unwind(this.from); this.age = 0; }

  update(dt: number, m: HeroMotion, a: Animator, style: Style) {
    const f = this.figure, p = this.pose;
    CARRY[style].sample(0, this.base);
    this.base[P.yaw] = 0;
    this.age += dt;
    p.set(this.base);
    if (a.clip && a.weight > 0) {
      a.clip.sample(a.u, p);
      if (a.waiting && a.clip.def.shake) p[P.handR + 1] += Math.sin(m.time * 61) * 0.005;
      this.frameUp(p, P.handR, P.quatR); this.frameUp(p, P.handL, P.quatL);
      p[P.elbowL] = p[P.elbowR] = 0;
      if (a.weight < 1) { unwind(p); blend(p, this.base, p, a.weight * a.weight * (3 - 2 * a.weight)); }
    }
    const fade = this.age / 0.075;
    if (fade < 1) blend(p, this.from, p, fade * (2 - fade));
    const w = a.clip ? a.weight : 0;

    if (dt > 0) {
      const dy = Math.atan2(Math.sin(m.yaw - this.yaw), Math.cos(m.yaw - this.yaw)) / dt, dp = (m.pitch - this.pitch) / dt;
      this.swayX.update(dt, THREE.MathUtils.clamp(dy * 0.012, -0.09, 0.09)); this.swayY.update(dt, THREE.MathUtils.clamp(dp * 0.012, -0.08, 0.08));
      if (m.onGround && !this.grounded) this.dip.v -= Math.min(1.5, -Math.min(0, this.vy) * 0.11);
      this.dip.update(dt, m.onGround ? 0 : THREE.MathUtils.clamp(-m.vy * 0.004, -0.03, 0.04));
      const ease = 1 - Math.exp(-dt * 8);
      this.run += ((m.sprinting && m.speed > 4 && w === 0 ? 1 : 0) - this.run) * ease;
      this.walk += (m.walk * (m.onGround ? 1 : 0) - this.walk) * ease;
    }
    this.yaw = m.yaw; this.pitch = m.pitch; this.vy = m.vy; this.grounded = m.onGround;

    const step = (m.stride / (m.sprinting ? 2.5 : 1.95)) * Math.PI, calm = 1 - w * 0.75, bob = this.walk * calm * (1 + this.run * 0.6), breath = Math.sin(m.time * 1.6) * 0.004;
    _v.set(
      Math.sin(step) * 0.016 * bob - this.swayX.x * 0.35 - this.run * 0.04,
      -Math.abs(Math.cos(step)) * 0.018 * bob + breath + this.dip.x - this.swayY.x * 0.3 - this.run * 0.06,
      w * p[P.hips + 2] * 0.35 + this.run * 0.04,
    );
    _e.set(
      -w * p[P.chest] * 0.08 - this.swayY.x * 0.9 + this.dip.x * 0.8 - this.run * 0.22,
      -this.swayX.x * 1.1 + this.run * 0.42 + Math.cos(step) * 0.012 * bob,
      w * p[P.chest + 2] * 0.25 + this.swayX.x * 0.6 + this.run * 0.18 + Math.sin(step) * 0.014 * bob,
    );
    this.local.compose(_v, _q.setFromEuler(_e), _one);

    // Shoulders sit low and forward. Whole-body spins are left out: the cut itself still sweeps by.
    const s = f.skeleton, chest = BONE.chest;
    s.q[chest].setFromAxisAngle(Y, w * p[P.chest + 1] * 0.35);
    s.p[chest].set(0, -0.24 - (DIM.shoulder - DIM.chest), -0.16);
    f.solver.frame.origin.set(0, -0.05, -0.14);
    f.root.matrix.multiplyMatrices(this.turn, this.local);
    f.updateArms(dt, p, m.time, a.stowed);
  }

  /** Clips are drawn to look good from behind. Here the hand is kept in front of the eye and the blade leans into the picture. */
  private frameUp(p: Pose, hand: number, quat: number) {
    p[hand] = THREE.MathUtils.clamp(p[hand] * 0.85, -0.4, 0.4);
    p[hand + 1] = p[hand + 1] < -0.24 ? -0.24 + (p[hand + 1] + 0.24) * 0.16 : Math.min(0.04, p[hand + 1]);
    p[hand + 2] = p[hand + 2] > -0.46 ? -0.46 + (p[hand + 2] + 0.46) * 0.14 : p[hand + 2];
    _q.fromArray(p, quat);
    _v.set(0, 1, 0).applyQuaternion(_q);
    // A blade hanging down behind the back would push the other hand into the camera, so it stands up instead.
    _w.copy(_v); _w.y += 0.55 + 2 * Math.max(0, -_v.y) * THREE.MathUtils.clamp(_v.z * 3, 0, 1); _w.z -= 1.05;
    _q.premultiply(_q2.setFromUnitVectors(_v, _w.normalize())).toArray(p as unknown as number[], quat);
  }

  /** World position of a point given in the view's space, moved to where the main camera shows it. */
  private toWorld(v: THREE.Vector3, camera: THREE.PerspectiveCamera) {
    const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((FOV * Math.PI) / 360);
    v.applyQuaternion(_q.setFromRotationMatrix(this.turn).invert());
    v.x *= k; v.y *= k;
    return v.applyMatrix4(camera.matrixWorld);
  }
  hand(side: 'L' | 'R', out: THREE.Vector3, camera: THREE.PerspectiveCamera) { return this.toWorld(this.figure.hand(side, out), camera); }
  blade(base: THREE.Vector3, tip: THREE.Vector3, camera: THREE.PerspectiveCamera) {
    this.figure.blade(base, tip);
    this.toWorld(base, camera); this.toWorld(tip, camera);
  }

  render(r: THREE.WebGLRenderer, main: THREE.PerspectiveCamera) {
    const c = this.camera, f = this.figure;
    this.turn.extractRotation(main.matrixWorld);
    c.matrixWorld.copy(this.turn); c.matrixWorldInverse.copy(this.turn).invert();
    if (c.aspect !== main.aspect) { c.aspect = main.aspect; c.updateProjectionMatrix(); }
    f.root.matrix.multiplyMatrices(this.turn, this.local);
    f.root.updateMatrixWorld(true);
    for (const side of ['L', 'R'] as const) f.hand(side, this.flames[side].mesh.position);
    r.clearDepth();
    r.render(this.scene, c);
  }
}
