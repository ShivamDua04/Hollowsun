import type { Ctx, QuestView } from '../../core/contract';
import type { Story } from '../../story/story';
import { everythingPage } from './everything';
import { guidePages } from './guide';
import { binds } from '../../controls/keys';
import { button, el } from '../dom';

export class Journal {
  readonly root = el('div', 'journal'); private tab: 'quests' | 'guide' | 'index' | 'lore' = 'quests'; private pick = '';
  private story: Story;
  constructor(private ctx: Ctx) { this.story = ctx.story as Story; this.pick = this.story.trackedQuest?.id ?? ''; this.paint(); }

  private paint() {
    const s = this.story, tabs = el('div', 'subtabs', button(el('span', {}, 'What must be done'), this.tab === 'quests' ? 'on' : '', () => { this.tab = 'quests'; this.pick = s.trackedQuest?.id ?? ''; this.paint(); }), button(el('span', {}, 'How to survive'), this.tab === 'guide' ? 'on' : '', () => { this.tab = 'guide'; this.pick = ''; this.paint(); }), button(el('span', {}, 'Look it up'), this.tab === 'index' ? 'on' : '', () => { this.tab = 'index'; this.paint(); }), button(el('span', {}, `Things left behind  ${s.lore.length}/${s.loreTotal}`), this.tab === 'lore' ? 'on' : '', () => { this.tab = 'lore'; this.pick = s.lore.at(-1)?.id ?? ''; this.paint(); }));
    this.root.replaceChildren(tabs, ...(this.tab === 'quests' ? this.quests() : this.tab === 'guide' ? this.guide() : this.tab === 'index' ? [el('div', 'page-text guide index', el('h2', {}, 'Everything'), ...everythingPage(this.ctx))] : this.lore()));
  }

  private quests() {
    const s = this.story, all = s.quests.filter((q) => q.active || q.done), groups = new Map<string, QuestView[]>();
    for (const q of all.filter((x) => !x.done)) groups.set(q.chapter, [...(groups.get(q.chapter) ?? []), q]);
    const done = all.filter((q) => q.done).reverse(), q = all.find((x) => x.id === this.pick) ?? all.find((x) => !x.done);
    const row = (x: QuestView) => button([el('i', x.id === s.trackedQuest?.id ? 'tracked' : ''), el('span', {}, x.title)], `${x.done ? 'done ' : ''}${x === q ? 'on' : ''}`, () => { this.pick = x.id; this.paint(); });
    return [el('div', 'list', ...[...groups].flatMap(([c, list]) => [el('h4', {}, c), ...list.map(row)]), ...(done.length ? [el('h4', {}, 'Finished'), ...done.map(row)] : []), all.length ? null : el('p', 'empty', 'Nothing yet. Get up first.')),
      el('div', 'page-text', ...(q ? [el('small', {}, q.chapter), el('h2', {}, q.title), el('p', 'goal', q.done ? 'Done.' : binds.say(q.detail)), ...s.notes(q.id).map((t) => el('p', {}, t)),
        q.done ? null : q.id === s.trackedQuest?.id ? el('p', 'hint', 'You are following this. The crimson mark on the compass leads to it.') : button(el('span', {}, 'Follow this'), 'act', () => { s.track(q.id); this.paint(); })] : []))];
  }

  private guide() {
    const groups = guidePages(this.ctx, this.story.known), all = groups.flatMap((g) => g.pages), page = all.find((x) => x.title === this.pick) ?? all[0];
    return [el('div', 'list', ...groups.flatMap((g) => [el('h4', {}, g.name), ...g.pages.map((x) => button(el('span', {}, x.title), x === page ? 'on' : '', () => { this.pick = x.title; this.paint(); }))])),
      el('div', 'page-text guide', el('h2', {}, page.title), ...page.body())];
  }

  private lore() {
    const s = this.story, n = s.lore.find((x) => x.id === this.pick) ?? s.lore[0];
    return [el('div', 'list', ...s.lore.map((x) => button(el('span', {}, x.title), x === n ? 'on' : '', () => { this.pick = x.id; this.paint(); })), s.lore.length ? null : el('p', 'empty', 'Nothing found yet. The dead were careless with their letters.')),
      el('div', 'page-text letter', ...(n ? [el('h2', {}, n.title), ...n.text.split('\n').map((t) => el('p', {}, t)), el('small', {}, n.by)] : []))];
  }
}
