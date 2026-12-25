import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Element } from '../core/contract';

export interface Imbue { element: Element; level: number }
export interface HitInfo { target: Actor; dealt: number; amount: number; weight: number; point: THREE.Vector3; dir: THREE.Vector3; range: number }

/** Strongest first: the elements the held weapon carries, from its own nature and its enchantments. */
export function imbues(ctx: Ctx): Imbue[] {
  const held = ctx.rpg.held, own = ctx.rpg.heldDef?.weapon?.element, out: Imbue[] = [];
  for (const e of held?.enchants ?? []) {
    const element = ctx.rpg.enchants.find((d) => d.id === e.id)?.element;
    if (element && element !== 'steel') out.push({ element, level: e.level });
  }
  if (own && own !== 'steel') {
    const same = out.find((i) => i.element === own);
    if (same) same.level++; else out.push({ element: own, level: 1 });
  }
  return out;
}

/** What each element adds to a sword hit. */
export class Enchants {
  private cold = new WeakMap<Actor, number>();
  private rest = new Map<Element, number>();

  constructor(private ctx: Ctx, private after: (seconds: number, fn: () => void) => void, private heal: (n: number) => void) {}

  update(dt: number) { for (const [k, v] of this.rest) if (v > 0) this.rest.set(k, v - dt); }

  private ready(e: Element, seconds: number) {
    if ((this.rest.get(e) ?? 0) > 0) return false;
    this.rest.set(e, seconds);
    return true;
  }

  proc(i: Imbue, h: HitInfo) { if (i.element !== 'steel') this[i.element](i.level, h); }

  private ember(level: number, { target, amount }: HitInfo) {
    target.applyStatus('burn', 3 + level * 0.5, Math.max(1, Math.round(amount * (0.05 + 0.03 * level))));
  }

  private storm(level: number, h: HitInfo) {
    const { ctx } = this;
    h.target.applyStatus('shock', 2, Math.max(1, Math.round(h.amount * 0.06 * level)));
    if (!this.ready('storm', 0.3)) return;
    let from = h.point.clone(), jumps = 1 + level;
    for (const a of ctx.actors.hostiles('player', h.target.pos, 4.5 + level)) {
      if (a === h.target) continue;
      const to = new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
      ctx.fx.lightning(from, to, { color: ELEMENT_COLOR.storm, width: 0.07, seconds: 0.18, branches: 2 });
      a.takeDamage({ amount: h.amount * (0.22 + 0.08 * level), element: 'storm', source: ctx.combat.actor, kind: 'melee', poise: 6, point: to });
      from = to;
      if (--jumps <= 0) break;
    }
    ctx.audio.sfx('zap', { at: h.point, volume: 0.7 });
  }

  /** Chills, and freezes solid once enough cold has built up. */
  private frost(level: number, { target, weight }: HitInfo) {
    target.applyStatus('chill', 2.5, level);
    const cold = (this.cold.get(target) ?? 0) + (0.16 + 0.07 * level) * (0.6 + weight);
    this.cold.set(target, cold < 1 ? cold : 0);
    if (cold < 1) return;
    target.applyStatus('frozen', 1.1 + level * 0.25);
    this.ctx.audio.sfx('ice', { at: target.pos });
    this.ctx.fx.burst(new THREE.Vector3(target.pos.x, target.pos.y + target.height * 0.5, target.pos.z), { color: ELEMENT_COLOR.frost, count: 22, speed: 5, size: 0.14, seconds: 0.5 });
  }

  private void(level: number, h: HitInfo) {
    const reach = 3 + level * 0.8, pull = (3 + level) * (0.5 + h.weight);
    for (const a of this.ctx.actors.hostiles('player', h.point, reach)) {
      if (a.isBoss || a === h.target) continue;
      _v.set(h.point.x - a.pos.x, 0, h.point.z - a.pos.z);
      const d = _v.length();
      if (d > 0.8) a.vel.addScaledVector(_v, Math.min(pull, d * 3) / d);
    }
    h.target.applyStatus('gravity', 1.2, level);
    if (this.ready('void', 0.4)) { this.ctx.audio.sfx('void', { at: h.point, volume: 0.6 }); this.ctx.fx.ring(h.point, { color: ELEMENT_COLOR.void, radius: reach * 0.6, seconds: 0.3 }); }
  }

  private blood(level: number, h: HitInfo) {
    this.heal(h.dealt * (0.03 + 0.02 * level));
    h.target.applyStatus('bleed', 3, Math.max(1, Math.round(h.amount * (0.04 + 0.025 * level))));
  }

  /** An echo of the same cut lands a moment later. */
  private cleave(level: number, h: HitInfo) {
    if (!this.ready('cleave', 0.22)) return;
    const { ctx } = this, at = h.point.clone(), dir = h.dir.clone(), amount = h.amount * (0.25 + 0.09 * level);
    this.after(0.12, () => {
      ctx.fx.slash(at.clone().addScaledVector(dir, -h.range * 0.5), dir, { color: ELEMENT_COLOR.cleave, size: h.range, roll: Math.random() * 3, seconds: 0.18 });
      ctx.audio.sfx('cleave', { at, volume: 0.6, pitch: 1.3 });
      for (const a of ctx.actors.hostiles('player', at, 1.6 + level * 0.3)) a.takeDamage({ amount, element: 'cleave', source: ctx.combat.actor, kind: 'melee', poise: 5, point: at });
    });
  }
}

const _v = new THREE.Vector3();
