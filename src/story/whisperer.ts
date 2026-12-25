import type { Ctx } from '../core/contract';
import type { UI } from '../ui/ui';
import { IORI_WHISPERS, WHISPERS, type WhisperId } from './script/whispers';
import type { Memory } from './types';

/** Seconds before the same kind of remark can come again. */
const REST: Partial<Record<WhisperId, number>> = { kill: 95, low: 60, idle: 75, night: 420, parry: 120, sanctuary: 300, shrine: 200, landmark: 90, dungeon: 60, level: 150, dread: 400 };
const URGENT: WhisperId[] = ['firstKill', 'firstRite', 'low', 'death', 'bossDeath'];

/** Decides when the voice in your chest has something to say, and keeps it from saying too much. */
export class Whisperer {
  private last = new Map<WhisperId, number>(); private used = new Map<WhisperId, number>();
  private quiet = 12; private still = 0; private x = 0; private z = 0; private night = false; private full = 0;
  constructor(private ctx: Ctx, private m: Memory) {}

  say(id: WhisperId, force = false) {
    const { ctx } = this, ui = ctx.ui as UI, after = this.m.has('turned'), lines = after ? IORI_WHISPERS[id] : WHISPERS[id];
    if (!lines || ui.speaking) return;
    if (!force && ((this.quiet > 0 && !URGENT.includes(id)) || ctx.time - (this.last.get(id) ?? -1e9) < (REST[id] ?? 0))) return;
    const n = this.used.get(id) ?? 0;
    this.last.set(id, ctx.time); this.used.set(id, n + 1);
    this.quiet = 22;
    ui.whisper(after ? 'Iori' : 'Vey', lines[n % lines.length]);
  }

  update(dt: number) {
    const { ctx } = this, p = ctx.player.pos, c = ctx.combat;
    this.quiet -= dt;
    const moved = Math.abs(p.x - this.x) + Math.abs(p.z - this.z) > 0.02;
    this.x = p.x; this.z = p.z;
    this.still = moved || c.inCombat ? 0 : this.still + dt;
    if (this.still > 40) { this.still = 0; this.say('idle'); }
    if (!c.dead && c.hp / c.maxHp < 0.25) this.say('low');
    if (ctx.sky.isNight !== this.night) { this.night = ctx.sky.isNight; if (this.night) this.say('night'); }
    this.full = c.dread >= c.maxDread && c.inCombat ? this.full + dt : 0;
    if (this.full > 25) { this.full = 0; this.say('dread'); }
  }
}
