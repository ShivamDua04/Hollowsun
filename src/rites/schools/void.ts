import { Color } from 'three';
import * as B from '../../blocks';
import type { Actor } from '../../core/contract';
import type { Handle } from '../../fx/batch';
import { over, type Script } from '../../fx/timeline';
import { drag, INK, lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';
import { breakable } from '../terrain';

const PALE = 0xe9dcff;
const _violet = new Color(0x9a4dff);

/** Tears loose blocks off the ground around a point and drags them into it. */
export function uproot(k: Cast, at: V3, radius: number, count: number, remove: boolean) {
  const w = k.ctx.world;
  for (let i = 0; i < count; i++) {
    const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * radius, p = k.ground(vec(at.x + Math.cos(a) * r, at.y + 0.5, at.z + Math.sin(a) * r), 8), x = Math.floor(p.x), y = Math.floor(p.y) - 1, z = Math.floor(p.z);
    if (!breakable(w, x, y, z)) continue;
    k.fx.rubble(vec(x + 0.5, y + 0.6, z + 0.5), { block: w.get(x, y, z), count: 1, spread: 0.1, size: 0.75, seconds: 0.95, into: at, color: k.color, heat: 0.25 });
    if (remove) k.carver.cut(x, y, z);
  }
}

export const refusal: Rite = {
  def: {
    id: 'refusal', name: 'Refusal', school: 'void', cost: 16, cooldown: 4, input: 'tap', unlock: { level: 6 },
    description: 'Open your hand and decline everything in front of it.',
  },
  lock: 0.4,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castPalm', 1.5);
    const h = k.hand().addScaledVector(k.dir, 0.5);
    fx.gather(h, { color: k.color, radius: 2.4, count: 40, seconds: 0.13, swirl: 3 }); fx.orb(h, { color: k.color, radius: 0.3, seconds: 0.18 });
    k.sfx('void', undefined, { pitch: 1.6 });
    yield 0.12;
    k.refresh();
    const { dir } = k, from = k.chest();
    k.sfx('explosion', undefined, { pitch: 1.4, volume: 0.7 }); k.shake(0.5, 0.3); ctx.cam.punch(12); ctx.post.impact(0.7);
    for (let i = 0; i < 5; i++) fx.halo(h.clone().addScaledVector(dir, i * 1.9), dir, { color: i % 2 ? PALE : k.color, size: 2 + i * 1.5, seconds: 0.32 + i * 0.04, delay: i * 0.035 });
    fx.shock(h.clone().addScaledVector(dir, 2), { color: k.color, radius: 6.5, seconds: 0.35, bright: 2.4 });
    fx.impact(h, { color: k.color, size: 1.8 }); fx.ring(k.feet, { color: k.color, radius: 9, seconds: 0.4 });
    fx.burst(h, { color: PALE, count: 60, speed: 34, dir, spread: 0.65, seconds: 0.5, gravity: 2 });
    fx.smoke(k.ground(from.clone().addScaledVector(k.flat, 3)), { color: 0x3a3344, count: 9, size: 1.2, seconds: 1, vel: k.flat.clone().multiplyScalar(14), spread: 2.5 });
    const hit = ctx.actors.hostiles('player', from, 10).filter((a) => middle(a).sub(from).normalize().dot(dir) > 0.35 || a.pos.distanceTo(k.feet) < 3);
    for (const a of hit) {
      const d = k.damage(24, { poise: 70, status: 'gravity', seconds: 4 });
      d.knockback = dir.clone().multiplyScalar(lerp(30, 17, a.pos.distanceTo(from) / 10)).setY(8);
      a.takeDamage(d); fx.impact(middle(a), { color: k.color, size: 1.3 });
      fx.play(slam(k, a));
    }
    if (hit.length) ctx.hitstop(0.08);
    // Loose ground in front is swept away with everything else.
    for (let i = 0; i < 26; i++) { const p = k.ground(from.clone().addScaledVector(dir, rand(2, 8)).addScaledVector(k.right, rand(-3, 3)), 5), x = Math.floor(p.x), y = Math.floor(p.y) - 1, z = Math.floor(p.z); if (B.BLOCKS[ctx.world.get(x, y + 1, z)]?.shape === 'plant') k.carver.cut(x, y + 1, z); else if (i < 9) { const id = k.carver.cut(x, y, z); if (id) fx.rubble(p, { block: id, count: 1, speed: 19, size: 0.6, dir: dir.clone().setY(0.5), seconds: 1.3 }); } }
    k.carver.flush();
  },
};

