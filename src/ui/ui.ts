import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Element, type GameMode, type Line, type PanelId, type Screen, type UiApi, type UiHooks } from '../core/contract';
import { BLOCKS } from '../blocks';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** STUB: plain but complete enough to play. Owned by the story and UI agent, including index.html and style.css. */
export class UI implements UiApi {
  screen: Screen = 'title';
  private sig = '';
  private talk: { lines: Line[]; i: number; done?: (c: number) => void } | null = null;
  constructor(private ctx: Ctx, private hooks: UiHooks) {
    $('play').onclick = () => hooks.play(); $('capture').onclick = () => hooks.play(); $('quit').onclick = () => hooks.quit(); $('respawn').onclick = () => hooks.respawn();
    for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => { $('menu').dataset.panel = b.dataset.open!; };
    $('create').onclick = () => hooks.newWorld({ seed: $<HTMLInputElement>('seed').value.trim(), mode: $<HTMLSelectElement>('mode').value as GameMode });
    document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) ctx.audio.sfx('click'); });
    $('talk').onclick = () => this.advance(0);
    const s = ctx.settings;
    for (const [label, key, min, max] of [['View distance', 'distance', 4, 16], ['Field of view', 'fov', 60, 100], ['Look speed', 'sensitivity', 10, 150], ['Sound', 'volume', 0, 100], ['Music', 'music', 0, 100]] as const) {
      const l = document.createElement('label');
      l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" value="${s[key]}">`;
      l.querySelector('input')!.oninput = (e) => { s[key] = +(e.target as HTMLInputElement).value; hooks.settingsChanged(); };
      $('options').append(l);
    }
  }
  show(s: Screen) {
    this.screen = s; document.body.dataset.screen = s === 'panel' ? 'inventory' : s;
    if (s === 'title' || s === 'pause') $('menu').dataset.panel = 'main';
    $('headline').textContent = s === 'pause' ? 'Paused' : 'HOLLOWSUN'; $('respawn').hidden = s !== 'dead'; $('talk').hidden = s !== 'dialogue';
  }
  open(_p: PanelId) {
    const box = $('blocks'); box.replaceChildren();
    if (this.ctx.mode === 'builder') for (const b of BLOCKS) if (b?.category) box.append(this.slot(`block:${b.id}`, () => { this.ctx.rpg.slots[this.ctx.rpg.selected] = { id: `block:${b.id}`, count: 99 }; }));
    else this.ctx.rpg.slots.forEach((s) => s && box.append(this.slot(s.id, () => {})));
    this.show('panel');
  }
  closePanel() { this.hooks.play(); }
  private slot(id: string, fn: () => void) { const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<img src="${this.ctx.rpg.icon(id)}" alt="">`; d.onclick = fn; return d; }
  banner(o: { title: string; subtitle?: string; seconds?: number }) { $('banner').textContent = o.title + (o.subtitle ? ` — ${o.subtitle}` : ''); setTimeout(() => { $('banner').textContent = ''; }, (o.seconds ?? 3) * 1000); }
  dialogue(lines: Line[], done?: (c: number) => void) { this.talk = { lines, i: 0, done }; this.show('dialogue'); this.line(); }
  private line() {
    const l = this.talk!.lines[this.talk!.i]; $('talk').textContent = `${l.who}: ${l.text}`;
    l.choices?.forEach((c, i) => { const b = document.createElement('button'); b.textContent = c; b.onclick = (e) => { e.stopPropagation(); this.advance(i); }; $('talk').append(b); });
  }
  private advance(choice: number) { const t = this.talk; if (!t) return; if (++t.i < t.lines.length) return this.line(); this.talk = null; this.hooks.play(); t.done?.(choice); }
  subtitle(who: string, text: string, seconds = 4) { $('subtitle').textContent = `${who}: ${text}`; setTimeout(() => { $('subtitle').textContent = ''; }, seconds * 1000); }
  toast(text: string) { const t = $('toast'); t.textContent = text; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1800); }
  boss(b: { name: string; title: string; hp: number } | null) { $('bossbar').hidden = !b; if (b) { $('bossbar').querySelector('b')!.textContent = `${b.name}, ${b.title}`; $('bossbar').style.setProperty('--v', String(b.hp)); } }
  damage(at: THREE.Vector3, amount: number, o: { element?: Element; text?: string } = {}) {
    const p = at.clone().project(this.ctx.camera); if (p.z > 1) return;
    const b = document.createElement('b'); b.textContent = o.text ?? String(amount); b.style.cssText = `left:${(p.x + 1) * 50}%;top:${(1 - p.y) * 50}%;color:#${ELEMENT_COLOR[o.element ?? 'steel'].toString(16).padStart(6, '0')}`;
    $('numbers').append(b); setTimeout(() => b.remove(), 700);
  }
  prompt(t: string | null) { $('prompt').textContent = t ?? ''; }
  setReady(v: number, save: boolean) { const b = $<HTMLButtonElement>('play'); b.disabled = v < 1; b.textContent = v < 1 ? `Building world ${Math.floor(v * 100)}%` : this.screen === 'pause' ? 'Resume' : save ? 'Continue' : 'Play'; }
  capture(on: boolean) { $('capture').hidden = !on; }
  debug(t: string | null) { $('debug').hidden = t === null; $('debug').textContent = t ?? ''; }
  update(_dt: number) {
    const c = this.ctx.combat, r = this.ctx.rpg;
    $('hp').style.setProperty('--v', String(c.hp / c.maxHp)); $('dread').style.setProperty('--v', String(c.dread / c.maxDread)); $('stamina').style.setProperty('--v', String(c.stamina / c.maxStamina));
    const sig = r.selected + r.slots.slice(0, 9).map((s) => s && s.id + s.count).join();
    if (sig === this.sig) return;
    this.sig = sig;
    for (const h of [$('hotbar'), $('invbar')]) h.replaceChildren(...r.slots.slice(0, 9).map((s, i) => { const d = s ? this.slot(s.id, () => r.select(i)) : Object.assign(document.createElement('div'), { className: 'slot' }); d.classList.toggle('on', i === r.selected); d.insertAdjacentHTML('beforeend', `<kbd>${s && s.count > 1 ? s.count : i + 1}</kbd>`); return d; }));
  }
}
