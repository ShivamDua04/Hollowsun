import * as THREE from 'three';
import { ICE } from '../../blocks';
import type { Enemy } from '../../actors/enemy';
import { over, type Script } from '../../fx/timeline';
import type { Moment } from './moment';
import type { ReactionId } from './table';

const SNOW = 0xeefcff, STEAM = 0xf2f4f8, GOLD = 0xffcf6b, CRIMSON = 0xff2440, PALE = 0xe9dcff;
const UP = new THREE.Vector3(0, 1, 0);
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Horizontal push away from a point. */
const away = (a: Enemy, from: THREE.Vector3, speed: number, lift: number) => v3(a.pos.x - from.x, 0, a.pos.z - from.z).normalize().multiplyScalar(speed).setY(lift);
const chest = (m: Moment) => m.ctx.player.pos.clone().setY(m.ctx.player.pos.y + 1.1);

/** Sparks that leave a wound and arrive in the player's chest. */
function* homeward(m: Moment, color: THREE.Color, seconds: number, each: (from: THREE.Vector3, to: THREE.Vector3) => void): Script {
  yield* over(seconds, () => {
    const from = m.middle(m.target), to = chest(m);
    for (let i = 0; i < 3; i++) m.fx.batches.sparks.add(rand(0.3, 0.5), from.clone().add(v3(rand(-0.4, 0.4), rand(-0.5, 0.5), rand(-0.4, 0.4))), to, color, [0.11, 0, 0, 11], [-1e4, 0.25, 1, 0]);
    each(from, to);
  });
}

/** The ice goes, and everyone standing close catches a piece of it. */
function* shatter(m: Moment): Script {
  const { fx, ctx, at } = m;
  ctx.audio.sfx('shatter', { at, pitch: 0.85 }); ctx.audio.sfx('crit', { at, volume: 0.7 });
  ctx.hitstop(0.09); ctx.cam.shake(0.45); ctx.post.impact(0.5);
  fx.impact(at, { color: m.color, size: 2.6, ink: 0.4 }); fx.halo(at, UP, { color: SNOW, size: 7, seconds: 0.4 });
  fx.spikeBurst(at, { color: m.color, count: 14, length: 2.6, seconds: 0.55, spread: 2.6, glow: 1.3 });
  fx.burst(at, { color: m.color, count: 80, speed: 15, kind: 'flake', size: 0.2, seconds: 1.3, gravity: 13 });
  fx.burst(at, { color: SNOW, count: 40, speed: 20, seconds: 0.5 });
  fx.rubble(at, { block: ICE, count: 18, speed: 11, size: 0.45, color: m.color, heat: 0.5 });
  const others = m.near(6.5, 7);
  if (m.target.alive) m.hurt(m.target, 2.1, { poise: 60 });
  for (const a of others) {
    if (a === m.target) continue;
    const to = m.middle(a), dir = to.clone().sub(at).normalize();
    fx.beam(at, to, { color: SNOW, width: 0.22, seconds: 0.3, taper: 1, grow: 0.02 });
    fx.spike(to.clone().addScaledVector(dir, -0.9), dir, { color: m.color, length: 1.8, width: 0.3, seconds: 0.7, rise: 0.04, glow: 1.4 });
    fx.burst(to, { color: m.color, count: 14, speed: 7, kind: 'flake', size: 0.13, seconds: 0.7, dir, spread: 0.8 });
    m.hurt(a, 1, { poise: 20, push: away(a, at, 5, 2) });
    m.mark(a, 'chill', 3);
    yield 0.03;
  }
}

