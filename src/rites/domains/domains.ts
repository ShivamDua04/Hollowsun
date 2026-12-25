import * as B from '../../blocks';
import type { Actor, SovereignId } from '../../core/contract';
import { over, type Script } from '../../fx/timeline';
import { drag, INK, lerp, middle, rand, UP, vec, type Cast, type Rite, type V3 } from '../kit';
import { carve3 } from '../schools/cleave';
import { geyser } from '../schools/ember';
import { encase, shatter } from '../schools/frost';
import { skyStrike } from '../schools/storm';
import { spill } from '../schools/blood';
import type { DomainStage, School } from './stage';

interface Domain {
  id: string; name: string; description: string; sovereign: SovereignId; level?: number;
  /** Seconds it stays open, and seconds between strikes that cannot be avoided. */
  seconds: number; beat: number;
  /** Tint laid over the caster's surroundings, and the colour of drifting motes. */
  shade: number; mote: number; moteKind: 'flake' | 'mote' | 'streak';
  /** One unavoidable strike on every victim. */
  strike(k: Cast, victims: Actor[], beat: number): void;
  /** The last blow, just before the dome breaks. */
  finale(k: Cast, victims: Actor[], centre: V3): Script;
}

const DOMAINS: Record<School, Domain> = {
  cleave: {
    id: 'thousandthgrave', name: 'The Thousandth Grave', sovereign: 'kagerou', seconds: 9, beat: 0.42, shade: 0x1a0205, mote: 0xff2e3c, moteKind: 'flake',
    description: 'A red field with a sword for everyone who ever stood in the way. Nobody swings them. They cut anyway.',
    strike(k, victims, beat) {
      for (const a of victims) {
        const m = middle(a);
        carve3(k, m, 1.5 + a.radius);
        const d = vec(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)).normalize();
        k.fx.beam(m.clone().addScaledVector(d, -4), m.clone().addScaledVector(d, 4), { color: 0xffe4e4, width: 0.09, seconds: 0.3, grow: 0.08, fade: 0.8, taper: 2, flow: 0 });
        k.fx.burst(m, { color: k.color, count: 14, speed: 8 });
        k.strike(a, 15, m, { push: 0, lift: 0, poise: 14, status: 'bleed', seconds: 3, power: 3 });
      }
      if (victims.length) k.sfx('cleave', victims[0].pos, { pitch: 1 + (beat % 4) * 0.12, volume: 0.6 });
    },
    *finale(k, victims) {
      // Every blade in the field stands up at once.
      const set = victims.slice(0, 8).flatMap((a) => Array.from({ length: 7 }, (_, i) => {
        const t = (i / 7) * 6.283 + rand(-0.2, 0.2), d = vec(-Math.cos(t) * 0.75, -0.6, -Math.sin(t) * 0.75).normalize();
        return { a, d, h: k.fx.spike(middle(a).addScaledVector(d, -9), d, { color: 0xffc9c9, length: 3, width: 0.24, seconds: 3, rise: 0.1, glow: 1.8 }) };
      }));
      k.sfx('charge', undefined, { pitch: 0.8 });
      yield* over(0.5, (t) => { for (const s of set) s.h.move(middle(s.a).addScaledVector(s.d, lerp(-7, -8.2, t))).hold(0.05 + 0.1 * t); });
      yield* over(0.1, (t) => { for (const s of set) s.h.move(middle(s.a).addScaledVector(s.d, lerp(-8.2, -2, t * t))).hold(0.2); });
      for (const a of victims) { carve3(k, middle(a), 4.5); k.fx.impact(middle(a), { color: k.color, size: 4.5 }); k.strike(a, 130, k.feet, { push: 4, lift: 8, poise: 150 }); }
      for (const s of set) s.h.kill();
      k.sfx('cleave', undefined, { pitch: 0.6 });
    },
  },
  storm: {
    id: 'thunderwedding', name: 'Wedding of Ten Thousand Thunders', sovereign: 'raijuna', seconds: 9, beat: 0.48, shade: 0x040a1a, mote: 0x6fb7ff, moteKind: 'streak',
    description: 'The drums begin by themselves. Every guest is struck, and every guest is struck again.',
    strike(k, victims, beat) {
      for (const [i, a] of victims.entries()) if ((i + beat) % 2 === 0 || victims.length < 5) { skyStrike(k, a.pos.clone(), 0.9 + a.radius * 0.4, false); k.strike(a, 19, a.pos, { push: 0, lift: 2, poise: 16, status: 'shock', seconds: 2 }); }
      for (let i = 1; i < victims.length; i++) k.fx.lightning(middle(victims[i - 1]), middle(victims[i]), { color: k.color, width: 0.05, seconds: 0.35, branches: 2 });
      if (beat % 2 === 0) { const a = rand(0, 6.28), r = rand(12, 24); skyStrike(k, k.ground(k.feet.clone().add(vec(Math.cos(a) * r, 2, Math.sin(a) * r))), 1.2, false); }
      if (victims.length || beat % 3 === 0) k.sfx('thunder', victims[0]?.pos, { volume: 0.45, pitch: rand(1, 1.5) });
    },
    *finale(k, victims, centre) {
      k.fx.sigil(centre, { color: k.color, radius: 24, seconds: 1.2, sides: 9 });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, d = vec(centre.x + Math.cos(a) * 19, centre.y + 5, centre.z + Math.sin(a) * 19); k.fx.flare(d, { color: k.color, size: 5 }); k.fx.lightning(d, centre.clone().setY(centre.y + 17), { color: k.color, width: 0.12, seconds: 0.6 }); k.sfx('zap', d, { pitch: 0.6 + i * 0.08 }); yield 0.05; }
      k.fx.sun(centre.clone().setY(centre.y + 17), { color: k.color, radius: 2.4, seconds: 0.5, grow: 0.6 });
      yield 0.22;
      for (const a of victims) { skyStrike(k, a.pos.clone(), 2.4); k.strike(a, 140, a.pos, { push: 5, lift: 8, poise: 150, status: 'shock', seconds: 4, power: 5 }); }
      k.sfx('thunder', undefined, { pitch: 0.6 });
    },
  },
  ember: {
    id: 'openfurnace', name: 'The Open Furnace', sovereign: 'goroth', seconds: 9, beat: 0.6, shade: 0x1c0802, mote: 0xffb347, moteKind: 'mote',
    description: 'You are inside it now, with the door shut. It was built to keep a city warm.',
    strike(k, victims, beat) {
      for (const a of victims) { geyser(k, a.pos.clone(), 0.85 + a.radius * 0.3); k.strike(a, 23, a.pos, { push: 0, lift: 6, poise: 20, status: 'burn', seconds: 4, power: 5 }); }
      const a = beat * 2.4, r = 8 + ((beat * 5) % 16), q = k.ground(k.feet.clone().add(vec(Math.cos(a) * r, 2, Math.sin(a) * r))); geyser(k, q, 1.6);
      k.sfx('fire', victims[0]?.pos ?? q, { volume: 0.6 }); k.quake(q, 0.25, 0.25);
    },
    *finale(k, victims, centre) {
      // Poured out ahead of the caster, never over the camera.
      const pit = k.ground(centre.clone().addScaledVector(k.flat, 12)), top = pit.clone().setY(pit.y + 27);
      k.sfx('roar', undefined, { pitch: 0.5 });
      k.fx.beam(top, pit, { color: 0xffb347, width: 0.5, seconds: 0.5 });
      yield 0.35;
      for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), r = rand(0, 3); k.fx.ball(top.clone().add(vec(Math.cos(a) * r, 0, Math.sin(a) * r)), { color: k.color, radius: rand(1.6, 3), seconds: rand(1, 1.6), vel: vec(Math.cos(a) * 2, -62, Math.sin(a) * 2), drag: 1.4, rise: 0, cool: 0.7, delay: rand(0, 0.25) }); }
      yield 0.42;
      k.fx.explosion(pit, { color: k.color, radius: 7 }); k.sfx('explosion', undefined, { pitch: 0.6 });
      for (const a of victims) { geyser(k, a.pos.clone(), 2.2); k.strike(a, 145, centre, { push: 8, lift: 12, poise: 150, status: 'burn', seconds: 6, power: 7 }); }
    },
  },
  frost: {
    id: 'palestage', name: 'Stage of the Pale Choir', sovereign: 'shiora', seconds: 9, beat: 0.7, shade: 0x0a1c2a, mote: 0xeefcff, moteKind: 'flake',
    description: 'The masks draw breath together. Applause is not permitted, and neither is leaving.',
    strike(k, victims, beat) {
      for (const a of victims) {
        k.fx.spikeBurst(a.pos, { color: k.color, count: 6, length: 2 + a.height * 0.6, seconds: 0.8, spread: 0.55, glow: 1.4 });
        k.fx.halo(middle(a), UP, { color: k.color, size: 3.4, seconds: 0.4 }); k.fx.burst(middle(a), { color: 0xeefcff, count: 14, speed: 7, kind: 'flake', size: 0.1, seconds: 0.9 });
        k.strike(a, 25, a.pos, { push: 0, lift: 0, poise: 20 });
        a.applyStatus('frozen', 0.55); a.applyStatus('chill', 2);
      }
      k.fx.ring(k.feet, { color: k.color, radius: 27, seconds: 0.65, width: 1.2, strength: 0.7 });
      k.sfx('bell', undefined, { pitch: [1, 1.19, 1.5, 1.33, 1.78, 1.5][beat % 6], volume: 0.45 }); k.sfx('ice', victims[0]?.pos, { volume: 0.5, pitch: 1.2 });
    },
    *finale(k, victims) {
      for (const a of victims) encase(k, a, 1.3);
      k.fx.burst(k.chest(), { color: 0xeefcff, count: 260, speed: 0.6, radius: 20, kind: 'flake', size: 0.08, seconds: 1.4, gravity: 0.1 });
      yield 0.65;
      k.pose('castSweep', 1.3); k.sfx('bell', undefined, { pitch: 2.2 });
      yield 0.15;
      for (const a of victims) { shatter(k, middle(a), 1.8); k.strike(a, 150, k.feet, { push: 5, lift: 5, poise: 150, status: 'chill', seconds: 5 }); }
    },
  },
  void: {
    id: 'emptyaudience', name: 'Audience With No One', sovereign: 'nihil', seconds: 9, beat: 0.62, shade: 0x0a0418, mote: 0xb58cff, moteKind: 'mote',
    description: 'A throne, a black sun, and nobody. They kneel all the same.',
    strike(k, victims, beat) {
      for (const a of victims) {
        const m = middle(a), y = a.pos.clone().setY(a.pos.y + 0.2);
        for (let i = 0; i < 3; i++) k.fx.halo(y.clone().setY(a.pos.y + 4 - i * 1.6), UP, { color: i === 1 ? 0xe9dcff : k.color, size: 3.6 - i * 0.5, seconds: 0.3, delay: i * 0.05 });
        k.fx.beam(m.clone().setY(a.pos.y + 15), a.pos, { color: k.color, width: 0.9 + a.radius, seconds: 0.34, dark: true, grow: 0.1, fade: 0.85 });
        k.fx.cracks(a.pos, { color: k.color, radius: 2.6 + a.radius, seconds: 0.8 });
        a.vel.y = Math.min(a.vel.y, -26); k.strike(a, 24, a.pos, { push: 0, lift: -8, poise: 40 }); a.applyStatus('gravity', 0.7);
      }
      if (victims.length) { k.sfx('void', victims[0].pos, { pitch: 0.7 + (beat % 3) * 0.1, volume: 0.6 }); k.quake(victims[0].pos, 0.3, 0.2); }
    },
    *finale(k, victims, centre) {
      const at = centre.clone().setY(centre.y + 6), orb = k.fx.orb(at, { color: k.color, radius: 1, seconds: 5, bright: 1.5 });
      k.sfx('void', undefined, { pitch: 0.4 });
      yield* over(1, (t, dt) => { orb.set(12, lerp(0.3, 4, t * t)).hold(0.4); for (const a of victims) drag(a, at, 130, dt); k.fx.gather(at, { color: k.color, radius: 16, count: 8, seconds: 0.6, swirl: 5, size: 0.08 }); });
      yield* over(0.12, (t) => orb.set(12, 4 * (1 - t) ** 2).hold(0.4)); orb.kill();
      yield 0.06;
      k.fx.shock(at, { color: k.color, radius: 24, seconds: 0.6, bright: 3 }); k.fx.impact(at, { color: k.color, size: 9, seconds: 0.35 }); k.sfx('explosion', undefined, { pitch: 0.5 });
      for (const a of victims) k.strike(a, 150, at, { push: 16, lift: 9, poise: 150 });
    },
  },
  blood: {
    id: 'gardenofmouths', name: 'Garden of Mouths', sovereign: 'vey', level: 25, seconds: 10, beat: 0.55, shade: 0x1c0206, mote: 0xc4002f, moteKind: 'mote',
    description: 'The place Vey talks about when it thinks you are asleep. Everything here is hungry, and tonight it is hungry for you.',
    strike(k, victims) {
      let fed = 0;
      for (const a of victims) {
        k.fx.spikeBurst(a.pos, { color: k.color, count: 7, length: 2.2 + a.height * 0.6, seconds: 0.6, spread: 0.8, glow: 1 }); spill(k, middle(a), 0.9, UP);
        fed += k.strike(a, 20, a.pos, { push: 0, lift: 2, poise: 18, status: 'bleed', seconds: 3, power: 4 });
        const m = middle(a), h = k.chest(); k.fx.lightning(m, h, { color: 0xff2440, width: 0.028, seconds: 0.4, branches: 0, jag: 0.4 });
      }
      if (fed) { k.ctx.combat.heal(fed * 0.12); k.sfx('blood', victims[0].pos, { volume: 0.6, pitch: rand(0.8, 1.1) }); }
    },
    *finale(k, victims) {
      const N = 11, jaws = victims.slice(0, 8).map((a) => { const R = 2 + a.radius * 1.6; return { a, R, teeth: Array.from({ length: N }, (_, i) => ({ t: (i / N) * 6.283, h: k.fx.spike(a.pos, UP, { color: i % 2 ? 0xffd9cc : 0xff2440, length: R * 1.3, width: R * 0.36, seconds: 5, rise: 0.03, glow: 0.7 }) })) }; });
      const set = (open: number) => { for (const j of jaws) for (const { t, h } of j.teeth) { const r = j.R * lerp(0.4, 1, open), lean = lerp(-1.2, 0.4, open); h.move(vec(j.a.pos.x + Math.cos(t) * r, j.a.pos.y - 0.2, j.a.pos.z + Math.sin(t) * r)).aim(vec(Math.cos(t) * lean, 1, Math.sin(t) * lean)).hold(0.3); } };
      k.sfx('roar', undefined, { pitch: 0.5 }); for (const a of victims) a.applyStatus('stagger', 1.2);
      yield* over(0.5, () => set(1));
      yield* over(0.1, (t) => set(1 - t * t));
      for (const a of victims) { spill(k, middle(a), 2.6, UP); k.fx.impact(middle(a), { color: k.color, size: 4 }); k.ctx.combat.heal(k.strike(a, 150, a.pos, { push: 0, lift: 3, poise: 150 }) * 0.15); }
      yield* over(0.2, () => set(0));
      for (const j of jaws) for (const t of j.teeth) t.h.kill();
    },
  },
};

