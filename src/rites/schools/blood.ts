import { Color } from 'three';
import * as B from '../../blocks';
import type { Actor } from '../../core/contract';
import type { Handle } from '../../fx/batch';
import { over } from '../../fx/timeline';
import { INK, lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';

const FRESH = 0xff2440;
const _red = new Color(FRESH).multiplyScalar(2);

/** Wet red burst with droplets that land and stay a while. */
export function spill(k: Cast, at: V3, size: number, dir?: V3) {
  k.fx.burst(at, { color: k.color, count: 30 * size, speed: 9 * size, size: 0.07, seconds: 1.1, dir, spread: 0.7, boost: 1.4 });
  k.fx.burst(at, { color: k.color, count: 12 * size, speed: 6 * size, size: 0.13, kind: 'flake', seconds: 1, dir, spread: 0.9, boost: 1 });
  k.fx.smoke(at, { color: 0x4a0010, count: 3 * size, size: 0.5 * size, seconds: 0.7, rise: 0.2, opacity: 0.6 });
}

export const redharvest: Rite = {
  def: {
    id: 'redharvest', name: 'Red Harvest', school: 'blood', cost: 10, cooldown: 3, input: 'tap', unlock: { level: 6 },
    description: 'Six blades, drawn from your own wrist. They cost you a little. They cost everyone else more.',
  },
  lock: 0.35, blood: 0.07,
  *run(k) {
    const { fx, ctx } = k, N = 6;
    k.pose('castSweep', 1.1); k.sfx('blood');
    spill(k, k.hand(), 0.9, UP);
    ctx.post.flash(k.color, 0.18, 0.2);
    const blades = Array.from({ length: N }, (_, i) => ({
      a: (i / N) * 6.283, pos: k.chest(), dir: vec(1, 0, 0), state: 0, wait: 0.42 + i * 0.07, life: 1.3, target: null as Actor | null, curve: rand(-1, 1),
      h: fx.slash(k.chest(), UP, { color: k.color, size: 1.05, roll: rand(-0.4, 0.4), seconds: 4, thickness: 0.42, arc: 1.2, curl: 0.8, reveal: 0.05, ink: 1 }),
    }));
    for (const b of blades) fx.trail((s, e) => { s.copy(b.pos).add(vec(0, -0.2, 0)); e.copy(b.pos).add(vec(0, 0.2, 0)); }, { color: k.color, seconds: 0.24, alive: () => b.state < 2, boost: 1 });
    let time = 0, live = N;
    while (live > 0) {
      const dt = yield 0; time += dt;
      for (const [i, b] of blades.entries()) {
        if (b.state === 0) {
          const spin = b.a + time * 11, r = 1.7 * Math.min(1, time / 0.18);
          b.dir.set(-Math.sin(spin), 0.15, Math.cos(spin)); b.pos.copy(k.feet).add(vec(Math.cos(spin) * r, 1.15 + Math.sin(spin * 2) * 0.25, Math.sin(spin) * r));
          b.h.move(b.pos).aim(b.dir).hold(0.12);
          if (time < b.wait) continue;
          k.refresh();
          const all = k.target(30) ? k.near(k.target(30)!.pos, 8) : [];
          b.target = all.length ? all[i % Math.min(all.length, 3)] : null;
          b.dir.copy(k.dir).addScaledVector(k.right, b.curve * 0.9).add(vec(0, 0.25, 0)).normalize();
          b.state = 1; k.sfx('cleave', b.pos, { pitch: 1.4, volume: 0.5 });
        } else if (b.state === 1) {
          b.life -= dt;
          if (b.target?.alive) b.dir.lerp(middle(b.target).sub(b.pos).normalize(), Math.min(1, 8 * dt)).normalize();
          let end = b.life <= 0, hit: Actor | undefined;
          for (let s = 33 * dt; s > 0 && !end; s -= 0.5) { b.pos.addScaledVector(b.dir, Math.min(0.5, s)); hit = k.near(b.pos, 0.8)[0]; end = !!hit || ctx.world.isSolid(Math.floor(b.pos.x), Math.floor(b.pos.y), Math.floor(b.pos.z)); }
          b.h.move(b.pos).aim(b.dir).hold(0.2);
          if (!end) continue;
          b.state = 2; live--; b.h.kill();
          spill(k, b.pos, 0.8);
          if (hit) { fx.slash(b.pos, b.dir, { color: k.color, size: 2, roll: rand(-1.5, 1.5), seconds: 0.35, curl: 0.7 }); k.strike(hit, 21, k.feet, { push: 3, poise: 18, status: 'bleed', seconds: 5, power: 4 }); k.sfx('hit', b.pos); ctx.hitstop(0.03); }
        }
      }
    }
  },
};

export const heartthread: Rite = {
  def: {
    id: 'heartthread', name: 'Heart Thread', school: 'blood', cost: 26, cooldown: 12, input: 'tap', unlock: { level: 15 },
    description: 'Tie a red string to every heart nearby. Then pull.',
  },
  lock: 0.9,
  *run(k) {
    const { fx, ctx } = k, caught = k.near(k.feet, 15).slice(0, 7);
    k.pose('castPalm', 0.6); k.sfx('blood', undefined, { pitch: 1.2 });
    fx.sigil(k.feet, { color: k.color, radius: 2.6, seconds: 2.2, sides: 5 });
    if (!caught.length) { spill(k, k.hand(), 1); k.ctx.ui.toast('No heart in reach'); return; }
    const palm = () => k.hand(), lines = caught.map((a) => ({ a, h: fx.beam(palm(), palm(), { color: FRESH, width: 0.09, seconds: 5, flow: 0 }) }));
    // Seen from the side, so the web of strings fills the frame.
    k.shot([3.2, 1.2, 5], [5.5, 2.4, 6], () => middle(caught[0]).lerp(k.chest(), 0.45), 2, 66);
    yield* over(0.16, (t) => { for (const l of lines) { const e = palm().lerp(middle(l.a), t); l.h.move(palm()).set(4, e.x, e.y, e.z).hold(0.3); } });
    for (const l of lines) { fx.impact(middle(l.a), { color: k.color, size: 1.1 }); spill(k, middle(l.a), 0.5); l.a.applyStatus('chill', 2.4); }
    k.sfx('whisper');
    fx.veil(0x1a0005, { strength: 0.5, seconds: 1.8, attack: 0.2 });
    let beat = 0;
    yield* over(1.7, (_t, dt) => {
      beat -= dt; const thump = beat <= 0; if (thump) { beat = 0.34; k.sfx('hit', undefined, { pitch: 0.5, volume: 0.5 }); k.shake(0.1); }
      const e = palm();
      for (const l of lines) {
        if (!l.a.alive) { l.h.kill(); continue; }
        const m = middle(l.a);
        l.h.move(e).set(4, m.x, m.y, m.z).set(12, thump ? 0.2 : 0.075).hold(0.3); if (thump) fx.glow(m, { color: FRESH, size: 2.4, seconds: 0.26, bright: 1.6 });
        // Droplets run along the string towards the caster.
        if (Math.random() < 0.7) { const s = m.clone().lerp(e, rand(0, 0.4)); fx.batches.sparks.add(0.45, s, e, _red, [0.075, 0, 0, 11], [-1e4, 0, 1, 0]); }
        if (thump) { const d = k.damage(8, { poise: 6 }); const dealt = l.a.takeDamage(d); if (dealt) ctx.combat.heal(dealt * 0.28); fx.burst(m, { color: k.color, count: 8, speed: 4 }); }
      }
    });
    k.pose('castSweep', 1.4); k.sfx('cleave', undefined, { pitch: 0.8 }); ctx.cam.punch(-8); k.shake(0.5, 0.35); ctx.post.impact(0.6); ctx.hitstop(0.08);
    for (const l of lines) {
      l.h.kill();
      if (!l.a.alive) continue;
      const m = middle(l.a), to = k.chest().sub(m).normalize();
      fx.beam(m, k.hand(), { color: FRESH, width: 0.42, seconds: 0.4, taper: 2 }); fx.impact(m, { color: k.color, size: 3 }); spill(k, m, 2, to);
      const d = k.damage(38, { poise: 60, status: 'bleed', seconds: 4, power: 4 });
      d.knockback = to.multiplyScalar(l.a.isBoss ? 0 : 15).setY(6); ctx.combat.heal(l.a.takeDamage(d) * 0.15);
    }
  },
};

export const grudge: Rite = {
  def: {
    id: 'grudge', name: 'Grudge Doll', school: 'blood', cost: 20, cooldown: 12, input: 'tap', unlock: { level: 18 },
    description: 'For three seconds, whatever is done to you is done to them. With interest.',
  },
  lock: 0.35,
  *run(k) {
    const { fx, ctx } = k;
    k.pose('castSign'); k.sfx('whisper'); k.sfx('blood', undefined, { pitch: 0.7 });
    const ward = fx.ward(k.chest(), { color: k.color, radius: 1.7, seconds: 3.1 }), seal = fx.circle(k.feet, UP, { color: k.color, size: 2.2, seconds: 3.1, sides: 5, ink: 0.8 });
    let wound = 0, by: Actor | null = null;
    const stop = ctx.events.on('damage', (e) => { if (e.target === ctx.combat.actor && e.dealt > 0 && !by) { wound = e.dealt; by = e.info.source ?? k.near(k.feet, 14)[0] ?? null; ctx.combat.heal(e.dealt); } });
    try {
      for (let t = 0; t < 3 && !by; ) {
        t += yield 0;
        ward.move(k.chest()); seal.set(0, k.feet.x, k.feet.y + 0.12, k.feet.z);
        // Paper charms circling, each with a name on it.
        const a = t * 5; if (Math.random() < 0.6) fx.burst(k.chest().add(vec(Math.cos(a) * 1.6, rand(-0.6, 0.6), Math.sin(a) * 1.6)), { color: k.color, count: 2, speed: 0.4, gravity: -1, kind: 'flake', size: 0.08, seconds: 0.6 });
      }
    } finally { stop(); }
    if (!by) { fx.smoke(k.feet, { color: 0x4a0010, count: 6, size: 0.6 }); ctx.combat.dread = Math.min(ctx.combat.maxDread, ctx.combat.dread + 10); return; }
    const foe: Actor = by, power = 70 + wound * 2.5;
    ward.kill(); seal.kill();
    k.sfx('parry'); k.sfx('bell', undefined, { pitch: 0.6 });
    fx.shock(k.chest(), { color: k.color, radius: 4, bright: 3 }); fx.impact(k.chest(), { color: k.color, size: 2.6 });
    ctx.post.flash(k.color, 0.5, 0.25); ctx.slowmo(0.25, 0.55); fx.veil(0x1a0005, { strength: 0.85, seconds: 0.5, attack: 0.03 });
    foe.applyStatus('stagger', 1.4);
    k.pose('castPoint', 0.8);
    // Three nails appear around the culprit and wait for the hammer.
    const nails: Handle[] = [], dirs: V3[] = [];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + rand(-0.3, 0.3); dirs.push(vec(-Math.cos(a) * 0.8, -0.75, -Math.sin(a) * 0.8).normalize()); nails.push(fx.spike(middle(foe).addScaledVector(dirs[i], -6), dirs[i], { color: FRESH, length: 3.4, width: 0.5, seconds: 3, rise: 0.05, glow: 1.6 })); }
    yield 0.2;
    yield* over(0.09, (t) => { const m = middle(foe); nails.forEach((n, i) => n.move(m.clone().addScaledVector(dirs[i], lerp(-6, -2.6, t * t))).hold(0.3)); });
    const m = middle(foe);
    ctx.hitstop(0.16); k.shake(0.8, 0.5); ctx.post.impact(1); k.sfx('hitHeavy', foe.pos); k.sfx('blood', foe.pos); k.sfx('explosion', foe.pos, { pitch: 1.2, volume: 0.6 });
    spill(k, m, 3); fx.impact(m, { color: k.color, size: 3.4 }); fx.cracks(foe.pos, { color: k.color, radius: 6, seconds: 2.4 }); fx.ring(foe.pos, { color: k.color, radius: 6 });
    fx.spikeBurst(k.ground(foe.pos.clone()), { color: k.color, count: 14, length: 3.6, seconds: 1.4, spread: 1, glow: 1.2 });
    k.strike(foe, power, k.feet, { push: 4, lift: 5, poise: 120, status: 'marked', seconds: 6 });
    for (const a of k.near(foe.pos, 5)) if (a !== foe) k.strike(a, power * 0.5, foe.pos, { push: 6, status: 'bleed', seconds: 4 });
  },
};

