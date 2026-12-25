import * as THREE from 'three';
import type { Ctx, Site } from '../core/contract';
import type { UI } from '../ui/ui';
import { floorNear } from './ground';
import { LESSONS, type LessonId } from './script/prologue';

const ORDER: LessonId[] = ['walk', 'cut', 'dodge', 'guard', 'rite', 'lantern'];
/** Someone who strays this far has decided they know how it works. */
const STRAYED = 130;

/** The walk from the grave to the lantern. Every lesson is a real fight; walking right up to the light skips the rest. */
export class Tutorial {
  private at = -1; private age = 0; private start: THREE.Vector3; private kills = 0; private casts = 0; private seen = 0; private wait = 0;
  private offs: (() => void)[];

  constructor(private ctx: Ctx, private home: Site) {
    this.start = ctx.player.pos.clone();
    this.offs = [ctx.events.on('kill', (e) => { if (e.byPlayer) this.kills++; }), ctx.events.on('cast', () => { this.casts++; })];
    this.next();
  }
  private get ui() { return this.ctx.ui as UI; }
  get strayed() { const p = this.ctx.player.pos; return Math.hypot(p.x - this.start.x, p.z - this.start.z); }

  get learned() { return ORDER[this.at] === 'lantern'; }

  stop() { this.offs.forEach((f) => f()); this.ui.teach(null); }

  private next() {
    this.at++; this.age = this.kills = this.casts = this.seen = 0; this.wait = 0.9;
    const id = ORDER[this.at], l = LESSONS[id];
    if (this.at) this.ui.hush(); // what matters now comes first
    for (const s of l.say) this.ui.whisper('Vey', s);
    this.ui.teach([...l.keys], l.text);
    if (id === 'cut' || id === 'dodge') this.send(1);
    if (id === 'guard' && !this.ctx.actors.hostiles('player', this.ctx.player.pos, 22).length) this.send(1);
    if (id === 'rite') { this.ctx.combat.dread = this.ctx.combat.maxDread; this.send(2); }
  }

  /** Brings the dead up the road, between the player and the light. */
  private send(n: number) {
    const { ctx } = this, p = ctx.player.pos, to = new THREE.Vector3(this.home.x - p.x, 0, this.home.z - p.z).normalize();
    for (let i = 0; i < n; i++) {
      const side = (i - (n - 1) / 2) * 4, x = Math.floor(p.x + to.x * 9 - to.z * side) + 0.5, z = Math.floor(p.z + to.z * 9 + to.x * side) + 0.5, y = floorNear(ctx.world, x, z, p.y);
      if (y !== null) ctx.actors.spawn('husk', new THREE.Vector3(x, y, z), { tier: 1 });
    }
  }

  update(dt: number) {
    const id = ORDER[this.at], now = this.ctx.hero.current, far = this.strayed;
    if (far > STRAYED) { this.ui.teach(null); return; }
    this.age += dt;
    if ((id === 'dodge' && (now === 'dash' || now === 'dashSlash')) || (id === 'guard' && (now === 'guard' || now === 'parry'))) this.seen += dt;
    if (id === 'lantern') return;
    const learned = { walk: far > 4.5 || this.age > 16, cut: this.kills > 0, dodge: this.seen > 0.12, guard: this.seen > 0.3, rite: this.casts > 0 }[id];
    if ((learned || this.age > 50) && (this.wait -= dt) <= 0) this.next();
  }
}
