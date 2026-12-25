import * as B from '../../blocks';
import type { Actor } from '../../core/contract';
import { over } from '../../fx/timeline';
import { lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';

const SNOW = 0xeefcff;

/** Shuts an enemy inside a crystal. */
export function encase(k: Cast, a: Actor, seconds: number) {
  a.applyStatus('frozen', seconds);
  a.vel.set(0, Math.min(0, a.vel.y), 0);
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * 6.283 + rand(-0.2, 0.2), r = a.radius * 0.75, tilt = rand(0.02, 0.3);
    k.fx.spike(a.pos.clone().add(vec(Math.cos(t) * r, -0.15, Math.sin(t) * r)), vec(Math.cos(t) * tilt, 1, Math.sin(t) * tilt), { color: k.color, length: a.height * rand(0.65, 1.25), width: a.radius * rand(0.9, 1.4), seconds: seconds * rand(0.95, 1.05), rise: 0.1, fall: 0.06, glow: 0.7 });
  }
  k.fx.burst(middle(a), { color: SNOW, count: 16, speed: 4, kind: 'flake', size: 0.09, seconds: 1.1, gravity: 4 });
}

/** Ice breaking: flakes, chips, a white ring and a cold cloud. */
export function shatter(k: Cast, at: V3, size: number) {
  const { fx } = k;
  fx.burst(at, { color: k.color, count: 46 * size, speed: 11 * size, kind: 'flake', size: 0.16, seconds: 1.2, gravity: 14 });
  fx.burst(at, { color: SNOW, count: 24 * size, speed: 14 * size, seconds: 0.6 });
  fx.rubble(at, { block: B.ICE, count: 12 * size, speed: 9, size: 0.34, color: k.color, heat: 0.4 });
  fx.impact(at, { color: k.color, size: 1.7 * size, ink: 0 });
  fx.halo(at, UP, { color: k.color, size: 3.4 * size, seconds: 0.45 });
  fx.smoke(at, { color: 0xb9d6e4, count: 4 * size, size: 0.9 * size, seconds: 1.4, rise: 0.3, opacity: 0.35 });
}

export const needles: Rite = {
  def: {
    id: 'needles', name: 'Needle Choir', school: 'frost', cost: 18, cooldown: 3, input: 'tap', unlock: { level: 4 },
    description: 'Eight notes of ice hang behind your shoulders, all holding their breath for the same downbeat.',
  },
  lock: 0.3,
  *run(k) {
    const { fx, ctx } = k, N = 8;
    k.pose('castSweep', 1.1); k.sfx('ice');
    const set = Array.from({ length: N }, (_, i) => {
      const a = lerp(-1.25, 1.25, i / (N - 1));
      return { off: vec(Math.sin(a) * 2.1, 1.25 + Math.cos(a) * 1.35, 0.75), pos: vec(), dir: k.dir.clone(), h: fx.spike(k.chest(), k.dir, { color: k.color, length: 1.7, width: 0.24, seconds: 3, rise: 0.2, glow: 1.6, delay: i * 0.03 }), state: 0, wait: 0.42 + i * 0.055, life: 1.1, target: null as Actor | null };
    });
    const place = (n: (typeof set)[number]) => n.pos.copy(k.feet).addScaledVector(k.right, n.off.x).addScaledVector(k.flat, -n.off.z).setY(k.feet.y + n.off.y);
    let time = 0, live = N;
    while (live > 0) {
      const dt = yield 0; time += dt;
      for (const n of set) {
        if (n.state === 0) {
          k.refresh(); place(n); n.dir.copy(k.dir);
          const birth = Math.min(1, time / 0.3);
          n.h.move(n.pos).aim(n.dir).hold(0.02 + 0.1 * birth);
          if (time < n.wait) continue;
          n.state = 1; n.target = k.target(34);
          const near = k.near(n.target?.pos ?? k.feet, 7);
          if (n.target && near.length > 1) n.target = near[set.indexOf(n) % Math.min(near.length, 4)];
          k.sfx('swing', n.pos, { pitch: 1.6 + rand(-0.1, 0.2), volume: 0.6 }); fx.burst(n.pos, { color: SNOW, count: 8, speed: 5, seconds: 0.35 }); k.shake(0.08);
        } else if (n.state === 1) {
          n.life -= dt;
          if (n.target?.alive) n.dir.lerp(middle(n.target).sub(n.pos).normalize(), Math.min(1, 9 * dt)).normalize();
          const from = n.pos.clone(); let end = n.life <= 0, hit: Actor | undefined;
          for (let s = 46 * dt; s > 0 && !end; s -= 0.45) { n.pos.addScaledVector(n.dir, Math.min(0.45, s)); hit = k.near(n.pos, 0.55)[0]; end = !!hit || ctx.world.isSolid(Math.floor(n.pos.x), Math.floor(n.pos.y), Math.floor(n.pos.z)); }
          n.h.move(n.pos.clone().addScaledVector(n.dir, -1)).aim(n.dir).hold(0.2);
          fx.beam(from, n.pos, { color: k.color, width: 0.1, seconds: 0.25, grow: 0.01, fade: 0.9, bright: 0.6 });
          fx.burst(n.pos, { color: SNOW, count: 2, speed: 1, kind: 'flake', size: 0.06, seconds: 0.7, gravity: 3 });
          if (!end) continue;
          n.state = 2; live--; n.h.kill();
          shatter(k, n.pos, 0.5); k.sfx('ice', n.pos, { pitch: rand(1.1, 1.5), volume: 0.7 });
          if (hit) { k.strike(hit, 11, from, { push: 2, lift: 0.5, poise: 9, status: 'chill', seconds: 3 }); ctx.hitstop(0.02); if (hit.alive && set.filter((x) => x.target === hit).every((x) => x.state === 2)) encase(k, hit, 1.6); }
          else if (n.life > 0) fx.spikeBurst(n.pos, { color: k.color, count: 3, length: 0.9, seconds: 1.4, dir: n.dir.clone().negate() });
        }
      }
    }
  },
};

