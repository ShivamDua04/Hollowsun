import * as THREE from 'three';
import type { Ctx, RiteDef, RiteSlot, UiApi } from '../core/contract';
import type { Story } from '../story/story';
import { brushWord } from './brush';
import { calmMotion, el, hex, live, type Live } from './dom';
import { elementColor, riteIcon } from './icons';
import { ArtGem } from './art';
import { Compass } from './compass';
import { binds, kbd } from '../controls/keys';
import type { ActionId } from '../controls/actions';
import { BossMarks } from './marks';

export const SLOT_KEYS: [RiteSlot, ActionId][] = [[0, 'rite1'], [1, 'rite2'], [2, 'rite3'], [3, 'rite4'], ['domain', 'domain']];
/** Hits in a row and the name each stretch earns. */
const RANKS: [hits: number, name: string, color: string][] = [[5, 'Stirring', '#a99c8c'], [12, 'Restless', '#efe6d3'], [22, 'Unburied', '#ffb067'], [36, 'Dreadful', '#ff4a3c'], [55, 'Hollowsun', '#e3122c']];

/** A bar whose lost part lingers for a moment before draining. */
class GhostBar {
  private shown = 1; private wait = 0; private last = 1;
  private fill: Live; private ghost: Live;
  constructor(root: HTMLElement) { this.ghost = live(el('i', 'lost')); this.fill = live(el('i', 'fill')); root.append(this.ghost.el, this.fill.el); }
  set(v: number, dt: number) {
    if (v < this.last - 0.001) this.wait = 0.55;
    if (v > this.shown) this.shown = v;
    this.last = v;
    this.wait -= dt;
    if (this.wait <= 0) this.shown += (v - this.shown) * Math.min(1, dt * 5);
    this.fill.fill(v); this.ghost.fill(this.shown);
  }
  jump(v: number) { this.shown = this.last = v; this.wait = 0; }
}

interface RiteCell { root: Live; icon: Live; veil: Live; time: Live; cost: Live; id: string | null; wasCooling: boolean }

/** Everything on screen while fighting. Reads game state each frame and writes only what changed. */
export class Hud {
  private root = document.getElementById('hud')!;
  private hp: GhostBar; private dread: Live; private stamina: Live; private hpText: Live; private dreadText: Live;
  private vitals = live(el('div', 'vitals'));
  private level = live(el('b')); private xp = live(el('i', 'fill'));
  private rites: RiteCell[] = [];
  private slots: { root: Live; img: HTMLImageElement; count: Live; id: string }[] = [];
  private itemName = live(el('div', 'item-name')); private nameLeft = 0; private lastHeld = '';
  private combo = live(el('div', 'combo')); private comboWord = el('div', 'rank'); private comboCount = live(el('b')); private rank = -1; private lastCombo = 0; private comboFade = 0;
  private bossRoot = live(el('div', 'boss')); private bossHead = el('div', 'boss-name'); private bossPips = el('div', 'pips'); private bossBar: GhostBar; private bossMarks: BossMarks; private bossKey = ''; private bossHp = 0;
  private reticle = live(el('div', 'reticle')); private reticleHp = live(el('i', 'fill'));
  private charge = live(el('div', 'charge')); private chargeFill = live(el('i', 'fill')); private chargeNote = el('small', {}, 'No dodge');
  private crosshair = live(el('div', 'crosshair'));
  private promptBox = live(el('div', 'prompt')); private promptText = live(el('span'));
  private lesson = live(el('div', 'lesson'));
  private bossStagger = live(el('i', 'fill')); private broken = live(el('div', 'broken', 'Broken'));
  private cueBox = live(el('div', 'cue')); private cueLeft = 0;
  private flask = live(el('div', 'flask')); private flaskImg = el('img', { attr: { alt: '' } }); private flaskCount = live(el('b')); private flasks = -1;
  private quest = live(el('div', 'objective')); private questParts = { chapter: live(el('small')), title: live(el('h3')), detail: live(el('p')) }; private questKey = '';
  private ash = live(el('div', 'ash')); private ashText = live(el('b')); private ashShown = -1;
  private beacon = live(el('div', 'beacon')); private beaconText = live(el('span'));
  private compass: Compass;
  private art: ArtGem;
  private v = new THREE.Vector3();

