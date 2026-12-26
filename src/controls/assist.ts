import * as THREE from 'three';
import type { Ctx } from '../core/contract';

/** Turn speed of a stick at full tilt, radians a second, at 100% look speed. */
const TURN = 3.4;
/** How far from the crosshair, in radians, and how near, in blocks, an enemy slows the stick. */
const CONE = 0.09, RANGE = 24;
/** The stick turns this much slower over an enemy. It never turns the camera by itself. */
const FRICTION = 0.5;

const _dir = new THREE.Vector3(), _to = new THREE.Vector3();

/**
 * Look from a stick. Aim assist is friction only: the camera slows while the crosshair is on an enemy, so a thumb can
 * hold it there, but it never pulls towards anyone. Lock-on is the strong help, as it is for the mouse.
 */
export function stickLook(ctx: Ctx, x: number, y: number, real: number, assist: boolean): [dx: number, dy: number] {
  if (!x && !y) return ZERO;
  const speed = TURN * (ctx.settings.sensitivity / 50) * real * (assist && onTarget(ctx) ? FRICTION : 1);
  OUT[0] = x * speed; OUT[1] = y * speed;
  return OUT;
}
const ZERO: [number, number] = [0, 0], OUT: [number, number] = [0, 0];

function onTarget(ctx: Ctx) {
  const eye = ctx.camera.position, dir = ctx.camera.getWorldDirection(_dir);
  for (const a of ctx.actors.list) {
    if (a.team === 'player' || !a.alive) continue;
    _to.copy(a.pos).sub(eye); _to.y += a.height * 0.6;
    const d = _to.length();
    if (d > RANGE || d < 0.5) continue;
    if (Math.acos(Math.min(1, _to.dot(dir) / d)) < CONE + Math.atan(a.radius / d)) return true;
  }
  return false;
}
