import type { Ctx, SovereignId } from '../../core/contract';
import type { Story } from '../../story/story';
import { HERALDS, heraldSite } from './roster';

/** The order the courts fall in, near enough. Whoever stands on the next road is worth knowing about. */
const ORDER: readonly SovereignId[] = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil', 'vey'];

/**
 * Puts each Herald's court on the map once its road is the one ahead: when that Sovereign is being hunted, or
 * the one before has fallen. Vey says something the first time the player walks up to one.
 */
export class HeraldWatch {
  private clock = 0;
  constructor(private ctx: Ctx, private story: Story) {}

  update(dt: number) {
    if ((this.clock -= dt) > 0 || this.ctx.mode !== 'story') return;
    this.clock = 1;
    const { ctx, story } = this, p = ctx.player.pos, sites = ctx.world.gen.structures.heralds, turned = ctx.flags.has('turned');
    for (const h of HERALDS) {
      const site = sites.find((s) => s.id === heraldSite(h));
      if (!site) continue;
      const k = ORDER.indexOf(h.serves);
      const ahead = h.serves === 'vey' ? turned : story.known.includes(h.serves) || story.slain.size >= k;
      if (ahead) story.seen.add(site.id);
      const key = `herald:near:${h.id}`;
      if ((h.serves !== 'vey' || turned) && !ctx.flags.has(key) && Math.hypot(site.x - p.x, site.z - p.z) < site.radius + 24) { ctx.flags.add(key); ctx.ui.subtitle('Vey', h.vey, 5); }
    }
  }
}