  constructor(private ctx: Ctx) {
    const bar = (cls: string) => el('div', `bar ${cls}`), hp = bar('hp'), dread = bar('dread'), stamina = bar('stamina');
    this.hp = new GhostBar(hp);
    this.dread = live(el('i', 'fill')); dread.append(this.dread.el);
    this.stamina = live(el('i', 'fill')); stamina.append(this.stamina.el);
    this.hpText = live(el('span', 'num')); this.dreadText = live(el('span', 'num'));
    hp.append(this.hpText.el); dread.append(this.dreadText.el);
    this.flask.el.append(this.flaskImg, this.flaskCount.el, kbd('flask'));
    this.vitals.el.append(el('div', 'level', this.level.el), el('div', 'bars', hp, dread, stamina), this.flask.el);

    const rites = el('div', 'rites');
    for (const [slot, key] of SLOT_KEYS) {
      const c: RiteCell = { root: live(el('div', `rite${slot === 'domain' ? ' domain' : ''}`)), icon: live(el('div', 'glyph')), veil: live(el('i', 'veil')), time: live(el('b')), cost: live(el('em')), id: '', wasCooling: false };
      c.root.el.append(el('div', 'gem', c.icon.el, c.veil.el, el('i', 'flash')), c.time.el, kbd(key), c.cost.el);
      rites.append(c.root.el);
      this.rites.push(c);
    }

    const hotbar = el('div', 'hotbar');
    for (let i = 0; i < 9; i++) {
      const s = { root: live(el('div', 'slot')), img: el('img', { attr: { alt: '' } }), count: live(el('b')), id: '' };
      s.img.hidden = true;
      s.root.el.append(s.img, s.count.el, kbd(`slot${i + 1}` as ActionId));
      hotbar.append(s.root.el);
      this.slots.push(s);
    }
    hotbar.append(el('div', 'xp', this.xp.el));

    const bossBar = bar('boss-hp');
    this.bossBar = new GhostBar(bossBar);
    this.bossRoot.el.append(this.bossHead, bossBar, el('div', 'bar boss-stagger', this.bossStagger.el), this.broken.el, this.bossPips, (this.bossMarks = new BossMarks(ctx)).root);
    this.combo.el.append(this.comboWord, el('div', 'count', this.comboCount.el, el('small', {}, 'cuts')));
    this.reticle.el.append(el('div', { class: 'mark', html: '<svg viewBox="0 0 64 64"><path d="M32 2 L40 14 L32 10 L24 14Z M62 32 L50 40 L54 32 L50 24Z M32 62 L24 50 L32 54 L40 50Z M2 32 L14 24 L10 32 L14 40Z" fill="currentColor"/></svg>' }), el('div', 'bar', this.reticleHp.el));
    this.charge.el.append(this.chargeFill.el, this.chargeNote);
    this.promptBox.el.append(kbd('use'), this.promptText.el);
    this.quest.el.append(this.questParts.chapter.el, this.questParts.title.el, this.questParts.detail.el);
    this.ash.el.append(el('span', {}, 'Ash'), this.ashText.el);
    this.beacon.el.append(el('i'), this.beaconText.el);
    this.compass = new Compass(ctx);
    this.art = new ArtGem(ctx);
    this.root.append(this.compass.root, this.quest.el, this.ash.el, this.bossRoot.el, this.beacon.el, this.reticle.el, this.crosshair.el, this.charge.el,
      this.combo.el, this.cueBox.el, this.lesson.el, this.promptBox.el, this.itemName.el, this.vitals.el, hotbar, rites, this.art.root.el);
    this.root.classList.toggle('builder', ctx.mode === 'builder');
  }

  private get story() { return this.ctx.story as Story; }

  prompt(text: string | null) {
    this.promptBox.toggle('on', !!text);
    if (text) this.promptText.text(text.replace(/^(press )?\[?e\]?( to)?[:\s]+/i, '').replace(/^./, (c) => c.toUpperCase()));
  }

  /** How-to line, such as "Q  Spend Dread". */
  teach(keys: string[] | null, text = '') {
    this.lesson.toggle('on', !!keys);
    if (keys) { this.lesson.el.replaceChildren(...keys.map((k) => el('kbd', {}, binds.glyph(k))), el('span', {}, binds.say(text))); if (!calmMotion.matches) this.lesson.kick('enter'); }
  }

  /** One word at the moment it matters. */
  cue(kind: 'parry' | 'dodge') {
    if (!this.ctx.settings.hints || this.ctx.cam.inCinematic) return;
    this.cueLeft = kind === 'parry' ? 0.42 : 0.6;
    this.cueBox.el.dataset.kind = kind;
    this.cueBox.text(kind === 'parry' ? 'Parry' : 'Dodge').toggle('on', true);
    if (!calmMotion.matches) this.cueBox.kick('flash');
  }

