import * as B from '../../blocks';
import type { Handle } from '../../fx/batch';
import { over } from '../../fx/timeline';
import { INK, lerp, middle, rand, vec, type Cast, type Rite, type V3 } from '../kit';

/** Three crossing cuts on one body, the signature of the school. */
export function carve3(k: Cast, at: V3, size: number, delay = 0) {
  for (let i = 0; i < 3; i++) {
    const a = rand(0, 6.28);
    k.fx.slash(at, vec(Math.cos(a), rand(-0.3, 0.3), Math.sin(a)), { color: k.color, size: size * rand(0.8, 1.15), roll: rand(-1.4, 1.4), seconds: 0.34, curl: 0.75, thickness: size * 0.3, delay: delay + i * 0.045 });
  }
}

export const crescent: Rite = {
  def: {
    id: 'crescent', name: 'Crescent', school: 'cleave', cost: 14, cooldown: 1.2, input: 'tap', unlock: {},
    description: 'A cut that leaves the sword and keeps going, through men, trees and hillsides.',
  },
  lock: 0.28,
  *run(k) {
    k.pose('castSweep', 1.3);
    k.sfx('swingHeavy');
    k.fx.gather(k.hand(), { color: k.color, radius: 1.6, count: 14, seconds: 0.14 });
    yield 0.1;
    k.refresh();
    const { fx, dir } = k, p = k.origin.clone().addScaledVector(dir, 1.4).add(vec(0, -0.35, 0)), right = k.right;
    // Leaning the arc back shows its face to the caster instead of its edge.
    const face = dir.clone().addScaledVector(vec(0, 1, 0), 1.15).normalize(), roll = rand(-0.3, 0.3);
    const wave = [
      fx.slash(p, face, { color: k.color, size: 4.1, roll, seconds: 1.1, thickness: 2.1, arc: 1.2, reveal: 0.06, curl: 0.55 }),
      fx.slash(p, face, { color: k.color, size: 2.9, roll: roll * 0.5, seconds: 1.1, thickness: 0.7, arc: 0.95, reveal: 0.06, curl: 0.4, ink: 0.2 }),
    ];
    k.sfx('cleave');
    k.shake(0.18); k.ctx.cam.punch(4);
    fx.flare(p, { color: k.color, size: 1.8, seconds: 0.16 });
    fx.slash(k.chest(), k.flat, { color: k.color, size: 2.3, roll, seconds: 0.3 });
    const seen = new Set<number>(), speed = 42, range = 38;
    let gone = 0, flush = 0, cutBlocks = 0;
    while (gone < range) {
      const dt = yield 0, step = Math.min(speed * dt, 2.5), from = p.clone();
      p.addScaledVector(dir, step); gone += step; flush += dt;
      const fade = 0.2 + 0.32 * (gone / range);
      for (const w of wave) w.move(p).hold(fade);
      for (const a of k.near(p, 3)) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        k.strike(a, 34, from, { push: 7, poise: 32 });
        carve3(k, middle(a), 1.5);
        fx.burst(middle(a), { color: k.color, count: 26, speed: 11, dir, spread: 0.7 });
        k.ctx.hitstop(0.05); k.sfx('hitHeavy', a.pos);
      }
      // Cut a slit as wide as the blade, plus a furrow in the ground just below it.
      for (let s = 0; s < step; s += 0.7) for (let w = -2.6; w <= 2.6; w += 0.65) {
        const c = p.clone().addScaledVector(dir, -s).addScaledVector(right, w), x = Math.floor(c.x), z = Math.floor(c.z), y = Math.floor(c.y - Math.abs(w) * Math.abs(w) * 0.1);
        if (gone - s < 1.6) continue;
        for (const h of Math.abs(w) < 0.9 ? [y, y - 1, y - 2] : [y]) {
          const id = k.carver.cut(x, h, z);
          if (id) { cutBlocks++; if (Math.random() < 0.22) fx.rubble(vec(x + 0.5, h + 0.6, z + 0.5), { block: id, count: 1, speed: 6, size: 0.34, dir: vec(dir.x, 0.9, dir.z) }); }
        }
      }
      if (Math.random() < 0.7) fx.burst(p, { color: k.color, count: 4, speed: 4, seconds: 0.4, radius: 1.6 });
      if (flush > 0.09) { flush = 0; if (cutBlocks) { fx.smoke(p, { color: 0x3a3138, count: 2, size: 0.7, seconds: 0.9 }); k.sfx('hit', p, { volume: 0.35, pitch: 0.7 }); cutBlocks = 0; } k.carver.flush(); }
    }
    k.carver.flush();
  },
};