export const winterarrives: Rite = {
  def: {
    id: 'winterarrives', name: 'Winter Arrives', school: 'frost', cost: 32, cooldown: 10, input: 'tap', unlock: { level: 10 },
    description: 'A wave that forgot to keep moving. It leaves a wall of real ice where it stopped.',
  },
  lock: 0.6,
  *run(k) {
    const { fx, ctx } = k, dir = k.flat.clone(), right = k.right, start = k.feet.clone(), rows = 19;
    k.pose('castSlam', 1.3); k.sfx('charge', undefined, { pitch: 1.4 });
    fx.gather(start.clone().setY(start.y + 0.5), { color: k.color, radius: 3.5, count: 40, seconds: 0.2, flat: 0.2 });
    yield 0.2;
    k.sfx('ice'); k.shake(0.4, 0.8); ctx.cam.punch(6); ctx.post.impact(0.3);
    fx.ring(start, { color: k.color, radius: 5, seconds: 0.5 });
    const hit = new Set<number>(), at = start.clone();
    for (let i = 1; i <= rows; i++) {
      const crest = i / rows, half = 0.8 + i * 0.36;
      at.copy(start).addScaledVector(dir, i); at.y += 1; k.ground(at, 14);
      for (let w = -half; w <= half; w += 1.05) {
        const p = at.clone().addScaledVector(right, w + rand(-0.3, 0.3)); p.y += 1; k.ground(p, 6);
        const out = dir.clone().multiplyScalar(0.55).addScaledVector(right, (w / half) * 0.35 + rand(-0.2, 0.2)).add(UP).normalize(), tall = lerp(1.5, 6.2, crest ** 1.2) * (1 - 0.35 * Math.abs(w / half)) * rand(0.6, 1.25);
        fx.spike(p, out, { color: k.color, length: tall * 1.25, width: 0.6 + tall * 0.24, seconds: rand(1.7, 2.3), rise: 0.13, fall: 0.16 });
        // Real blocks grow inside the crystals, so the wave is still there when they melt back.
        const x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), high = Math.round(tall * (crest > 0.8 ? 0.85 : 0.35) + rand(-0.6, 0.3));
        if (i > 4 && !ctx.player.overlapsCell(x, y, z) && !k.near(p, 0.7).length) for (let h = 0; h < high; h++) k.carver.build(x + Math.round(dir.x * h * 0.3), y + h, z + Math.round(dir.z * h * 0.3), B.ICE);
        if (Math.random() < 0.5) k.carver.cut(x, y - 1, z, B.SNOW);
      }
      fx.smoke(at, { color: 0xb9d6e4, count: 2, size: 1 + crest, seconds: 1.3, opacity: 0.4, spread: half * 1.6 });
      fx.burst(at, { color: SNOW, count: 9, speed: 7, dir: UP, spread: 0.9, kind: 'flake', size: 0.09, seconds: 1.2, gravity: 9, radius: half * 0.6 });
      for (const a of k.near(at, half + 0.6)) {
        if (hit.has(a.id)) continue;
        hit.add(a.id);
        k.strike(a, 44, start, { push: 0, lift: 0, poise: 60 });
        encase(k, a, 2.6); ctx.hitstop(0.04);
      }
      if (i % 3 === 0) { k.carver.flush(); k.sfx('ice', at, { pitch: lerp(1.4, 0.7, crest), volume: 0.6 }); k.quake(at, 0.25, 0.2); }
      yield 0.034;
    }
    k.carver.flush();
    k.sfx('shatter', at, { pitch: 0.7 });
    fx.light(at, { color: k.color, intensity: 0.7, radius: 9, seconds: 1.2 });
  },
};

