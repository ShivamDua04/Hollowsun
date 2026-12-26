import * as B from '../../blocks';
import type { Damage } from '../../core/contract';
import type { Handle } from '../../fx/batch';
import { NUKE_BLAST } from '../../audio/sfx/powers';
import { over } from '../../fx/timeline';
import { INK, lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';

const GOLD = 0xffb347, SOOT = 0x2b2024;

/** Column of fire that leaps out of the ground. */
export function geyser(k: Cast, at: V3, size: number) {
  const { fx } = k;
  fx.beam(at.clone().setY(at.y - 0.5), at.clone().setY(at.y + 5.5 * size), { color: k.color, width: 0.75 * size, seconds: 0.55, grow: 0.15, fade: 0.8, taper: 2 });
  for (let i = 0; i < 4; i++) fx.ball(at, { color: k.color, radius: rand(0.28, 0.55) * size, seconds: rand(0.6, 1), vel: vec(rand(-1, 1), rand(4, 11) * size, rand(-1, 1)), drag: 2.4, delay: i * 0.04 });
  fx.burst(at, { color: GOLD, count: 20, speed: 12 * size, dir: UP, spread: 0.45, seconds: 1 });
}

function kindle(k: Cast, at: V3, radius: number) {
  for (let y = -2; y <= 4; y++) for (let z = -radius; z <= radius; z++) for (let x = -radius; x <= radius; x++) {
    if (Math.hypot(x, z) > radius) continue;
    const bx = Math.floor(at.x) + x, by = Math.floor(at.y) + y, bz = Math.floor(at.z) + z, shape = B.BLOCKS[k.ctx.world.get(bx, by, bz)]?.shape;
    if (shape === 'plant' || shape === 'leaves') { k.carver.cut(bx, by, bz); if (Math.random() < 0.3) k.fx.burst(vec(bx + 0.5, by + 0.5, bz + 0.5), { color: k.color, count: 5, speed: 2, gravity: -3, kind: 'mote', size: 0.09, seconds: 1 }); }
  }
}

export const cinderarrow: Rite = {
  def: {
    id: 'cinderarrow', name: 'Cinder Arrow', school: 'ember', cost: 16, cooldown: 2.2, input: 'hold', unlock: { level: 3 },
    description: 'Draw a bow made of burning air. The longer you wait, the less of them there is to bury.',
  },
  lock: 0.35, chargeTime: 0.9, minCharge: 0.15, chargePose: 'castDraw',
  charging(k, charge) {
    k.refresh();
    const { fx, props, dir } = k, grip = k.chest().add(vec(0, 0.35, 0)).addScaledVector(dir, 1.1).addScaledVector(k.right, 0.3), side = dir.clone().addScaledVector(k.right, -1.1).normalize(), nock = grip.clone().addScaledVector(dir, -0.25 - 0.75 * charge), tip = grip.clone().addScaledVector(dir, 0.55);
    if (!props.size) {
      props.set('bow', fx.slash(grip, side, { color: k.color, size: 1.5, roll: Math.PI / 2, seconds: 2, thickness: 0.3, arc: 1.25, curl: 0.95, reveal: 0.1 }));
      props.set('arrow', fx.beam(nock, tip, { color: GOLD, width: 0.12, seconds: 2 }));
      for (const s of [1, -1]) props.set(`string${s}`, fx.beam(nock, tip, { color: k.color, width: 0.025, seconds: 2 }));
    }
    // Turned part way to the side, or the caster would only see its edge.
    (props.get('bow') as Handle).move(grip).aim(side).hold(0.13);
    (props.get('arrow') as Handle).move(nock).set(4, tip.x, tip.y, tip.z).set(12, 0.05 + 0.07 * charge).hold(0.3);
    for (const s of [1, -1]) (props.get(`string${s}`) as Handle).move(nock).set(4, grip.x - side.x, grip.y + s * 1.42, grip.z - side.z).hold(0.3);
    fx.gather(tip, { color: k.color, radius: 1.5, count: charge < 1 ? 3 : 1, seconds: 0.3, kind: 'mote', size: 0.07 });
    if (charge >= 1 && Math.random() < 0.4) fx.burst(tip, { color: GOLD, count: 3, speed: 2, gravity: -4, seconds: 0.4 });
  },
  *run(k) {
    const { fx, ctx, charge } = k, p = k.origin.clone().addScaledVector(k.dir, 1.2).add(vec(0, -0.2, 0)), vel = k.dir.clone().multiplyScalar(lerp(34, 70, charge));
    for (const h of k.props.values()) (h as Handle).kill();
    k.pose('castPoint', 1.5);
    k.sfx('fire'); k.sfx('swing', undefined, { pitch: 0.8 });
    ctx.cam.punch(-4 - 5 * charge); k.shake(0.12 + 0.2 * charge);
    fx.halo(p, k.dir, { color: k.color, size: 1.2 + 1.2 * charge, seconds: 0.25, bright: 0.7 });
    fx.flare(p, { color: k.color, size: 1.5 + charge });
    let live = true;
    const shaft = fx.beam(p, p, { color: GOLD, width: 0.16 + 0.16 * charge, seconds: 3 });
    fx.trail((b, t) => { b.copy(p).addScaledVector(k.right, -0.22); t.copy(p).addScaledVector(k.right, 0.22); }, { color: k.color, seconds: 0.35, alive: () => live });
    let struck = null, flown = 0;
    while (flown < 110 && live) {
      const dt = yield 0, step = vel.length() * dt;
      vel.y -= lerp(9, 2, charge) * dt;
      for (let s = 0; s < step && live; s += 0.4) {
        p.addScaledVector(vel, Math.min(0.4, step - s) / vel.length()); flown += 0.4;
        struck = k.near(p, 0.45)[0] ?? null;
        if (struck || ctx.world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) live = false;
      }
      const d = vel.clone().normalize(), tail = p.clone().addScaledVector(d, -1.6);
      shaft.move(tail).set(4, p.x, p.y, p.z).hold(0.3);
      fx.ball(tail, { color: k.color, radius: 0.16 + 0.2 * charge, seconds: 0.4 });
      fx.burst(p, { color: GOLD, count: 3, speed: 2, kind: 'mote', size: 0.06, gravity: -2, seconds: 0.6 });
    }
    shaft.kill();
    if (flown >= 110) return;
    const R = lerp(2, 5, charge);
    fx.explosion(p, { color: k.color, radius: R }); fx.scorch(k.ground(p.clone(), 3), { color: k.color, radius: R * 1.5 });
    k.sfx('explosion', p, { pitch: 1.25 - 0.35 * charge }); k.quake(p, 0.25 + 0.5 * charge, 0.45); ctx.hitstop(struck ? 0.07 : 0.02);
    kindle(k, p, Math.round(R));
    k.carver.flush();
    ctx.crater(p, lerp(1, 3.2, charge), { scorch: charge > 0.7 ? B.EMBER_ROCK : undefined });
    k.area(p, R + 0.8, lerp(26, 70, charge), { push: 9, lift: 5, poise: 45, status: 'burn', seconds: 4, power: 4 });
  },
};

export const footfall: Rite = {
  def: {
    id: 'footfall', name: "Saint's Footfall", school: 'ember', cost: 30, cooldown: 9, input: 'tap', unlock: { level: 8 },
    description: 'Stamp once. Three rings of the ground remember being lava.',
  },
  lock: 0.7,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castSlam', 1.1);
    ctx.player.impulse(vec(0, 5.5, 0), 0.1);
    fx.gather(k.feet.clone().setY(k.feet.y + 0.4), { color: k.color, radius: 5, count: 50, seconds: 0.3, flat: 0.15, swirl: 3 });
    k.sfx('charge', undefined, { pitch: 1.5 });
    yield 0.26;
    ctx.player.vel.y = Math.min(ctx.player.vel.y, -24);
    yield 0.06;
    const at = k.ground(k.feet.clone());
    k.sfx('explosion', at, { pitch: 0.9 }); k.shake(0.7, 0.5); ctx.cam.punch(8); ctx.post.impact(0.6); ctx.hitstop(0.07);
    fx.impact(at.clone().setY(at.y + 0.5), { color: k.color, size: 2.4 }); fx.cracks(at, { color: k.color, radius: 11, seconds: 3.4, strength: 0.65 });
    fx.ring(at, { color: k.color, radius: 11, seconds: 0.6 }); fx.light(at, { color: k.color, intensity: 0.5, radius: 12, seconds: 1.2 });
    fx.burst(at, { color: GOLD, count: 50, speed: 13, dir: UP, spread: 1.4, seconds: 0.9 });
    const hit = new Set<number>();
    for (let ring = 0; ring < 3; ring++) {
      yield 0.13;
      const r = 2.8 + ring * 2.7, n = 6 + ring * 4;
      k.quake(at, 0.45, 0.25); k.sfx('fire', at, { pitch: 1.1 - ring * 0.12 });
      for (let i = 0; i < n; i++) {
        const a = ((i + ring * 0.5) / n) * 6.283, q = k.ground(at.clone().add(vec(Math.cos(a) * r, 0.5, Math.sin(a) * r)));
        geyser(k, q, 0.75 + ring * 0.22);
        const x = Math.floor(q.x), y = Math.floor(q.y) - 1, z = Math.floor(q.z), id = k.carver.cut(x, y, z, B.EMBER_ROCK);
        if (id && i % 2) fx.rubble(q, { block: id, count: 2, speed: 10, size: 0.45, dir: UP, color: k.color, heat: 0.5 });
        kindle(k, q, 1);
      }
      k.carver.flush();
      for (const a of k.near(at, r + 1.8)) if (!hit.has(a.id)) { hit.add(a.id); k.strike(a, 46, at, { push: 3, lift: 11, poise: 65, status: 'burn', seconds: 4, power: 4 }); fx.impact(middle(a), { color: k.color, size: 1.8 }); ctx.hitstop(0.05); }
    }
  },
};