export const quietcut: Rite = {
  def: {
    id: 'quietcut', name: 'The Quiet Between', school: 'cleave', cost: 30, cooldown: 8, input: 'tap', unlock: { level: 5 },
    description: 'The sword is back in its sheath before anyone hears it leave. Then the world notices it has been cut.',
  },
  lock: 1.05,
  *run(k) {
    const { fx, ctx } = k, at = k.spot(18).add(vec(0, 1.3, 0)), R = 6.5;
    k.pose('castDraw');
    ctx.combat.freeze(0.9);
    k.sfx('swing', undefined, { pitch: 1.5 });
    fx.slash(k.chest(), k.flat, { color: 0xffffff, size: 2.6, roll: -0.35, seconds: 0.14, thickness: 0.12, ink: 0 });
    yield 0.22;
    // The click.
    fx.veil(0x140206, { strength: 0.86, seconds: 0.75, attack: 0.05, release: 0.35 });
    fx.flare(k.hand('L'), { color: k.color, size: 1.6, seconds: 0.3 });
    k.sfx('guard', undefined, { pitch: 1.7 });
    ctx.slowmo(0.45, 0.35);
    // Hairlines hang in the air, one long breath before they open.
    const cuts: { a: V3; b: V3; m: V3 }[] = [];
    for (let i = 0; i < 22; i++) {
      const th = rand(0, 6.28), ph = rand(-0.75, 0.75), d = vec(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph));
      const m = at.clone().add(vec(rand(-1, 1), rand(-0.35, 0.7), rand(-1, 1)).multiplyScalar(R * 0.55)), len = rand(0.8, 1.25) * R;
      cuts.push({ a: m.clone().addScaledVector(d, -len), b: m.clone().addScaledVector(d, len), m });
      fx.beam(cuts[i].a, cuts[i].b, { color: 0xffd8d8, width: 0.03, seconds: 0.42 - i * 0.012, grow: 0.1, fade: 0.1, bright: 0.5, taper: 2, flow: 0, delay: i * 0.012 });
    }
    yield 0.4;
    k.sfx('cleave'); k.sfx('shatter', at, { volume: 0.5, pitch: 1.4 });
    ctx.post.flash(0xffffff, 0.35, 0.12); ctx.post.impact(0.8); ctx.cam.punch(-7);
    k.quake(at, 0.55, 0.5);
    for (const [i, c] of cuts.entries()) {
      const d = c.b.clone().sub(c.a).normalize();
      fx.beam(c.a, c.b, { color: k.color, width: 0.34, seconds: 0.42 + (i % 5) * 0.05, grow: 0.06, fade: 0.8, taper: 2, flow: 0, delay: (i % 6) * 0.018 });
      fx.beam(c.a, c.b, { color: INK, width: 0.5, seconds: 0.26, grow: 0.05, fade: 0.9, dark: true, taper: 2, flow: 0, delay: 0.03 + (i % 6) * 0.018 });
      if (i % 3 === 0) fx.slash(c.m, d, { color: k.color, size: rand(2.5, 4.5), roll: rand(-1.5, 1.5), seconds: 0.4, curl: 0.7, delay: (i % 6) * 0.02 });
      // Each line really passes through the terrain.
      for (let s = 0; s < R * 2.2; s += 0.6) {
        const q = c.a.clone().addScaledVector(d, s), id = k.carver.cut(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z));
        if (id && Math.random() < 0.3) fx.rubble(q, { block: id, count: 1, speed: 7, size: 0.4 });
      }
    }
    fx.burst(at, { color: k.color, count: 110, speed: 16, radius: 3, seconds: 0.8 });
    k.carver.flush();
    const hit = k.area(at, R + 0.8, 62, { push: 3, lift: 5, poise: 60, status: 'bleed', seconds: 3, power: 4, edge: 0.85 });
    for (const a of hit) carve3(k, middle(a), 1.9);
    ctx.hitstop(hit.length ? 0.14 : 0.05);
  },
};

