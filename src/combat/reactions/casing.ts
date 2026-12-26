import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import type { Handle } from '../../fx/batch';
import { fxOf } from '../../fx/fx';

const SPIKES = 7, HOLD = 0.5;
interface Shell { spikes: { h: Handle; x: number; z: number }[]; seen: number }
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const _p = new THREE.Vector3(), _d = new THREE.Vector3();

/** Crystals around everyone who is iced over. They follow the body and are gone the moment the ice is. */
export class Casing {
  private shells = new Map<Enemy, Shell>();
  private frame = 0;
  constructor(private ctx: Ctx) {}

  update() {
    this.frame++;
    for (const a of this.ctx.actors.list as readonly Enemy[]) {
      if (!a.alive || a.ice <= 0) continue;
      const s = this.shells.get(a) ?? this.grow(a);
      s.seen = this.frame;
      for (const k of s.spikes) k.h.move(_p.set(a.pos.x + k.x, a.pos.y - 0.15, a.pos.z + k.z)).hold(HOLD);
    }
    for (const [a, s] of this.shells) if (s.seen !== this.frame) { for (const k of s.spikes) k.h.kill(); this.shells.delete(a); }
  }

  private grow(a: Enemy): Shell {
    const s: Shell = { spikes: [], seen: 0 };
    for (let i = 0; i < SPIKES; i++) {
      const t = (i / SPIKES) * 6.283 + rand(-0.2, 0.2), r = a.radius * 0.75, tilt = rand(0.02, 0.3), x = Math.cos(t) * r, z = Math.sin(t) * r;
      const h = fxOf(this.ctx).spike(_p.set(a.pos.x + x, a.pos.y - 0.15, a.pos.z + z), _d.set(Math.cos(t) * tilt, 1, Math.sin(t) * tilt), { color: ELEMENT_COLOR.frost, length: a.height * rand(0.55, 1.1), width: a.radius * rand(0.8, 1.3), seconds: 2, rise: 0.1, fall: 0.1, glow: 0.7 });
      s.spikes.push({ h, x, z });
    }
    this.shells.set(a, s);
    return s;
  }
}
