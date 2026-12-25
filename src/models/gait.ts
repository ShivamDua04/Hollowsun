import { blend, newPose, P, type Pose } from './pose';
import { STANCES, type Style } from './stance';

/** What the body is doing, in units of a 1.8-block figure. */
export interface GaitInput {
  speed: number;
  /** Direction of travel relative to the body: right and forward, normalised (or zero). */
  dirX: number; dirZ: number;
  vy: number; onGround: boolean; sneaking: boolean; sprinting: boolean; swimming: boolean; flying: boolean;
  /** Weapon held ready rather than relaxed. */
  alert: boolean;
  /** Distance walked, for footsteps that match the sound. Integrated from speed when missing. */
  stride?: number;
  time: number;
}

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const near = (now: number, want: number, rate: number, dt: number) => now + (want - now) * (1 - Math.exp(-rate * dt));
const bump = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Walks, runs, sprints, jumps, swims and flies by moving the feet along paths; the legs follow. */
export class Gait {
  phase = 0;
  /** 0..1, how much the legs are travelling. */
  move = 0;
  private run = 0; private sprint = 0; private air = 0; private crouch = 0; private swim = 0; private fly = 0; private alert = 0;
  private dx = 0; private dz = 1; private rise = 0;
  private squash = 0; private squashV = 0;
  private lastStride = NaN; private wasGround = true; private fall = 0;
  private a = newPose();

