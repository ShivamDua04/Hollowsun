import * as B from '../../blocks';
import type { Actor } from '../../core/contract';
import type { Handle } from '../../fx/batch';
import { over } from '../../fx/timeline';
import { lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';

const WHITE = 0xe6f4ff;

/** Small arcs that keep crawling over a body after a hit. */
function* crackle(k: Cast, at: () => V3, size: number, seconds: number) {
  for (let t = 0; t < seconds; t += 0.09) {
    const m = at(), r = () => m.clone().add(vec(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(size));
    k.fx.lightning(r(), r(), { color: k.color, width: 0.022, seconds: 0.16, branches: 0, jag: 0.5 });
    yield 0.09;
  }
}

/** A stroke from the clouds: column of light, twisted bolts, crater flash and creeping ground arcs. */
export function skyStrike(k: Cast, at: V3, size: number, main = true) {
  const { fx } = k, top = vec(at.x + rand(-9, 9), at.y + 58, at.z + rand(-9, 9));
  for (let i = 0; i < (main ? 4 : 1); i++) fx.lightning(top.clone().add(vec(rand(-6, 6), 0, rand(-6, 6))), at.clone().add(vec(rand(-0.3, 0.3), 0, rand(-0.3, 0.3))), { color: k.color, width: 0.12 * size, seconds: main ? 0.75 : 0.45, branches: main ? 5 : 3, jag: 1.5, delay: i * 0.05 });
  fx.beam(at.clone().setY(at.y + 55), at, { color: k.color, width: 0.5 * size, seconds: main ? 0.5 : 0.25, grow: 0.05, fade: 0.9, bright: 0.8 });
  fx.flare(at.clone().setY(at.y + 0.7), { color: k.color, size: 3.6 * size, seconds: 0.3 });
  fx.impact(at.clone().setY(at.y + 0.5), { color: k.color, size: 1.6 * size, seconds: 0.2, ink: 0.4 });
  fx.burst(at, { color: k.color, count: 24 * size, speed: 9 + 3 * size, dir: UP, spread: 1.2, seconds: 0.8 });
  fx.ring(at, { color: k.color, radius: 2.4 * size, seconds: 0.45 });
  fx.light(at, { color: k.color, intensity: 1.5, radius: 4 * size, seconds: 0.6 });
  for (let i = 0; i < 3 + size * 2; i++) {
    const a = rand(0, 6.28), e = k.ground(at.clone().add(vec(Math.cos(a) * size * 2.4, 0.4, Math.sin(a) * size * 2.4)));
    fx.lightning(at.clone().setY(at.y + 0.2), e.setY(e.y + 0.12), { color: k.color, width: 0.045, seconds: rand(0.3, 0.7), branches: 1, delay: rand(0, 0.12) });
  }
}

/** How long Second Thunder waits for a dodge. */
const PRIMED = 2.4;
export const afterclap: Rite = {
  def: {
    id: 'afterclap', name: 'Second Thunder', school: 'storm', cost: 12, cooldown: 4, input: 'tap', unlock: { level: 9 },
    description: 'Hold a storm in your skin for a moment. Dodge a blow at the last instant and it falls on the one who swung. Dodge nothing and it was only weather.',
  },
  lock: 0.25,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castSign', 1.6);
    k.sfx('zap', undefined, { pitch: 1.4, volume: 0.6 });
    const seen: { by: Actor | null; struck: boolean } = { by: null, struck: false };
    const stop = ctx.events.on('perfectDodge', (e) => { if (!seen.struck) { seen.struck = true; seen.by = e.attacker; } });
    const skin = fx.ward(k.chest(), { color: k.color, radius: 1.1, seconds: PRIMED + 0.1, bright: 0.6 });
    try {
      for (let t = 0; t < PRIMED && !seen.struck;) {
        t += yield 0;
        skin.move(k.chest());
        if (Math.random() < 0.35) { const c = k.chest(), r = () => c.clone().add(vec(rand(-0.7, 0.7), rand(-0.9, 0.9), rand(-0.7, 0.7))); fx.lightning(r(), r(), { color: k.color, width: 0.02, seconds: 0.12, branches: 0, jag: 0.6 }); }
      }
    } finally { stop(); skin.kill(); }
    if (!seen.struck) { fx.burst(k.chest(), { color: k.color, count: 8, speed: 2, size: 0.05, seconds: 0.3 }); return; }
    ctx.combat.dread = Math.min(ctx.combat.maxDread, ctx.combat.dread + 12);
    const foe = seen.by;
    if (!foe?.alive || foe.team === 'player') return;
    yield 0.12;
    const at = k.ground(foe.pos.clone());
    k.sfx('thunder', at); ctx.post.flash(WHITE, 0.3, 0.15); k.quake(at, 0.6, 0.35); ctx.hitstop(0.07);
    skyStrike(k, at, 1.2);
    fx.play(crackle(k, () => middle(foe), 0.6, 1));
    k.strike(foe, 58, k.feet, { push: 3, lift: 3, poise: 85, status: 'shock', seconds: 3, power: 4 });
  },
};

export const forkfang: Rite = {
  def: {
    id: 'forkfang', name: 'Forked Tongue', school: 'storm', cost: 14, cooldown: 1.8, input: 'tap', unlock: { level: 2 },
    description: 'Lightning that tells one man a secret, and then tells everyone standing near him.',
  },
  lock: 0.3,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castPoint', 1.4);
    k.sfx('charge', undefined, { pitch: 1.8, volume: 0.5 });
    fx.gather(k.hand(), { color: k.color, radius: 1.1, count: 16, seconds: 0.12 });
    yield 0.09;
    k.refresh();
    let from = k.hand();
    const first = k.target(20);
    k.sfx('zap'); k.shake(0.22); ctx.cam.punch(3);
    fx.flare(from, { color: k.color, size: 1.4 });
    if (!first) {
      const end = k.spot(16, false);
      fx.lightning(from, end, { color: k.color, width: 0.08, branches: 6 });
      fx.burst(end, { color: k.color, count: 22 }); fx.cracks(end, { color: k.color, radius: 2, seconds: 1 }); fx.ring(end, { color: k.color, radius: 2.4 });
      k.area(end, 2.2, 24, { status: 'shock' });
      return;
    }
    const hit = new Set<number>();
    let next: Actor | undefined = first, power = 1;
    for (let jump = 0; next && jump < 7; jump++) {
      const a: Actor = next, m = middle(a);
      hit.add(a.id);
      for (let i = 0; i < 2; i++) fx.lightning(from, m, { color: k.color, width: 0.085 * power, seconds: 0.45, branches: 4, jag: 1.2 });
      fx.impact(m, { color: k.color, size: 1.3, ink: 0.5 }); fx.burst(m, { color: k.color, count: 22, speed: 10 });
      fx.light(a.pos, { color: k.color, intensity: 0.9, radius: 4, seconds: 0.35 });
      k.strike(a, 27 * power, from, { push: 3, status: 'shock', seconds: 2.5, power: 3 });
      fx.play(crackle(k, () => middle(a), a.radius + 0.4, 0.9));
      k.sfx('zap', a.pos, { pitch: 1 + jump * 0.12 }); ctx.hitstop(0.035);
      from = m; power *= 0.88;
      next = k.near(m, 8.5).find((x) => !hit.has(x.id));
      yield 0.075;
    }
  },
};