export const rederrand: Rite = {
  def: {
    id: 'rederrand', name: 'Red Errand', school: 'cleave', cost: 22, cooldown: 5, input: 'tap', unlock: { level: 9 },
    description: 'Walk past them. That is all. The bleeding is their own business.',
  },
  lock: 0.5,
  *run(k) {
    const { fx, ctx } = k, start = k.chest(), t = k.target(16), dir = t ? vec(t.pos.x - k.feet.x, 0, t.pos.z - k.feet.z).normalize() : k.flat.clone();
    k.pose('dashSlash', 1.1);
    k.sfx('dash'); k.sfx('swingHeavy');
    ctx.cam.punch(13);
    ctx.player.vel.set(0, 1.5, 0);
    ctx.player.impulse(dir.clone().multiplyScalar(66), 0.22);
    let live = true;
    const ribbon = (low: number, high: number) => (b: V3, e: V3) => { k.chest(b).add(vec(0, low, 0)); e.copy(b).setY(b.y + high - low); };
    fx.trail(ribbon(-0.35, 0.15), { color: k.color, seconds: 0.26, alive: () => live, boost: 1.1 }); fx.trail(ribbon(0.3, 0.42), { color: k.color, seconds: 0.2, alive: () => live, boost: 1.4 });
    fx.halo(start, dir, { color: k.color, size: 2.6, seconds: 0.3 });
    fx.smoke(k.feet, { color: 0x3a3138, count: 5, size: 0.8 });
    const hit = new Map<number, ReturnType<Cast['near']>[number]>();
    yield* over(0.2, () => {
      for (const a of k.near(k.chest(), 2.2)) if (!hit.has(a.id)) { hit.set(a.id, a); a.applyStatus('stagger', 0.7); fx.beam(middle(a).addScaledVector(dir, -3), middle(a).addScaledVector(dir, 3), { color: 0xffe0e0, width: 0.06, seconds: 0.5, grow: 0.1, taper: 2, flow: 0 }); }
      fx.burst(k.chest(), { color: k.color, count: 6, speed: 3, seconds: 0.5, radius: 0.6 });
    });
    live = false;
    ctx.player.vel.multiplyScalar(0.12);
    fx.ring(k.feet, { color: k.color, radius: 3, seconds: 0.35 });
    if (!hit.size) return;
    ctx.slowmo(0.4, 0.3);
    fx.veil(0x140206, { strength: 0.6, seconds: 0.25, attack: 0.04 });
    yield 0.24;
    k.sfx('cleave'); k.sfx('blood'); ctx.hitstop(0.1); k.shake(0.4, 0.3); ctx.post.impact(0.5);
    for (const a of hit.values()) {
      const m = middle(a);
      carve3(k, m, 2.1); fx.impact(m, { color: k.color, size: 2.2 });
      fx.burst(m, { color: 0xc4002f, count: 34, speed: 9, seconds: 0.8 });
      k.strike(a, 48, start, { push: 4, lift: 6, poise: 45, status: 'bleed', seconds: 4, power: 3 });
    }
  },
};

