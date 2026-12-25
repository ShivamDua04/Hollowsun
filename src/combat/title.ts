import * as THREE from 'three';
import type { Ctx, WeaponId } from '../core/contract';
import { shared } from '../materials';
import { castSolid } from './cast';

const FOV = 58, RESELECT = 1.5;
const DISTANCES = [4.6, 3.8, 3], TURNS = [0, 0.35, -0.35, 0.7, -0.7];

/** The menu shot: a low, slow swing behind the hero, who stands against the eclipse. */
export class TitleShot {
  private time = 0;
  private check = 0;
  private turn = 0;
  private dist = DISTANCES[0];
  private aimTurn = 0;
  private aimDist = DISTANCES[0];
  private posed = false;
  private readonly light = new THREE.Color();

  constructor(private ctx: Ctx) {}

  leave() { this.posed = false; }

  /** Places the camera and returns the field of view. */
  update(dt: number, c: THREE.PerspectiveCamera): number {
    const { ctx } = this, p = ctx.player, sun = shared.uSunDir.value;
    this.time += dt;
    const toSun = Math.atan2(-sun.x, -sun.z), height = Math.asin(THREE.MathUtils.clamp(sun.y, -1, 1));
    if ((this.check -= dt) <= 0) { this.check = RESELECT; this.findView(toSun); }
    const k = 1 - Math.exp(-dt * 1.2);
    this.turn += (this.aimTurn - this.turn) * k;
    this.dist += (this.aimDist - this.dist) * k;

    const yaw = toSun + this.turn + Math.sin(this.time * 0.07) * 0.2, dist = this.dist + Math.sin(this.time * 0.05) * 0.25;
    _head.set(p.pos.x, p.pos.y + 1.25, p.pos.z);
    // Offset to the left, which puts the hero right of centre and leaves room for the menu.
    _dir.set(Math.sin(yaw) * dist - Math.cos(yaw) * 1.25, -0.72 + Math.sin(this.time * 0.11) * 0.08, Math.cos(yaw) * dist + Math.sin(yaw) * 1.25);
    const want = _dir.length();
    _dir.divideScalar(want);
    c.position.copy(_head).addScaledVector(_dir, Math.max(1.4, Math.min(want, castSolid(ctx.world, _head.x, _head.y, _head.z, _dir.x, _dir.y, _dir.z, want + 0.25) - 0.25)));
    // Look up far enough to hold the eclipse near the top of the frame while the hero stays at the bottom.
    c.rotation.set(THREE.MathUtils.clamp(height - 0.3, 0.12, 0.3), yaw, 0);
    this.pose(dt, toSun);
    return FOV;
  }

  /** Picks the clearest line to the hero and the sky behind them. */
  private findView(toSun: number) {
    const { world: w, player: p } = this.ctx;
    let best = -Infinity;
    for (const dist of DISTANCES) for (const turn of TURNS) {
      const yaw = toSun + turn, x = Math.sin(yaw), z = Math.cos(yaw), y = p.pos.y + 1.2;
      const behind = Math.min(dist, castSolid(w, p.pos.x, y, p.pos.z, x * 0.98, -0.17, z * 0.98, dist));
      const ahead = castSolid(w, p.pos.x, y + 0.6, p.pos.z, -x * 0.96, 0.28, -z * 0.96, 40);
      const score = (behind / dist) * 3 + ahead / 20 - Math.abs(turn) * 0.8 + dist * 0.15;
      if (score > best) { best = score; this.aimTurn = turn; this.aimDist = Math.max(1.8, behind); }
    }
  }

  /** The hero only moves while the game runs, so the menu has to keep them breathing. */
  private pose(dt: number, yaw: number) {
    const { ctx } = this, { hero, player: p, rpg } = ctx;
    if (!this.posed) {
      this.posed = true;
      if (rpg.heldDef?.kind === 'weapon') hero.setWeapon(rpg.heldDef.id as WeaponId, null);
      hero.setAura(0xff2e3c, 0.55);
    }
    hero.update(dt, {
      pos: p.pos, yaw, pitch: 0.12, move: _still, speed: 0, vy: 0, onGround: true, sneaking: false, sprinting: false, swimming: false, flying: false,
      stride: 0, walk: 0, light: ctx.lightAt(p.pos, this.light), time: this.time,
    });
  }
}

const _head = new THREE.Vector3(), _dir = new THREE.Vector3(), _still = new THREE.Vector2();