export const kilnbreath: Rite = {
  def: {
    id: 'kilnbreath', name: 'Kiln Breath', school: 'ember', cost: 26, cooldown: 8, input: 'tap', unlock: { level: 12 },
    description: 'Open your palm as if to ask a question. The furnace answers for as long as it likes.',
  },
  lock: 1.5,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castPalm', 0.3);
    ctx.combat.freeze(1.45);
    k.sfx('charge', undefined, { pitch: 1.3 });
    for (let t = 0; t < 0.24; t += 0.04) { fx.gather(k.hand(), { color: k.color, radius: 2.2, count: 12, seconds: 0.22 }); yield 0.04; }
    k.sfx('fire'); k.sfx('roar', undefined, { volume: 0.35, pitch: 1.5 }); ctx.cam.punch(7);
    let tick = 0, burn = 0;
    const flown = 13;
    yield* over(1.2, (t, dt) => {
      k.refresh();
      const { dir } = k, h = k.hand().addScaledVector(dir, 0.3), power = Math.min(1, t * 8) * (t > 0.85 ? (1 - t) / 0.15 : 1);
      for (let i = 0; i < (power > 0.6 ? 3 : 0); i++) {
        const spread = vec(rand(-1, 1), rand(-0.7, 0.9), rand(-1, 1)).multiplyScalar(0.3), v = dir.clone().add(spread).normalize().multiplyScalar(rand(22, 36));
        fx.ball(h, { color: k.color, radius: rand(0.26, 0.5), seconds: rand(0.5, 0.85), vel: v, drag: 1.7, rise: 3, grow: 4, cool: 1, soot: 0.6 });
      }
      fx.burst(h, { color: GOLD, count: 6, speed: 30, dir, spread: 0.35, seconds: 0.6, gravity: -3 });
      if (Math.random() < 0.25) fx.smoke(h.clone().addScaledVector(dir, rand(6, 10)), { color: SOOT, count: 2, size: 1.3, rise: 3, seconds: 1.4 });
      k.shake(0.14);
      tick -= dt; burn -= dt;
      if (tick <= 0) {
        tick = 0.15;
        const d = k.damage(10, { poise: 12, status: 'burn', seconds: 4, power: 4 });
        d.knockback = dir.clone().multiplyScalar(2.5);
        ctx.actors.damageCone('player', k.origin, dir, flown, 0.42, d);
        fx.light(h.clone().addScaledVector(dir, 6), { color: k.color, intensity: 0.6, radius: 7, seconds: 0.25 });
      }
      if (burn <= 0) {
        burn = 0.3;
        for (const s of [4, 7, 10]) { const q = k.ground(h.clone().addScaledVector(dir, s), 6); kindle(k, q, 2); if (Math.random() < 0.4) k.carver.cut(Math.floor(q.x + rand(-2, 2)), Math.floor(q.y) - 1, Math.floor(q.z + rand(-2, 2)), B.EMBER_ROCK); fx.scorch(q, { color: k.color, radius: 2.6, seconds: 4 }); }
        k.carver.flush();
      }
    });
    fx.smoke(k.hand(), { color: SOOT, count: 4, size: 0.4, rise: 1.5 });
  },
};

