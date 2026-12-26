import * as THREE from 'three';
import type { Actor, Ctx } from '../../core/contract';
import { Enemy } from '../../actors/enemy';
import { Boss } from '../../actors/bosses/boss';
import type { Arena } from '../../actors/bosses/arena';
import { castSolid, clearLine } from '../cast';

/** Closer than this there is nothing worth throwing at. */
export const MIN_REACH = 2.6;
/** Highest a chain may be fastened in a Sovereign's arena, above its floor: about what two jumps and a climb reach. */
const ARENA_CEILING = 4.5;
/** How far off the crosshair an enemy may be and still be caught, beyond its own width. */
const FOE_SLACK = 0.6, FOE_ANGLE = 0.06;
/** Extra rays tried around the crosshair when it covers only sky, in radians off the aim. */
const RINGS = [0.03, 0.06] as const, SPOKES = 8;

export type AimKind = 'none' | 'ground' | 'foe' | 'blocked';
export interface AimResult {
  kind: AimKind;
  /** Where the hook would bite. For an enemy, its chest. */
  readonly point: THREE.Vector3;
  /** The block that was hit, when it is the ground. */
  readonly cell: THREE.Vector3;
  foe: Actor | null;
  /** Too heavy to drag: the chain drags you instead. */
  heavy: boolean;
}

/** Big things stay where they are. */
export function isHeavy(a: Actor, undertow: number): boolean {
  if (a.isBoss) return true;
  const weight = a instanceof Enemy ? a.stats.weight : 1;
  return undertow >= 2 ? weight >= 1 : weight >= 0.5 || a.height > 2.6;
}

/** The arena of the Sovereign being fought, if any. */
export function duelArena(ctx: Ctx): Arena | null {
  for (const a of ctx.actors.list) if (a instanceof Boss && a.fighting && a.alive) return a.arena;
  return null;
}

/** Can the hook bite this actor right now? Sovereigns out of reach, hidden or high in the air cannot be caught. */
export function hookable(a: Actor): boolean {
  if (!a.alive || a.team === 'neutral' || a.team === 'player') return false;
  if (a instanceof Enemy && (a.immune || a.ghost || !a.root.visible)) return false;
  if (a instanceof Boss) return a.fighting && a.pos.y - a.arena.floor(a.pos.x, a.pos.z) < 2.2;
  return true;
}

/** Decides what a throw would catch: the locked target, an enemy near the crosshair, or the ground it covers. */
export class ChainAim {
  readonly result: AimResult = { kind: 'none', point: new THREE.Vector3(), cell: new THREE.Vector3(), foe: null, heavy: false };
  /** Where an empty throw ends. */
  readonly far = new THREE.Vector3();

  constructor(private ctx: Ctx) {}

  find(range: number, undertow: number): AimResult {
    const { ctx } = this, r = this.result, eye = _eye, dir = _dir;
    ctx.combat.aim(eye, dir);
    r.kind = 'none'; r.foe = null; r.heavy = false;
    this.far.copy(eye).addScaledVector(dir, range);

    const foe = this.foe(eye, dir, range);
    if (foe) {
      r.kind = 'foe'; r.foe = foe; r.heavy = isHeavy(foe, undertow);
      chest(foe, r.point);
      return r;
    }
    const t = this.ground(eye, dir, range);
    if (t < 0) return r;
    r.point.copy(_hit);
    r.cell.set(Math.floor(_cell.x), Math.floor(_cell.y), Math.floor(_cell.z));
    const arena = duelArena(ctx);
    r.kind = arena && (arena.distance(r.point) > arena.radius - 1.2 || r.point.y > arena.centre.y + ARENA_CEILING) ? 'blocked' : 'ground';
    return r;
  }

  /** The lock-on target if it can be caught, else the enemy closest to the crosshair, measured against its size. */
  private foe(eye: THREE.Vector3, dir: THREE.Vector3, range: number): Actor | null {
    const { ctx } = this, w = ctx.world, lock = ctx.combat.lockOn;
    if (lock && hookable(lock) && reachable(w, eye, lock, range)) return lock;
    let best: Actor | null = null, low = Infinity;
    for (const a of ctx.actors.hostiles('player', eye, range + 1)) {
      if (!hookable(a)) continue;
      chest(a, _to).sub(eye);
      const d = _to.length();
      if (d < MIN_REACH || d > range) continue;
      const off = Math.acos(THREE.MathUtils.clamp(_to.dot(dir) / d, -1, 1)), allow = Math.atan((a.radius + FOE_SLACK) / d) + FOE_ANGLE;
      if (off > allow) continue;
      const score = off / allow + d * 0.01;
      if (score < low && reachable(w, eye, a, range)) { low = score; best = a; }
    }
    return best;
  }

  /** The hook sits just in front of the face it hit; the cell is just behind it. */
  private hit(eye: THREE.Vector3, dir: THREE.Vector3, t: number) { _hit.copy(eye).addScaledVector(dir, t - 0.06); _cell.copy(eye).addScaledVector(dir, t + 0.02); }

  /** Distance to the ground along the aim, trying a ring of nearby rays when it covers only air. Writes `_hit`. */
  private ground(eye: THREE.Vector3, dir: THREE.Vector3, range: number): number {
    const w = this.ctx.world;
    let t = castSolid(w, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, range);
    if (t < range && t >= MIN_REACH) { this.hit(eye, dir, t); return t; }
    if (t < MIN_REACH) return -1;
    _u.set(-dir.z, 0, dir.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _u.normalize(); _v.crossVectors(dir, _u);
    for (const ring of RINGS) {
      let near = Infinity;
      for (let k = 0; k < SPOKES; k++) {
        const a = (k / SPOKES) * Math.PI * 2, s = Math.tan(ring);
        _ray.copy(dir).addScaledVector(_u, Math.cos(a) * s).addScaledVector(_v, Math.sin(a) * s).normalize();
        t = castSolid(w, eye.x, eye.y, eye.z, _ray.x, _ray.y, _ray.z, range);
        if (t < range && t >= MIN_REACH && t < near) { near = t; this.hit(eye, _ray, t); }
      }
      if (near < Infinity) return near;
    }
    return -1;
  }
}

export const chest = (a: Actor, out: THREE.Vector3) => out.set(a.pos.x, a.pos.y + a.height * 0.55, a.pos.z);

function reachable(w: Ctx['world'], eye: THREE.Vector3, a: Actor, range: number) {
  chest(a, _to);
  const d = _to.distanceTo(eye);
  return d >= MIN_REACH && d <= range && (clearLine(w, eye, _to.x, _to.y, _to.z) || clearLine(w, eye, a.pos.x, a.pos.y + a.height * 0.85, a.pos.z));
}

const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _to = new THREE.Vector3(), _hit = new THREE.Vector3(), _cell = new THREE.Vector3();
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _ray = new THREE.Vector3();