export interface DomainHost {
  readonly stage: DomainStage;
  /** Tells the rites system that a Domain is open (seconds left) or closed (null). */
  domainOpen(school: School | null, seconds: number): void;
}

function cast(school: School, host: () => DomainHost): Rite {
  const o = DOMAINS[school];
  return {
    def: { id: o.id, name: o.name, school, description: o.description, cost: 90, cooldown: 90, input: 'tap', domain: true, unlock: { sovereign: o.sovereign, level: o.level } },
    lock: 2.4,
    *run(k) {
      const { fx, ctx } = k, { stage } = host(), centre = k.ground(k.feet.clone()), front = k.flat.clone(), face = () => k.feet.clone().setY(k.feet.y + 1.45);
      const home = new Map<Actor, number>();
      let closed = false;
      // Whatever ends the script, the world must go back to normal.
      const restore = () => { if (closed) return; closed = true; host().domainOpen(null, 0); ctx.post.domain(null, 0.6); ctx.sky.setCastMood(null); };
      try {
        ctx.combat.freeze(2.3);
        k.pose('castSign', 0.55);
        k.sfx('charge', undefined, { pitch: 0.6 }); k.sfx('whisper');
        fx.veil(0x000000, { strength: 0.9, seconds: 1, attack: 0.18, release: 0.3 });
        fx.circle(k.chest().addScaledVector(front, -0.7), front, { color: k.color, size: 2.5, seconds: 1.25, sides: 7, ink: 0.2 });
        k.shot([0.9, -0.15, -2.4], [0.35, 0, -1.75], face, 0.85, 46);
        for (const a of k.near(centre, stage.radius)) { a.applyStatus('stagger', 2.2); a.vel.set(0, a.vel.y, 0); }
        yield* over(0.62, (t) => { fx.gather(k.chest(), { color: k.color, radius: 3.5, count: 5, seconds: 0.4, swirl: 3 }); k.shake(0.05 + 0.1 * t); });
        fx.flare(k.chest().addScaledVector(front, 0.4), { color: k.color, size: 2, seconds: 0.3 });
        k.sfx('ready', undefined, { pitch: 0.6 });
        yield 0.2;

        // The ink runs, the wall climbs, and the name is spoken.
        k.sfx('domain'); ctx.ui.banner({ title: o.name, subtitle: 'Domain', kind: 'place', seconds: 2.4 });
        stage.open(school, centre, front, 1.15);
        host().domainOpen(school, o.seconds + 1);
        ctx.post.domain(k.color, 0.8); ctx.sky.setCastMood(o.sovereign); ctx.post.flash(k.color, 0.35, 0.3); ctx.post.impact(0.9);
        k.shake(0.8, 1); fx.shock(k.chest(), { color: k.color, radius: 14, seconds: 0.7, bright: 2.5 });
        fx.veil(o.shade, { strength: 0.5, seconds: o.seconds + 3, attack: 0.5, release: 0.6 });
        k.shot([1.6, 1.2, 4.5], [2.6, 4.6, 12.5], () => k.chest().addScaledVector(front, 3), 1.25, 80);
        yield 1.25;
        k.quake(centre, 0.7, 0.4); k.sfx('explosion', undefined, { pitch: 0.4, volume: 0.6 });

        let beat = 0, wait = 0.35;
        yield* over(o.seconds, (_t, dt) => {
          for (let i = 0; i < 2; i++) { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * stage.radius, p = vec(centre.x + Math.cos(a) * r, centre.y + rand(0, 14), centre.z + Math.sin(a) * r); fx.burst(p, { color: o.mote, count: 1, speed: 1, kind: o.moteKind, size: o.moteKind === 'streak' ? 0.03 : 0.1, seconds: 3, gravity: school === 'ember' || school === 'void' ? -0.8 : 0.5, boost: 1.4 }); }
          for (const a of k.near(centre, stage.radius + 2)) {
            if (!home.has(a)) home.set(a, 0);
            a.applyStatus('chill', 0.6);
            fence(a.pos, centre, stage.radius - 2);
          }
          fence(ctx.player.pos, centre, stage.radius - 1.5);
          wait -= dt;
          if (wait > 0) return;
          wait += o.beat;
          const victims = [...home.keys()].filter((a) => a.alive).sort((a, b) => a.pos.distanceToSquared(k.feet) - b.pos.distanceToSquared(k.feet)).slice(0, 10);
          o.strike(k, victims, beat++);
          if (victims.length && beat % 2) ctx.hitstop(0.02);
        });

        stage.crack(1.4);
        k.sfx('ice', undefined, { pitch: 0.6 });
        yield* o.finale(k, [...home.keys()].filter((a) => a.alive), centre);
        ctx.hitstop(0.2); ctx.post.impact(1); ctx.post.flash(0xffffff, 0.5, 0.3); k.shake(1.2, 0.8); ctx.cam.punch(12);
        k.sfx('shatter', undefined, { pitch: 0.7 }); k.sfx('shatter', undefined, { pitch: 1.1 });
        stage.burst(1.7);
        fx.veil(INK, { strength: 0, seconds: 0, attack: 0.001, release: 0.2 });
        fx.ring(centre, { color: k.color, radius: 30, seconds: 0.9 });
        fx.burst(k.chest(), { color: k.color, count: 200, speed: 20, radius: 18, kind: 'flake', size: 0.14, seconds: 1.8, gravity: 7 });
        restore();
        yield 0.3;
        scar(k, school, centre);
      } finally { restore(); if (stage.active && school === stage.school) stage.burst(1); }
    },
  };
}

/** Keeps a body inside the wall. */
function fence(p: V3, c: V3, r: number) {
  const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
  if (d > r) { p.x = c.x + (dx / d) * r; p.z = c.z + (dz / d) * r; }
}

/** A Domain leaves a mark on the real ground. */
function scar(k: Cast, school: School, centre: V3) {
  const to = { cleave: B.GRAVE_SOIL, storm: B.STORM_SLATE, ember: B.EMBER_ROCK, frost: B.ICE, void: B.VOID_STONE, blood: B.CURSED_CLOTH }[school];
  for (let i = 0; i < 170; i++) { const a = rand(0, 6.28), r = 25 * Math.sqrt(Math.random()), p = k.ground(centre.clone().add(vec(Math.cos(a) * r, 1, Math.sin(a) * r))); k.carver.cut(Math.floor(p.x), Math.floor(p.y) - 1, Math.floor(p.z), to); }
  k.carver.flush();
}

export const makeDomains = (host: () => DomainHost): Rite[] => (Object.keys(DOMAINS) as School[]).map((s) => cast(s, host));
