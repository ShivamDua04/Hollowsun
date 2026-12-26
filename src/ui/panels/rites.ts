import { ELEMENTS, SOVEREIGNS, type Ctx, type Element, type RiteDef, type RiteSlot } from '../../core/contract';
import { button, el } from '../dom';
import { SLOT_KEYS } from '../hud';
import { binds, kbd } from '../../controls/keys';
import { elementColor, elementIcon, riteIcon } from '../icons';

const SCHOOL: Record<Element, [name: string, line: string]> = {
  steel: ['Steel', 'What you were buried with.'], cleave: ['Cleave', 'Everything is already in two pieces. You only show it where.'], storm: ['Storm', 'The sky keeps its promises, eventually, all at once.'],
  ember: ['Ember', 'Warmth, taken too far.'], frost: ['Frost', 'A silence you can hold in your hand.'], void: ['Void', 'What was there before anything had a name.'], blood: ['Blood', 'Vey\'s own. Do not ask who taught Vey.'],
};

export class RitesPanel {
  readonly root = el('div', 'rites-panel');
  private school: Element; private pick: RiteDef | null = null;

  constructor(private ctx: Ctx) {
    const first = ctx.rites.defs.find((d) => ctx.rites.equipped.includes(d.id));
    this.school = first?.school ?? ctx.rites.defs[0]?.school ?? 'cleave';
    this.pick = first ?? null;
    this.root.addEventListener('keydown', (e) => { const a = binds.action(e.code), slot = SLOT_KEYS.find(([, k]) => k === a)?.[0]; if (slot !== undefined && this.pick) { this.bind(slot); e.stopPropagation(); } });
    this.paint();
  }

  private bind(slot: RiteSlot) {
    const d = this.pick, r = this.ctx.rites;
    if (!d || !r.known.has(d.id) || (slot === 'domain') !== !!d.domain) { this.ctx.audio.sfx('denied'); return; }
    // The same rite never sits in two slots.
    if (slot !== 'domain') { const old = r.equipped.indexOf(d.id); if (old >= 0 && old !== slot) r.equipped[old] = r.equipped[slot]; }
    r.equip(d.id, slot);
    this.ctx.audio.sfx('equip');
    this.paint(true);
  }

  private paint(keep = false) {
    const { rites, rpg } = this.ctx, focus = keep ? (document.activeElement as HTMLElement | null)?.dataset.id : null;
    const defs = rites.defs.filter((d) => d.school === this.school), d = this.pick ?? defs[0] ?? null;
    this.pick = d;
    this.root.style.setProperty('--accent', elementColor(this.school));
    const schools = ELEMENTS.filter((e) => rites.defs.some((x) => x.school === e));
    const tabs = el('div', 'schools', ...schools.map((e) => { const n = rites.defs.filter((x) => x.school === e), b = button([el('i', { html: elementIcon(e) }), el('span', {}, SCHOOL[e][0]), el('small', {}, `${n.filter((x) => rites.known.has(x.id)).length}/${n.length}`)], e === this.school ? 'on' : '', () => { this.school = e; this.pick = null; this.paint(); }); b.style.setProperty('--accent', elementColor(e)); return b; }));
    const hint = (r: RiteDef) => {
      const u = r.unlock, parts: string[] = [];
      if (u.sovereign && !rites.known.has(r.id)) parts.push(`Take it from ${SOVEREIGNS[u.sovereign].name}`);
      if (u.level && rpg.level < u.level) parts.push(`Reach level ${u.level}`);
      return parts.join(', ') || 'Not yet yours';
    };
    const slotOf = (r: RiteDef) => SLOT_KEYS.find(([s]) => (s === 'domain' ? rites.domainRite : rites.equipped[s]) === r.id)?.[1];
    const list = el('div', 'rite-list', ...defs.map((r) => {
      const known = rites.known.has(r.id), at = slotOf(r);
      const b = button([el('i', { class: 'gem', html: riteIcon(r, rites.defs) }), el('div', {}, el('h4', {}, r.name), el('small', {}, known ? (r.domain ? 'Domain' : r.input === 'hold' ? 'Hold to charge' : 'Instant') : hint(r))), at ? kbd(at) : null], `${known ? '' : 'locked '}${r === d ? 'on' : ''}`, () => { this.pick = r; this.paint(true); }, { 'data-id': r.id });
      b.addEventListener('focus', () => { if (this.pick !== r) { this.pick = r; this.paint(true); } });
      return b;
    }));
    const known = !!d && rites.known.has(d.id);
    const detail = el('div', 'rite-detail', ...(d ? [el('div', { class: `big${known ? '' : ' locked'}`, html: riteIcon(d, rites.defs) }), el('h3', {}, d.name), el('p', {}, d.description),
      el('dl', {}, el('div', {}, el('dt', {}, 'Dread'), el('dd', {}, String(d.cost))), el('div', {}, el('dt', {}, 'Rest'), el('dd', {}, `${d.cooldown} s`)), el('div', {}, el('dt', {}, 'Cast'), el('dd', {}, d.input === 'hold' ? 'Hold' : 'Tap'))),
      el('p', 'hint', known ? (d.domain ? `Press ${binds.label('domain')} to make this your Domain.` : `Press ${binds.label('rite1')}, ${binds.label('rite2')}, ${binds.label('rite3')} or ${binds.label('rite4')} to give it a key.`) : `${hint(d)}.`)] : [el('p', 'empty', 'Nothing here.')]));
    const slots = el('div', 'rite-slots', ...SLOT_KEYS.map(([slot, key]) => {
      const id = slot === 'domain' ? rites.domainRite : rites.equipped[slot], r = rites.defs.find((x) => x.id === id);
      const b = button([el('i', { class: 'gem', html: r ? riteIcon(r, rites.defs) : '' }), kbd(key), el('span', {}, r?.name ?? 'Empty')], slot === 'domain' ? 'domain' : '', () => this.bind(slot));
      b.style.setProperty('--accent', r ? elementColor(r.school) : '#4a424c');
      return b;
    }));
    this.root.replaceChildren(tabs, el('div', 'rite-main', el('p', 'motto', SCHOOL[this.school][1]), list), detail, slots);
    if (focus) this.root.querySelector<HTMLElement>(`[data-id="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
}