export const porcelain: Rite = {
  def: {
    id: 'porcelain', name: 'Porcelain Hour', school: 'frost', cost: 38, cooldown: 14, input: 'tap', unlock: { level: 14 },
    description: 'Everything near you becomes an ornament. Raise one finger. Lower it.',
  },
  lock: 2.05,
  *run(k) {
    const { fx, ctx } = k, R = 10, at = k.feet.clone();
    k.pose('castSign', 0.7); ctx.combat.freeze(1.9);
    k.sfx('ice', undefined, { pitch: 0.7 }); k.sfx('bell', undefined, { pitch: 1.5, volume: 0.6 });
    fx.veil(0x0b1a26, { strength: 0.62, seconds: 1.5, attack: 0.3, release: 0.4 });
    fx.sigil(at, { color: k.color, radius: R, seconds: 1.75, sides: 6 });
    fx.shock(k.chest(), { color: k.color, radius: R, seconds: 0.9 }); fx.ring(at, { color: k.color, radius: R, seconds: 0.6 });
    const held: Actor[] = [];
    yield* over(0.42, (t) => {
      for (const a of k.near(at, R * t)) if (!held.includes(a)) { held.push(a); encase(k, a, 2.2); k.sfx('ice', a.pos, { pitch: rand(1, 1.5), volume: 0.5 }); }
      const a = rand(0, 6.283), q = k.ground(at.clone().add(vec(Math.cos(a) * R * t, 1, Math.sin(a) * R * t)));
      fx.spikeBurst(q, { color: k.color, count: 3, length: 1.4, seconds: 1.6 });
    });
    // Snow hangs in the air and nothing moves.
    fx.burst(k.chest(), { color: SNOW, count: 170, speed: 0.5, radius: R, kind: 'flake', size: 0.06, seconds: 1.6, gravity: 0.25 });
    ctx.slowmo(0.5, 0.5);
    yield 0.75;
    k.pose('castSweep', 1.4); k.sfx('bell', undefined, { pitch: 2 });
    fx.flare(k.hand(), { color: k.color, size: 2.4 });
    yield 0.16;
    k.sfx('shatter'); k.shake(0.8, 0.5); ctx.post.flash(SNOW, 0.45, 0.2); ctx.post.impact(0.8); ctx.hitstop(0.12);
    fx.ring(at, { color: SNOW, radius: R + 2, seconds: 0.4 }); fx.shock(k.chest(), { color: k.color, radius: R + 2, seconds: 0.35, bright: 2.5 });
    fx.burst(k.chest(), { color: k.color, count: 130, speed: 18, kind: 'flake', size: 0.13, seconds: 1.3, gravity: 9, radius: 4 });
    for (const a of held) if (a.alive) { const m = middle(a); shatter(k, m, 1.1); k.strike(a, 66, at, { push: 8, lift: 6, poise: 80, status: 'chill', seconds: 4 }); }
  },
};

