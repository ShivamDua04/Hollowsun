import * as THREE from 'three';
import type { Ctx, FxApi } from '../core/contract';
import { BLOCKS } from '../blocks';
import type { Batch, Clock, Handle } from './batch';
import * as S from './shapes';
import { DECAL, Ground, NO_GROUND, surfaceY } from './ground';
import { Trail, Veil } from './trail';
import { Timeline, type Script } from './timeline';

type V3 = THREE.Vector3;
const v = () => new THREE.Vector3();
const UPWARDS = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
const _c = new THREE.Color(), _d = v(), _e = v(), _x = v(), _y = v();
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** The full effects library. `ctx.fx` is always one of these: `fxOf(ctx)` gives access to more than FxApi has. */
export const fxOf = (ctx: Ctx) => ctx.fx as Fx;

/**
 * All effects, drawn as a handful of instanced batches and animated in shaders on game time.
 * Colours are sRGB hex. `boost` values above 1 make a colour glow.
 */
export class Fx implements FxApi {
  readonly clock: Clock = { value: 0 };
  readonly group = new THREE.Group();
  /** Runs scripted sequences on game time. */
  readonly timeline = new Timeline();
  readonly batches: Record<'sparks' | 'puffs' | 'slashes' | 'bolts' | 'beams' | 'balls' | 'glows' | 'shells' | 'spikes' | 'rocks', Batch>;
  private ground: Ground;
  private trails: Trail[] = [];
  private shroud = new Veil();
  private warm = 3;
  /** Share of particles made, set by the graphics preset. */
  density = 1;

  constructor(private ctx: Ctx) {
    const c = this.clock;
    this.batches = {
      sparks: S.sparks(c), puffs: S.puffs(c), slashes: S.slashes(c), bolts: S.bolts(c), beams: S.beams(c),
      balls: S.balls(c), glows: S.glows(c), shells: S.shells(c), spikes: S.spikes(c), rocks: S.rocks(c),
    };
    for (const b of Object.values(this.batches)) this.group.add(b.mesh);
    this.ground = new Ground(this.group, ctx.world, c);
    this.group.add(this.shroud.mesh);
    for (let i = 0; i < 4; i++) this.addTrail();
    ctx.scene.add(this.group);
  }

  private addTrail() { const t = new Trail(); this.trails.push(t); this.group.add(t.mesh); return t; }
  private many(count: number, most: number) { return Math.min(most, count > 0 ? Math.max(1, Math.round(count * this.density)) : 0); }
  private color(hex: number, boost = 1) { return _c.set(hex).multiplyScalar(boost); }
  /** Surface height below a point, for sparks to land on and shapes to stand on. */
  floor(at: V3, down = 9) { const y = surfaceY(this.ctx.world, at.x, at.y + 0.2, at.z, 5, down); return y === NO_GROUND ? at.y - 60 : y; }

  // --- FxApi --------------------------------------------------------------

  slash(at: V3, dir: V3, o: { color: number; size: number; roll?: number; seconds?: number; thickness?: number; arc?: number; ink?: number; bright?: number; delay?: number; curl?: number; reveal?: number }): Handle {
    return this.batches.slashes.add(o.seconds ?? 0.32, at, dir, this.color(o.color),
      [o.size, o.roll ?? 0, o.arc ?? 1.25, (o.thickness ?? 0.42) * (o.thickness ? 1 : o.size)], [o.curl ?? 0, o.ink ?? 0.9, o.bright ?? 1, o.reveal ?? 0.3], o.delay);
  }

