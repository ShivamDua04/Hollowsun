import { SOVEREIGNS, type Ctx, type UiApi } from '../core/contract';
import { brushWord } from './brush';
import { $, calmMotion, el, live } from './dom';
import { accentOf, portraitKey } from './portraits';

type BannerOptions = Parameters<UiApi['banner']>[0];
const LENGTH: Record<BannerOptions['kind'], number> = { sovereign: 4.6, place: 3.4, victory: 5, chapter: 4.8, death: 4 };

/** Big painted words across the screen. One at a time, in order. */
export class Banner {
  private box = live($('banner')); private queue: BannerOptions[] = []; private left = 0; private leaving = false; private kind: BannerOptions['kind'] | null = null;

  show(o: BannerOptions) {
    // Arriving somewhere is never worth waiting for, and a Sovereign waits for nobody.
    if (o.kind === 'place' && (this.left > 0 || this.queue.length)) return;
    if (o.kind === 'sovereign' || this.kind === 'place') { this.queue = [o]; this.left = 0; } else this.queue.push(o);
  }

  /** True while large words are up, so that smaller news can wait. */
  get loud() { return this.left > 0; }

  update(dt: number) {
    if (this.left > 0) {
      this.left -= dt;
      if (this.left < 0.6 && !this.leaving) { this.leaving = true; this.box.toggle('out', true); }
      if (this.left > 0) return;
      this.box.el.replaceChildren(); this.kind = null;
      this.box.toggle('on', false);
    }
    const o = this.queue.shift();
    if (!o) return;
    const crimson = o.kind === 'sovereign' || o.kind === 'death', boss = Object.values(SOVEREIGNS).find((s) => s.name.toLowerCase() === o.title.toLowerCase());
    const size = o.kind === 'place' ? 46 : o.title.length > 16 ? 58 : o.kind === 'sovereign' ? 104 : 78;
    const accent = boss ? accentOf(boss.name) : o.kind === 'victory' ? '#ffcf6b' : '#e3122c';
    this.kind = o.kind;
    this.left = o.seconds ?? LENGTH[o.kind]; this.leaving = false;
    this.box.toggle('out', false);
    this.box.el.style.setProperty('--accent', accent);
    this.box.el.dataset.kind = o.kind;
    this.box.el.replaceChildren(el('i', 'swath'), el('div', 'word', brushWord(o.title, size, { color: crimson && !boss ? '#e3122c' : '#f1e8d6', dry: 0.45 })), el('p', {}, o.subtitle ?? ''));
    this.box.toggle('on', true);
    if (!calmMotion.matches) this.box.kick('enter');
  }
}

interface Voice { who: string; text: string; seconds: number; polite: boolean }

/** Voices during play. A Sovereign mid-fight cuts straight through idle chatter; chatter waits its turn. */
export class Subtitles {
  private box = live($('subtitle')); private queue: Voice[] = []; private left = 0; private polite = false;
  constructor(private ctx: Ctx) {}
  get busy() { return this.left > 0 || this.queue.length > 0; }

  say(who: string, text: string, seconds = 1.6 + text.length * 0.052) {
    this.queue = this.queue.filter((v) => !v.polite).slice(-1);
    this.queue.push({ who, text, seconds, polite: false });
    if (this.polite) this.left = Math.min(this.left, 0.01);
  }
  whisper(who: string, text: string, seconds = 1.8 + text.length * 0.055) { if (this.queue.length < 7) this.queue.push({ who, text, seconds, polite: true }); }
  clear() { this.queue = []; this.left = Math.min(this.left, 0.01); }

