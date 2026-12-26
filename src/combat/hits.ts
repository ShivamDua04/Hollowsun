import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage, type Element } from '../core/contract';
import { BEDROCK, BLOCKS, SOLID } from '../blocks';
import { castSolid, clearLine } from './cast';
import type { Combat } from './combat';
import { Enchants, imbues, type Imbue } from './enchants';
import type { Shape } from './movesets';

export interface Strike {
  damage: number; poise: number; push: number; lift: number;
  /** How important the hit feels, 0..1. Scales hitstop, shake, sparks and sound. */
  weight: number;
  crit?: boolean; critBonus?: number;
  heavy?: boolean;
  /** Keeps an airborne victim up. */
  juggle?: boolean;
}
export interface Zone { shape: Shape; from: THREE.Vector3; dir: THREE.Vector3; range: number; angle: number; start: THREE.Vector3 }

const LEVEL_BONUS = 0.15, FISTS = { damage: 5, poise: 8 };

/** Turns a swing into damage, and damage into something you can feel. */
export class Hits {
  readonly enchants: Enchants;

  constructor(private ctx: Ctx, private combat: Combat) {
    this.enchants = new Enchants(ctx, (s, fn) => combat.after(s, fn));
  }

  /** What the held weapon does before moves and stats. */
  get weapon() {
    const { heldDef, held } = this.ctx.rpg, w = heldDef?.weapon ?? FISTS;
    return { damage: w.damage * (1 + LEVEL_BONUS * (held?.level ?? 0)), poise: w.poise };
  }
  get imbues(): Imbue[] { return imbues(this.ctx); }

  /** Everyone inside a swing that no wall protects. */
  gather(z: Zone): Actor[] {
    const { actors, world } = this.ctx, out: Actor[] = [];
    _c.copy(z.from);
    let reach = z.range;
    if (z.shape === 'slam') { _c.addScaledVector(z.dir, z.range * 0.7); _c.y -= 0.9; reach = z.angle; }
    if (z.shape === 'pass') { _c.addScaledVector(z.start, 1).multiplyScalar(0.5); reach = z.range + z.from.distanceTo(z.start) * 0.5; }
    for (const a of actors.hostiles('player', _c, reach)) {
      const dx = a.pos.x - z.from.x, dz = a.pos.z - z.from.z, dist = Math.hypot(dx, dz);
      const along = dx * z.dir.x + dz * z.dir.z, side = Math.abs(dx * z.dir.z - dz * z.dir.x);
      if (z.shape === 'arc' && dist > a.radius + 0.7 && Math.acos(THREE.MathUtils.clamp(along / dist, -1, 1)) > z.angle + Math.asin(Math.min(1, a.radius / dist))) continue;
      if (z.shape === 'thrust' && (along < -0.4 || side > z.angle + a.radius)) continue;
      if (z.shape === 'pass' && side > z.angle + a.radius) continue;
      if (dist > 1.4 && !clearLine(world, z.from, a.pos.x, a.pos.y + a.height * 0.6, a.pos.z) && !clearLine(world, z.from, a.pos.x, a.pos.y + a.height * 0.95, a.pos.z)) continue;
      out.push(a);
    }
    return out;
  }

  /** Hits every victim and plays one shared reaction. Returns how many were really hurt. */
  strike(victims: Actor[], s: Strike, z: Zone, focus: Actor | null = victims[0] ?? null): number {
    const { ctx, combat } = this, { rpg, fx, audio } = ctx, stats = rpg.stats, weapon = this.weapon, imbues = this.imbues;
    const element: Element = imbues[0]?.element ?? 'steel', combo = 1 + Math.min(25, combat.combo) * 0.01;
    let landed = 0, crits = 0, blocked = 0, glanced = 0, killed = false;
    for (const a of victims) {
      const crit = !!s.crit || Math.random() < stats.critChance + (s.critBonus ?? 0) + (a.hasStatus('stagger') ? 0.12 : 0);
      // Wide swings reach a crowd, but bite deepest into the one they were meant for.
      const spread = z.shape === 'arc' && a !== focus ? 0.7 : 1;
      const amount = spread * weapon.damage * s.damage * stats.attack * combo * (crit ? stats.critDamage : 1) * (0.95 + Math.random() * 0.1);
      const away = z.shape === 'spin' || z.shape === 'slam' || z.shape === 'pass' ? _d.set(a.pos.x - z.from.x, 0, a.pos.z - z.from.z).normalize() : _d.copy(z.dir);
      const point = new THREE.Vector3(a.pos.x - z.dir.x * a.radius * 0.7, THREE.MathUtils.clamp(z.from.y, a.pos.y + a.height * 0.3, a.pos.y + a.height * 0.85), a.pos.z - z.dir.z * a.radius * 0.7);
      // Never drag anyone through the player.
      const push = s.push < 0 && a.pos.distanceTo(ctx.player.pos) < 1.8 ? 0 : s.push;
      if (s.juggle && !a.isBoss) { a.vel.y = Math.max(a.vel.y, 3.4); a.applyStatus('stagger', 0.55); }
      const knockback = away.clone().multiplyScalar(push).setY(s.lift);
      const blow: Damage = { amount, element, source: combat.actor, kind: 'melee', crit, heavy: s.heavy, poise: weapon.poise * s.poise * spread, knockback, point };
      const dealt = a.takeDamage(blow);
      if (blow.glanced) { glanced++; continue; }
      if (dealt <= 0) { if (a.alive) { blocked++; fx.burst(point, { color: 0xffe9b0, count: 12, speed: 7, size: 0.06, seconds: 0.25, dir: z.dir.clone().negate(), spread: 0.8 }); } continue; }
      if (s.lift > 9 && !a.isBoss) a.applyStatus('stagger', 1);
      landed++; if (crit) crits++; if (!a.alive) killed = true;
      const weight = Math.min(1, s.weight + (crit ? 0.2 : 0));
      const color = ELEMENT_COLOR[element];
      fx.burst(point, { color: element === 'steel' ? 0xffd9c8 : color, count: Math.round(8 + 20 * weight), speed: 5 + 7 * weight, size: 0.06 + 0.05 * weight, seconds: 0.28 + 0.15 * weight, gravity: 12, dir: z.dir, spread: 0.9 });
      fx.burst(point, { color: 0x9c0a22, count: Math.round(5 + 9 * weight), speed: 4, size: 0.09, seconds: 0.45, gravity: 18, dir: z.dir, spread: 1.1 });
      if (weight > 0.5) fx.light(point, { color, intensity: 1.5 + 2 * weight, radius: 5, seconds: 0.15 });
      combat.combo++;
      const info = { target: a, dealt, amount, weight: s.weight, point, dir: z.dir, range: z.range };
      for (const i of imbues) this.enchants.proc(i, info);
      if (stats.lifesteal > 0) combat.heal(dealt * stats.lifesteal);
    }
    if (landed) this.feel(Math.min(1, s.weight + (crits ? 0.2 : 0) + (killed ? 0.15 : 0)), crits > 0, victims[0].pos);
    else if (blocked || glanced) { audio.sfx('guard', { at: victims[0].pos, pitch: glanced ? 1.3 : 1 }); ctx.hitstop(0.05); ctx.cam.shake(0.22); }
    if (landed) combat.gainDread((2 + 5 * s.weight) * (1 + 0.2 * (landed - 1)));
    if (landed || blocked || glanced) combat.engage();
    return landed;
  }