  boss(b: Parameters<UiApi['boss']>[0]) {
    this.bossRoot.toggle('on', !!b);
    this.compass.hide(!!b);
    if (!b) { this.bossKey = ''; return; }
    if (this.bossKey !== b.name) {
      this.bossKey = b.name;
      this.bossBar.jump(b.hp);
      this.bossHead.replaceChildren(brushWord(b.name, 30), el('span', {}, b.title));
      this.bossRoot.el.style.setProperty('--accent', hex(b.color));
      this.bossPips.replaceChildren(...Array.from({ length: b.phases }, () => el('i')));
    }
    this.bossHp = b.hp;
    this.bossStagger.fill(b.broken ? 1 : b.stagger ?? 0);
    this.bossRoot.toggle('is-broken', !!b.broken).toggle('near', !b.broken && (b.stagger ?? 0) > 0.7);
    [...this.bossPips.children].forEach((p, i) => p.classList.toggle('spent', i < b.phase - (b.phase >= 1 ? 1 : 0)));
  }

  update(dt: number) {
    const { combat: c, rpg: r } = this.ctx;
    this.hp.set(c.hp / c.maxHp, dt);
    this.hpText.text(String(Math.ceil(c.hp)));
    this.dread.fill(c.dread / c.maxDread);
    this.dreadText.text(String(Math.floor(c.dread)));
    this.stamina.fill(c.stamina / c.maxStamina);
    this.vitals.toggle('low', c.hp / c.maxHp < 0.3);
    this.vitals.toggle('full', c.dread >= c.maxDread * 0.98);
    if (this.cueLeft > 0 && (this.cueLeft -= dt) <= 0) this.cueBox.toggle('on', false);
    const flasks = r.count('ember-flask');
    if (flasks !== this.flasks) { if (this.flasks < 0) this.flaskImg.src = r.icon('ember-flask'); this.flasks = flasks; this.flaskCount.text(String(flasks)); this.flask.toggle('none', !flasks); }
    this.flask.toggle('need', flasks > 0 && c.hp / c.maxHp < 0.45);
    this.level.text(String(r.level));
    this.xp.fill(r.xp / Math.max(1, r.xpNext));
    if (r.ash !== this.ashShown) { this.ashText.text(r.ash.toLocaleString('en')); if (this.ashShown >= 0 && r.ash > this.ashShown) this.ash.kick('pop'); this.ashShown = r.ash; }
    this.updateRites();
    this.art.update();
    this.updateHotbar(dt);
    this.updateCombo(dt);
    if (this.bossKey) { this.bossBar.set(this.bossHp, dt); this.bossMarks.update(); }
    this.updateMarks();
    this.updateQuest();
    this.compass.update();
  }

  private updateRites() {
    const { rites, combat } = this.ctx;
    this.rites.forEach((cell, i) => {
      const slot = SLOT_KEYS[i][0], id = slot === 'domain' ? rites.domainRite : rites.equipped[slot];
      const def: RiteDef | undefined = id ? rites.defs.find((d) => d.id === id) : undefined;
      if (cell.id !== id) {
        cell.id = id;
        cell.icon.el.innerHTML = def ? riteIcon(def, rites.defs) : '';
        cell.root.el.style.setProperty('--accent', def ? elementColor(def.school) : 'transparent');
        cell.cost.text(def ? String(def.cost) : '');
        cell.root.toggle('empty', !def);
      }
      if (!def) return;
      const left = rites.cooldown(def.id), open = slot === 'domain' && rites.activeDomain;
      cell.veil.style('transform', `scaleY(${left > 0 ? Math.min(1, left / Math.max(0.1, def.cooldown)).toFixed(2) : 0})`);
      cell.time.text(open ? String(Math.ceil(open.left)) : left > 0.95 ? String(Math.ceil(left)) : '');
      cell.root.toggle('poor', combat.dread < def.cost);
      cell.root.toggle('open', !!open);
      if (cell.wasCooling && left <= 0) cell.root.kick('ready');
      cell.wasCooling = left > 0;
    });
    // The same bar shows a rite or a heavy cut charging. While a heavy cut has the body it says so.
    const locked = combat.locked, charge = Math.max(rites.charge, combat.charge, locked ? 1 : 0);
    this.charge.toggle('on', charge > 0.02).toggle('locked', locked);
    if (charge > 0.02) { this.chargeFill.fill(charge); this.charge.toggle('full', charge >= 1); }
    this.crosshair.toggle('locked', locked);
  }

