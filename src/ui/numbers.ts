import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Element } from '../core/contract';
import { calmMotion, el, hex } from './dom';

interface Num { el: HTMLElement; at: THREE.Vector3; age: number; life: number; dx: number; dy: number; big: number; live: boolean }
const POOL = 36;

/** Damage numbers: a hard punch, a short drift, gone. */
export class Numbers {
  private pool: Num[] = [];
  private next = 0;
  private v = new THREE.Vector3();
  constructor(private ctx: Ctx) {
    const root = document.getElementById('numbers')!;
    for (let i = 0; i < POOL; i++) {
      const e = el('b');
      root.append(e);
      this.pool.push({ el: e, at: new THREE.Vector3(), age: 0, life: 0, dx: 0, dy: 0, big: 1, live: false });
    }
  }

  add(at: THREE.Vector3, amount: number, o: { crit?: boolean; element?: Element; toPlayer?: boolean; text?: string } = {}) {
    if (!o.text && Math.round(amount) <= 0) return;
    const n = this.pool[this.next++ % POOL], side = this.next % 2 ? 1 : -1;
    n.at.copy(at); n.age = 0; n.live = true;
    n.life = o.crit || o.text ? 0.95 : 0.7;
    n.dx = side * (14 + Math.random() * 34); n.dy = -(34 + Math.random() * 34);
    n.big = (o.crit ? 1.55 : 1) * (o.text ? 1.1 : 0.9 + Math.min(0.6, amount / 160));
    n.el.textContent = o.text ?? String(Math.round(amount));
    n.el.className = `on${o.crit ? ' crit' : ''}${o.toPlayer ? ' hurt' : ''}${o.text ? ' word' : ''}`;
    n.el.style.color = o.toPlayer ? '#ff3a4c' : hex(ELEMENT_COLOR[o.element ?? 'steel']);
  }

  update(dt: number) {
    for (const n of this.pool) {
      if (!n.live) continue;
      n.age += dt;
      const t = n.age / n.life;
      this.v.copy(n.at).project(this.ctx.camera);
      if (t >= 1 || this.v.z > 1) { n.live = false; n.el.className = ''; continue; }
      const punch = calmMotion.matches ? 1 : 1 + 1.3 * Math.exp(-n.age * 22), ease = 1 - Math.pow(1 - Math.min(1, n.age / 0.35), 3);
      n.el.style.transform = `translate(${((this.v.x + 1) * 0.5 * innerWidth + n.dx * ease).toFixed(1)}px, ${((1 - this.v.y) * 0.5 * innerHeight + n.dy * ease + 26 * t * t).toFixed(1)}px) translate(-50%, -50%) rotate(-7deg) scale(${(n.big * punch).toFixed(2)})`;
      n.el.style.opacity = t > 0.6 ? ((1 - t) / 0.4).toFixed(2) : '1';
    }
  }
}