  update(dt: number, g: GaitInput) {
    const moving = g.speed > 0.25 && (g.onGround || g.flying || g.swimming);
    this.move = near(this.move, moving ? Math.min(1, g.speed / 1.6) : 0, 11, dt);
    this.run = near(this.run, bump(2.2, 4, g.speed), 8, dt);
    this.sprint = near(this.sprint, g.sprinting && g.speed > 4.8 ? 1 : 0, 7, dt);
    this.air = near(this.air, g.onGround || g.swimming || g.flying ? 0 : 1, g.onGround ? 20 : 13, dt);
    this.crouch = near(this.crouch, g.sneaking ? 1 : 0, 12, dt);
    this.swim = near(this.swim, g.swimming ? 1 : 0, 6, dt);
    this.fly = near(this.fly, g.flying ? 1 : 0, 6, dt);
    this.alert = near(this.alert, g.alert ? 1 : 0, 9, dt);
    this.rise = near(this.rise, Math.max(-1, Math.min(1, g.vy / 8)), 12, dt);
    if (Math.abs(g.dirX) + Math.abs(g.dirZ) > 0.01) { this.dx = near(this.dx, g.dirX, 12, dt); this.dz = near(this.dz, g.dirZ, 12, dt); }
    const step = mix(mix(0.72, 1.95, bump(0.8, 4.4, g.speed)), 2.5, this.sprint);
    let moved = g.speed * dt;
    if (g.stride !== undefined) { moved = Number.isNaN(this.lastStride) ? 0 : Math.max(0, Math.min(1, g.stride - this.lastStride)); this.lastStride = g.stride; }
    this.phase = (this.phase + moved / (step * 2)) % 1;
    // Landing pushes a damped spring that bends the knees.
    if (!g.onGround) this.fall = Math.min(this.fall, g.vy);
    if (g.onGround && !this.wasGround && this.fall < -4) this.squashV += Math.min(9, -this.fall * 0.62);
    if (g.onGround) this.fall = 0;
    this.wasGround = g.onGround;
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.squashV += (-190 * this.squash - 19 * this.squashV) * h; this.squash += this.squashV * h; }
  }

  /** `wounded` slumps the idle, for the Hollow. */
  pose(out: Pose, style: Style, g: GaitInput, slouch: number) {
    const st = STANCES[style], t = g.time, m = this.move, run = this.run * m, sprint = this.sprint * m, breath = Math.sin(t * 1.9), slow = Math.sin(t * 0.7);
    // Arms first: relaxed or ready, then running and sprinting.
    out.fill(0); st.idle.sample(0, out);
    const layer = (clip: typeof st.idle, w: number) => { if (w > 0.001) { this.a.set(out); clip.sample(0, this.a); blend(out, out, this.a, w); } };
    layer(st.ready, this.alert * (1 - sprint));
    layer(st.run, run * (1 - this.alert * 0.75)); layer(st.sprint, sprint);

    // Weight shifts and breathing.
    const calm = 1 - m;
    out[P.hips] = slow * 0.012 * calm; out[P.hips + 1] = mix(-0.028, -0.085, this.alert * calm) + breath * 0.004 * calm;
    out[P.hipRot + 1] = mix(-0.14, -0.42, this.alert) * calm; out[P.hipRot + 2] = slow * 0.02 * calm;
    out[P.chest] = mix(0.02, 0.14, this.alert) + breath * 0.018 + slouch * 0.42; out[P.chest + 1] = mix(-0.05, -0.32, this.alert) * calm + slow * 0.015; out[P.chest + 2] = -slow * 0.012 + slouch * 0.09;
    out[P.head] = -breath * 0.008 + slouch * 0.3; out[P.head + 1] = 0; out[P.head + 2] = slouch * -0.16;
    for (const o of [P.handR, P.handL]) { out[o + 1] += breath * 0.006; out[o] += (o === P.handR ? 1 : -1) * breath * 0.004; }
    const wide = mix(0.105, 0.15, this.alert), stagger = mix(0.05, 0.17, this.alert);
    const foot = (o: number, x: number, y: number, z: number, pitch: number, yaw: number) => { out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = pitch; out[o + 4] = yaw; };
    foot(P.footL, -wide, 0, -stagger * 0.8, 0, 0.2); foot(P.footR, wide + 0.01, 0, stagger, 0, -0.55);

    if (m > 0.002) this.legs(out, m, run, sprint);
    if (m > 0.002 && !st.twoHanded) this.swingArms(out, m, run, sprint, style);
    if (this.crouch > 0.002) {
      const c = this.crouch;
      out[P.hips + 1] -= 0.25 * c; out[P.hips + 2] += 0.05 * c; out[P.hipRot] += 0.24 * c; out[P.chest] += 0.42 * c; out[P.head] += 0.06 * c;
      out[P.footL + 2] -= 0.12 * c * calm; out[P.footR + 2] += 0.12 * c * calm; out[P.footR + 3] += 0.5 * c * calm;
      const loose = c * (1 - this.alert);
      out[P.handL] += 0.03 * loose; out[P.handL + 1] += 0.16 * loose; out[P.handL + 2] -= 0.16 * loose;
    }
    if (this.squash > 0.001 || this.squash < -0.001) {
      const s = Math.max(-0.04, Math.min(0.42, this.squash));
      out[P.hips + 1] -= s; out[P.chest] += s * 1.5; out[P.hipRot] += s * 0.7; out[P.head] -= s * 0.3;
      out[P.footL] -= s * 0.16; out[P.footR] += s * 0.16;
      out[P.handL] -= s * 0.35; out[P.handL + 1] += s * 0.25; out[P.handR] += s * 0.2;
    }
    if (this.air > 0.002) this.airborne(out, this.air, t);
    if (this.swim > 0.002) this.paddle(out, this.swim, m, t);
    if (this.fly > 0.002) this.glide(out, this.fly, m, sprint, t);
  }

  private legs(out: Pose, m: number, run: number, sprint: number) {
    const duty = mix(mix(0.62, 0.36, run), 0.3, sprint), step = mix(mix(0.72, 1.95, run), 2.5, sprint);
    const S = Math.min(1.06, step * 2 * duty), lift = mix(mix(0.1, 0.3, run), 0.4, sprint), ph = this.phase;
    for (const [o, side, off] of [[P.footL, -1, 0], [P.footR, 1, 0.5]] as const) {
      const p = (ph + off) % 1;
      let along: number, y: number, pitch: number;
      if (p < duty) {
        const k = p / duty;
        along = mix(S / 2, -S / 2, k);
        pitch = k < 0.2 ? -0.28 * (1 - k / 0.2) * (1 - sprint) : bump(0.5, 1, k) * mix(0.55, 0.95, run);
        y = 0;
      } else {
        const k = (p - duty) / (1 - duty), e = k * k * (3 - 2 * k);
        along = mix(-S / 2, S / 2, e) + Math.sin(k * Math.PI) * 0.04;
        // The heel whips up behind, then the knee drives through.
        y = lift * Math.sin(Math.PI * Math.pow(k, 0.72));
        pitch = mix(mix(0.6, 1.15, run) * (1 - bump(0.25, 0.95, k)), -0.28, bump(0.7, 1, k));
      }
      y += Math.max(0, Math.sin(Math.max(0, pitch))) * 0.13;
      const x = side * mix(0.085, 0.05, run) + this.dx * along, z = -this.dz * along;
      // Backwards and sideways steps keep the foot flatter.
      const flat = mix(0.35, 1, clamp01(this.dz));
      const want = [x, y, z, pitch * flat, side * -0.08 - this.dx * 0.25];
      for (let i = 0; i < 5; i++) out[o + i] = mix(out[o + i], want[i], m);
    }
    const mid = (ph - duty / 2) * TAU * 2, swing = Math.cos((ph - duty / 2) * TAU);
    // Walking vaults over the leg; running sinks into it.
    out[P.hips + 1] += (mix(0.014, -0.036, run) * Math.cos(mid) - mix(0.012, 0.05, run) - 0.045 * sprint) * m;
    out[P.hips] += swing * -0.014 * m;
    const twist = swing * mix(0.1, 0.24, run) * m * (0.4 + 0.6 * Math.abs(this.dz));
    const lean = (mix(0.05, 0.2, run) + sprint * 0.42) * m;
    out[P.hipRot] += lean * 0.45 * this.dz; out[P.hipRot + 1] += -twist; out[P.hipRot + 2] += swing * 0.045 * m - this.dx * 0.06 * m;
    out[P.chest] += lean * (this.dz > 0 ? 1 : 0.35) * Math.sign(this.dz || 1); out[P.chest + 1] += twist * 1.35; out[P.chest + 2] += -this.dx * mix(0.06, 0.16, run) * m;
    out[P.head] += lean * 0.12;
  }

  private swingArms(out: Pose, m: number, run: number, sprint: number, style: Style) {
    const s = Math.cos((this.phase - 0.18) * TAU) * m * (1 - sprint * 0.75), reach = mix(0.17, 0.27, run);
    const arm = (o: number, k: number) => { out[o + 2] += -s * reach * k; out[o + 1] += (Math.max(0, s * k) * 0.13 + Math.max(0, -s * k) * 0.03) * m; out[o] += (o === P.handL ? 1 : -1) * Math.max(0, s * k) * 0.07; };
    if (out[P.grip] < 0.5) arm(P.handL, -1);
    arm(P.handR, style === 'unarmed' ? 1 : 0.35);
  }

  private airborne(out: Pose, w: number, t: number) {
    const up = bump(-0.35, 0.5, this.rise), a = this.a, flutter = Math.sin(t * 11) * 0.02 * (1 - up);
    a.set(out);
    // Rising: one knee driven up. Falling: legs trailing, arms out for balance.
    a[P.footL] = -0.1; a[P.footL + 1] = mix(0.12, 0.36, up); a[P.footL + 2] = mix(-0.16, -0.26, up); a[P.footL + 3] = mix(0.35, 0.5, up); a[P.footL + 4] = 0.1;
    a[P.footR] = mix(0.16, 0.09, up); a[P.footR + 1] = mix(0.24, 0.06, up); a[P.footR + 2] = mix(0.3, 0.24, up); a[P.footR + 3] = mix(0.9, 1.0, up); a[P.footR + 4] = -0.12;
    a[P.hips + 1] = 0.02; a[P.hipRot] = mix(0.1, 0.05, up);
    a[P.chest] = mix(0.3, -0.02, up); a[P.head] = mix(0.35, -0.1, up);
    if (out[P.grip] < 0.5) { a[P.handL] = mix(-0.5, -0.34, up); a[P.handL + 1] = mix(0.06, -0.3, up) + flutter; a[P.handL + 2] = mix(0.02, 0.12, up); }
    if (out[P.grip] < 0.5) { a[P.handR] = mix(0.48, 0.38, up); a[P.handR + 1] = mix(-0.08, -0.4, up) - flutter; a[P.handR + 2] = mix(0.12, 0.06, up); }
    blend(out, out, a, w);
  }

  private paddle(out: Pose, w: number, m: number, t: number) {
    const a = this.a, k = t * mix(3.2, 7, m), s = Math.sin(k), c = Math.cos(k);
    a.set(out);
    a[P.flip] = 1.12 * m; a[P.hips + 1] = -0.06 + Math.sin(t * 2) * 0.03; a[P.chest] = 0.12; a[P.head] = 0.1 * m;
    for (const [o, side] of [[P.footL, 1], [P.footR, -1]] as const) { a[o] = -side * 0.09; a[o + 1] = mix(0.12 + side * s * 0.05, 0.05, m); a[o + 2] = side * s * mix(0.2, 0.17, m) + 0.05; a[o + 3] = 0.9; a[o + 4] = 0; }
    // Breaststroke while moving, slow treading when still.
    const pull = 0.5 + 0.5 * s;
    a[P.handL] = mix(-0.38 - c * 0.1, -mix(0.1, 0.46, pull), m); a[P.handL + 1] = mix(-0.2 + s * 0.06, mix(0.42, -0.1, pull), m); a[P.handL + 2] = mix(-0.22, -0.16, m);
    if (a[P.grip] < 0.5) { a[P.handR] = mix(0.38 - c * 0.1, mix(0.1, 0.46, pull), m); a[P.handR + 1] = mix(-0.2 - s * 0.06, mix(0.42, -0.1, pull), m); a[P.handR + 2] = mix(-0.22, -0.16, m); }
    blend(out, out, a, w);
  }

  private glide(out: Pose, w: number, m: number, sprint: number, t: number) {
    const a = this.a, bob = Math.sin(t * 1.8);
    a.set(out);
    a[P.flip] = mix(0.08, mix(0.55, 1.15, sprint), m) * Math.max(0, this.dz); a[P.hips + 1] = 0.05 + bob * 0.03; a[P.chest] = mix(-0.05, 0.05, m); a[P.head] = -0.1 * m;
    a[P.footL] = -0.07; a[P.footL + 1] = 0.05 + bob * 0.02; a[P.footL + 2] = 0.08; a[P.footL + 3] = 1.05; a[P.footL + 4] = 0.05;
    a[P.footR] = 0.08; a[P.footR + 1] = 0.24 + bob * 0.03; a[P.footR + 2] = 0.12; a[P.footR + 3] = 1.0; a[P.footR + 4] = -0.05;
    a[P.handL] = mix(-0.42, -0.34, m); a[P.handL + 1] = mix(-0.36, -0.46, m) + bob * 0.02; a[P.handL + 2] = mix(0.0, 0.16, m);
    blend(out, out, a, w);
  }
}