/** Extra damage when a thrown enemy hits a wall. */
function* slam(k: Cast, a: Actor): Script {
  let last = 99;
  for (let t = 0; t < 0.7 && a.alive; ) {
    t += yield 0;
    const v = Math.hypot(a.vel.x, a.vel.z);
    if (last - v > 7 && last < 98) {
      const m = middle(a);
      k.fx.impact(m, { color: k.color, size: 2 }); k.fx.cracks(a.pos, { color: k.color, radius: 2.5, seconds: 1.5 }); k.fx.smoke(m, { color: 0x3a3344, count: 4, size: 0.8 });
      k.sfx('hitHeavy', a.pos); k.quake(a.pos, 0.35, 0.2); k.ctx.hitstop(0.05);
      a.takeDamage(k.damage(26, { poise: 50 }));
      return;
    }
    last = v;
  }
}

export const drowningstar: Rite = {
  def: {
    id: 'drowningstar', name: 'Drowning Star', school: 'void', cost: 30, cooldown: 10, input: 'tap', unlock: { level: 13 },
    description: 'A star so heavy it fell through itself. Leave it somewhere crowded.',
  },
  lock: 0.45,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castPoint', 1.1); k.sfx('void');
    const at = k.spot(20).add(vec(0, 3, 0)), p = k.hand(), orb = fx.orb(p, { color: k.color, radius: 0.35, seconds: 4 });
    fx.gather(p, { color: k.color, radius: 1.8, count: 22, seconds: 0.2 });
    const from = p.clone();
    yield* over(0.28, (t) => { p.lerpVectors(from, at, t * t); p.y += Math.sin(t * 3.14) * 1.2; orb.move(p).hold(0.3); fx.burst(p, { color: k.color, count: 3, speed: 1.5, seconds: 0.4, gravity: 0, kind: 'mote', size: 0.09 }); });
    k.sfx('void', at, { pitch: 0.6 }); k.quake(at, 0.4, 0.4); fx.halo(at, UP, { color: k.color, size: 8, seconds: 0.4 }); fx.flare(at, { color: k.color, size: 4 });
    fx.veil(0x07030f, { strength: 0.6, seconds: 2.2, attack: 0.3, release: 0.4 });
    const floor = k.ground(at.clone()), R = 11, ringTilt = vec(rand(-0.3, 0.3), 1, rand(-0.3, 0.3)).normalize();
    let tick = 0, spit = 0, disc = 0;
    yield* over(2.1, (t, dt) => {
      const size = lerp(0.5, 1.5, Math.min(1, t * 2.5)) * (1 + 0.05 * Math.sin(k.fx.clock.value * 40));
      orb.set(12, size).move(at).hold(0.4);
      for (const a of k.near(at, R)) { drag(a, at, 85, dt); a.applyStatus('gravity', 3); }
      fx.gather(at, { color: k.color, radius: 8.5, count: 4, seconds: 0.75, swirl: 5, flat: 0.5, size: 0.06 });
      fx.gather(at, { color: PALE, radius: size * 2.6, count: 5, seconds: 0.35, swirl: 7, flat: 0.12, size: 0.035 });
      disc -= dt; if (disc <= 0) { disc = 0.16; fx.batches.glows.add(0.5, at, ringTilt, _violet, [size * 3.6, 3, -0.75, 1.7], [0, 0, 0, 0.2]); }
      spit -= dt; if (spit <= 0) { spit = 0.12; uproot(k, at, 6.5, 5, true); k.carver.flush(); k.quake(at, 0.16, 0.2); }
      tick -= dt; if (tick <= 0) { tick = 0.35; k.sfx('void', at, { pitch: 0.6 + t, volume: 0.4 }); for (const a of k.near(at, 3.4)) a.takeDamage(k.damage(7, { poise: 25 })); }
    });
    // It swallows itself. A held breath, and then everything comes back out.
    yield* over(0.14, (t) => { orb.set(12, 1.5 * (1 - t) ** 2 + 0.05).hold(0.4); for (const a of k.near(at, 6)) if (!a.isBoss) a.vel.multiplyScalar(0.7); });
    orb.kill();
    fx.flare(at, { color: PALE, size: 9, seconds: 0.3 });
    yield 0.07;
    k.sfx('explosion', at, { pitch: 0.7 }); k.sfx('shatter', at, { pitch: 0.6 }); ctx.post.impact(1); ctx.post.flash(k.color, 0.4, 0.2); ctx.hitstop(0.12); k.quake(at, 0.95, 0.7);
    fx.shock(at, { color: k.color, radius: 11, seconds: 0.45, bright: 3 }); fx.shock(at, { color: PALE, radius: 7, seconds: 0.3, bright: 2 });
    fx.impact(at, { color: k.color, size: 5, seconds: 0.26 }); fx.halo(at, UP, { color: PALE, size: 14, seconds: 0.5 }); fx.ring(floor, { color: k.color, radius: 13, seconds: 0.6 });
    fx.burst(at, { color: k.color, count: 150, speed: 24, seconds: 1, gravity: 4 }); fx.rubble(at, { block: B.VOID_STONE, count: 30, speed: 17, size: 0.55, color: k.color, heat: 0.5, seconds: 2 });
    ctx.crater(floor, 3.4, { scorch: B.VOID_STONE });
    k.area(at, 7.5, 74, { push: 14, lift: 9, poise: 90, edge: 0.7 });
  },
};

