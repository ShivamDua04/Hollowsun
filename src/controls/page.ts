import type { Settings } from '../settings';
import { button, el } from '../ui/dom';
import { ACTION, ACTIONS, GROUPS, SLOTS, type ActionId } from './actions';
import { binds, codeName, type Outcome } from './keys';

type Mode = 'keys' | 'pad';
interface Wait { id: ActionId; slot: number; mode: Mode; el: HTMLButtonElement }

/**
 * Settings > Controls: every action with its keys. Click a key, then press the new one. Esc cancels, Backspace clears.
 * A key taken from another action is swapped, and the line at the top says so.
 */
export class ControlsPage {
  private mode: Mode = 'keys';
  private wait: Wait | null = null;
  private grid = el('div', 'binds');
  private status = el('p', { class: 'bind-status', attr: { role: 'status', 'aria-live': 'polite' } });
  private tabs: HTMLButtonElement[];
  private moved: ActionId | null = null;

  constructor(root: HTMLElement, private settings: Settings, private changed: () => void, back: HTMLElement) {
    const tab = (m: Mode, label: string) => button(el('span', {}, label), 'mode-tab', () => { this.cancel(); this.mode = m; this.paint(); });
    this.tabs = [tab('keys', 'Keyboard and mouse'), tab('pad', 'Controller')];
    const toggle = (label: string, key: 'invertY' | 'aimAssist', hint: string) => {
      const b = el('button', { class: 'row switch', attr: { type: 'button', role: 'switch', 'aria-checked': String(settings[key]) } }, el('span', {}, label), el('small', {}, hint), el('b', {}, settings[key] ? 'On' : 'Off'));
      b.onclick = () => { settings[key] = !settings[key]; b.setAttribute('aria-checked', String(settings[key])); b.lastElementChild!.textContent = settings[key] ? 'On' : 'Off'; changed(); };
      return b;
    };
    root.append(
      el('div', 'bind-head', el('div', 'bind-tabs', ...this.tabs), this.status),
      el('div', 'bind-options', toggle('Invert look', 'invertY', 'Up looks down, for mouse and stick'), toggle('Aim help', 'aimAssist', 'A stick turns slower over an enemy. It never aims for you')),
      this.grid,
      el('p', 'hint', 'Esc always pauses and backs out. The mouse wheel changes slot. Lock on, then guard and dodge: no key is too far once you have it.'),
      el('div', 'pair', button(el('span', {}, 'Reset to defaults'), 'act', () => { this.cancel(); binds.reset(); this.store(); this.say({ ok: true, note: 'Every key is back where it started.' }); this.paint(); }), back),
    );
    // Capture phase on the window: while waiting, the key must reach nothing else.
    addEventListener('keydown', (e) => this.key(e), true);
    addEventListener('mousedown', (e) => this.mouse(e), true);
    binds.watch(() => { if (!this.wait) this.paint(); });
    this.paint();
  }

  /** Called when the page is left. */
  cancel() {
    if (!this.wait) return;
    this.wait = null; binds.listening = null; binds.waiting = false;
    this.paint();
  }

  private paint() {
    for (const t of this.tabs) t.setAttribute('aria-pressed', String(t.textContent === (this.mode === 'keys' ? 'Keyboard and mouse' : 'Controller')));
    this.grid.replaceChildren(...GROUPS.map((g) => el('section', {}, el('h3', {}, g), ...ACTIONS.filter((a) => a.group === g).map((a) => this.row(a.id)))));
  }

  private row(id: ActionId) {
    const a = ACTION[id], cells: HTMLElement[] = [];
    if (this.mode === 'keys') {
      const have = binds.keys[id], n = Math.max(2, a.keys.length);
      // Every row has the same columns, so keys line up; a third is offered only where a default uses one.
      for (let i = 0; i < SLOTS; i++) cells.push(i < n ? this.slot(id, i, 'keys', have[i] ?? '') : el('span', 'bind none'));
    } else cells.push(a.pad === 'Stick' ? el('span', 'bind fixed', 'Left stick') : this.slot(id, 0, 'pad', binds.pad[id]));
    return el('div', { class: `bind-row${this.moved === id ? ' moved' : ''}`, data: { action: id } }, el('span', {}, a.name), el('div', 'bind-keys', ...cells));
  }

  private slot(id: ActionId, slot: number, mode: Mode, code: string) {
    const b = button(code ? codeName(code) : '—', `bind${code ? '' : ' empty'}`, () => this.listen({ id, slot, mode, el: b }), { 'aria-label': `${ACTION[id].name}, ${mode === 'pad' ? 'controller' : 'key'} ${slot + 1}: ${code ? codeName(code) : 'none'}. Press to change` });
    b.dataset.slot = String(slot);
    return b;
  }

  private listen(w: Wait) {
    this.cancel();
    this.wait = w;
    w.el.textContent = 'Press…'; w.el.classList.add('waiting');
    this.status.textContent = w.mode === 'pad'
      ? `Press a button for ${ACTION[w.id].name}. Hold LT first for a pair. Esc cancels.`
      : `Press a key or mouse button for ${ACTION[w.id].name}. Esc cancels${w.slot > 0 ? ', Backspace clears it' : ''}.`;
    this.status.className = 'bind-status';
    binds.waiting = true;
    binds.listening = w.mode === 'pad' ? (code) => { this.done(binds.bindPad(w.id, code)); return true; } : null;
    // The click that opened the wait must not count as the answer.
    if (w.mode === 'keys') this.armed = performance.now();
  }
  private armed = 0;

  private key(e: KeyboardEvent) {
    const w = this.wait;
    if (!w) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') { this.status.textContent = 'Nothing changed.'; this.cancel(); return; }
    if (w.mode === 'pad') return;
    if (e.code === 'Backspace' || e.code === 'Delete') { this.done(binds.clear(w.id, w.slot)); return; }
    this.done(binds.bind(w.id, w.slot, e.code));
  }

  private mouse(e: MouseEvent) {
    const w = this.wait;
    if (!w || w.mode === 'pad' || performance.now() - this.armed < 120) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // The click that follows must not press whatever is under the pointer.
    addEventListener('click', (c) => { c.preventDefault(); c.stopImmediatePropagation(); }, { capture: true, once: true });
    this.done(binds.bind(w.id, w.slot, `Mouse${e.button === 0 && e.ctrlKey ? 2 : e.button}`));
  }

  private done(r: Outcome) {
    const w = this.wait!;
    this.wait = null; binds.listening = null; binds.waiting = false;
    this.say(r);
    if (r.ok) { this.store(); this.moved = r.other ?? null; }
    this.paint();
    this.moved = null;
    this.grid.querySelector<HTMLElement>(`[data-action=${w.id}] [data-slot="${w.slot}"]`)?.focus({ preventScroll: true });
  }

  private say(r: Outcome) {
    this.status.textContent = r.ok ? r.note : r.why;
    this.status.className = `bind-status ${r.ok ? 'ok' : 'refused'}`;
  }

  private store() {
    const s = binds.save();
    this.settings.keys = s.keys; this.settings.pad = s.pad;
    this.changed();
  }
}
