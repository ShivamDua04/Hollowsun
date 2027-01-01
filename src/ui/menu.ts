import type { Ctx, GameMode, Screen, UiHooks } from '../core/contract';
import type { Settings } from '../settings';
import { DIFFICULTIES, RULES, type Difficulty } from '../core/stakes';
import type { Story } from '../story/story';
import { brushWord } from './brush';
import { $, button, calmMotion, el } from './dom';
import { SUN } from './icons';
import { paintEclipse, paintTitle } from './logo';
import { fillNight } from './night';
import { TRIAL } from '../modes/trial';
import { ControlsPage } from '../controls/page';
import { binds } from '../controls/keys';
import { feedbackUrl } from '../report/feedback';
import { PRESETS, QUALITIES, choose } from '../controls/quality';

type Page = 'main' | 'settings' | 'controls' | 'new' | 'again' | 'restore' | 'night';
const HEAD: Record<Page, string> = { main: 'Paused', settings: 'Settings', controls: 'Controls', new: 'Dig a new grave', again: 'Walk it again', restore: 'Load a save', night: 'The Long Night' };

const SLIDERS: [label: string, key: 'distance' | 'fov' | 'sensitivity' | 'volume' | 'music' | 'effects' | 'ambience', min: number, max: number, show: (v: number) => string][] = [
  ['View distance', 'distance', 4, 16, (v) => `${v * 16} m`], ['Field of view', 'fov', 60, 100, (v) => `${v}°`], ['Look speed', 'sensitivity', 10, 150, (v) => `${v}%`],
  ['Master', 'volume', 0, 100, (v) => (v ? `${v}%` : 'Off')], ['Music', 'music', 0, 100, (v) => (v ? `${v}%` : 'Off')],
  ['Effects', 'effects', 0, 100, (v) => (v ? `${v}%` : 'Off')], ['Ambience', 'ambience', 0, 100, (v) => (v ? `${v}%` : 'Off')],
];
/** The first is the one a new player is most likely to look for. */
const SWITCHES: [label: string, key: 'showFps' | 'autoJump' | 'bobbing' | 'hints', hint: string][] = [
  ['Fight hints', 'hints', 'Shows when to parry or dodge, and gives tips'], ['Frame rate', 'showFps', 'Shows frames a second in a corner'], ['Step up blocks', 'autoJump', 'Climbs single blocks for you'], ['View sway', 'bobbing', 'The camera moves as you walk'],
];
const TAGLINES = ['The sun was eaten. Eat it back.', 'Ninety-nine days dark. One of them was your fault.', 'You have been dead for a while. It suits you.'];

/** Title, pause, settings, controls and new world. */
export class Menu {
  private root = $('menu'); private play = $<HTMLButtonElement>('play'); private playText = this.play.querySelector('span')!; private playBar = this.play.querySelector('i')!;
  private ready = -1; private hasSave = false; private screen: Screen = 'title'; private mode: GameMode = 'story'; private difficulty: Difficulty = 'normal'; private openedAt = 0;
  /** New Game+, offered once an ending has been reached. */
  private again = button(el('span', {}, 'Walk it again'), '', () => this.go('again'));
  /** The boss rush, offered once an ending has been reached. */
  private night = button(el('span', {}, 'The Long Night'), '', () => this.go('night'));
  private nightPage = el('div', { class: 'page', data: { name: 'night' } });
  private controls!: ControlsPage;

  constructor(private ctx: Ctx, private hooks: UiHooks) {
    $('logo').append(paintEclipse(), paintTitle());
    if (Math.random() < 0.4) $('tagline').textContent = TAGLINES[1 + Math.floor(Math.random() * 2)];
    // A phone or tablet with nothing plugged in. A controller can still be connected, so the game stays playable.
    if (!matchMedia('(any-pointer: fine)').matches) $('tagline').textContent = 'Needs a keyboard or controller.';
    this.play.onclick = () => hooks.play();
    $('quit').onclick = () => hooks.quit();
    $('feedback').onclick = () => { open(feedbackUrl(), '_blank', 'noopener'); };
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => this.go(b.dataset.open as Page);
    this.play.after(this.again, this.night);
    this.buildSettings(); this.buildControls(); this.buildNew(); this.buildAgain(); this.buildRestore();
  }

  show(s: Screen) {
    this.screen = s;
    this.openedAt = performance.now();
    if (s !== 'title' && s !== 'pause') return;
    this.go('main');
    this.ready = -1;
    this.again.hidden = this.ctx.mode !== 'story' || this.ctx.story.chapter < 7 || this.ctx.flags.has(TRIAL);
    this.night.hidden = this.again.hidden;
    this.standing();
  }