/** How long Bellows Stance holds its breath. */
const BREATH = 0.75;
export const bellows: Rite = {
  def: {
    id: 'bellows', name: 'Bellows Stance', school: 'ember', cost: 18, cooldown: 6, input: 'tap', unlock: { level: 5 },
    description: 'Plant your feet and breathe in. The next blow inside that breath feeds the fire, and the fire goes back to whoever sent it, laid bare. Breathe in at nothing and you only stood still.',
  },
  lock: BREATH,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castSign', 0.7);
    ctx.combat.freeze(BREATH);
    k.sfx('charge', undefined, { pitch: 0.55, volume: 0.7 }); k.sfx('fire', undefined, { pitch: 0.6, volume: 0.35 });
    const caught: { by: Damage | null } = { by: null };
    ctx.combat.brace(BREATH, (d) => { caught.by = d; });
    const seal = fx.circle(k.feet, UP, { color: k.color, size: 2.4, seconds: BREATH + 0.2, sides: 6, ink: 0.6 }), core = fx.orb(k.chest(), { color: k.color, radius: 0.5, seconds: BREATH + 0.2, grow: 0.2 });
    for (let t = 0; t < BREATH && !caught.by;) {
      t += yield 0;
      // The circle draws in with the breath, so its size says how long is left.
      seal.set(0, k.feet.x, k.feet.y + 0.1, k.feet.z).set(12, lerp(2.4, 0.8, t / BREATH));
      core.move(k.chest()).set(12, lerp(0.5, 0.2, t / BREATH));
      fx.gather(k.chest(), { color: k.color, radius: 2.6, count: 4, seconds: 0.25, kind: 'mote', size: 0.08, swirl: 2 });
    }
    seal.kill(); core.kill();
    const blow = caught.by;
    if (!blow) { fx.smoke(k.chest(), { color: SOOT, count: 5, size: 0.5, rise: 1.2 }); k.sfx('fire', undefined, { pitch: 0.4, volume: 0.25 }); return; }
    const foe = blow.source;
    // Swallowed. A beat of nothing, then the furnace breathes out at whoever fed it.
    ctx.hitstop(0.1); ctx.slowmo(0.3, 0.35); ctx.post.flash(GOLD, 0.35, 0.2); k.shake(0.5, 0.3);
    k.sfx('parry', undefined, { pitch: 0.6 }); k.sfx('fire');
    fx.impact(k.chest(), { color: k.color, size: 2.6 }); fx.ring(k.feet, { color: k.color, radius: 4, seconds: 0.35 });
    ctx.ui.damage(k.chest().setY(k.feet.y + 2.2), 0, { text: 'SWALLOWED', element: 'ember' });
    ctx.combat.dread = Math.min(ctx.combat.maxDread, ctx.combat.dread + 18);
    yield 0.08;
    k.pose('castPalm', 1.6);
    const to = foe?.alive ? middle(foe) : k.chest().addScaledVector(k.flat, 6), from = k.chest(), dir = to.clone().sub(from).normalize();
    k.sfx('explosion', undefined, { pitch: 1.3, volume: 0.7 }); k.sfx('roar', undefined, { pitch: 1.6, volume: 0.3 }); ctx.cam.punch(9);
    for (let i = 0; i < 14; i++) fx.ball(from.clone().addScaledVector(dir, 0.6), { color: k.color, radius: rand(0.3, 0.55), seconds: rand(0.4, 0.7), vel: dir.clone().add(vec(rand(-0.2, 0.2), rand(-0.15, 0.2), rand(-0.2, 0.2))).normalize().multiplyScalar(rand(18, 30)), drag: 2, rise: 2, grow: 3, cool: 1, soot: 0.5, delay: i * 0.012 });
    fx.burst(from, { color: GOLD, count: 40, speed: 26, dir, spread: 0.35, seconds: 0.5, gravity: -2 });
    const d = k.damage(12, { poise: 10 }); d.knockback = dir.clone().multiplyScalar(5).setY(1);
    ctx.actors.damageCone('player', from, dir, 7, 0.45, d);
    if (foe?.alive && foe.team !== 'player') {
      k.strike(foe, 34 + Math.min(80, blow.amount * 1.5), k.feet, { push: 6, lift: 2, poise: 90, status: 'burn', seconds: 4, power: 4 });
      foe.applyStatus('bared', 2.5);
      fx.impact(middle(foe), { color: k.color, size: 2.2 }); fx.light(middle(foe), { color: k.color, intensity: 2, radius: 6, seconds: 0.3 });
    }
  },
};