  update(dt: number) {
    if (this.left > 0) { this.left -= dt; if (this.left < 0.25) this.box.toggle('on', false); if (this.left > -0.1) return; }
    const s = this.queue.shift();
    if (!s) return;
    this.left = s.seconds; this.polite = s.polite;
    this.box.el.style.setProperty('--accent', accentOf(s.who));
    this.box.toggle('vey', ['vey', 'voice'].includes(portraitKey(s.who) ?? ''));
    this.box.el.replaceChildren(...(s.who ? [el('b', {}, s.who)] : []), el('p', {}, s.text));
    this.box.toggle('on', true);
    this.ctx.audio.sfx(portraitKey(s.who) === 'vey' || s.who === '???' ? 'whisper' : 'talk', { volume: 0.5 });
  }
}

/** Short messages, at most three on screen. */
export class Toasts {
  private items: { el: HTMLElement; left: number }[] = [];
  add(text: string) {
    if (this.items.some((t) => t.el.textContent === text)) return;
    const e = el('div', 'note', text);
    $('toast').append(e);
    this.items.push({ el: e, left: 2.8 });
    if (this.items.length > 3) this.items.shift()!.el.remove();
  }
  update(dt: number) {
    for (const t of this.items) { t.left -= dt; t.el.classList.toggle('out', t.left < 0.3); if (t.left <= 0) t.el.remove(); }
    if (this.items.some((t) => t.left <= 0)) this.items = this.items.filter((t) => t.left > 0);
  }
}

export interface Notice { kind: string; title: string; text?: string; icon?: string; color?: string; seconds?: number }

/** Right-hand column: things picked up, and cards for bigger news such as a new rite. */
export class Notices {
  private pickups = el('div', 'pickups'); private card = live(el('div', 'card'));
  private items = new Map<string, { el: HTMLElement; count: HTMLElement; n: number; left: number }>();
  private queue: Notice[] = []; private left = 0;

  constructor(private ctx: Ctx) {
    $('notices').append(this.card.el, this.pickups);
    const quiet = () => ctx.ui.screen === 'title';
    ctx.events.on('itemGained', (e) => { if (!quiet()) this.pickup(e.id, e.count); });
  }

  private pickup(id: string, count: number) {
    const def = this.ctx.rpg.items.get(id), old = this.items.get(id);
    if (!def) return;
    if (def.rarity === 'sovereign') this.push({ kind: 'Sovereign relic', title: def.name, text: def.description, icon: `<img src="${this.ctx.rpg.icon(id)}" alt="">`, color: '#ffcf6b', seconds: 6 });
    if (old) { old.n += count; old.left = 3.4; old.count.textContent = `+${old.n}`; return; }
    const n = el('b', {}, `+${count}`), e = el('div', { class: 'pickup', data: { rarity: def.rarity } }, el('img', { attr: { src: this.ctx.rpg.icon(id), alt: '' } }), el('span', {}, def.name), n);
    this.pickups.append(e);
    this.items.set(id, { el: e, count: n, n: count, left: 3.4 });
    if (this.items.size > 6) { const [k, v] = this.items.entries().next().value!; v.el.remove(); this.items.delete(k); }
  }

  push(n: Notice) { if (!this.queue.some((q) => q.title === n.title)) this.queue.push(n); }

  update(dt: number, wait: boolean) {
    this.card.toggle('wait', wait);
    for (const [k, v] of this.items) {
      v.left -= dt;
      v.el.classList.toggle('out', v.left < 0.35);
      if (v.left <= 0) { v.el.remove(); this.items.delete(k); }
    }
    if (wait) return;
    if (this.left > 0) { this.left -= dt; if (this.left < 0.4) this.card.toggle('on', false); return; }
    const n = this.queue.shift();
    if (!n) return;
    this.left = n.seconds ?? 4.2;
    this.card.el.style.setProperty('--accent', n.color ?? '#e3122c');
    this.card.el.replaceChildren(...(n.icon ? [el('div', { class: 'icon', html: n.icon })] : []), el('div', {}, el('small', {}, n.kind), el('h4', {}, n.title), n.text ? el('p', {}, n.text) : null));
    this.card.toggle('on', true);
  }
}