export const lastcathedral: Rite = {
  def: {
    id: 'lastcathedral', name: 'The Last Cathedral', school: 'frost', cost: 62, cooldown: 26, input: 'tap', unlock: { sovereign: 'shiora' },
    description: 'Twelve spires for the choir and one for the congregation. It arrives from above.',
  },
  lock: 1.4,
  *run(k) {
    const { fx, ctx } = k, at = k.spot(34), R = 9;
    if (Math.hypot(at.x - k.feet.x, at.z - k.feet.z) < R + 3) { at.copy(k.feet).addScaledVector(k.flat, R + 4); k.ground(at); }
    k.pose('castRaise', 0.8); ctx.combat.freeze(1.2);
    k.shot([2.4, 1.2, 5], [3.6, 3.6, 8], () => at.clone().setY(at.y + 7), 2.3, 78);
    ctx.sky.setCastMood('shiora');
    fx.veil(0x081420, { strength: 0.7, seconds: 2.2, attack: 0.3, release: 0.8 });
    fx.sigil(at, { color: k.color, radius: R + 1, seconds: 2.8, sides: 12 });
    k.sfx('bell', at, { pitch: 0.7 });
    for (const a of k.near(at, R)) a.applyStatus('chill', 4);
    yield 0.35;
    const spires: V3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * 5 * 6.283) / 12, q = k.ground(at.clone().add(vec(Math.cos(a) * R, 1, Math.sin(a) * R))), tall = i % 2 ? 8.5 : 12;
      spires.push(q);
      fx.spike(q, vec(-Math.cos(a) * 0.12, 1, -Math.sin(a) * 0.12).normalize(), { color: k.color, length: tall, width: 1.7, seconds: 3.6, rise: 0.16, fall: 0.18, glow: 1.2 });
      fx.spikeBurst(q, { color: k.color, count: 5, length: 2.8, seconds: 3.2, spread: 0.9 });
      fx.ring(q, { color: k.color, radius: 3, seconds: 0.4 }); fx.burst(q, { color: SNOW, count: 14, speed: 9, dir: UP, spread: 0.7, kind: 'flake', size: 0.12, gravity: 9, seconds: 1.4 });
      k.sfx('ice', q, { pitch: lerp(0.8, 1.6, i / 12) }); k.quake(q, 0.4, 0.2);
      k.area(q, 2.4, 22, { push: 0, lift: 6, status: 'chill' });
      yield 0.055;
    }
    for (const a of k.near(at, R)) encase(k, a, 1.5);
    // The spire for the congregation.
    const lance = fx.spike(at.clone().setY(at.y + 70), vec(0, -1, 0), { color: k.color, length: 22, width: 4.2, seconds: 4, rise: 0.05, fall: 0.12, glow: 1.5 });
    fx.halo(at.clone().setY(at.y + 34), UP, { color: k.color, size: 16, seconds: 0.8 }); fx.halo(at.clone().setY(at.y + 24), UP, { color: k.color, size: 10, seconds: 0.8, delay: 0.1 });
    k.sfx('bell', at, { pitch: 0.4 });
    yield* over(0.42, (t) => { const y = lerp(70, 17, t ** 2.4); lance.move(vec(at.x, at.y + y, at.z)).hold(0.3); fx.burst(vec(at.x, at.y + y - 18, at.z), { color: SNOW, count: 8, speed: 5, seconds: 0.5, radius: 1.5 }); });
    k.sfx('shatter', at); k.sfx('explosion', at, { pitch: 0.8 });
    ctx.post.flash(SNOW, 0.8, 0.3); ctx.post.impact(1); ctx.hitstop(0.16); ctx.cam.punch(-9); k.quake(at, 1.2, 1);
    shatter(k, at.clone().setY(at.y + 1.5), 2.6);
    fx.shock(at, { color: k.color, radius: 17, seconds: 0.5, bright: 3 }); fx.ring(at, { color: SNOW, radius: 18, seconds: 0.8 });
    fx.cracks(at, { color: k.color, radius: 11, seconds: 3 }); fx.spikeBurst(at, { color: k.color, count: 22, length: 6.5, seconds: 2.6, spread: 1.15 });
    k.area(at, R + 1.5, 135, { push: 10, lift: 9, poise: 120, status: 'frozen', seconds: 1.5, edge: 0.6 });
    raise(k, at, spires);
    yield 0.9;
    ctx.sky.setCastMood(null);
  },
};

/** Leaves a ruined circle of real spires around the impact. */
function raise(k: Cast, at: V3, spires: V3[]) {
  spires.forEach((q, i) => {
    const x = Math.floor(q.x), y = Math.floor(q.y), z = Math.floor(q.z), tall = i % 2 ? 4 : 7;
    for (const [dx, dz, cut] of [[0, 0, 0], [1, 0, 2], [-1, 0, 3], [0, 1, 2], [0, -1, 4]]) for (let h = -1; h < tall - cut; h++) k.carver.build(x + dx, y + h, z + dz, h < 1 ? B.FROST_BRICK : B.ICE);
  });
  k.ctx.crater(at, 3.4, { scorch: B.ICE });
  for (let i = 0; i < 90; i++) { const p = k.ground(at.clone().add(vec(rand(-9, 9), 1, rand(-9, 9)))); k.carver.cut(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z), Math.random() < 0.3 ? B.ICE : B.SNOW); }
  k.carver.flush();
}

export const FROST: Rite[] = [needles, winterarrives, porcelain, lastcathedral];