  feel(weight: number, crit: boolean, at: THREE.Vector3) {
    const { ctx } = this;
    ctx.hitstop(0.028 + 0.085 * weight);
    ctx.cam.shake(0.16 + 0.42 * weight, 0.18 + 0.2 * weight);
    ctx.cam.punch(-(1 + 4.5 * weight * weight));
    if (weight > 0.55) ctx.post.impact(weight * 0.7);
    ctx.audio.sfx(weight > 0.5 ? 'hitHeavy' : 'hit', { at, pitch: 0.94 + Math.random() * 0.12, volume: 0.75 + 0.25 * weight });
    if (crit) ctx.audio.sfx('crit', { at });
  }

  /** Cuts plants, and lets heavy swings chip soft blocks. Protected places stay whole. */
  chip(z: Zone, heavy: boolean) {
    const { world: w } = this.ctx, places = w.gen.structures, cells: [number, number, number, number][] = [];
    const r = Math.min(3, z.shape === 'slam' ? z.angle * 0.7 : z.range * 0.75), slam = z.shape === 'slam';
    const cx = z.from.x + z.dir.x * r * 0.7, cz = z.from.z + z.dir.z * r * 0.7, feet = Math.floor(this.ctx.player.pos.y + 0.1);
    const limit = heavy ? (slam ? 12 : 5) : 10;
    for (let y = feet - (heavy && slam ? 1 : 0); y <= feet + 2; y++) for (let bz = Math.floor(cz - r); bz <= cz + r; bz++) for (let bx = Math.floor(cx - r); bx <= cx + r; bx++) {
      if (cells.length >= limit) break;
      const id = w.get(bx, y, bz);
      if (id <= 0 || id === BEDROCK) continue;
      const plant = BLOCKS[id].shape === 'plant', d = Math.hypot(bx + 0.5 - cx, bz + 0.5 - cz);
      if (d > r * (plant ? 1 : 0.8) || !(plant || (heavy && SOLID[id] && BLOCKS[id].hardness <= 0.26 && Math.random() < 0.6))) continue;
      // Never dig out the block the player stands on.
      if (y < feet && Math.hypot(bx + 0.5 - this.ctx.player.pos.x, bz + 0.5 - this.ctx.player.pos.z) < 1) continue;
      if (places.isProtected(bx, y, bz)) continue;
      cells.push([bx, y, bz, 0]);
      this.ctx.debris(bx, y, bz, id);
    }
    if (cells.length) w.setMany(cells);
  }

  /** Sparks where a swing meets a wall. */
  scrape(z: Zone) {
    if (z.shape === 'slam') return;
    const reach = z.range * 0.75, d = castSolid(this.ctx.world, z.from.x, z.from.y, z.from.z, z.dir.x, 0, z.dir.z, reach);
    if (d >= reach) return;
    const at = z.from.clone().addScaledVector(z.dir, d - 0.05);
    this.ctx.fx.burst(at, { color: 0xffc27a, count: 10, speed: 6, size: 0.05, seconds: 0.3, gravity: 16, dir: z.dir.clone().negate(), spread: 1 });
    this.ctx.audio.sfx('guard', { at, volume: 0.35, pitch: 1.4 });
  }
}

const _c = new THREE.Vector3(), _d = new THREE.Vector3();