const NUKE_HEIGHT = 40;
export const smallsun: Rite = {
  def: {
    id: 'smallsun', name: 'The Small Sun', school: 'ember', cost: 85, cooldown: 60, input: 'hold', unlock: { sovereign: 'goroth' },
    description: 'Hold until the sky goes out. Let go, and for one second there is a sun again.',
  },
  lock: 4, chargeTime: 2.4, minCharge: 0.75, mustHold: true, chargePose: 'castRaise',
  charging(k, charge) {
    k.refresh();
    const { fx, props, ctx } = k, over_ = k.chest().setY(k.feet.y + 4.2 + charge * 1.6), r = lerp(0.15, 1.5, charge ** 1.5);
    const at = k.spot(64, false), away = vec(at.x - k.feet.x, 0, at.z - k.feet.z);
    if (away.length() < 24) { at.copy(k.feet).addScaledVector(k.flat, 24); k.ground(at); }
    props.set('at', at);
    if (!props.has('sun')) {
      props.set('sun', fx.sun(over_, { color: k.color, radius: 1, seconds: 10 }));
      props.set('mark', fx.circle(at, UP, { color: k.color, size: 9, seconds: 10, sides: 3, ink: 0.7 }));
      fx.sigil(k.feet, { color: k.color, radius: 6, seconds: 4.6, sides: 3 });
      ctx.sky.setCastMood('goroth');
    }
    (props.get('sun') as Handle).move(over_).set(12, r).hold(0.4);
    (props.get('mark') as Handle).set(0, at.x, at.y + 0.3, at.z).set(12, lerp(3, 13, charge)).hold(0.3);
    fx.veil(0x050203, { strength: 0.9 * Math.min(1, charge * 1.2), seconds: 0.25, attack: 0.05, release: 0.6 });
    fx.gather(over_, { color: k.color, radius: 9, count: 5, seconds: 0.7, swirl: 3 });
    if (Math.random() < 0.5) fx.rubble(k.feet, { block: ctx.world.get(Math.floor(k.feet.x), Math.floor(k.feet.y) - 1, Math.floor(k.feet.z)), count: 1, spread: 6, size: 0.35, seconds: 1.4, into: over_, color: k.color, heat: 0.4 });
    if (ctx.player.pos.y - k.ground(k.feet.clone()).y < 1.6) ctx.player.vel.y = 2; else ctx.player.vel.y = 0.5;
    k.shake(0.06 + 0.2 * charge);
  },
  *run(k) {
    const { fx, ctx, props, charge } = k, at = (props.get('at') as V3 | undefined) ?? k.ground(k.feet.clone().addScaledVector(k.flat, 30));
    const sun = props.get('sun') as Handle | undefined, start = k.chest().setY(k.feet.y + 5.8), high = at.clone().setY(at.y + NUKE_HEIGHT), p = start.clone();
    (props.get('mark') as Handle | undefined)?.hold(0.3);
    k.pose('castPoint', 0.45);
    ctx.combat.freeze(3);
    k.shot([2.2, 0.4, 5], [3, 1, 7.5], () => vec().lerpVectors(at, high, 0.32), 1.5, 72);
    fx.veil(0x030102, { strength: 0.93, seconds: 1.5, attack: 0.1, release: 0.05 });
    // It rises without a sound and hangs over them.
    yield* over(0.75, (t) => {
      const e = t * t * (3 - 2 * t);
      p.lerpVectors(start, high, e); p.y += Math.sin(e * Math.PI) * 8;
      sun?.move(p).set(12, lerp(1.5, 3.4, e)).hold(0.4);
      ctx.player.vel.y = 0.3;
      fx.burst(p, { color: k.color, count: 3, speed: 2, kind: 'mote', size: 0.2, seconds: 0.8, gravity: 0 });
    });
    fx.beam(high, at, { color: k.color, width: 0.1, seconds: 0.7 });
    k.sfx('bell', undefined, { pitch: 0.5, volume: 0.6 });
    yield 0.18;
    yield* over(0.42, (t) => { p.lerpVectors(high, at, t * t * t); sun?.move(p).set(12, lerp(3.4, 2.4, t)).hold(0.4); ctx.player.vel.y = 0.3; });
    sun?.kill(); (props.get('mark') as Handle | undefined)?.kill();
    // One frame of nothing at all.
    fx.veil(0x000000, { strength: 1, seconds: 0.1, attack: 0.001, release: 0.02 });
    fx.eclipse(at.clone().setY(at.y + 3), vec(), { color: k.color, size: 16, seconds: 0.13 });
    yield 0.1;
    blast(k, at, charge);
    // Far back and low, so the column towers over a very small swordsman.
    k.shot([2.5, 1.8, 11], [4, 5, 21], () => at.clone().setY(at.y + 15), 2.7, 84);
    yield* aftermath(k, at);
    ctx.sky.setCastMood(null);
  },
};