export const sixthbite: Rite = {
  def: {
    id: 'sixthbite', name: 'The Sixth Bite', school: 'blood', cost: 55, cooldown: 22, input: 'tap', unlock: { level: 20 },
    description: 'Vey says it is only a loan. The ground opens its mouth all the same.',
  },
  lock: 0.9, blood: 0.1,
  *run(k) {
    const { fx, ctx } = k, at = k.spot(26), R = 6.2, N = 15;
    k.pose('castRaise', 0.9); k.sfx('whisper'); k.sfx('blood', undefined, { pitch: 0.6 }); spill(k, k.hand(), 1.2, UP);
    fx.veil(0x1a0005, { strength: 0.72, seconds: 1.5, attack: 0.25, release: 0.5 });
    fx.scorch(at, { color: k.color, radius: R + 1.5, seconds: 5 }); fx.cracks(at, { color: k.color, radius: R + 2, seconds: 2.6 });
    for (const a of k.near(at, R)) { a.applyStatus('chill', 2); a.applyStatus('stagger', 1.2); }
    // Gums first: a dark dome bulging up, ringed by two rows of teeth.
    const tooth = (i: number, row: number) => ({ a: ((i + row * 0.5) / N) * 6.283, row, size: (i % 3 ? 3.2 : 4.6) * (row ? 0.7 : 1) });
    const teeth = [0, 1].flatMap((row) => Array.from({ length: N }, (_, i) => tooth(i, row))).map((t) => ({ ...t, h: fx.spike(at, UP, { color: t.row ? FRESH : 0xffd9cc, length: t.size, width: 1.15, seconds: 5, rise: 0.05, glow: t.row ? 1 : 0.35, milk: 1 }) }));
    const set = (open: number, up: number) => {
      for (const t of teeth) {
        const r = (R - t.row * 1.1) * lerp(0.42, 1, open), lean = lerp(-1.15, 0.35, open), c = Math.cos(t.a), s = Math.sin(t.a);
        t.h.move(vec(at.x + c * r, at.y - t.size * (1 - up) + lerp(1.4, 0, open), at.z + s * r)).aim(vec(c * lean, 1, s * lean)).hold(0.3);
      }
    };
    k.sfx('roar', at, { pitch: 0.6 }); k.quake(at, 0.4, 0.8);
    yield* over(0.42, (t) => { set(1, 1 - (1 - t) ** 3); fx.burst(at, { color: k.color, count: 5, speed: 8, dir: UP, spread: 0.8, radius: 3, seconds: 0.8 }); if (Math.random() < 0.3) fx.smoke(at, { color: 0x3a000c, count: 2, size: 1.4, spread: R }); });
    yield* over(0.24, () => { set(1.06, 1); for (const a of k.near(at, R)) if (!a.isBoss) a.vel.multiplyScalar(0.6); });
    yield* over(0.1, (t) => set(1 - t * t, 1));
    k.sfx('hitHeavy', at, { pitch: 0.5 }); k.sfx('shatter', at, { pitch: 0.5 }); k.sfx('explosion', at, { pitch: 0.7 });
    ctx.hitstop(0.2); ctx.post.impact(1); ctx.post.flash(k.color, 0.5, 0.2); ctx.cam.punch(-10); k.quake(at, 1.1, 0.7);
    const m = at.clone().setY(at.y + 2.6);
    fx.impact(m, { color: k.color, size: 7, seconds: 0.3 }); spill(k, m, 3.6, UP); fx.shock(m, { color: k.color, radius: 9, bright: 2.6 }); fx.ring(at, { color: k.color, radius: 11 });
    for (let i = 0; i < 3; i++) fx.slash(m, vec(rand(-1, 1), 0, rand(-1, 1)), { color: k.color, size: 6, roll: rand(-1, 1), seconds: 0.4, curl: 0.8 });
    let fed = 0;
    for (const a of k.area(at, R + 0.6, 128, { push: 0, lift: 3, poise: 140, status: 'bleed', seconds: 5, power: 6 })) { fed++; for (let i = 0; i < 14; i++) fx.batches.sparks.add(rand(0.5, 1), middle(a).add(vec(rand(-1, 1), rand(-1, 1), rand(-1, 1))), k.chest(), _red, [0.09, 0, 0, 11], [-1e4, 1, 1, 0]); }
    if (fed) ctx.combat.heal(ctx.combat.maxHp * Math.min(0.3, 0.1 + 0.04 * fed));
    yield* over(0.34, () => set(0, 1));
    // Swallowed: the jaw sinks and takes the ground with it.
    yield* over(0.4, (t) => set(0, 1 - t * t));
    for (const t of teeth) t.h.kill();
    k.carver.sphere(at.clone().setY(at.y + 0.5), R * 0.72);
    for (let i = 0; i < 40; i++) { const a = rand(0, 6.283), r = rand(R * 0.6, R * 0.85), q = vec(at.x + Math.cos(a) * r, at.y - 1.5, at.z + Math.sin(a) * r); k.carver.cut(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z), Math.random() < 0.25 ? B.BLOOD_CRYSTAL : B.OBSIDIAN); }
    k.carver.flush();
    fx.smoke(at, { color: 0x3a000c, count: 10, size: 1.8, spread: R }); fx.halo(at, UP, { color: INK, size: R, seconds: 0.4 });
  },
};

