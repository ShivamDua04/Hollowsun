import type { Ctx, StatusKind } from '../core/contract';

interface Affliction { left: number; power: number; tick: number }
const LONGEST: Partial<Record<StatusKind, number>> = { frozen: 1.6, stagger: 1.4 };
/** After being held in place the player cannot be held again for this long. */
const HOLD_REST = 3.5;

/** Harmful states on the player. Chill builds up into a freeze; damage over time is reported through `onTick`. */
export class Afflictions {
  private on = new Map<StatusKind, Affliction>();
  private cold = 0;
  private rest = 0;
  private sparks = 0;

  constructor(private ctx: Ctx, private onTick: (kind: StatusKind, amount: number) => void) {}

  has(kind: StatusKind) { return this.on.has(kind); }
  /** Cannot act or walk. */
  get helpless() { return this.on.has('frozen') || this.on.has('stagger'); }
  get slow() { return (this.on.has('chill') ? 0.62 : 1) * (this.on.has('gravity') ? 0.6 : 1) * (this.on.has('shock') ? 0.88 : 1); }
  get weight() { return this.on.has('gravity') ? 1.7 : 1; }
  /** Marked and shocked players take more damage. */
  get vulnerability() { return (this.on.has('marked') ? 1.25 : 1) * (this.on.has('shock') ? 1.12 : 1) * (this.on.has('frozen') ? 1.2 : 1); }

  apply(kind: StatusKind, seconds: number, power = 1) {
    if (this.ctx.mode === 'builder' || seconds <= 0) return;
    if (kind === 'chill') {
      this.cold += 0.34;
      if (this.cold >= 1) { this.cold = 0; this.apply('frozen', 1.2); }
    }
    if (kind === 'frozen' || (kind === 'stagger' && seconds > 0.6)) {
      if (this.rest > 0) return;
      this.rest = HOLD_REST;
    }
    if (kind === 'frozen') { this.ctx.audio.sfx('ice'); this.ctx.post.flash(0xa8f0ff, 0.3, 0.4); this.ctx.hero.stop(); }
    const s = this.on.get(kind), left = Math.min(seconds, LONGEST[kind] ?? 12);
    this.on.set(kind, { left: Math.max(left, s?.left ?? 0), power: Math.max(power, s?.power ?? 0), tick: s?.tick ?? 0.5 });
  }

  clear() { this.on.clear(); this.cold = this.rest = 0; }

  update(dt: number) {
    this.rest = Math.max(0, this.rest - dt);
    this.cold = Math.max(0, this.cold - dt * 0.1);
    if (!this.on.size) return;
    for (const [kind, s] of this.on) {
      s.left -= dt; s.tick -= dt;
      if (s.tick <= 0) {
        s.tick = 0.5;
        if (kind === 'burn' || kind === 'bleed') this.onTick(kind, s.power);
        if (kind === 'shock') this.onTick(kind, s.power * 0.5);
      }
      if (s.left > 0) continue;
      this.on.delete(kind);
      if (kind === 'frozen') { this.ctx.audio.sfx('shatter'); this.burst(0xa8f0ff, 26, 6); }
    }
    this.sparks -= dt;
    if (this.sparks > 0) return;
    this.sparks = 0.14;
    if (this.on.has('burn')) this.burst(0xff7a1f, 3, 1.6, -3);
    if (this.on.has('shock')) this.burst(0x6fb7ff, 3, 3.4);
    if (this.on.has('chill') || this.on.has('frozen')) this.burst(0xa8f0ff, 2, 0.8, 2);
    if (this.on.has('bleed')) this.burst(0xc4002f, 2, 1.2, 14);
    if (this.on.has('gravity')) this.burst(0x9a4dff, 2, 1.2, 9);
  }

  private burst(color: number, count: number, speed: number, gravity = 6) {
    const p = this.ctx.player.pos.clone();
    p.y += 1;
    this.ctx.fx.burst(p, { color, count, speed, gravity, size: 0.07, seconds: 0.4 });
  }
}
