import * as THREE from 'three';
import type { Ctx, StatusKind } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import { fxOf, type Fx } from '../../fx/fx';

const EVERY = 0.13, REACH = 30, MOST = 16;
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** A random spot on the body. */
const skin = (a: Enemy, out: THREE.Vector3, low = 0.15, high = 0.95) => {
  const t = Math.random() * 6.283, r = a.radius * 0.85;
  return out.set(a.pos.x + Math.cos(t) * r, a.pos.y + a.height * rand(low, high), a.pos.z + Math.sin(t) * r);
};

/** What each status looks like on a body. */
const LOOKS: readonly (readonly [StatusKind, (fx: Fx, a: Enemy) => void])[] = [
  ['burn', (fx, a) => { skin(a, _p); fx.ball(_p, FIRE); fx.burst(_p, CINDERS); }],
  ['shock', (fx, a) => { if (Math.random() < 0.6) { skin(a, _p); skin(a, _q); fx.lightning(_p, _q, SPARK); } }],
  ['chill', (fx, a) => { skin(a, _p, 0.3, 1); fx.burst(_p, FLAKES); }],
  ['frozen', (fx, a) => { skin(a, _p, 0, 0.9); fx.burst(_p, GLITTER); if (Math.random() < 0.3) fx.smoke(a.pos, MIST); }],
  ['bleed', (fx, a) => { skin(a, _p, 0.4, 0.8); fx.burst(_p, DRIPS); }],
  ['gravity', (fx, a) => { skin(a, _p, 0.9, 1.6); fx.burst(_p, WEIGHT); if (Math.random() < 0.25) fx.ring(a.pos, HOLD); }],
  // Stars that circle the head, and a limp: sparks scraping off the ground at the feet.
  ['dazed', (fx, a) => { const t = Math.random() * 6.283; _p.set(a.pos.x + Math.cos(t) * a.radius, a.pos.y + a.height + 0.15, a.pos.z + Math.sin(t) * a.radius); fx.burst(_p, STARS); }],
  ['hobbled', (fx, a) => { skin(a, _p, 0, 0.12); fx.burst(_p, SCRAPE); if (Math.random() < 0.2) fx.ring(a.pos, LIMP); }],
];
const FIRE = { color: 0xff7a1f, radius: 0.17, seconds: 0.45, vel: new THREE.Vector3(0, 1.6, 0), rise: 1.5 };
const CINDERS = { color: 0xffb050, count: 2, speed: 1.4, kind: 'mote', size: 0.07, gravity: -3, seconds: 0.7 } as const;
const SPARK = { color: 0x8cc8ff, width: 0.035, seconds: 0.14, branches: 1, jag: 1.4 };
const FLAKES = { color: 0xc8f4ff, count: 2, speed: 0.7, kind: 'flake', size: 0.08, gravity: 1.6, seconds: 0.9 } as const;
const GLITTER = { color: 0xe8fcff, count: 2, speed: 0.3, kind: 'mote', size: 0.12, gravity: 0, seconds: 0.5 } as const;
const MIST = { color: 0xb9d6e4, count: 1, size: 0.6, seconds: 1, rise: 0.2, opacity: 0.35 };
const DRIPS = { color: 0xe0103a, count: 3, speed: 1.2, size: 0.05, gravity: 14, seconds: 0.7, boost: 1.4 };
const WEIGHT = { color: 0x9a4dff, count: 3, speed: 5, size: 0.05, gravity: 10, seconds: 0.4, dir: DOWN, spread: 0.1 };
const HOLD = { color: 0x9a4dff, radius: 1.1, seconds: 0.5, strength: 0.7 };
const STARS = { color: 0xfff0b8, count: 2, speed: 0.6, kind: 'mote', size: 0.1, gravity: -0.4, seconds: 0.55 } as const;
const SCRAPE = { color: 0xffa36a, count: 3, speed: 2.4, size: 0.045, gravity: 16, seconds: 0.35 };
const LIMP = { color: 0xc23a2a, radius: 0.9, seconds: 0.4, strength: 0.5 };

/** Keeps the bodies of nearby enemies smouldering, sparking and dripping. */
export function signs() {
  let clock = 0;
  return (ctx: Ctx, dt: number) => {
    if ((clock -= dt) > 0) return;
    clock = EVERY;
    const fx = fxOf(ctx), p = ctx.player.pos;
    let left = MOST;
    for (const a of ctx.actors.list as readonly Enemy[]) {
      if (!a.alive || !a.statuses.size || a.pos.distanceToSquared(p) > REACH * REACH) continue;
      for (const [kind, draw] of LOOKS) if (a.statuses.has(kind)) draw(fx, a);
      if (!--left) return;
    }
  };
}
