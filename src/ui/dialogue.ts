import * as THREE from 'three';
import type { Ctx, Line } from '../core/contract';
import { raycast } from '../raycast';
import { brushWord } from './brush';
import { $, el } from './dom';
import { binds } from '../controls/keys';
import { accentOf, portrait, portraitKey } from './portraits';

export interface SceneOptions {
  /** Plays over darkness instead of the world. */
  dark?: boolean;
  /** Where a speaker's eyes are, so the camera can look at them. */
  look?: (who: string, out: THREE.Vector3) => boolean;
}
interface Talk { lines: Line[]; i: number; done?: (choice: number) => void; opts: SceneOptions }

const CPS = 52, UP = new THREE.Vector3(0, 1, 0);
/** Talk blip pitch per speaker. */
const PITCH: Record<string, number> = { vey: 0.72, voice: 0.6, maren: 0.8, tomo: 1.25, 'brother-ash': 0.9, iori: 1.6, kagerou: 0.75, raijuna: 1.35, goroth: 0.45, shiora: 1.45, nihil: 0.55, you: 1 };

/** The conversation box: typed text, portraits, choices and a camera that faces whoever is speaking. */
export class Dialogue {
  private talk: Talk | null = null;
  private box = $('talk'); private choices = $('choices'); private dark = $('void');
  private text = el('p'); private name = el('div', 'who'); private face = el('div', 'face'); private more = el('i', 'more');
  private shown = 0; private full = ''; private who = ''; private hush = 0; private blip = 0;
  private cam = { on: false, from: new THREE.Vector3(), look: new THREE.Vector3(), eye: new THREE.Vector3(), age: 0 };

  constructor(private ctx: Ctx, private hooks: { start(): void; end(): void }) {
    this.box.append(this.face, el('div', 'words', this.name, this.text), this.more);
    this.box.onclick = () => this.advance();
    this.dark.onclick = () => this.advance();
  }

  get active() { return !!this.talk; }

  start(lines: Line[], done?: (choice: number) => void, opts: SceneOptions = {}) {
    if (!lines.length) { done?.(0); return; }
    const fresh = !this.talk;
    this.talk = { lines, i: 0, done, opts };
    this.hush = 0.12;
    this.dark.classList.toggle('on', !!opts.dark);
    if (fresh) { this.who = '\0'; this.cam.on = false; }
    this.hooks.start();
    this.box.hidden = false;
    this.show();
  }

  private show() {
    const t = this.talk!, l = t.lines[t.i], key = portraitKey(l.who), plain = !l.who;
    this.full = binds.say(l.text); this.shown = 0; this.blip = 0;
    this.text.textContent = '';
    for (const e of [this.box, this.choices]) { e.classList.toggle('dark', !!t.opts.dark); e.classList.toggle('narration', plain); }
    this.box.dataset.who = key ?? '';
    if (l.who !== this.who) {
      this.who = l.who;
      this.box.style.setProperty('--accent', accentOf(l.who));
      this.name.replaceChildren(...(l.who ? [l.who === '???' ? el('span', {}, '? ? ?') : brushWord(l.who, 26, { color: accentOf(l.who) })] : []));
      this.face.innerHTML = portrait(l.who) ?? '';
      this.box.classList.remove('swap'); void this.box.offsetWidth; this.box.classList.add('swap');
      // Narration at the start of a scene looks at whoever is about to speak.
      this.aim(l.who || (this.cam.on ? '' : t.lines.find((x) => x.who)?.who ?? ''));
    }
    this.choices.replaceChildren();
    this.more.classList.remove('on');
  }

  /** Points the camera at the speaker from over the hero's shoulder. */
  private aim(who: string) {
    const t = this.talk!, c = this.cam, spot = new THREE.Vector3();
    if (t.opts.dark || !who || !t.opts.look?.(who, spot)) return;
    const p = this.ctx.player.eye(new THREE.Vector3()), away = p.clone().sub(spot).setY(0);
    if (away.lengthSq() < 0.01) away.set(0, 0, 1);
    away.normalize();
    // Step around the speaker until nothing is in the way.
    const dir = new THREE.Vector3(), side = new THREE.Vector3();
    let room = 0;
    for (const turn of [0.42, -0.42, 0.95, -0.95, 1.5, -1.5]) {
      dir.copy(away).applyAxisAngle(UP, turn).setY(0.05).normalize();
      const clear = Math.min(2.3, (raycast(this.ctx.world, spot, dir, 2.7, true)?.dist ?? 9) - 0.35);
      if (clear <= room + 0.05) continue;
      room = clear;
      c.from.copy(spot).addScaledVector(dir, clear);
      side.set(dir.z, 0, -dir.x);
      c.look.copy(spot).addScaledVector(side, turn > 0 ? 0.5 : -0.5).y -= 0.22;
      if (clear >= 2.3) break;
    }
    if (room > 0.9) { c.age = 0; c.on = true; }
  }