export const heavensnail: Rite = {
  def: {
    id: 'heavensnail', name: "Heaven's Nail", school: 'storm', cost: 34, cooldown: 8, input: 'hold', unlock: { level: 7 },
    description: 'Point at the ground and hold. The sky has been waiting for someone to choose.',
  },
  lock: 0.6, chargeTime: 1, minCharge: 0.25, chargePose: 'castRaise',
  charging(k, charge) {
    k.refresh();
    const { fx, props } = k, at = k.spot(42), size = lerp(2.5, 6, charge);
    if (!props.has('mark')) { props.set('mark', fx.circle(at, UP, { color: k.color, size: 1, seconds: 2, sides: 4 })); props.set('high', fx.circle(at, UP, { color: k.color, size: 1, seconds: 2, sides: 8 })); }
    props.set('at', at);
    (props.get('mark') as Handle).set(0, at.x, at.y + 0.16, at.z).set(12, size).hold(0.3);
    (props.get('high') as Handle).set(0, at.x, at.y + 20, at.z).set(12, size * 2.4).hold(0.3);
    fx.veil(0x04070f, { strength: 0.68 * charge, seconds: 0.2, attack: 0.05 });
    if (Math.random() < 0.12 + 0.3 * charge) { const h = rand(6, 22); fx.lightning(at.clone().add(vec(rand(-5, 5), h + 14, rand(-5, 5))), at.clone().add(vec(rand(-2, 2), h, rand(-2, 2))), { color: k.color, width: 0.03, seconds: 0.18 }); }
    if (Math.random() < 0.5) fx.gather(k.hand(), { color: k.color, radius: 1.4, count: 3, seconds: 0.25 });
    if (Math.random() < 0.4) fx.burst(at, { color: k.color, count: 2, radius: size * 0.6, speed: 2, gravity: -9, seconds: 0.6 });
  },
  *run(k) {
    const { fx, ctx, charge } = k, at = (k.props.get('at') as V3 | undefined) ?? k.spot(42), size = lerp(1.6, 3, charge);
    k.pose('castSlam', 1.2);
    fx.veil(0x04070f, { strength: 0.85, seconds: 0.2, attack: 0.03, release: 0.5 });
    fx.beam(at.clone().setY(at.y + 50), at, { color: WHITE, width: 0.05, seconds: 0.16 });
    yield 0.13;
    skyStrike(k, at, size);
    ctx.post.flash(0xdcecff, 0.75, 0.22); ctx.post.impact(0.9);
    k.sfx('thunder', at); k.quake(at, 0.9, 0.7); ctx.hitstop(0.1);
    fx.shock(at, { color: k.color, radius: size * 3.2, seconds: 0.35 });
    fx.cracks(at, { color: k.color, radius: size * 3, seconds: 2.2 });
    ctx.crater(at, lerp(1.8, 4.2, charge), { scorch: B.STORM_SLATE });
    fx.rubble(at, { block: B.STORM_SLATE, count: 22, speed: 13, size: 0.5, spread: 1.5, color: k.color, heat: 0.3 });
    fx.smoke(at, { color: 0x2b3240, count: 8, size: 1.6, seconds: 1.8, rise: 2.2 });
    const hit = k.area(at, size * 2.2, lerp(52, 125, charge), { push: 9, lift: 7, poise: 70, status: 'shock', seconds: 3, power: 5 });
    for (const a of hit) fx.play(crackle(k, () => middle(a), a.radius + 0.5, 1.3));
    fx.play(crackle(k, () => at.clone().setY(at.y + 0.3), size * 1.8, 1.4));
  },
};