/** One blow, delivered to every grave at once. */
function* grave(m: Moment): Script {
  const { fx, ctx } = m, held = m.near(14, 10, (a) => a.hasStatus('gravity')), y = ctx.player.yaw, dir = v3(-Math.sin(y), 0, -Math.cos(y));
  // Leaning back, a level cut shows its face instead of its edge.
  const face = dir.clone().addScaledVector(UP, 1.3).normalize();
  ctx.audio.sfx('void', { at: m.at, pitch: 1.3 });
  for (const a of held) {
    const c = m.middle(a);
    m.spend(a);
    fx.sigil(a.pos, { color: m.color, radius: 1.5 + a.radius, seconds: 0.7, sides: 4 });
    fx.beam(c.clone().setY(c.y + 7), a.pos, { color: m.color, width: 0.5, seconds: 0.35, dark: true });
    if (a !== m.target) fx.beam(m.at, c, { color: m.color, width: 0.07, seconds: 0.4 });
  }
  yield 0.13;
  ctx.hitstop(0.1); ctx.cam.shake(0.5); ctx.post.impact(0.6);
  ctx.audio.sfx('cleave', { at: m.at, pitch: 0.7 }); ctx.audio.sfx('hitHeavy', { at: m.at, pitch: 0.7 });
  for (const a of held) {
    const c = m.middle(a), size = 2.2 + a.radius;
    fx.slash(c, face, { color: CRIMSON, size, roll: -0.35, seconds: 0.5, thickness: 1.1, curl: 0.6, reveal: 0.12 });
    fx.slash(c, face, { color: m.color, size: size * 0.7, roll: -0.35, seconds: 0.5, thickness: 0.4, curl: 0.4, reveal: 0.12 });
    fx.cracks(a.pos, { color: m.color, radius: 1.8 + a.radius, seconds: 1.2 });
    fx.burst(c, { color: PALE, count: 16, speed: 11, seconds: 0.4, dir, spread: 0.7 });
    if (a.alive) m.hurt(a, 1.1, { amount: m.share(a === m.target ? 0.7 : 0.9), poise: 35, push: v3(0, -6, 0) });
  }
}

/** A taut line of current through everyone who is cold or wet. */
function* coldwire(m: Moment): Script {
  const { fx, ctx, color } = m;
  const chain = m.near(12, 9, (a) => a.hasStatus('chill') || a.ice > 0 || m.wet(a));
  let from = m.at.clone();
  ctx.audio.sfx('zap', { at: from, pitch: 1.5 }); ctx.audio.sfx('ice', { at: from, pitch: 1.4 });
  ctx.hitstop(0.05); ctx.cam.shake(0.3);
  if (chain.length < 2) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283 + 0.6, to = v3(m.floor.x + Math.cos(a) * 2.6, m.floor.y, m.floor.z + Math.sin(a) * 2.6);
    fx.beam(from, to, { color: SNOW, width: 0.06, seconds: 0.6, grow: 0.02 }); fx.lightning(from, to, { color, width: 0.07, seconds: 0.45, branches: 1, jag: 0.5 });
  }
  for (const [i, a] of chain.entries()) {
    const to = m.middle(a);
    m.spend(a);
    if (i) {
      // The wire stays up after the current has passed.
      fx.beam(from, to, { color: SNOW, width: 0.09, seconds: 0.9, grow: 0.02, fade: 0.8 });
      for (let k = 0; k < 2; k++) fx.lightning(from, to, { color, width: 0.09, seconds: 0.55, branches: 2, jag: 0.5 });
      ctx.audio.sfx('zap', { at: to, pitch: 1.4 + i * 0.1, volume: 0.6 });
    }
    fx.halo(to, UP, { color, size: 2.6, seconds: 0.45 }); fx.halo(to, v3(1, 0, 0), { color: SNOW, size: 2.2, seconds: 0.4 });
    fx.burst(to, { color: SNOW, count: 16, speed: 5, kind: 'flake', size: 0.12, seconds: 0.8 });
    if (a.alive) { m.hurt(a, 1.1, { poise: 25 }); m.mark(a, 'stagger', 1.1); }
    from = to;
    yield 0.045;
  }
}

/** What was smouldering finds air. */
function* backdraft(m: Moment): Script {
  const { fx, ctx, at, color } = m;
  // It breathes in first, or it would be only another explosion.
  fx.gather(at, { color: GOLD, radius: 3.6, count: 46, seconds: 0.16, swirl: 2 });
  ctx.audio.sfx('charge', { at, pitch: 2, volume: 0.5 });
  yield 0.15;
  ctx.audio.sfx('explosion', { at, pitch: 1.15 }); ctx.audio.sfx('zap', { at, pitch: 0.7 });
  ctx.hitstop(0.08); ctx.cam.shake(0.5); ctx.post.impact(0.5);
  const floor = m.floor, top = v3(at.x, floor.y + 8.5, at.z);
  fx.explosion(at, { color, radius: 2.1 }); fx.scorch(floor, { color, radius: 3 });
  fx.beam(floor, top, { color, width: 1.6, seconds: 0.45, taper: 1 });
  for (let i = 0; i < 3; i++) fx.lightning(floor, top.clone().add(v3(rand(-1.6, 1.6), rand(-1, 1), rand(-1.6, 1.6))), { color: 0x9fd0ff, width: 0.12, seconds: 0.5, branches: 4 });
  for (let i = 0; i < 9; i++) fx.ball(floor, { color, radius: 0.55, seconds: 0.8, vel: v3(rand(-1.5, 1.5), 6 + i * 1.6, rand(-1.5, 1.5)), drag: 2 });
  for (const a of m.near(3.4, 8)) {
    m.spend(a);
    m.hurt(a, a === m.target ? 1.5 : 0.9, { poise: 95 });
    if (a.isBoss || a.stats.weight > 0.6) continue;
    a.vel.y = Math.max(a.vel.y, 11.5 * (1 - a.stats.weight * 0.5));
    m.mark(a, 'stagger', 1.2);
  }
}