const BLADE = 30;
export const horizon: Rite = {
  def: {
    id: 'horizon', name: 'Split the Horizon', school: 'cleave', cost: 60, cooldown: 24, input: 'hold', unlock: { sovereign: 'kagerou' },
    description: 'Raise a blade as tall as a tower and let it fall. The land keeps the scar.',
  },
  lock: 1.1, chargeTime: 1.1, minCharge: 0.35, chargePose: 'castRaise',
  charging(k, charge) {
    const { fx, props } = k, foot = k.hand().add(vec(0, 0.3, 0)), h = BLADE * Math.min(1, 0.1 + charge) ** 1.4;
    if (!props.size) {
      // A black blade with burning edges, and one thin line of light down its spine.
      props.set('ink', fx.beam(foot, foot, { color: k.color, width: 1.9, seconds: 2, dark: true, taper: 2 }));
      props.set('blade', fx.beam(foot, foot, { color: k.color, width: 1, seconds: 2, taper: 2, flow: 0 }));
      fx.sigil(k.feet, { color: k.color, radius: 4.5, seconds: 2.4, sides: 5 });
    }
    const w = 0.25 + 0.75 * charge;
    for (const [name, wide] of [['blade', w * 0.16], ['ink', w]] as const) (props.get(name) as Handle).move(foot).set(4, foot.x, foot.y + h, foot.z).set(12, wide).hold(0.3);
    fx.veil(0x100205, { strength: 0.72 * charge, seconds: 0.2, attack: 0.05 });
    if (Math.random() < 0.6) fx.gather(foot.clone().setY(foot.y + h * Math.random()), { color: k.color, radius: 5, count: 4, seconds: 0.35 });
    if (Math.random() < 0.3) fx.rubble(k.feet, { block: B.STONE, count: 1, speed: 3, spread: 3, gravity: -3, size: 0.2 });
    k.shake(0.05 + 0.1 * charge);
  },
  *run(k) {
    const { fx, ctx, props, flat } = k, foot = k.hand().add(vec(0, 0.3, 0)), reach = lerp(18, 46, k.charge), blade = props.get('blade') as Handle | undefined, ink = props.get('ink') as Handle | undefined;
    ctx.combat.freeze(0.9);
    k.pose('heavy', 0.9);
    k.sfx('swingHeavy', undefined, { pitch: 0.6 }); k.sfx('cleave', undefined, { pitch: 0.7 });
    k.shot([3, 2.6, 6.5], [4.6, 7, 10.5], () => foot.clone().addScaledVector(flat, 10), 1.25);
    fx.veil(0x100205, { strength: 0.8, seconds: 0.55, attack: 0.02, release: 0.6 });
    const tip = vec();
    let falling = true;
    const edge = (inner: number) => (b: V3, e: V3) => { b.lerpVectors(foot, tip, inner); e.copy(tip); };
    tip.copy(foot).setY(foot.y + BLADE);
    fx.trail(edge(0.25), { color: k.color, seconds: 0.3, alive: () => falling, boost: 1.1 });
    yield* over(0.2, (t) => {
      const a = (Math.PI / 2) * (1 - t * t * t) - 0.03;
      tip.copy(foot).addScaledVector(flat, Math.cos(a) * BLADE); tip.y += Math.sin(a) * BLADE;
      for (const [h, w] of [[blade, 0.2], [ink, 1.3]] as const) h?.move(foot).set(4, tip.x, tip.y, tip.z).set(12, w).hold(0.3);
    });
    falling = false;
    ctx.hitstop(0.16);
    ctx.post.flash(0xffe8e8, 0.45, 0.2); ctx.post.impact(1); ctx.cam.punch(-10);
    k.shake(1, 0.9); k.sfx('explosion'); k.sfx('cleave', undefined, { pitch: 0.5 });
    const from = k.feet.clone().addScaledVector(flat, 1.5), side = k.right;
    k.line(from.clone().setY(from.y + 1), from.clone().addScaledVector(flat, reach).setY(from.y + 1), 3, 130 * lerp(0.55, 1, k.charge), { push: 6, lift: 9, poise: 90, status: 'bleed', seconds: 4, power: 6 });
    fx.beam(from, from.clone().addScaledVector(flat, reach), { color: k.color, width: 2.4, seconds: 0.5, grow: 0.05, fade: 0.8 });
    // The canyon opens outwards from the caster, deepest in the middle.
    const p = from.clone();
    for (let d = 0, row = 0; d < reach; d += 1, row++) {
      p.copy(from).addScaledVector(flat, d); k.ground(p, 14);
      const t = d / reach, depth = Math.round(lerp(2, 8, Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12)) * k.charge) + rand(-0.5, 0.5)), half = depth > 4 ? 1.6 : 1;
      for (let y = -1; y < depth; y++) for (let w = -half; w <= half; w += 0.5) {
        const c = p.clone().addScaledVector(side, w * (1 - (y / (depth + 1)) * 0.7)), id = k.carver.cut(Math.floor(c.x), Math.floor(p.y - 1 - y), Math.floor(c.z));
        if (id && Math.random() < 0.05) fx.rubble(c.setY(p.y + 0.4), { block: id, count: 1, speed: 13, size: 0.75, dir: vec(0, 1, 0), color: k.color, heat: 0.4 });
      }
      if (row % 2 === 0) {
        fx.beam(p.clone().setY(p.y - 3), p.clone().setY(p.y + rand(4, 9)), { color: k.color, width: rand(0.3, 0.8), seconds: rand(0.4, 0.8), grow: 0.12, fade: 0.8, taper: 2 });
        fx.burst(p, { color: k.color, count: 12, speed: 13, dir: vec(0, 1, 0), spread: 0.5, seconds: 0.9 });
      }
      if (row % 4 === 0) { fx.smoke(p, { color: 0x33292f, count: 4, size: 1.3, seconds: 1.8, rise: 2 }); fx.light(p, { color: k.color, intensity: 1, radius: 6, seconds: 0.9 }); }
      if (row % 6 === 5) { k.carver.flush(); k.quake(p, 0.5, 0.3); yield 0.02; }
    }
    k.carver.flush();
    ctx.audio.sfx('explosion', { at: p, pitch: 0.7, volume: 0.7 });
    fx.explosion(p, { color: k.color, radius: 4 });
  },
};

export const CLEAVE: Rite[] = [crescent, quietcut, rederrand, horizon];
