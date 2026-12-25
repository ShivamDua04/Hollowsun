import { $, calmMotion } from './dom';

interface Ember { x: number; y: number; vx: number; vy: number; r: number; life: number; age: number; ink: boolean }

/** Embers and flakes of ink drifting over the menus. */
export class Embers {
  private c = $<HTMLCanvasElement>('embers'); private x = this.c.getContext('2d')!; private list: Ember[] = []; private time = 0; private blank = true;

  update(dt: number, on: boolean, rate = 1) {
    if (!on || calmMotion.matches) { if (!this.blank) { this.x.clearRect(0, 0, this.c.width, this.c.height); this.list = []; this.blank = true; } return; }
    const W = innerWidth, H = innerHeight;
    if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H; }
    this.blank = false;
    this.time += dt;
    if (this.list.length < 70 * rate && Math.random() < dt * 26 * rate) {
      const ink = Math.random() < 0.3;
      this.list.push({ x: Math.random() * W * 1.1 - W * 0.1, y: H + 12, vx: 8 + Math.random() * 26, vy: -(24 + Math.random() * 70) * (H / 800), r: (ink ? 1.6 + Math.random() * 3.4 : 0.7 + Math.random() * 1.7) * (H / 800), life: 7 + Math.random() * 8, age: 0, ink });
    }
    const x = this.x;
    x.clearRect(0, 0, W, H);
    this.list = this.list.filter((e) => (e.age += dt) < e.life && e.y > -20);
    for (const e of this.list) {
      e.x += (e.vx + Math.sin(this.time * 0.9 + e.life * 9) * 22) * dt; e.y += e.vy * dt;
      const t = e.age / e.life, a = Math.min(1, t * 6) * (1 - t);
      x.globalAlpha = e.ink ? a * 0.8 : a * (0.7 + 0.3 * Math.sin(this.time * 9 + e.life * 30));
      x.fillStyle = e.ink ? '#050307' : t < 0.4 ? '#ff6a4d' : '#e3122c';
      x.save(); x.translate(e.x, e.y); x.rotate(this.time * (e.ink ? 0.8 : 0.3) + e.life);
      x.fillRect(-e.r, -e.r * 0.55, e.r * 2, e.r * 1.1);
      if (!e.ink) { x.globalAlpha *= 0.22; x.fillRect(-e.r * 2.6, -e.r * 2.6, e.r * 5.2, e.r * 5.2); }
      x.restore();
    }
    x.globalAlpha = 1;
  }
}