export const thunderstep: Rite = {
  def: {
    id: 'thunderstep', name: 'Step Between Thunder', school: 'storm', cost: 18, cooldown: 2.6, input: 'tap', unlock: { level: 11 },
    description: 'There is a flash, and then a sound. Be somewhere else by the sound.',
  },
  lock: 0.25,
  *run(k) {
    const { fx, ctx } = k, p = ctx.player, start = k.chest(), t = k.target(16), want = t ? vec(t.pos.x - p.pos.x, 0, t.pos.z - p.pos.z) : k.flat.clone().multiplyScalar(12);
    const dir = want.clone().normalize(), reach = t ? Math.min(16, want.length() + 2.8) : 12;
    // Walk the path in half steps and stop before the first wall, climbing up to two blocks.
    const end = p.pos.clone();
    for (let d = 0.5; d <= reach; d += 0.5) {
      const q = p.pos.clone().addScaledVector(dir, d); q.y = end.y;
      const up = [0, 1.02, 2.02].find((h) => !p.collides(q.x, q.y + h, q.z, 1.8));
      if (up === undefined) break;
      end.set(q.x, q.y + up, q.z);
    }
    k.pose('dash', 1.3); k.sfx('zap', undefined, { pitch: 1.4 }); k.sfx('dash');
    fx.flare(start, { color: k.color, size: 2.6 }); fx.halo(start, dir, { color: k.color, size: 2.4 });
    fx.burst(start, { color: k.color, count: 36, speed: 9, seconds: 0.5 }); fx.cracks(p.pos, { color: k.color, radius: 2, seconds: 1 });
    p.pos.copy(end); p.vel.set(dir.x * 5, 1, dir.z * 5);
    const b = k.chest();
    for (let i = 0; i < 4; i++) fx.lightning(start.clone().add(vec(rand(-0.4, 0.4), rand(-0.8, 0.6), rand(-0.4, 0.4))), b.clone().add(vec(rand(-0.4, 0.4), rand(-0.8, 0.6), rand(-0.4, 0.4))), { color: i ? k.color : WHITE, width: 0.09, seconds: 0.5, branches: 4, jag: 1.5 });
    ctx.cam.punch(16); k.shake(0.3); ctx.post.flash(k.color, 0.18, 0.12);
    const hit = k.line(start, b, 1.8, 38, { push: 2, lift: 5, poise: 40, status: 'shock', seconds: 2.5 });
    // The sound arrives late.
    yield 0.13;
    k.sfx('thunder', end, { volume: 0.6 });
    fx.ring(end, { color: k.color, radius: 4, seconds: 0.4 }); fx.light(end, { color: k.color, intensity: 1, radius: 6, seconds: 0.4 });
    if (hit.length) ctx.hitstop(0.08);
    for (const a of hit) { const m = middle(a); fx.impact(m, { color: k.color, size: 1.3, ink: 0.6 }); fx.lightning(m.clone().add(vec(rand(-1, 1), 7, rand(-1, 1))), m, { color: k.color, width: 0.07 }); fx.play(crackle(k, () => middle(a), a.radius + 0.4, 0.8)); }
    fx.play(crackle(k, () => k.chest(), 0.9, 0.5));
  },
};