  /** Escape: back one step, then out of the pause menu. */
  back() {
    if (performance.now() - this.openedAt < 350) return;
    if (this.root.dataset.page !== 'main') this.go('main'); else if (this.screen === 'pause') this.hooks.play();
  }

  private go(page: Page) {
    this.controls.cancel();
    if (page === 'night') fillNight(this.nightPage, this.ctx, this.hooks, this.backButton('Not tonight'));
    this.root.dataset.page = page;
    $('heading').replaceChildren(brushWord(HEAD[page], 64));
    if (!calmMotion.matches) { this.root.classList.remove('turn'); void this.root.offsetWidth; this.root.classList.add('turn'); }
    const first = this.root.querySelector<HTMLElement>(`[data-name=${page}] button:not(:disabled), [data-name=${page}] input`);
    first?.focus({ preventScroll: true });
  }

  setReady(v: number, hasSave: boolean) {
    this.hasSave = hasSave;
    if (v === this.ready) return;
    const done = v >= 1, was = this.play.disabled;
    this.ready = v;
    this.play.disabled = !done;
    this.playBar.style.transform = `scaleX(${done ? 0 : v.toFixed(3)})`;
    this.playText.textContent = !done ? `Waking the world ${Math.floor(v * 100)}%` : this.screen === 'pause' ? 'Continue' : hasSave ? 'Continue' : 'Begin';
    if (done && was && this.root.dataset.page === 'main' && this.screen === 'title') this.play.focus({ preventScroll: true });
  }

  /** What the pause screen says about how far you have come. */
  private standing() {
    const box = $('standing'), story = this.ctx.story as Story | undefined;
    if (this.screen !== 'pause' || !story || this.ctx.mode === 'builder') { box.replaceChildren(); return; }
    const q = story.trackedQuest, n = [...story.slain].filter((s) => s !== 'vey').length;
    box.replaceChildren(el('div', 'suns', ...Array.from({ length: 5 }, (_, i) => el('span', { class: i < n ? 'on' : '', html: SUN }))), el('small', {}, `${n} of 5 shards returned`),
      ...(q ? [el('h3', {}, q.title), el('p', {}, binds.say(q.detail))] : []), el('small', {}, `Level ${this.ctx.rpg.level}   ${story.deaths === 0 ? 'Not dead since the first time' : story.deaths === 1 ? 'Died once more' : `Died ${story.deaths} more times`}`),
      el('small', {}, this.ctx.stakes.label), ...(this.ctx.stakes.difficulty === 'hard' ? [this.easeButton()] : []));
  }

  /** Hard can be stepped down to Normal for good. It asks twice. */
  private easeButton() {
    let sure = false;
    const b = button(el('span', {}, 'Ease to Normal'), 'ease', () => {
      if (!sure) { sure = true; b.firstElementChild!.textContent = 'Sure? There is no going back to Hard'; return; }
      this.ctx.stakes.ease(); this.ctx.save(); this.standing();
    });
    return b;
  }

  private buildSettings() {
    const s: Settings = this.ctx.settings, box = $('options'), sliders = new Map<string, () => void>();
    // Graphics first: on a slow machine it is the one that matters.
    const presets = QUALITIES.map((q) => el('button', { class: 'preset', data: { quality: q }, attr: { type: 'button', 'aria-pressed': String(s.quality === q), title: PRESETS[q].blurb } }, PRESETS[q].name));
    const blurb = el('small', {}, PRESETS[s.quality ?? 'medium'].blurb);
    for (const b of presets) b.onclick = () => {
      choose(s, b.dataset.quality as Settings['quality'] & string);
      for (const o of presets) o.setAttribute('aria-pressed', String(o === b));
      blurb.textContent = PRESETS[s.quality!].blurb; sliders.get('distance')?.();
      this.hooks.settingsChanged();
    };
    box.append(el('div', 'row quality', el('span', {}, 'Graphics'), el('div', 'presets', ...presets), blurb));
    for (const [label, key, min, max, show] of SLIDERS) {
      const out = el('output', {}, show(s[key])), input = el('input', { attr: { type: 'range', min: String(min), max: String(max), value: String(s[key]) } });
      const paint = () => input.style.setProperty('--at', `${((+input.value - min) / (max - min)) * 100}%`);
      paint();
      sliders.set(key, () => { input.value = String(s[key]); out.textContent = show(s[key]); paint(); });
      input.oninput = () => { s[key] = +input.value; out.textContent = show(s[key]); paint(); this.hooks.settingsChanged(); };
      box.append(el('label', 'row', el('span', {}, label), input, out));
    }
    for (const [label, key, hint] of SWITCHES) {
      const b = el('button', { class: 'row switch', attr: { type: 'button', role: 'switch', 'aria-checked': String(s[key]) } }, el('span', {}, label), el('small', {}, hint), el('b', {}, s[key] ? 'On' : 'Off'));
      b.onclick = () => { s[key] = !s[key]; b.setAttribute('aria-checked', String(s[key])); b.lastElementChild!.textContent = s[key] ? 'On' : 'Off'; this.hooks.settingsChanged(); };
      box.append(b);
    }
    box.parentElement!.append(this.backButton('Done'));
  }

