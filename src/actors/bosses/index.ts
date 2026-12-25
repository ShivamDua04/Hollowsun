import type { Ctx, Site, SovereignId } from '../../core/contract';
import { SOVEREIGNS } from '../../core/contract';
import { chunkKey } from '../../world';
import { registerActor } from '../system';
import { Duel } from './duel';
import { Goroth } from './goroth';
import { Echo, Kagerou } from './kagerou';
import { Nihil } from './nihil';
import { Raijuna, Rod } from './raijuna';
import { Shiora, Understudy } from './shiora';
import { Vey } from './vey';

registerActor('kagerou', (ctx, at) => new Kagerou(ctx, at));
registerActor('kagerou-echo', (ctx, at) => new Echo(ctx, at));
registerActor('raijuna', (ctx, at) => new Raijuna(ctx, at));
registerActor('raijuna-rod', (ctx, at) => new Rod(ctx, at));
registerActor('goroth', (ctx, at) => new Goroth(ctx, at));
registerActor('shiora', (ctx, at) => new Shiora(ctx, at));
registerActor('shiora-understudy', (ctx, at) => new Understudy(ctx, at));
registerActor('nihil', (ctx, at) => new Nihil(ctx, at));
registerActor('vey', (ctx, at) => new Vey(ctx, at));

const FIVE: SovereignId[] = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil'];

/** Starts and ends Sovereign fights when the player enters an arena. */
export class Encounters {
  private duel: Duel | null = null;
  private clock = 0;
  private warned = false;

  constructor(private ctx: Ctx) { if (ctx.mode === 'story') this.healOldScars(); }

  update(dt: number) {
    if (this.ctx.mode === 'builder' || dt <= 0) return;
    if (this.duel) {
      this.duel.update(dt);
      if (this.duel.state === 'over') this.duel = null;
    }
    if ((this.clock -= dt) > 0) return;
    this.clock = 0.2;
    if (!this.duel || this.duel.state === 'waiting') this.look();
  }

  /** Test hook: starts the given Sovereign at a phase right away, in front of the player if the world has no arena for it. */
  challenge(id: SovereignId, phase = 1, quick = true): Duel {
    this.duel?.end();
    const { pos, yaw } = this.ctx.player, ahead = { x: Math.floor(pos.x - Math.sin(yaw) * 22), y: Math.floor(pos.y), z: Math.floor(pos.z - Math.cos(yaw) * 22) };
    const site = this.arenas.find((s) => s.sovereign === id || s.id === `arena-${id}`) ?? { id: `arena-${id}`, kind: 'arena', name: id, ...ahead, radius: 30, tier: 1 } satisfies Site;
    this.duel = new Duel(this.ctx, site);
    this.duel.start(phase, quick);
    return this.duel;
  }

  private get arenas(): readonly Site[] { return this.ctx.world.gen.structures.major.filter((s) => s.kind === 'arena'); }
  private slain(id: SovereignId) { return this.ctx.flags.has(`slain:${id}`) || this.ctx.story.slain.has(id); }

  private look() {
    const { ctx } = this, p = ctx.player.pos;
    if (this.duel) {
      const s = this.duel.site, d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d > s.radius + 60) { this.duel.end(); this.duel = null; return; }
      if (!ctx.combat.dead && d < Math.min(s.radius, 30) * 0.72 && Math.abs(p.y - this.duel.boss.arena.centre.y) < 7) this.duel.start();
      return;
    }
    const site = this.arenas.find((s) => Math.hypot(p.x - s.x, p.z - s.z) < s.radius + 45);
    if (!site) { this.warned = false; return; }
    const id = site.sovereign ?? (site.id.slice(6) as SovereignId);
    if (!(id in SOVEREIGNS) || this.slain(id)) return;
    if (id === 'vey' && !FIVE.every((s) => this.slain(s))) {
      if (!this.warned && Math.hypot(p.x - site.x, p.z - site.z) < site.radius) {
        this.warned = true;
        const left = FIVE.filter((s) => !this.slain(s)).length;
        ctx.ui.banner({ title: 'The Black Meridian', subtitle: `Sealed. ${['No', 'One shard still burns', 'Two shards still burn', 'Three shards still burn', 'Four shards still burn', 'Five shards still burn'][left]} in the dark.`, kind: 'place', seconds: 4 });
        ctx.audio.sfx('denied');
      }
      return;
    }
    if (ctx.world.progress(site.x, site.z, 1) >= 1) this.duel = new Duel(ctx, site);
  }

  /** If the game was closed in the middle of a duel, its craters were saved. Arenas are protected, so any edit there is one of ours. */
  private healOldScars() {
    const { edits, gen } = this.ctx.world;
    for (const s of this.arenas) {
      for (let cz = (s.z - s.radius) >> 4; cz <= (s.z + s.radius) >> 4; cz++) for (let cx = (s.x - s.radius) >> 4; cx <= (s.x + s.radius) >> 4; cx++) {
        const e = edits.get(chunkKey(cx, cz));
        if (!e) continue;
        for (const i of e.keys()) if (gen.structures.isProtected(cx * 16 + (i & 15), i >> 8, cz * 16 + ((i >> 4) & 15))) e.delete(i);
      }
    }
  }
}
