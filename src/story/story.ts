import type { Ctx, QuestView, SovereignId, StoryApi } from '../core/contract';

/** STUB. Owned by the story and UI agent. */
export class Story implements StoryApi {
  chapter = 0; readonly quests: QuestView[] = []; readonly slain = new Set<SovereignId>();
  constructor(private ctx: Ctx) { ctx.events.on('sovereignSlain', (e) => { this.slain.add(e.id); ctx.sky.shards = [...this.slain].filter((s) => s !== 'vey').length; }); }
  begin(fresh: boolean) { if (fresh) this.ctx.ui.subtitle('???', 'Wake up. You have been dead for ninety-nine days.', 6); }
  update(_dt: number) {}
  serialize() { return { chapter: this.chapter, slain: [...this.slain] }; }
  restore(d: unknown) { const s = d as { chapter: number; slain: SovereignId[] }; this.chapter = s.chapter; s.slain.forEach((x) => this.slain.add(x)); this.ctx.sky.shards = s.slain.filter((x) => x !== 'vey').length; }
}
