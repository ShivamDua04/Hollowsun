import type { Ctx, SkillDef } from '../../core/contract';
import { button, el } from '../dom';

/** Skills grouped by the root each one grows from. Loose skills join the shortest branch. */
function branches(all: readonly SkillDef[]): SkillDef[][] {
  const by = new Map(all.map((s) => [s.id, s]));
  const root = (s: SkillDef): string => { let r = s; for (let i = 0; i < 20 && r.needs && by.has(r.needs); i++) r = by.get(r.needs)!; return r.id; };
  const groups = new Map<string, SkillDef[]>();
  for (const s of all) { const r = root(s); groups.set(r, [...(groups.get(r) ?? []), s]); }
  const list = [...groups.values()].sort((a, b) => b.length - a.length), out = list.slice(0, 3);
  for (const g of list.slice(3)) out.sort((a, b) => a.length - b.length)[0].push(...g);
  return out.sort((a, b) => all.indexOf(a[0]) - all.indexOf(b[0]));
}
const TITLES = ['The blade', 'The flame', 'The body'];
const depth = (s: SkillDef, all: readonly SkillDef[]): number => { const up = all.find((x) => x.id === s.needs); return up ? 1 + depth(up, all) : 0; };

export class SkillsPanel {
  readonly root = el('div', 'skills-panel'); private pick = '';
  constructor(private ctx: Ctx) { this.pick = ctx.rpg.skills[0]?.id ?? ''; this.paint(); }

  private paint(focus = false) {
    const r = this.ctx.rpg, d = r.skills.find((s) => s.id === this.pick);
    const cols = branches(r.skills).map((g, i) => el('div', 'branch', el('h3', {}, TITLES[i]), ...g.sort((a, b) => depth(a, r.skills) - depth(b, r.skills)).map((s) => {
      const rank = r.rank(s.id), open = !s.needs || r.rank(s.needs) > 0;
      const b = button([el('div', 'ranks', ...Array.from({ length: s.max }, (_, k) => el('i', k < rank ? 'on' : ''))), el('span', {}, s.name)], `skill${rank ? ' has' : ''}${open ? '' : ' locked'}${rank >= s.max ? ' full' : ''}${s.id === this.pick ? ' on' : ''}`, () => { if (this.pick === s.id && focus !== null) this.learn(s); else { this.pick = s.id; this.paint(true); } }, { 'data-id': s.id });
      return b;
    })));
    let side = el('div', 'skill-detail', el('p', 'empty', 'Nothing to learn yet.'));
    if (d) {
      const rank = r.rank(d.id), full = rank >= d.max, need = d.needs && r.rank(d.needs) <= 0 ? r.skills.find((s) => s.id === d.needs)?.name : null, cost = full ? 0 : d.cost(rank);
      side = el('div', 'skill-detail', el('h3', {}, d.name), el('small', {}, `Rank ${rank} of ${d.max}`), el('p', {}, d.description),
        full ? el('p', 'hint', 'Learned by heart. Or whatever you have instead.') : need ? el('p', 'hint', `Learn ${need} first.`) : button(el('span', {}, `Learn for ${cost} ${cost === 1 ? 'point' : 'points'}`), `act${r.skillPoints >= cost ? '' : ' off'}`, () => this.learn(d)));
    }
    this.root.replaceChildren(el('div', 'tree', ...cols), el('div', 'aside', el('div', 'points', el('b', {}, String(r.skillPoints)), el('span', {}, r.skillPoints === 1 ? 'point to spend' : 'points to spend')), side));
    if (focus) this.root.querySelector<HTMLElement>(`[data-id="${CSS.escape(this.pick)}"]`)?.focus({ preventScroll: true });
  }
  private learn(s: SkillDef) {
    const ok = this.ctx.rpg.learnSkill(s.id);
    this.ctx.audio.sfx(ok ? 'levelUp' : 'denied');
    if (ok) this.paint(true);
  }
}