  private finishLine() {
    const t = this.talk!, l = t.lines[t.i];
    this.shown = this.full.length;
    this.text.textContent = this.full;
    if (l.choices?.length) {
      this.hush = 0.3; // a key pressed to hurry the text must not also answer
      this.choices.replaceChildren(...l.choices.map((c, i) => el('button', { data: { choice: String(i) }, attr: { type: 'button' }, on: { click: () => this.pick(i) } }, el('kbd', {}, String(i + 1)), el('span', {}, c))));
      (this.choices.firstElementChild as HTMLElement).focus();
    } else this.more.classList.add('on');
  }

  advance() {
    const t = this.talk;
    if (!t || this.hush > 0) return;
    if (this.shown < this.full.length) return this.finishLine();
    if (t.lines[t.i].choices?.length) return; // waiting for an answer
    this.next(0);
  }

  /** Jumps to the next question, or the end. */
  skip() {
    const t = this.talk;
    if (!t) return;
    const ask = t.lines.findIndex((l, i) => i >= t.i && l.choices?.length);
    if (ask < 0) { t.i = t.lines.length - 1; return this.next(0); }
    if (ask !== t.i) { t.i = ask; this.show(); }
    this.finishLine();
  }

  pick(i: number) {
    const t = this.talk, options = t?.lines[t.i].choices;
    if (!t || !options || i >= options.length || this.shown < this.full.length) return;
    this.ctx.audio.sfx('click');
    this.next(i);
  }

  private next(choice: number) {
    const t = this.talk!;
    this.choices.replaceChildren();
    if (++t.i < t.lines.length) return this.show();
    this.talk = null;
    t.done?.(choice);
    if (this.talk) return; // the answer led straight into more talk
    this.box.hidden = true;
    this.dark.classList.remove('on');
    this.cam.on = false;
    this.hooks.end();
  }

  /** Returns true if the key was used. */
  key(code: string): boolean {
    const a = binds.action(code), digit = /^(?:Digit|Numpad)([1-4])$/.exec(code) ?? (a && /^slot([1-4])$/.exec(a));
    if (this.hush > 0 && this.choices.firstChild) return true;
    if (digit) { this.pick(+digit[1] - 1); return true; }
    if (code === 'Escape') { this.skip(); return true; }
    if (code === 'Enter' || code === 'Space' || a === 'use' || a === 'jump') {
      const chosen = (document.activeElement as HTMLElement | null)?.dataset?.choice;
      if (chosen !== undefined) this.pick(+chosen); else this.advance();
      return true;
    }
    return false;
  }

  update(dt: number) {
    if (!this.talk) return;
    this.hush -= dt;
    if (this.shown < this.full.length) {
      const before = Math.floor(this.shown), last = this.full[before - 1];
      // Breathe at the end of a sentence.
      this.shown = Math.min(this.full.length, this.shown + dt * CPS * (/[.!?,]/.test(last ?? '') ? 0.22 : 1));
      const now = Math.floor(this.shown);
      if (now !== before) {
        this.text.textContent = this.full.slice(0, now);
        this.blip += now - before;
        if (this.blip >= 3 && this.who) { this.blip = 0; this.ctx.audio.sfx('talk', { volume: 0.35, pitch: (PITCH[portraitKey(this.who) ?? ''] ?? 1) * (0.94 + Math.random() * 0.12) }); }
      }
      if (now >= this.full.length) this.finishLine();
    }
    const c = this.cam;
    if (!c.on) return;
    c.age += dt;
    const cam = this.ctx.camera;
    this.ctx.hero.setView(false);
    cam.position.copy(c.from).lerp(c.look, Math.min(0.12, c.age * 0.008));
    cam.lookAt(c.look);
    if (Math.abs(cam.fov - 42) > 0.1) { cam.fov = 42; cam.updateProjectionMatrix(); }
  }
}