function blast(k: Cast, at: V3, charge: number) {
  const { fx, ctx, color } = k, R = lerp(10, 14, charge);
  k.sfx('nuke'); // silent at first: its blast lands NUKE_BLAST seconds after the flash, with the pressure wave below
  ctx.post.flash(0xffffff, 1, 1.1); ctx.post.impact(1); ctx.cam.punch(18); ctx.hitstop(0.22);
  k.shake(1.6, 4);
  fx.veil(0xfff2dc, { strength: 1, seconds: 0.16, attack: 0.001, release: 0.35 });
  ctx.crater(at.clone().setY(at.y + 1.5), R, { scorch: B.EMBER_ROCK });
  k.area(at, 28, 340 * charge, { push: 26, lift: 14, poise: 200, status: 'burn', seconds: 8, power: 8, edge: 0.25 });
  fx.sun(at, { color, radius: R * 1.1, seconds: 1.5, grow: 0.16, fade: 0.7 });
  fx.shock(at, { color, radius: 46, seconds: 1.1, bright: 3 }); fx.shock(at, { color: GOLD, radius: 30, seconds: 0.7, bright: 3 });
  fx.ring(at, { color, radius: 42, seconds: 1.5, width: 4 });
  fx.flare(at.clone().setY(at.y + 6), { color, size: 60, seconds: 1.1, bright: 1.6 });
  fx.beam(at.clone().setY(at.y - 6), at.clone().setY(at.y + 90), { color, width: 7, seconds: 1.3, grow: 0.08, fade: 0.85 });
  const v = vec();
  // Stem, then a cap that rolls outwards on top of it, then a skirt of dust along the ground.
  for (let i = 0; i < 26; i++) { const a = rand(0, 6.283), h = i / 26; fx.ball(at, { color, radius: rand(2.6, 4) * (1.35 - h * 0.45), seconds: rand(4.6, 6.4), vel: v.set(Math.cos(a) * 2.2, 1 + h * 31, Math.sin(a) * 2.2), drag: 0.95, rise: 0.4, cool: 0.95, soot: 0.2, delay: 0.1 + h * 0.35, churn: 1.2 }); }
  for (let i = 0; i < 34; i++) { const a = (i / 17) * 6.283 + rand(-0.15, 0.15), outer = i < 17; fx.ball(at, { color, radius: outer ? rand(4, 5.6) : rand(4.6, 6.6), seconds: rand(5.6, 7.4), vel: v.set(Math.cos(a) * (outer ? 12.5 : 5.5), (outer ? 27 : 32) + rand(-1.5, 1.5), Math.sin(a) * (outer ? 12.5 : 5.5)), drag: 0.85, rise: 0.35, cool: 0.85, soot: 0.1, delay: 0.32 + rand(0, 0.12), churn: 1.6 }); }
  for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283; fx.ball(at, { color, radius: rand(1.8, 3), seconds: rand(2.2, 3.4), vel: v.set(Math.cos(a) * 33, 3, Math.sin(a) * 33), drag: 1.7, rise: 1, cool: 1.7, delay: 0.12, grow: 0.8 }); }
  fx.burst(at, { color: GOLD, count: 400, speed: 60, seconds: 2.6, size: 0.14, gravity: 14, drag: 0.9 });
  fx.burst(at, { color, count: 260, speed: 28, seconds: 5, size: 0.3, gravity: 1.5, kind: 'mote', drag: 0.8 });
  for (const block of [B.EMBER_ROCK, B.STONE]) fx.rubble(at.clone().setY(at.y + 2), { block, count: 60, speed: 44, size: 1.1, seconds: 4.5, spread: 6, color, heat: block === B.STONE ? 0.3 : 0.8 });
}