  private updateHotbar(dt: number) {
    const r = this.ctx.rpg;
    this.slots.forEach((s, i) => {
      const item = r.slots[i], id = item?.id ?? '';
      if (s.id !== id) {
        s.id = id;
        s.img.hidden = !id;
        if (id) s.img.src = r.icon(id);
        s.root.el.dataset.rarity = r.items.get(id)?.rarity ?? '';
      }
      s.root.toggle('bare', !item).toggle('empty', item?.count === 0);
      s.count.text(item && item.count !== 1 && this.ctx.mode === 'story' ? String(item.count) : '');
      s.root.toggle('on', i === r.selected);
    });
    const held = r.held ? `${r.heldDef?.name ?? ''}${r.held.level ? ` +${r.held.level}` : ''}` : '';
    if (held !== this.lastHeld || (this.nameLeft <= 0 && this.lastSelected !== r.selected)) { this.lastHeld = held; this.itemName.text(held); this.itemName.el.dataset.rarity = r.heldDef?.rarity ?? ''; this.nameLeft = held ? 1.8 : 0; }
    this.lastSelected = r.selected;
    this.nameLeft -= dt;
    this.itemName.toggle('on', this.nameLeft > 0);
  }
  private lastSelected = -1;

  private updateCombo(dt: number) {
    const n = this.ctx.combat.combo;
    if (n !== this.lastCombo) {
      if (n > this.lastCombo) this.combo.kick('hit');
      this.lastCombo = n;
      if (n > 1) { this.comboCount.text(String(n)); this.comboFade = 1; }
    }
    let rank = -1;
    RANKS.forEach(([hits], i) => { if (n >= hits) rank = i; });
    if (rank !== this.rank && n > 1) {
      if (rank > this.rank) { this.comboWord.replaceChildren(brushWord(RANKS[rank][1], 34, { color: RANKS[rank][2] })); this.combo.kick('up'); } else if (rank < 0) this.comboWord.replaceChildren();
      this.rank = rank;
    }
    if (n <= 1) { this.comboFade -= dt * 2.5; if (this.comboFade <= 0 && this.rank >= 0) { this.rank = -1; this.comboWord.replaceChildren(); } }
    this.combo.toggle('on', n > 1 || this.comboFade > 0.5);
  }

  /** Projects a world position to the screen. Returns false when it is behind the camera. */
  private project(x: number, y: number, z: number): boolean {
    this.v.set(x, y, z).project(this.ctx.camera);
    return this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
  }
  private get at() { return `translate(${((this.v.x + 1) * 0.5 * innerWidth).toFixed(1)}px, ${((1 - this.v.y) * 0.5 * innerHeight).toFixed(1)}px)`; }

  private updateMarks() {
    const c = this.ctx, lock = c.combat.lockOn;
    const seen = !!lock && this.project(lock.pos.x, lock.pos.y + lock.height * 0.58, lock.pos.z);
    this.reticle.toggle('on', seen);
    if (seen) { this.reticle.style('transform', this.at); this.reticleHp.fill(lock.hp / lock.maxHp); this.reticle.toggle('is-boss', lock.isBoss); }
    this.crosshair.toggle('armed', c.rpg.heldDef?.kind === 'weapon');
    this.crosshair.toggle('off', seen);

    const target = this.story.trackedQuest?.target, p = c.player.pos;
    const gap = target ? Math.hypot(target.x - p.x, target.z - p.z) : 0;
    const show = !!target && gap > 9 && !c.combat.inCombat && this.project(target.x, target.y + 2.4, target.z);
    this.beacon.toggle('on', show);
    if (show) { this.beacon.style('transform', this.at); this.beaconText.text(`${Math.round(gap)} m`); }
  }

  private updateQuest() {
    const q = this.story.trackedQuest, key = q ? `${q.id}|${q.title}|${q.detail}` : '';
    if (key === this.questKey) return;
    const other = !this.questKey.startsWith(`${q?.id}|`);
    this.questKey = key;
    this.quest.toggle('on', !!q);
    if (!q) return;
    this.questParts.chapter.text(q.chapter); this.questParts.title.text(q.title); this.questParts.detail.text(binds.say(q.detail));
    this.quest.kick(other ? 'fresh' : 'changed');
  }

  /** Colour of the school the player leans on, used by menus. */
}