/** How long a Mourner's Knot holds. */
const KNOT = 4;
export const mournersknot: Rite = {
  def: {
    id: 'mournersknot', name: "Mourner's Knot", school: 'blood', cost: 22, cooldown: 12, input: 'tap', unlock: { level: 11 },
    description: 'Throw a length of grave chain and tie it the way mourners do. For four seconds every heavy cut that lands on them is a counter. Light cuts waste it.',
  },
  lock: 0.4,
  *run(k) {
    const { fx, ctx } = k, foe = k.target(16);
    k.pose('castPoint', 1.4);
    if (!foe) { ctx.combat.dread = Math.min(ctx.combat.maxDread, ctx.combat.dread + 22); fx.burst(k.hand(), { color: k.color, count: 6, speed: 2, seconds: 0.3 }); k.sfx('chainMiss'); return; }
    k.sfx('chainThrow');
    const hand = k.hand(), link = fx.beam(hand, hand, { color: k.color, width: 0.11, seconds: 0.8, flow: 2, bright: 1.5 }), tip = vec();
    yield* over(0.2, (t) => { k.hand(undefined, hand); tip.lerpVectors(hand, middle(foe), t); link.move(hand).set(4, tip.x, tip.y, tip.z).hold(0.3); fx.burst(tip, { color: FRESH, count: 1, speed: 0.5, size: 0.06, seconds: 0.3 }); });
    if (!foe.alive) { link.kill(); return; }
    k.sfx('chainBiteFlesh', foe.pos); k.sfx('chainTaut', foe.pos, { pitch: 0.8 }); ctx.hitstop(0.04);
    fx.impact(middle(foe), { color: k.color, size: 1.4 }); spill(k, middle(foe), 0.5);
    foe.applyStatus('bared', KNOT);
    foe.takeDamage(k.damage(8, { poise: 15 }));
    const knot = fx.circle(foe.pos, UP, { color: FRESH, size: foe.radius + 1.6, seconds: KNOT, sides: 4, ink: 0.85, bright: 1.6 }), bind = fx.ward(middle(foe), { color: k.color, radius: foe.radius + 0.5, seconds: KNOT, bright: 0.4 });
    try {
      for (let t = 0; t < KNOT && foe.alive && foe.hasStatus('bared');) {
        t += yield 0;
        middle(foe, tip); knot.set(0, foe.pos.x, foe.pos.y + 0.12, foe.pos.z); bind.move(tip);
        // The chain hangs on for a breath, then lets go and leaves only the knot.
        if (t < 0.5) { k.hand(undefined, hand); link.move(hand).set(4, tip.x, tip.y, tip.z).hold(0.2); } else if (t - 0.5 < 0.02) { link.kill(); k.sfx('chainRelease', foe.pos, { volume: 0.5 }); }
      }
    } finally { knot.kill(); bind.kill(); link.kill(); }
  },
};

export const BLOOD: Rite[] = [redharvest, mournersknot, heartthread, grudge, sixthbite];