function* aftermath(k: Cast, at: V3) {
  const { fx, ctx, color } = k;
  yield NUKE_BLAST;
  // The pressure wave reaches the caster, together with the sound.
  k.shake(1.2, 2);
  const push = vec(k.feet.x - at.x, 0, k.feet.z - at.z).normalize();
  ctx.player.impulse(push.clone().multiplyScalar(9).setY(3), 0.4);
  fx.smoke(k.feet.clone().addScaledVector(push, -5), { color: 0x4a3a34, count: 16, size: 2.2, spread: 10, seconds: 2.4, vel: push.clone().multiplyScalar(14) });
  fx.ring(at, { color: INK, radius: 40, seconds: 2, width: 3 });
  fx.scorch(at, { color, radius: 24, seconds: 9 }); fx.cracks(at, { color, radius: 26, seconds: 8 });
  const q = vec();
  for (let t = 0; t < 5; t += 0.1) {
    q.copy(at).add(vec(rand(-30, 30), rand(16, 34), rand(-30, 30)));
    fx.burst(q, { color, count: 5, speed: 3, seconds: 4.5, size: 0.11, gravity: 2.2, kind: 'mote', radius: 5, drag: 0.7 });
    if (t < 2.6) { k.shake(0.45 * (1 - t / 2.6)); if (Math.random() < 0.2) fx.rubble(q, { block: B.EMBER_ROCK, count: 1, speed: 2, size: 0.8, seconds: 3, color, heat: 1 }); }
    if (Math.random() < 0.3) fx.smoke(k.ground(at.clone().add(vec(rand(-10, 10), 4, rand(-10, 10)))), { color: SOOT, count: 2, size: 2.4, rise: 3.5, seconds: 3 });
    yield 0.1;
  }
}

export const EMBER: Rite[] = [cinderarrow, bellows, footfall, kilnbreath, smallsun];
