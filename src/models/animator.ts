import type { HumanoidAnim } from '../core/contract';
import { Clip, type ClipDef } from './clip';
import { blend, newPose, P, unwind, type Pose } from './pose';
import { Gait, type GaitInput } from './gait';
import { COMMON } from './moves';
import { ATTACKS } from './attacks';
import { type Style } from './stance';

const clips = new Map<string, Clip>();
/** The clip for a move, preferring the weapon's own version. */
export function clipFor(anim: HumanoidAnim, style: Style): Clip {
  const key = `${style}:${anim}`, hit = clips.get(key);
  if (hit) return hit;
  const set = ATTACKS[style === 'block' ? 'unarmed' : style], def = (set as Partial<Record<HumanoidAnim, ClipDef>>)[anim] ?? COMMON[anim] ?? ATTACKS.unarmed.slash1!;
  const clip = new Clip(def);
  clips.set(key, clip);
  return clip;
}
export interface PlayOptions { speed?: number; loop?: boolean; onHit?: () => void }

/**
 * Plays moves over the walk cycle. A new move starts from a snapshot of whatever the body is doing,
 * so combos chain from any frame without popping.
 */
export class Animator {
  readonly gait = new Gait();
  readonly pose = newPose();
  current: HumanoidAnim | null = null;
  clip: Clip | null = null;
  style: Style = 'unarmed';
  /** Freezes a casting pose while its rite is still charging. */
  waiting = false;
  /** 0..1 progress of the current clip. */
  u = 0;
  /** Weight of the move over the walk. */
  weight = 0;
  private base = newPose(); private over = newPose(); private from = newPose();
  private rate = 1; private loop = false; private onHit: (() => void) | null = null;
  private age = 0; private fadeIn = 0.07; private fadeOut = 0.18; private legs = 1; private held = 0;

  play(anim: HumanoidAnim, o: PlayOptions = {}): number {
    if (anim === 'idle') { this.stop(); return 0; }
    const clip = clipFor(anim, this.style), d = clip.def;
    this.from.set(this.pose); unwind(this.from);
    this.current = anim; this.clip = clip; this.u = 0; this.age = 0; this.held = 0;
    this.rate = (o.speed ?? 1) / d.dur; this.loop = o.loop ?? d.loop ?? false; this.onHit = o.onHit ?? null;
    this.fadeIn = (d.in ?? 0.07) / Math.max(0.5, o.speed ?? 1); this.fadeOut = d.out ?? 0.2;
    this.weight = 1; this.waiting = false;
    return d.dur / (o.speed ?? 1);
  }
  stop() { this.current = null; this.onHit = null; }
  /** True while a two-handed sign hides the weapon. */
  get stowed() { return !!(this.current && this.clip?.def.stow); }

  update(dt: number, g: GaitInput, slouch: number, steering: boolean) {
    this.gait.update(dt, g);
    this.gait.pose(this.base, this.style, g, slouch);
    const c = this.clip;
    if (c && this.current) this.advance(dt, c, g);
    if (!this.current) this.weight = Math.max(0, this.weight - dt / this.fadeOut);
    if (!c || this.weight <= 0) { this.pose.set(this.base); this.clip = this.current ? this.clip : null; return; }

    this.age += dt;
    this.over.set(this.base);
    for (const i of [P.yaw, P.flip]) this.over[i] = 0;
    c.sample(this.u, this.over);
    if (c.def.shake && this.waiting) for (const i of [P.handR, P.handL]) for (let j = 0; j < 3; j++) this.over[i + j] += Math.sin(g.time * (57 + j * 13) + i) * 0.006 * c.def.shake;
    if (this.held > 0) { this.over[P.hips + 1] += Math.sin(g.time * 2.4) * 0.006; this.over[P.chest] += Math.sin(g.time * 2.4 + 0.6) * 0.012; }
    // Legs keep running under attacks while the player steers; otherwise the clip owns the stance.
    const free = (c.def.upper || steering) && (g.onGround || g.swimming || g.flying) && c.def.hold !== true;
    this.legs += ((free ? 1 - this.gait.move : 1) - this.legs) * (1 - Math.exp(-dt * 14));
    if (this.legs < 0.999) {
      const k = 1 - this.legs;
      blend(this.over, this.over, this.base, k, P.footL, P.footR + 5);
      blend(this.over, this.over, this.base, k * 0.7, P.hips, P.chest);
    }
    if (!g.onGround && !c.def.air && !c.def.hold && !g.flying && !g.swimming) {
      blend(this.over, this.over, this.base, 0.85, P.footL, P.footR + 5);
      this.over[P.hips + 1] = Math.max(-0.08, this.over[P.hips + 1]);
    }
    if (this.age < this.fadeIn) { const k = this.age / this.fadeIn; blend(this.over, this.from, this.over, k * (2 - k)); }
    if (this.weight >= 1) { this.pose.set(this.over); return; }
    unwind(this.over);
    const w = this.weight * this.weight * (3 - 2 * this.weight);
    blend(this.pose, this.base, this.over, w);
  }

  private advance(dt: number, c: Clip, g: GaitInput) {
    const before = this.u, wait = c.def.wait;
    this.u += dt * this.rate;
    if (this.waiting && wait !== undefined && this.u > wait) this.u = Math.max(before, wait);
    if (before <= c.hit && this.u > c.hit) { const fn = this.onHit; this.onHit = null; fn?.(); if (this.clip !== c || !this.current) return; }
    if (this.u < 1) return;
    if (this.loop) { this.u %= 1; return; }
    this.u = 1;
    if (c.def.hold || (c.def.air && !g.onGround)) { this.held += dt; return; }
    this.current = null;
  }
}
export type { Pose };