  lightning(a: V3, b: V3, o: { color: number; width?: number; seconds?: number; branches?: number; jag?: number; delay?: number }): void {
    const len = a.distanceTo(b), n = THREE.MathUtils.clamp(Math.ceil(len / 13), 1, 6), life = o.seconds ?? 0.4, w = o.width ?? 0.09, jag = o.jag ?? 1;
    const seed = Math.random(), bolts = this.batches.bolts, c = this.color(o.color);
    const one = (from: number, to: number, width: number, q: number[]) => {
      const h = bolts.add(life, a, b, c, [width, from, to, jag], q, o.delay);
      h.set(8, c.r, c.g, c.b, seed);
    };
    for (let i = 0; i < n; i++) one(i / n, (i + 1) / n, w, [0, 0, 0, -1]);
    _d.subVectors(b, a).normalize();
    for (let i = 0; i < (o.branches ?? 3); i++) {
      const reach = Math.min(len * 0.4, 9) * rand(0.35, 1);
      _e.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).addScaledVector(_d, 0.9).normalize().multiplyScalar(reach);
      one(0, 1, w * 0.55, [_e.x, _e.y, _e.z, rand(0.08, 0.85)]);
    }
  }

  burst(at: V3, o: { color: number; count?: number; speed?: number; size?: number; seconds?: number; gravity?: number; dir?: V3; spread?: number; kind?: keyof typeof S.SPARK; drag?: number; radius?: number; boost?: number; opacity?: number }): void {
    const n = this.many(o.count ?? 24, 400), speed = o.speed ?? 8, c = this.color(o.color, o.boost ?? 2.2), kind = S.SPARK[o.kind ?? 'streak'], b = this.batches.sparks, d = b.data, floor = this.floor(at);
    const cos = Math.cos(o.dir ? o.spread ?? 0.6 : Math.PI);
    if (o.dir) { _d.copy(o.dir).normalize(); _x.crossVectors(_d, Math.abs(_d.y) > 0.9 ? _y.set(1, 0, 0) : UPWARDS).normalize(); _y.crossVectors(_x, _d); }
    else { _d.set(0, 1, 0); _x.set(1, 0, 0); _y.set(0, 0, 1); }
    for (let i = 0; i < n; i++) {
      const z = 1 - Math.random() * (1 - cos), r = Math.sqrt(1 - z * z), a = Math.random() * 6.2832, sp = speed * (0.25 + 0.9 * Math.random() ** 1.5), life = (o.seconds ?? 0.6) * rand(0.45, 1);
      _e.copy(_d).multiplyScalar(z).addScaledVector(_x, r * Math.cos(a)).addScaledVector(_y, r * Math.sin(a));
      const k = b.alloc(life), off = o.radius ? o.radius * Math.cbrt(Math.random()) : 0;
      d[k] = at.x + _e.x * off; d[k + 1] = at.y + _e.y * off; d[k + 2] = at.z + _e.z * off;
      d[k + 4] = _e.x * sp; d[k + 5] = _e.y * sp; d[k + 6] = _e.z * sp;
      d[k + 8] = c.r; d[k + 9] = c.g; d[k + 10] = c.b; d[k + 11] = Math.random();
      d[k + 12] = (o.size ?? 0.045) * rand(0.6, 1.4); d[k + 13] = o.gravity ?? 13; d[k + 14] = o.drag ?? 2.2; d[k + 15] = kind;
      d[k + 16] = floor; d[k + 17] = rand(-5, 5); d[k + 18] = o.opacity ?? 0.8; d[k + 19] = 0;
    }
  }

  ring(at: V3, o: { color: number; radius: number; seconds?: number; width?: number; strength?: number }): void {
    const seconds = o.seconds ?? 0.6, cover = this.ground.paint({ kind: DECAL.ring, at, radius: o.radius, seconds, color: this.color(o.color, 1.4), width: o.width ?? Math.max(0.5, o.radius * 0.12), strength: o.strength });
    if (cover < 0.35) this.halo(at, UPWARDS, { color: o.color, size: o.radius, seconds });
  }

  beam(a: V3, b: V3, o: { color: number; width: number; seconds?: number; grow?: number; fade?: number; dark?: boolean; taper?: number; bright?: number; flow?: number; delay?: number }): Handle {
    return this.batches.beams.add(o.seconds ?? 0.35, a, b, this.color(o.color), [o.width / 2, o.grow ?? 0.18, o.fade ?? 0.55, o.flow ?? 26], [o.dark ? 1 : 0, o.taper ?? 0, o.bright ?? 1, 0], o.delay);
  }

  explosion(at: V3, o: { color: number; radius: number; seconds?: number; smoke?: number; ring?: boolean }): void {
    const R = o.radius, s = o.seconds ?? 0.75 + R * 0.09, hot = o.color;
    this.flare(at, { color: hot, size: R * 3.2, seconds: 0.22 });
    this.impact(at, { color: hot, size: R * 1.5, seconds: 0.2 });
    this.shock(at, { color: hot, radius: R * 1.7, seconds: 0.32 });
    this.ball(at, { color: hot, radius: R * 0.62, seconds: s, vel: ZERO });
    const lobes = Math.min(9, 4 + Math.floor(R));
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * 6.2832 + Math.random();
      this.ball(at, { color: hot, radius: R * rand(0.3, 0.48), seconds: s * rand(0.75, 1.1), vel: _e.set(Math.cos(a) * R * 2.6, R * rand(0.4, 2.6), Math.sin(a) * R * 2.6), drag: 3.6, rise: 1 });
    }
    this.burst(at, { color: hot, count: Math.min(120, 26 + R * 9), speed: 7 + R * 3, size: 0.05 + R * 0.006, seconds: 0.5 + R * 0.12, gravity: 15 });
    this.burst(at, { color: hot, count: 14 + R * 3, speed: 3 + R, size: 0.09, seconds: 1.4, gravity: -1.2, kind: 'mote' });
    if (o.ring !== false) this.ring(at, { color: hot, radius: R * 2.1, seconds: 0.5 });
    this.smoke(at, { color: o.smoke ?? 0x2a2530, count: 5 + Math.floor(R), size: R * 0.62, seconds: s * 1.7, rise: 1.3 });
    this.light(at, { color: hot, intensity: 1.3, radius: R * 2.6, seconds: s * 0.8 });
  }

  telegraph(at: V3, o: { color: number; radius: number; seconds: number; dir?: V3; angle?: number; length?: number }): void {
    const dir = o.dir && _d.set(o.dir.x, 0, o.dir.z).lengthSq() > 1e-6 ? _d.normalize().clone() : undefined;
    this.ground.paint({ kind: DECAL.warn, at, radius: o.radius, seconds: o.seconds, color: this.color(o.color), dir, angle: o.angle, length: dir && o.length });
  }

  trail(sample: (base: V3, tip: V3) => void, o: { color: number; seconds?: number; alive: () => boolean; boost?: number }): void {
    const t = this.trails.find((x) => !x.busy) ?? (this.trails.length < 20 ? this.addTrail() : null);
    t?.start(sample, this.color(o.color, o.boost ?? 1.5), o.seconds ?? 0.22, o.alive);
  }

  light(at: V3, o: { color: number; intensity: number; radius: number; seconds: number }): void {
    this.ground.paint({ kind: DECAL.pool, at, radius: Math.min(26, o.radius), seconds: o.seconds, color: this.color(o.color, o.intensity * 0.8) });
    this.glow(at, { color: o.color, size: Math.min(5, o.radius * 0.5), seconds: o.seconds, bright: o.intensity * 0.28 });
  }

  smoke(at: V3, o: { color: number; count?: number; size?: number; seconds?: number; rise?: number; spread?: number; opacity?: number; vel?: V3 }): void {
    const n = this.many(o.count ?? 6, 60), size = o.size ?? 0.8, c = this.color(o.color);
    c.r = c.r * 0.7 + 0.01; c.g = c.g * 0.7 + 0.01; c.b = c.b * 0.7 + 0.012;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, r = (o.spread ?? size * 1.6) * Math.sqrt(Math.random()), b = this.batches.puffs, k = b.alloc((o.seconds ?? 1.4) * rand(0.6, 1.1), 0), d = b.data;
      d[k] = at.x + Math.cos(a) * r * 0.5; d[k + 1] = at.y + rand(-0.2, 0.4) * size; d[k + 2] = at.z + Math.sin(a) * r * 0.5;
      d[k + 4] = Math.cos(a) * r * 1.4 + (o.vel?.x ?? 0); d[k + 5] = (o.rise ?? 1) * rand(0.6, 1.4) + (o.vel?.y ?? 0); d[k + 6] = Math.sin(a) * r * 1.4 + (o.vel?.z ?? 0);
      d[k + 8] = c.r; d[k + 9] = c.g; d[k + 10] = c.b; d[k + 11] = Math.random();
      d[k + 12] = size * rand(0.7, 1.3); d[k + 13] = 0; d[k + 14] = 1.4; d[k + 15] = S.SPARK.smoke;
      d[k + 16] = -1e4; d[k + 17] = rand(-0.5, 0.5); d[k + 18] = o.opacity ?? 0.7; d[k + 19] = 1.1;
    }
  }

  // --- More building blocks -----------------------------------------------

  /** Soft ball of light in the air. */
  glow(at: V3, o: { color: number; size: number; seconds: number; bright?: number; delay?: number }) { return this.flat(at, ZERO, 'soft', { ...o, bright: o.bright ?? 1 }); }
  /** Lens star, for the frame something becomes dangerous. */
  flare(at: V3, o: { color: number; size: number; seconds?: number; bright?: number; delay?: number }) { return this.flat(at, ZERO, 'flare', { seconds: 0.25, bright: 1, ...o }); }
  /** Comic-book burst of light and ink spikes. */
  impact(at: V3, o: { color: number; size: number; seconds?: number; ink?: number; delay?: number }) { return this.flat(at, ZERO, 'impact', { seconds: 0.22, bright: 1, ink: 1, detail: Math.random() * 6, ...o }); }
  /** Ring that expands in the air, facing `dir`. */
  halo(at: V3, dir: V3, o: { color: number; size: number; seconds?: number; bright?: number; delay?: number }) { return this.flat(at, dir, 'halo', { seconds: 0.4, grow: 5, ...o, bright: o.bright ?? 1, size: o.size / 6 }); }
  /** Rite circle floating in the air. `sides` picks its polygon. */
  circle(at: V3, dir: V3, o: { color: number; size: number; seconds: number; sides?: number; ink?: number; bright?: number; delay?: number }) { return this.flat(at, dir, 'sigil', { bright: 1.1, ink: 0.35, detail: o.sides ?? 6, ...o }); }
  /** Rite circle painted on the ground. */
  sigil(at: V3, o: { color: number; radius: number; seconds: number; sides?: number; strength?: number }) { this.ground.paint({ kind: DECAL.sigil, at, radius: o.radius, seconds: o.seconds, color: this.color(o.color), width: o.sides ?? 6, strength: o.strength }); }
  /** Black disc with a burning corona. */
  eclipse(at: V3, dir: V3, o: { color: number; size: number; seconds: number }) { return this.flat(at, dir, 'eclipse', { bright: 1, ...o }); }
  private flat(at: V3, dir: V3, kind: keyof typeof S.GLOW, o: { color: number; size: number; seconds: number; grow?: number; bright: number; spin?: number; detail?: number; ink?: number; fadeIn?: number; delay?: number }): Handle {
    return this.batches.glows.add(o.seconds, at, dir, this.color(o.color), [o.size, S.GLOW[kind], o.grow ?? 0, o.bright], [o.spin ?? 0, o.detail ?? 0, o.ink ?? 0, o.fadeIn ?? 0], o.delay);
  }

  /** Fissures of light in the ground that cool down. */
  cracks(at: V3, o: { color: number; radius: number; seconds?: number; strength?: number }) { this.ground.paint({ kind: DECAL.cracks, at, radius: o.radius, seconds: o.seconds ?? 2.5, color: this.color(o.color), strength: o.strength }); }
  scorch(at: V3, o: { color: number; radius: number; seconds?: number }) { this.ground.paint({ kind: DECAL.scorch, at, radius: o.radius, seconds: o.seconds ?? 5, color: this.color(o.color, 1.5) }); }

  /** Transparent bubble of pressure. */
  shock(at: V3, o: { color: number; radius: number; seconds?: number; bright?: number }) { return this.batches.shells.add(o.seconds ?? 0.4, at, ZERO, this.color(o.color), [o.radius, S.SHELL.shock, 0.85, o.bright ?? 1.6], [1, 0, 0, 0]); }
  /** Solid black sphere with a burning rim. */
  orb(at: V3, o: { color: number; radius: number; seconds: number; grow?: number; fade?: number; spin?: number; bright?: number }) { return this.batches.shells.add(o.seconds, at, ZERO, this.color(o.color), [o.radius, S.SHELL.orb, 1, o.bright ?? 1], [o.grow ?? 0.2, o.fade ?? 0.12, o.spin ?? 5, 0]); }
  /** Small sun with a cracked crust. */
  sun(at: V3, o: { color: number; radius: number; seconds: number; grow?: number; fade?: number }) { return this.batches.shells.add(o.seconds, at, ZERO, this.color(o.color), [o.radius, S.SHELL.sun, 1, 1], [o.grow ?? 0.2, o.fade ?? 0.05, 0, 0]); }
  /** Protective bubble with faceted edges. */
  ward(at: V3, o: { color: number; radius: number; seconds: number; bright?: number }) { return this.batches.shells.add(o.seconds, at, ZERO, this.color(o.color), [o.radius, S.SHELL.ward, 0.3, o.bright ?? 1], [0.12, 0, 0, 0]); }

  /** One lump of fire that cools into smoke. */
  ball(at: V3, o: { color: number; radius: number; seconds: number; vel?: V3; drag?: number; rise?: number; grow?: number; cool?: number; soot?: number; delay?: number; churn?: number }) {
    return this.batches.balls.add(o.seconds, at, o.vel ?? ZERO, this.color(o.color), [o.radius, o.drag ?? 2, o.rise ?? 0.6, o.grow ?? 0.35], [o.cool ?? 1.2, 1.9, o.soot ?? 0.3, o.churn ?? 0.6], o.delay);
  }

  /** Crystal that shoots out along `dir` and later withdraws. */
  spike(at: V3, dir: V3, o: { color: number; length: number; width?: number; seconds: number; rise?: number; fall?: number; glow?: number; milk?: number; delay?: number }) {
    return this.batches.spikes.add(o.seconds, at, dir, this.color(o.color), [o.length, o.width ?? o.length * 0.28, (o.rise ?? 0.12) / o.seconds, o.fall ?? 0.2], [o.glow ?? 1, o.milk ?? 1, 0, 0], o.delay);
  }

  /** Cone of spikes bursting from one point, for impacts. */
  spikeBurst(at: V3, o: { color: number; count: number; length: number; seconds: number; dir?: V3; spread?: number; glow?: number; milk?: number }) {
    for (let i = 0; i < o.count; i++) {
      const a = (i / o.count) * 6.2832 + Math.random() * 0.6, tilt = (o.spread ?? 0.8) * (0.25 + 0.75 * Math.random());
      const up = o.dir ?? UPWARDS; _x.crossVectors(up, Math.abs(up.y) > 0.9 ? _y.set(1, 0, 0) : UPWARDS).normalize(); _y.crossVectors(_x, up);
      _e.copy(up).multiplyScalar(Math.cos(tilt)).addScaledVector(_x, Math.sin(tilt) * Math.cos(a)).addScaledVector(_y, Math.sin(tilt) * Math.sin(a));
      this.spike(at, _e, { color: o.color, length: o.length * rand(0.5, 1.1) * (1.25 - tilt * 0.4), seconds: o.seconds * rand(0.85, 1.1), glow: o.glow, milk: o.milk, delay: Math.random() * 0.06 });
    }
  }

  /** Energy streaming in to a point, for charging. */
  gather(at: V3, o: { color: number; radius: number; count: number; seconds?: number; size?: number; swirl?: number; kind?: 'mote' | 'streak' | 'flake'; boost?: number; opacity?: number; flat?: number }): void {
    const b = this.batches.sparks, d = b.data, c = this.color(o.color, o.boost ?? 2);
    for (let i = 0, n = this.many(o.count, 400); i < n; i++) {
      _e.set(rand(-1, 1), rand(-1, 1) * (o.flat ?? 1), rand(-1, 1)).normalize().multiplyScalar(o.radius * rand(0.6, 1.1));
      const k = b.alloc((o.seconds ?? 0.5) * rand(0.6, 1.1));
      d[k] = at.x + _e.x; d[k + 1] = at.y + _e.y; d[k + 2] = at.z + _e.z; d[k + 4] = at.x; d[k + 5] = at.y; d[k + 6] = at.z;
      d[k + 8] = c.r; d[k + 9] = c.g; d[k + 10] = c.b; d[k + 11] = Math.random();
      d[k + 12] = (o.size ?? 0.05) * rand(0.6, 1.3); d[k + 13] = 0; d[k + 14] = 0; d[k + 15] = 10 + S.SPARK[o.kind ?? 'streak'];
      d[k + 16] = -1e4; d[k + 17] = o.swirl ?? 1.6; d[k + 18] = o.opacity ?? 0.8; d[k + 19] = 0;
    }
  }

  /** Textured pieces of a real block type. With `into`, they are dragged there instead of falling. */
  rubble(at: V3, o: { block: number; count: number; speed?: number; size?: number; seconds?: number; spread?: number; dir?: V3; into?: V3; color?: number; heat?: number; gravity?: number }): void {
    const def = BLOCKS[o.block], b = this.batches.rocks, d = b.data, floor = this.floor(at);
    if (!def || def.shape === 'air' || def.shape === 'liquid') return;
    const c = this.color(o.color ?? 0xffffff, 1.6), layer = def.faces[3];
    for (let i = 0, n = this.many(o.count, 80); i < n; i++) {
      const k = b.alloc((o.seconds ?? 1.6) * rand(0.6, 1.1)), sp = (o.speed ?? 7) * rand(0.4, 1.1), r = o.spread ?? 0.6;
      _e.set(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).normalize();
      if (o.dir) _e.lerp(o.dir, 0.6).normalize();
      d[k] = at.x + rand(-r, r); d[k + 1] = at.y + rand(0, r * 0.5); d[k + 2] = at.z + rand(-r, r);
      if (o.into) { d[k + 4] = o.into.x; d[k + 5] = o.into.y; d[k + 6] = o.into.z; } else { d[k + 4] = _e.x * sp; d[k + 5] = _e.y * sp; d[k + 6] = _e.z * sp; }
      d[k + 8] = c.r; d[k + 9] = c.g; d[k + 10] = c.b; d[k + 11] = Math.random();
      d[k + 12] = (o.size ?? 0.3) * rand(0.4, 1.3); d[k + 13] = o.gravity ?? 22; d[k + 14] = 0.4; d[k + 15] = o.into ? 1 : 0;
      d[k + 16] = layer; d[k + 17] = floor; d[k + 18] = o.heat ?? (o.color === undefined ? 0 : 0.5); d[k + 19] = rand(2, 5);
    }
  }

  /** Drowns the world in a colour while effects stay bright. */
  veil(color: number, o: { strength: number; seconds: number; attack?: number; release?: number }) { this.shroud.set(this.color(color), o.strength, o.seconds, o.attack ?? 0.12, o.release ?? 0.4); }

  /** Runs a script on game time, e.g. `fx.play(function* () { yield 0.3; ... })`. */
  play(script: Script) { return this.timeline.play(script); }

  update(dt: number): void {
    this.clock.value += dt;
    this.timeline.update(dt);
    const now = this.clock.value, warm = this.warm > 0;
    if (warm) this.warm--;
    for (const t of this.trails) { t.update(now, dt); t.mesh.visible = warm || t.busy; }
    this.shroud.update(dt, warm);
    this.ground.sync(warm);
    let busy = this.ground.busy;
    for (const k in this.batches) { const b = this.batches[k as keyof Fx['batches']]; b.sync(warm); busy ||= b.busy; }
    // Keeps shader time small enough to stay precise over a long session.
    if (!busy && now > 600 && !this.trails.some((t) => t.busy)) { this.clock.value = 0; for (const b of Object.values(this.batches)) b.reset(); this.ground.reset(); }
  }
}
