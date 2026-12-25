import * as THREE from 'three';
import type { Actor, Ctx } from '../core/contract';
import { clearLine } from './cast';

const PICK_RANGE = 30, FLICK = 55;

/** Chooses, switches and drops the locked target. */
export class LockOn {
  target: Actor | null = null;
  private flick = 0;
  private rest = 0;
  private hidden = 0;

  constructor(private ctx: Ctx) {
    // While locked the mouse no longer turns the view: a quick flick picks the next target in that direction.
    ctx.player.lookFilter = (dx) => { if (!this.target) return false; this.flick += dx; return true; };
  }

  toggle() {
    if (this.target) { this.target = null; return; }
    this.set(this.pick());
  }

  private set(a: Actor | null) {
    this.target = a;
    this.flick = this.hidden = 0;
    if (a) this.ctx.audio.sfx('click', { pitch: 1.6, volume: 0.7 });
  }

  private visible(a: Actor) {
    const eye = this.ctx.player.eye(_eye), w = this.ctx.world;
    return clearLine(w, eye, a.pos.x, a.pos.y + a.height * 0.85, a.pos.z) || clearLine(w, eye, a.pos.x, a.pos.y + a.height * 0.4, a.pos.z);
  }

  /** Lowest score wins: near the crosshair first, then near the player. `side` limits it to one side of the current target. */
  private pick(side = 0): Actor | null {
    const { camera, player, actors } = this.ctx, now = this.target;
    const from = now ? this.screen(now, _b).x : 0;
    let best: Actor | null = null, low = Infinity;
    for (const a of actors.hostiles('player', player.pos, PICK_RANGE)) {
      if (a === now || !this.visible(a)) continue;
      const s = this.screen(a, _a), dist = a.pos.distanceTo(player.pos);
      let score: number;
      if (side) {
        if (s.z > 1 || (s.x - from) * side <= 0.01) continue;
        score = Math.abs(s.x - from) + dist * 0.02;
      } else score = s.z > 1 ? 3 + dist * 0.2 : Math.hypot(s.x * Math.min(1.8, camera.aspect), s.y * 0.7) + dist * 0.035 - (a.isBoss ? 0.4 : 0);
      if (score < low) { low = score; best = a; }
    }
    return best;
  }

  private screen(a: Actor, out: THREE.Vector3) { return out.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z).project(this.ctx.camera); }

  update(dt: number) {
    this.rest = Math.max(0, this.rest - dt);
    const t = this.target;
    if (!t) return;
    // Despawned enemies never die, so being gone from the list counts too.
    if (!t.alive || !this.ctx.actors.list.includes(t)) { this.target = null; this.set(this.nearest(16)); return; }
    const p = this.ctx.player;
    if (t.pos.distanceTo(p.pos) > (t.isBoss ? 75 : 38)) { this.target = null; return; }
    this.hidden = this.visible(t) ? 0 : this.hidden + dt;
    if (this.hidden > (t.isBoss ? 8 : 2.5)) { this.target = null; return; }

    if (Math.abs(this.flick) > FLICK && this.rest <= 0) {
      const next = this.pick(Math.sign(this.flick));
      if (next) this.set(next);
      this.flick = 0;
      this.rest = 0.28;
    }
    this.flick *= Math.exp(-dt * 9);
  }

  /** Closest visible enemy, so a fight goes on after a kill. Peaceful beasts are left alone. */
  private nearest(range: number) {
    return this.ctx.actors.hostiles('player', this.ctx.player.pos, range).find((a) => a.team === 'hollow' && this.visible(a)) ?? null;
  }
}

const _eye = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
