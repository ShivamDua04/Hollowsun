import * as THREE from 'three';
import type { Ctx, Line, PanelId, Screen, UiApi, UiHooks } from '../core/contract';
import type { Rpg } from '../rpg/rpg';
import type { Story } from '../story/story';
import { brushWord } from './brush';
import { Dialogue, type SceneOptions } from './dialogue';
import { $, button, el, live } from './dom';
import { Embers } from './embers';
import { Banner, Notices, Subtitles, Toasts, type Notice } from './feed';
import { Hud } from './hud';
import { riteIcon, elementColor } from './icons';
import { Menu } from './menu';
import { moveFocus } from './nav';
import { Numbers } from './numbers';
import { Bag, blockShelf } from './panels/bag';
import { Altar, Forge } from './panels/craft';
import { Journal } from './panels/journal';
import { MapPanel } from './panels/map';
import { RitesPanel } from './panels/rites';
import { SkillsPanel } from './panels/skills';
import { binds, kbd } from '../controls/keys';
import type { ActionId } from '../controls/actions';
import { StrongboxPanel } from './panels/strongbox';

const TABS: [PanelId, string, ActionId][] = [['inventory', 'Bag', 'bag'], ['rites', 'Rites', 'rites'], ['skills', 'Skills', 'skills'], ['journal', 'Journal', 'journal'], ['map', 'Map', 'map']];
/** Panels that belong to a place, and so have a name instead of tabs. */
const PLACES: Partial<Record<PanelId, string>> = { forge: "Maren's forge", altar: 'The altar', strongbox: 'Your strongbox' };
const LAST_WORDS = ['Vey sighs. It is the only one breathing.', 'The grave was still warm.', 'Vey: "We do not have to tell anyone about that one."', 'Someone up there is tired of digging.', 'Vey: "Again. I believe in you. It costs me nothing."', 'The dark is patient. You are not.', 'Vey: "You dodged the first four beautifully."'];

/** The whole interface. Other systems see it only as `UiApi`; the extras below serve the story. */
export class UI implements UiApi {
  screen: Screen = 'title';
  private menu: Menu; private hud: Hud; private banners = new Banner(); private subs: Subtitles; private toasts = new Toasts(); private notices: Notices;
  private numbers: Numbers; private talk: Dialogue; private embers = new Embers();
  private panel: { id: PanelId; view: { update?(dt: number): void } } | null = null;
  private waiting: { lines: Line[]; done?: (c: number) => void; opts?: SceneOptions }[] = [];
  private later: Notice[] = [];
  /** Seconds the camera has been away from the player. */
  private away = 0; private frame = live(document.body);
  /** Finds the speaker in the world, set by the story. */
  look: SceneOptions['look'];
  /** Others with faces to keep moving while the world is paused for talk. */
  readonly listening = new Set<(dt: number) => void>();