export const kneel: Rite = {
  def: {
    id: 'kneel', name: 'Kneel', school: 'void', cost: 34, cooldown: 12, input: 'tap', unlock: { level: 16 },
    description: 'A polite request, delivered by the full weight of the sky.',
  },
  lock: 0.7,
  *run(k) {
    const { fx, ctx } = k, at = k.spot(26), R = 6;
    k.pose('castPalm', 0.8);
    k.sfx('void', undefined, { pitch: 0.8 });
    fx.sigil(at, { color: k.color, radius: R, seconds: 2.2, sides: 4 }); fx.circle(at.clone().setY(at.y + 16), UP, { color: k.color, size: R, seconds: 1.9, sides: 4, ink: 0.8 });
    fx.veil(0x07030f, { strength: 0.55, seconds: 1.7, attack: 0.2, release: 0.5 });
    for (const a of k.near(at, R + 1)) a.applyStatus('chill', 2);
    yield 0.3;
    k.pose('castSlam', 0.9);
    const floor = at.clone();
    for (let press = 0; press < 4; press++) {
      const last = press === 3;
      for (let i = 0; i < 4; i++) fx.play(ringDrop(k, floor, R * (1 - i * 0.12), 13 - i * 1.5, 0.13 + i * 0.03));
      yield 0.13;
      ctx.hitstop(last ? 0.12 : 0.04); k.quake(at, last ? 1 : 0.5, last ? 0.7 : 0.25); k.sfx(last ? 'explosion' : 'hitHeavy', at, { pitch: 0.6 }); ctx.post.impact(last ? 0.9 : 0.3);
      fx.ring(floor, { color: last ? PALE : k.color, radius: R + 1 + press, seconds: 0.4 }); fx.cracks(floor, { color: k.color, radius: R + press * 0.6, seconds: 1.6 });
      fx.beam(floor.clone().setY(floor.y + 24), floor, { color: k.color, width: R * (last ? 1.5 : 0.6), seconds: 0.3, dark: true, grow: 0.05, fade: 0.9 });
      fx.burst(floor.clone().setY(floor.y + 0.3), { color: k.color, count: 36, speed: 13, dir: UP, spread: 1.5, seconds: 0.6, radius: 2 });
      // The ground gives way one flat step at a time, like a coin pressed into clay.
      const y = Math.floor(floor.y) - 1;
      for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, z); if (d > R - press * 0.5 + rand(-0.3, 0.3)) continue;
        const cx = Math.floor(at.x) + x, cz = Math.floor(at.z) + z;
        for (let h = y; h < y + 5; h++) { const id = k.carver.cut(cx, h, cz); if (id && Math.random() < 0.05) fx.rubble(vec(cx, h + 1, cz), { block: id, count: 1, speed: 9, size: 0.4 }); }
        if (last) k.carver.cut(cx, y - 1, cz, d > R - 2.6 ? B.VOID_STONE : B.BLACKSTONE);
      }
      k.carver.flush(); floor.y -= 1;
      for (const a of k.near(at, R + 1)) { a.applyStatus('stagger', 0.6); a.vel.set(0, -32, 0); k.strike(a, last ? 48 : 15, at, { push: 0, lift: -12, poise: 50, status: 'gravity', seconds: 3 }); fx.beam(middle(a).setY(a.pos.y + 9), a.pos, { color: k.color, width: 0.35, seconds: 0.25 }); }
      yield last ? 0.1 : 0.16;
    }
    fx.smoke(floor, { color: 0x3a3344, count: 14, size: 1.6, spread: R * 1.5, seconds: 1.6 });
  },
};