/** A cloud that hides the player and nobody else. */
function* whiteout(m: Moment): Script {
  const { fx, ctx, floor } = m, R = 5, rim = v3();
  ctx.audio.sfx('fire', { at: m.at, pitch: 1.9 }); ctx.audio.sfx('ice', { at: m.at, pitch: 0.6, volume: 0.7 });
  ctx.cam.shake(0.25);
  fx.shock(m.at, { color: STEAM, radius: R, seconds: 0.5, bright: 1.2 }); fx.ring(floor, { color: STEAM, radius: R + 1, seconds: 0.6 });
  fx.burst(m.at, { color: STEAM, count: 60, speed: 14, seconds: 0.7, gravity: -2 });
  if (m.target.alive) m.hurt(m.target, 0.6, { poise: 15 });
  for (let left = 3.2, first = true; left > 0; left -= 0.32, first = false) {
    fx.smoke(floor.clone().setY(floor.y + 1.5), { color: STEAM, count: first ? 18 : 5, size: 1.15, seconds: 1.4, rise: 0.8, spread: R * 0.95, opacity: first ? 0.5 : 0.36 });
    for (let i = 0; i < 6; i++) { const a = rand(0, 6.283); rim.set(floor.x + Math.cos(a) * R, floor.y + 0.1, floor.z + Math.sin(a) * R); fx.smoke(rim, { color: STEAM, count: 1, size: 0.9, seconds: 0.9, rise: 1.9, opacity: 0.45 }); }
    for (const a of m.near(R, 14)) {
      if (a.pos.distanceTo(floor) > R + a.radius) continue;
      if (!a.hasStatus('blind') && !a.isBoss) ctx.ui.damage(v3(a.pos.x, a.pos.y + a.height + 0.4, a.pos.z), 0, { text: '?', element: 'steel' });
      if (first) m.spend(a);
      m.mark(a, 'blind', 1.6);
    }
    yield 0.32;
  }
}

/** A small eclipse. It eats the fire, then whoever was near it. */
function* eatensun(m: Moment): Script {
  const { fx, ctx } = m, at = m.at.clone().setY(m.floor.y + 1.5), look = v3();
  ctx.audio.sfx('void', { at, pitch: 0.8 }); ctx.audio.sfx('fire', { at, pitch: 0.6 });
  const orb = fx.orb(at, { color: m.color, radius: 0.2, seconds: 3, bright: 2.2 }), held = m.near(8.5, 12);
  for (const a of held) m.spend(a);
  fx.sigil(m.floor, { color: m.color, radius: 3.5, seconds: 1.1, sides: 12 });
  let corona = 0;
  yield* over(0.75, (t, dt) => {
    orb.set(12, 0.25 + 0.75 * Math.min(1, t * 2)).hold(0.4);
    if ((corona -= dt) <= 0) { corona = 0.1; fx.eclipse(at, look, { color: m.color, size: 3.4, seconds: 0.16 }); }
    fx.gather(at, { color: m.color, radius: 7, count: 7, seconds: 0.45, swirl: 4, flat: 0.35, size: 0.08 });
    ctx.cam.shake(0.1);
    for (const a of held) {
      if (!a.alive || a.isBoss) continue;
      const x = at.x - a.pos.x, z = at.z - a.pos.z, d = Math.hypot(x, z) || 1, pull = Math.min(15, d * 6) * (1 - a.stats.weight * 0.6);
      a.vel.x = (x / d) * pull; a.vel.z = (z / d) * pull;
      if (!a.hasStatus('stagger')) m.mark(a, 'stagger', 0.3);
    }
  });
  orb.kill();
  yield 0.06;
  ctx.audio.sfx('explosion', { at, pitch: 0.75 }); ctx.audio.sfx('shatter', { at, pitch: 0.5, volume: 0.6 });
  ctx.hitstop(0.1); ctx.cam.shake(0.6); ctx.post.impact(0.7);
  fx.flare(at, { color: GOLD, size: 7, seconds: 0.25 }); fx.shock(at, { color: m.color, radius: 5, seconds: 0.35, bright: 2.6 });
  fx.explosion(at, { color: m.color, radius: 1.8 }); fx.burst(at, { color: GOLD, count: 60, speed: 17, seconds: 0.7 });
  for (const a of held) if (a.alive && a.pos.distanceTo(m.floor) < 4 + a.radius) m.hurt(a, 1.6, { poise: 45, push: away(a, at, 3, 5) });
}

