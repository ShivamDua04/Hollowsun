import type { Ctx } from '../../core/contract';
import { elementColor, elementIcon } from '../../ui/icons';
import type { UI } from '../../ui/ui';
import { REACTION, REACTIONS, foundFlag } from './table';

export const found = (ctx: Ctx, id: string) => ctx.flags.has(foundFlag(id));
export const foundCount = (ctx: Ctx) => REACTIONS.reduce((n, r) => n + (found(ctx, r.id) ? 1 : 0), 0);

/** Names a reaction the first time it happens and writes it into the handbook. */
export class Discovery {
  constructor(private ctx: Ctx) { ctx.events.on('reaction', ({ id }) => this.saw(id)); }

  private saw(id: string) {
    const { ctx } = this, r = REACTION.get(id);
    if (!r || found(ctx, id)) return;
    const first = !foundCount(ctx);
    ctx.flags.add(foundFlag(id));
    (ctx.ui as UI).notice({ kind: `Reaction ${foundCount(ctx)} of ${REACTIONS.length}`, title: r.name, text: `${r.recipe}. ${r.text}`, icon: elementIcon(r.element), color: elementColor(r.element), seconds: 7 });
    ctx.audio.sfx('quest', { volume: 0.7 });
    ctx.slowmo(0.35, 0.35);
    if (first) ctx.ui.subtitle('Vey', 'Oh. Do that again.', 2.4);
  }
}