  private backButton(label: string) { return button(el('span', {}, label), 'act', () => this.go('main')); }

  private buildControls() {
    this.controls = new ControlsPage(this.root.querySelector<HTMLElement>('[data-name=controls]')!, this.ctx.settings, () => this.hooks.settingsChanged(), this.backButton('Back'));
  }

  private buildNew() {
    const page = this.root.querySelector<HTMLElement>('[data-name=new]')!;
    const seed = el('input', { attr: { type: 'text', maxlength: '40', autocomplete: 'off', spellcheck: 'false', placeholder: 'Any word or number, or leave it empty' } });
    const option = (mode: GameMode, title: string, text: string) => el('button', { class: 'mode', data: { mode }, attr: { type: 'button', 'aria-pressed': String(mode === this.mode) }, on: { click: () => { this.mode = mode; page.querySelectorAll<HTMLElement>('.mode').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode))); } } }, el('h3', {}, title), el('p', {}, text));
    seed.onkeydown = (e) => { if (e.code === 'Enter') create(); };
    const create = () => this.hooks.newWorld({ seed: seed.value.trim(), mode: this.mode, difficulty: this.difficulty });
    const level = (d: Difficulty) => el('button', { class: 'mode', data: { difficulty: d }, attr: { type: 'button', 'aria-pressed': String(d === this.difficulty) }, on: { click: () => { this.difficulty = d; page.querySelectorAll<HTMLElement>('[data-difficulty]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.difficulty === d))); } } }, el('h3', {}, RULES[d].name), el('p', {}, RULES[d].blurb));
    page.append(el('div', 'modes', option('story', 'Story', 'Five Sovereigns, one sun, and a voice in your chest.'), option('builder', 'Builder', 'Every block, flight, no enemies, no story.')),
      el('div', 'modes', ...DIFFICULTIES.map(level)),
      el('p', 'hint', 'Difficulty is for Story. Hard can be eased to Normal later. Normal cannot be made Hard.'),
      el('label', 'seed', el('span', {}, 'World seed'), seed),
      el('p', 'warning', 'There is only one world at a time. Making a new one deletes the current one for good: everything you built, carried and killed.'),
      el('div', 'pair', button(el('span', {}, 'Bury this world, start a new one'), 'act danger', create), this.backButton('Keep my world')));
  }

  private buildAgain() {
    const page = el('div', { class: 'page', data: { name: 'again' } });
    page.append(
      el('p', 'warning', 'The same world, from the grave again. The story, the Sovereigns, quests and chests start over, and everything in the dark is stronger.'),
      el('p', {}, 'You keep your level, skills, weapons, garbs, charms, rites, and everything at home. Your graves come back to you first.'),
      el('p', {}, 'The forge goes one further each walk, up to +12. Ash and finds are richer. The Sovereigns remember what you said to them.'),
      el('div', 'pair', button(el('span', {}, 'Walk it again'), 'act danger', () => this.hooks.again()), this.backButton('Not yet')));
    $('standing').before(page, this.nightPage);
  }

  /** Download writes a file at once; Load reads one, then asks before it replaces anything. */
  private buildRestore() {
    const about = el('p', 'warning'), pick = el('input', { attr: { type: 'file', accept: '.json,application/json', hidden: '' } });
    const page = el('div', { class: 'page', data: { name: 'restore' } },
      about, el('p', {}, 'Loading it replaces the world you have now, for good. Download a save of this one first if you may want it back.'),
      el('div', 'pair', button(el('span', {}, 'Replace my world'), 'act danger', () => this.hooks.replace()), this.backButton('Keep my world')));
    $('standing').before(page);
    this.root.append(pick);
    $('download').onclick = () => this.hooks.download();
    $('upload').onclick = () => { pick.value = ''; pick.click(); };
    pick.onchange = async () => {
      const file = pick.files?.[0];
      if (!file) return;
      const r = await this.hooks.read(file);
      if ('why' in r) { this.ctx.ui.toast(r.why); return; }
      about.textContent = `This save: ${r.about}`;
      this.go('restore');
    };
  }

  get saved() { return this.hasSave; }
}