const _gold = new THREE.Color(GOLD).multiplyScalar(2), _red = new THREE.Color(CRIMSON).multiplyScalar(2.2);

/** Their wound closes the player's. */
function* cauterise(m: Moment): Script {
  const { fx, ctx, at } = m, { combat } = ctx;
  ctx.audio.sfx('fire', { at, pitch: 1.5 }); ctx.audio.sfx('heal');
  fx.slash(at, v3(-Math.sin(ctx.player.yaw), 0, -Math.cos(ctx.player.yaw)).negate(), { color: 0xff7a1f, size: 1.5, roll: 0.8, seconds: 0.6, thickness: 0.35 });
  fx.burst(at, { color: 0xff7a1f, count: 26, speed: 6, seconds: 0.5 }); fx.smoke(at, { color: 0x4a0010, count: 6, size: 0.6, rise: 1.6 });
  if (m.target.alive) m.hurt(m.target, 0.9, { poise: 20 });
  yield* homeward(m, _gold, 0.4, () => {});
  if (combat.dead) return;
  const before = combat.hp;
  combat.heal(combat.maxHp * 0.08);
  const feet = ctx.player.pos, healed = Math.round(combat.hp - before);
  fx.ring(feet, { color: GOLD, radius: 2.4, seconds: 0.5 }); fx.gather(chest(m), { color: GOLD, radius: 1.6, count: 34, seconds: 0.4, kind: 'mote', size: 0.12 });
  if (healed) ctx.ui.damage(feet.clone().setY(feet.y + 1.3), 0, { text: `+${healed}`, element: 'ember' });
}

/** Current runs from the wound into the hand that made it. */
function* redcircuit(m: Moment): Script {
  const { fx, ctx, at } = m, { combat } = ctx, hand = v3();
  ctx.audio.sfx('zap', { at, pitch: 0.55 }); ctx.audio.sfx('blood', { at });
  ctx.hitstop(0.05); ctx.cam.shake(0.25);
  fx.burst(at, { color: CRIMSON, count: 40, speed: 9, seconds: 0.6 });
  if (m.target.alive) m.hurt(m.target, 0.9, { poise: 25 });
  let flicker = 0;
  yield* homeward(m, _red, 0.42, (from) => {
    if ((flicker -= 1) > 0) return;
    flicker = 4;
    ctx.hero.hand('R', hand);
    fx.lightning(from, hand, { color: CRIMSON, width: 0.15, seconds: 0.2, branches: 3 }); fx.lightning(from, hand, { color: 0xffb0b8, width: 0.05, seconds: 0.16, branches: 0 });
  });
  if (combat.dead) return;
  combat.dread = Math.min(combat.maxDread, combat.dread + 14);
  ctx.audio.sfx('ready', { pitch: 0.8 });
  const feet = ctx.player.pos;
  fx.ring(feet, { color: CRIMSON, radius: 2.4, seconds: 0.45 }); fx.halo(hand, UP, { color: CRIMSON, size: 2.4, seconds: 0.35 });
  ctx.ui.damage(feet.clone().setY(feet.y + 1.3), 0, { text: '+14 DREAD', element: 'cleave' });
}

export const EFFECTS: Record<ReactionId, (m: Moment) => Script> = { shatter, grave, coldwire, backdraft, whiteout, eatensun, cauterise, redcircuit };