/** A ring of pressure falling onto the ground. */
function* ringDrop(k: Cast, at: V3, size: number, height: number, seconds: number) {
  const h = k.fx.batches.glows.add(seconds + 0.12, at, UP, _violet, [size, 3, 0, 2.2]), p = at.clone();
  yield* over(seconds, (t) => { p.y = at.y + 0.2 + height * (1 - t * t); h.move(p); });
}

export const unmake: Rite = {
  def: {
    id: 'unmake', name: 'Unmake', school: 'void', cost: 68, cooldown: 28, input: 'hold', unlock: { sovereign: 'nihil' },
    description: 'Fold a thing that is and a thing that is not into one sphere. Whatever it passes was never there.',
  },
  lock: 1, chargeTime: 1.3, minCharge: 0.4, chargePose: 'castSign',
  charging(k, charge) {
    k.refresh();
    const { fx, props } = k, c = k.chest().addScaledVector(k.dir, 1.5).add(vec(0, 0.35, 0)), a = k.time * (3 + 15 * charge), gap = 1.25 * (1 - charge) ** 0.7, r = lerp(0.16, 0.42, charge);
    if (!props.size) {
      props.set('dark', fx.orb(c, { color: k.color, radius: 0.2, seconds: 10 })); props.set('light', fx.sun(c, { color: PALE, radius: 0.2, seconds: 10 }));
      fx.sigil(k.feet, { color: k.color, radius: 3.6, seconds: 4, sides: 4 });
    }
    const o = vec().addScaledVector(k.right, Math.cos(a) * gap).addScaledVector(UP, Math.sin(a) * gap);
    (props.get('dark') as Handle).move(c.clone().add(o)).set(12, r).hold(0.4);
    (props.get('light') as Handle).move(c.clone().sub(o)).set(12, r * (charge >= 1 ? 0 : 0.85)).hold(0.4);
    fx.burst(c.clone().add(o), { color: k.color, count: 2, speed: 0.6, kind: 'mote', size: 0.09, gravity: 0, seconds: 0.4 });
    fx.burst(c.clone().sub(o), { color: PALE, count: 2, speed: 0.6, kind: 'mote', size: 0.07, gravity: 0, seconds: 0.4 });
    if (charge > 0.6 && Math.random() < 0.5) fx.lightning(c.clone().add(o), c.clone().sub(o), { color: k.color, width: 0.025, seconds: 0.12, branches: 1 });
    fx.gather(c, { color: k.color, radius: 3.5, count: 2, seconds: 0.35, swirl: 4 });
    fx.veil(0x06030c, { strength: 0.7 * charge, seconds: 0.2, attack: 0.05 });
    k.shake(0.12 * charge);
  },
  *run(k) {
    const { fx, ctx, charge } = k, start = k.chest().addScaledVector(k.dir, 1.6).add(vec(0, 0.35, 0));
    for (const h of k.props.values()) (h as Handle).kill();
    k.pose('castPalm', 0.8); ctx.combat.freeze(0.8);
    fx.veil(0x06030c, { strength: 0.85, seconds: 1.3, attack: 0.03, release: 0.6 });
    fx.flare(start, { color: PALE, size: 5, seconds: 0.2 }); k.sfx('ready', undefined, { pitch: 0.5 });
    yield 0.12;
    k.refresh();
    const dir = k.dir.clone(), R = lerp(1.6, 3.2, charge), range = lerp(30, 58, charge), p = start.clone().addScaledVector(dir, R), speed = 62;
    k.sfx('void', undefined, { pitch: 0.5 }); k.sfx('nuke', undefined, { volume: 0.35, pitch: 1.6 });
    k.shake(0.7, 0.8); ctx.cam.punch(14); ctx.post.impact(0.8); ctx.post.flash(k.color, 0.35, 0.15); ctx.hitstop(0.08);
    ctx.player.impulse(dir.clone().multiplyScalar(-7).setY(1), 0.2);
    for (let i = 0; i < 4; i++) fx.halo(start.clone().addScaledVector(dir, i * 1.4), dir, { color: i % 2 ? PALE : k.color, size: 4 + i, seconds: 0.4, delay: i * 0.04 });
    const orb = fx.orb(p, { color: k.color, radius: R, seconds: 9, bright: 1.6 }), wake = fx.beam(start, p, { color: k.color, width: R * 1.25, seconds: 9, dark: true, flow: 60 }), glow = fx.beam(start, p, { color: PALE, width: R * 0.3, seconds: 9, flow: 80 });
    const seen = new Set<number>();
    let gone = 0, flush = 0, helix = 0;
    while (gone < range) {
      const dt = yield 0, step = Math.min(3.5, speed * dt); gone += step; flush += dt; helix += dt * 24;
      p.addScaledVector(dir, step);
      orb.move(p).hold(0.4); wake.set(4, p.x, p.y, p.z).hold(0.3); glow.set(4, p.x, p.y, p.z).hold(0.3);
      for (const s of [0, 3.14]) { const q = p.clone().addScaledVector(k.right, Math.cos(helix + s) * R * 1.15); q.y += Math.sin(helix + s) * R * 1.15; fx.burst(q, { color: s ? PALE : k.color, count: 5, speed: 0.8, gravity: 0, kind: 'mote', size: 0.16, seconds: 0.8 }); }
      for (let s = 0; s < step; s += 1) k.carver.sphere(p.clone().addScaledVector(dir, -s), R + 0.25);
      for (const a of k.near(p, R + 2.5)) drag(a, p, 60, dt);
      for (const a of k.near(p, R + 0.6)) if (!seen.has(a.id)) { seen.add(a.id); k.strike(a, 185 * charge, p, { push: 0, lift: 3, poise: 150 }); fx.impact(middle(a), { color: k.color, size: 3 }); fx.shock(middle(a), { color: PALE, radius: 3 }); ctx.hitstop(0.1); }
      if (flush > 0.07) { flush = 0; k.carver.flush(); k.quake(p, 0.4, 0.2); }
    }
    k.carver.flush();
    // The wound closes from both ends, and the sphere folds shut.
    yield* over(0.26, (t) => { const s = start.clone().lerp(p, t * t); wake.move(s).set(12, R * 0.62 * (1 - t)).hold(0.3); glow.move(s).hold(0.3); orb.set(12, R * (1 + 0.25 * Math.sin(t * 6)) * (1 - t * t)).hold(0.4); });
    wake.kill(); glow.kill(); orb.kill();
    k.sfx('shatter', p, { pitch: 0.5 }); k.quake(p, 0.6, 0.4);
    fx.flare(p, { color: PALE, size: 12, seconds: 0.4 }); fx.shock(p, { color: k.color, radius: 10, seconds: 0.5, bright: 2.5 }); fx.halo(p, dir, { color: PALE, size: 13, seconds: 0.5 });
    fx.burst(p, { color: k.color, count: 90, speed: 17, seconds: 1, gravity: 0 }); fx.halo(p, dir, { color: INK, size: 9, seconds: 0.6 });
    k.area(p, 6, 60 * charge, { push: 10, lift: 6 });
  },
};

export const VOID: Rite[] = [refusal, drowningstar, kneel, unmake];