export const bridalspear: Rite = {
  def: {
    id: 'bridalspear', name: "The Bride's Spear", school: 'storm', cost: 58, cooldown: 22, input: 'hold', unlock: { sovereign: 'raijuna' },
    description: 'One spear thrown as an invitation. Every cloud for a mile attends.',
  },
  lock: 0.7, chargeTime: 0.9, minCharge: 0.3, chargePose: 'castPoint',
  charging(k, charge) {
    k.refresh();
    const { fx, props } = k, h = k.hand().add(vec(0, 0.45, 0)), len = lerp(0.6, 2.6, charge), a = h.clone().addScaledVector(k.dir, -len * 0.7), b = h.clone().addScaledVector(k.dir, len);
    if (!props.has('spear')) props.set('spear', fx.beam(a, b, { color: k.color, width: 0.2, seconds: 2, bright: 0.9 }));
    (props.get('spear') as Handle).move(a).set(4, b.x, b.y, b.z).set(12, 0.06 + 0.09 * charge).hold(0.3);
    if (Math.random() < 0.7) fx.lightning(a, b, { color: k.color, width: 0.035, seconds: 0.12, branches: 2, jag: 1.6 });
    if (Math.random() < 0.3) { const e = k.ground(h.clone().add(vec(rand(-3, 3), 0, rand(-3, 3)))); fx.lightning(h, e, { color: k.color, width: 0.025, seconds: 0.15, branches: 1 }); }
    fx.gather(h, { color: k.color, radius: 2.6, count: 2, seconds: 0.3 });
    fx.veil(0x04070f, { strength: 0.6 * charge, seconds: 0.2, attack: 0.05 });
  },
  *run(k) {
    const { fx, ctx, charge } = k, dir = k.dir.clone(), p = k.hand().add(vec(0, 0.4, 0));
    (k.props.get('spear') as Handle | undefined)?.kill();
    k.pose('castPoint', 1.1);
    k.sfx('thunder', undefined, { pitch: 1.3 }); k.sfx('swingHeavy');
    ctx.cam.punch(9); k.shake(0.35);
    fx.halo(p, dir, { color: k.color, size: 3 }); fx.flare(p, { color: k.color, size: 2.6 });
    const t = k.target(50), aim = t ? middle(t).sub(p).normalize() : dir, spear = fx.beam(p, p, { color: k.color, width: 0.34, seconds: 3 });
    let live = true, flown = 0;
    const seen = new Set<number>();
    fx.trail((b, e) => { b.copy(p).add(vec(0, -0.35, 0)); e.copy(p).add(vec(0, 0.35, 0)); }, { color: k.color, seconds: 0.3, alive: () => live });
    while (flown < 54) {
      const dt = yield 0, from = p.clone();
      let stop = false;
      for (let s = Math.min(85 * dt, 4); s > 0 && !stop; s -= 0.5) { p.addScaledVector(aim, 0.5); flown += 0.5; stop = ctx.world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)); }
      const tail = p.clone().addScaledVector(aim, -4);
      spear.move(tail).set(4, p.x, p.y, p.z).hold(0.3);
      fx.lightning(from, p, { color: k.color, width: 0.05, seconds: 0.4, branches: 2, jag: 2 });
      for (const a of k.near(p, 1.4)) if (!seen.has(a.id)) { seen.add(a.id); k.strike(a, 60 * charge, from, { push: 10, poise: 50, status: 'shock' }); fx.impact(middle(a), { color: k.color, size: 1.8 }); ctx.hitstop(0.05); }
      if (stop) break;
    }
    live = false; spear.kill();
    // Guests arrive: a closing spiral of strikes, then the last one on the spear itself.
    const at = k.ground(p.clone());
    fx.explosion(at, { color: k.color, radius: 2.5 }); fx.sigil(at, { color: k.color, radius: 8, seconds: 2.1, sides: 8 });
    fx.beam(at, at.clone().setY(at.y + 3.4), { color: WHITE, width: 0.22, seconds: 1.6, grow: 0.03, fade: 0.1 });
    k.sfx('explosion', at); k.quake(at, 0.5);
    fx.veil(0x04070f, { strength: 0.7, seconds: 1.5, attack: 0.1, release: 0.7 });
    yield 0.25;
    const n = 6 + Math.round(6 * charge);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 8.5 * (1 - i / n) + 1, victims = k.near(at, 10), chase = victims.length ? victims[i % victims.length].pos : null;
      const q = k.ground(i % 2 && chase ? chase.clone() : at.clone().add(vec(Math.cos(a) * r, 0.5, Math.sin(a) * r)));
      skyStrike(k, q, 1.1, false); k.sfx('thunder', q, { volume: 0.5, pitch: rand(1, 1.4) }); k.quake(q, 0.35, 0.2);
      k.area(q, 2.4, 24, { push: 2, lift: 3, status: 'shock' });
      yield lerp(0.13, 0.06, i / n);
    }
    yield 0.28;
    skyStrike(k, at, 3.4);
    ctx.post.flash(0xdcecff, 0.8, 0.25); ctx.post.impact(1); ctx.hitstop(0.12);
    k.sfx('thunder', at, { pitch: 0.7 }); k.sfx('explosion', at, { pitch: 0.8 }); k.quake(at, 1, 0.9);
    ctx.crater(at, lerp(3, 5, charge), { scorch: B.STORM_SLATE });
    fx.shock(at, { color: k.color, radius: 12 }); fx.rubble(at, { block: B.STORM_SLATE, count: 30, speed: 15, size: 0.6, spread: 2, color: k.color, heat: 0.3 });
    fx.smoke(at, { color: 0x2b3240, count: 12, size: 2, seconds: 2, rise: 2.5 });
    k.area(at, 8, 95 * charge, { push: 12, lift: 9, poise: 100, status: 'shock', seconds: 4, power: 5 });
    yield* over(0.9, () => { if (Math.random() < 0.3) fx.lightning(at.clone().add(vec(rand(-4, 4), 0.2, rand(-4, 4))), at.clone().add(vec(rand(-4, 4), rand(0, 2), rand(-4, 4))), { color: k.color, width: 0.03, seconds: 0.2 }); });
  },
};

export const STORM: Rite[] = [forkfang, heavensnail, afterclap, thunderstep, bridalspear];