  constructor(private ctx: Ctx, private hooks: UiHooks) {
    this.menu = new Menu(ctx, hooks);
    this.hud = new Hud(ctx);
    this.subs = new Subtitles(ctx);
    this.notices = new Notices(ctx);
    this.numbers = new Numbers(ctx);
    this.talk = new Dialogue(ctx, { start: () => { document.exitPointerLock?.(); if (this.screen !== 'dialogue') this.show('dialogue'); }, end: () => { if (this.screen === 'dialogue') hooks.play(); } });
    $('capture').onclick = () => hooks.play();
    $('respawn').onclick = () => hooks.respawn();
    document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button') && !(e.target as HTMLElement).closest('#choices')) ctx.audio.sfx('click'); });
    // Capture phase: keys used here must not also reach the game.
    addEventListener('keydown', (e) => { if (this.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // A rite remembered in the middle of the lessons waits until they are over.
    ctx.events.on('riteLearned', ({ rite }) => { if (this.screen !== 'title') ((ctx.story as Story).teaching ? this.later : this.notices).push({ kind: 'Rite remembered', title: rite.name, text: binds.say(`${rite.description} Press {rites} to give it a key.`), icon: riteIcon(rite, ctx.rites.defs), color: elementColor(rite.school), seconds: 5 }); });
    // Sounds take a few seconds to prepare, and browsers only allow it after a key or click.
    const wake = () => ctx.audio.start();
    for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, wake, { once: true, capture: true });
    document.body.dataset.screen = 'title';
  }

  private key(e: KeyboardEvent): boolean {
    if (e.metaKey || e.ctrlKey) return false;
    const s = this.screen, code = e.code, typing = (e.target as HTMLElement).matches?.('input[type=text]'), slider = (e.target as HTMLElement).matches?.('input[type=range]');
    if (s === 'dialogue') { if (e.repeat) return true; return this.talk.key(code) || moveFocus($('choices'), code); }
    if (s === 'play') return false;
    const root = s === 'panel' ? $('panel') : s === 'dead' ? $('dead') : $('menu');
    if (typing) { if (code === 'Escape' || code === 'ArrowDown' || code === 'ArrowUp') { if (code === 'Escape') this.menu.back(); else moveFocus(root, code); return true; } return false; }
    if (slider && (code === 'ArrowLeft' || code === 'ArrowRight')) return false;
    if (code === 'Escape' && s !== 'panel' && s !== 'dead') { this.menu.back(); return true; }
    if (s === 'panel') {
      // The bag key closes any panel, as it opens the first; the others switch to their own.
      const a = binds.action(code), tab = a !== 'bag' ? TABS.find((t) => t[2] === a) : undefined;
      if (tab && this.tabs.includes(tab)) { if (this.panel?.id === tab[0]) this.closePanel(); else this.open(tab[0]); return true; }
    }
    if (code === 'Space' && (document.activeElement as HTMLElement | null)?.tagName === 'BUTTON') { if (!e.repeat) (document.activeElement as HTMLElement).click(); return true; }
    if (code === 'Tab' && s !== 'panel') { const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input')].filter((x) => x.offsetParent !== null), i = all.indexOf(document.activeElement as HTMLElement); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus(); return true; }
    return moveFocus(root, code);
  }

  show(s: Screen) {
    this.screen = s;
    document.body.dataset.screen = s;
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (s !== 'panel') { this.panel = null; $('panel').replaceChildren(); }
    this.menu.show(s);
    if (s === 'dead') this.die();
  }

  private die() {
    const n = (this.ctx.story as Story).deaths;
    $('deadword').replaceChildren(brushWord('You were already', 62, { color: '#f1e8d6' }), brushWord('dead.', 128, { color: '#e3122c', dry: 0.5 }));
    $('deadline').textContent = LAST_WORDS[n % LAST_WORDS.length];
    $('deadgrave').textContent = this.ctx.mode === 'story' ? (this.ctx.rpg as Rpg).graveNote() : '';
    $('deadtip').textContent = binds.say((this.ctx.story as Story).lastWords());
    $('respawn').focus({ preventScroll: true });
  }

  private get tabs() { return this.ctx.mode === 'builder' ? TABS.filter((t) => t[0] === 'inventory' || t[0] === 'map') : TABS; }

  open(id: PanelId) {
    if (this.ctx.mode === 'builder' && id !== 'strongbox' && !this.tabs.some((t) => t[0] === id)) id = 'inventory';
    const { ctx } = this, redraw = () => this.head();
    this.ctx.audio.sfx('open', { volume: 0.6 });
    if (this.screen !== 'panel') { this.show('panel'); document.exitPointerLock?.(); }
    let view: { root: HTMLElement; update?(dt: number): void };
    switch (id) {
      case 'inventory': view = ctx.mode === 'builder' ? { root: blockShelf(ctx) } : new Bag(ctx, redraw); break;
      case 'forge': view = new Forge(ctx); break;
      case 'altar': view = new Altar(ctx); break;
      case 'strongbox': view = new StrongboxPanel(ctx); break;
      case 'rites': view = new RitesPanel(ctx); break;
      case 'skills': view = new SkillsPanel(ctx); break;
      case 'journal': view = new Journal(ctx); break;
      case 'map': view = new MapPanel(ctx, (at) => { ctx.player.pos.set(at.x, at.y + 0.1, at.z); ctx.player.vel.set(0, 0, 0); ctx.audio.sfx('shrine'); ctx.post.flash(0xffe3c0, 0.8, 0.8); this.closePanel(); });
    }
    this.panel = { id, view };
    $('panel').dataset.panel = id;
    $('panel').replaceChildren(el('header'), el('div', 'body', view.root));
    this.head();
    ($('panel').querySelector<HTMLElement>('.body .on') ?? $('panel').querySelector<HTMLElement>('.body button'))?.focus({ preventScroll: true });
  }

  private head() {
    const id = this.panel!.id, place = PLACES[id];
    const title = place ? [brushWord(place, 34)] : this.tabs.map(([p, name, key]) => button([el('span', {}, name), kbd(key)], p === id ? 'tab on' : 'tab', () => this.open(p)));
    $('panel').querySelector('header')!.replaceChildren(el('nav', {}, ...title), el('div', 'purse', el('span', {}, 'Ash'), el('b', {}, this.ctx.rpg.ash.toLocaleString('en'))), button([el('span', {}, 'Close'), kbd('bag')], 'tab', () => this.closePanel()));
  }

  closePanel() { this.ctx.audio.sfx('close', { volume: 0.6 }); this.hooks.play(); }

  banner(o: Parameters<UiApi['banner']>[0]) { this.banners.show(o); }

  /** `opts` lets the story play a scene over darkness. Safe to call at any time: it waits its turn. */
  dialogue(lines: Line[], done?: (choice: number) => void, opts?: SceneOptions) {
    const free = this.screen === 'play' || (this.screen === 'dialogue' && !this.talk.active);
    if (!free) { this.waiting.push({ lines, done, opts }); return; }
    this.talk.start(lines, done, { look: this.look, ...opts });
  }
  get talking() { return this.talk.active || this.waiting.length > 0; }

  subtitle(who: string, text: string, seconds?: number) { this.subs.say(who, text, seconds); }
  /** For voices that can wait. They give way to anything said through `subtitle`. */
  whisper(who: string, text: string, seconds?: number) { this.subs.whisper(who, text, seconds); }
  get speaking() { return this.subs.busy; }
  hush() { this.subs.clear(); }
  toast(text: string) { this.toasts.add(binds.say(text)); }
  notice(n: Notice) { this.notices.push(n.text ? { ...n, text: binds.say(n.text) } : n); }
  get carding() { return this.notices.busy; }
  teach(keys: string[] | null, text?: string) { this.hud.teach(keys, text); }
  /** Cuts to black and opens again slowly. */
  curtain() { live($('void')).kick('curtain'); }
  /** Black bars at once. Without this they wait, so that a quick finishing blow does not blink the interface. */
  letterbox() { this.away = 1; }
  boss(b: Parameters<UiApi['boss']>[0]) { this.hud.boss(b); }
  cue(kind: 'parry' | 'dodge') { this.hud.cue(kind); }
  damage(at: THREE.Vector3, amount: number, o?: Parameters<UiApi['damage']>[2]) { this.numbers.add(at, amount, o); }
  prompt(text: string | null) { this.hud.prompt(text); }
  setReady(progress: number, hasSave: boolean) { this.menu.setReady(progress, hasSave); }
  capture(on: boolean) { $('capture').hidden = !on; }
  debug(text: string | null) { $('debug').hidden = text === null; $('debug').textContent = text ?? ''; }

  update(dt: number) {
    const s = this.screen, playing = s === 'play' || (s === 'panel' && this.ctx.mode === 'builder');
    this.talk.update(dt);
    if (s === 'dialogue') { (this.ctx.story as Story).animate(dt); for (const f of this.listening) f(dt); }
    if (playing) { this.hud.update(dt); this.subs.update(dt); this.notices.update(dt, this.banners.loud); }
    if (this.later.length && !(this.ctx.story as Story).teaching) for (const n of this.later.splice(0)) this.notices.push(n);
    if (playing || s === 'dead') this.banners.update(dt);
    this.toasts.update(dt);
    this.numbers.update(playing ? dt : 0);
    if (s === 'panel') this.panel?.view.update?.(dt);
    this.embers.update(dt, s === 'title' || s === 'dead' || s === 'pause', s === 'title' ? 1 : 0.5);
    this.away = this.ctx.cam.inCinematic ? this.away + dt : 0;
    this.frame.toggle('cinema', s === 'dialogue' || (playing && this.away > 0.9));
    if (s === 'play' && this.waiting.length) { const w = this.waiting.shift()!; this.dialogue(w.lines, w.done, w.opts); }
  }
}
