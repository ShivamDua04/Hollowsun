import { BLOCKS } from './blocks';
import { itemIcon } from './item';
import type { Settings } from './settings';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export type Screen = 'title' | 'pause' | 'play' | 'inventory';

/** Everything drawn in HTML on top of the game. */
export class UI {
  onPlay = () => {};
  onNewWorld: (seed: string) => void = () => {};
  onQuit = () => {};
  onSettings: (s: Settings) => void = () => {};
  onPick: (id: number) => void = () => {};
  onSlot: (slot: number) => void = () => {};
  onCloseInventory = () => {};
  onClick = () => {};
  /** Block under the cursor in the inventory, for number-key assignment. */
  hovered = 0;
  private nameTimer = 0;
  private toastTimer = 0;

  constructor(private settings: Settings) {
    $('play').onclick = () => this.onPlay();
    $('quit').onclick = () => this.onQuit();
    $('capture').onclick = () => this.onPlay();
    for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.onclick = () => this.panel(b.dataset.open!);
    $('create').onclick = () => { this.panel('main'); this.onNewWorld($<HTMLInputElement>('seed').value.trim()); };
    $('inventory').onclick = (e) => { if (e.target === $('inventory')) this.onCloseInventory(); };
    document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button, .slot')) this.onClick(); });
    this.buildSettings();
    this.buildInventory();
  }

  show(screen: Screen) {
    document.body.dataset.screen = screen;
    if (screen === 'title' || screen === 'pause') this.panel('main');
    $('headline').textContent = screen === 'pause' ? 'Paused' : 'Blockhaven';
    $('tagline').textContent = screen === 'pause' ? 'Your world is saved.' : 'Dig it up. Build it better.';
    $('hovername').textContent = '';
    this.hovered = 0;
  }

  panel(name: string) { $('menu').dataset.panel = name; }

  setReady(progress: number, fresh: boolean) {
    const b = $<HTMLButtonElement>('play'), paused = document.body.dataset.screen === 'pause';
    b.disabled = progress < 1;
    b.textContent = progress < 1 ? `Building world ${Math.floor(progress * 100)}%` : paused ? 'Resume' : fresh ? 'Play' : 'Continue';
  }

  needsCapture(on: boolean) { $('capture').hidden = !on; }

  hotbar(items: number[], slot: number, announce = true) {
    for (const holder of [$('hotbar'), $('invbar')]) {
      holder.replaceChildren(...items.map((id, i) => {
        const el = slotElement(id);
        el.classList.toggle('on', i === slot);
        el.insertAdjacentHTML('beforeend', `<kbd>${i + 1}</kbd>`);
        el.onclick = () => this.onSlot(i);
        return el;
      }));
    }
    if (!announce) return;
    const n = $('itemname');
    n.textContent = BLOCKS[items[slot]].name;
    n.classList.add('show');
    clearTimeout(this.nameTimer);
    this.nameTimer = window.setTimeout(() => n.classList.remove('show'), 1400);
  }

  toast(text: string) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 1800);
  }

  debug(text: string | null) {
    $('debug').hidden = text === null;
    if (text !== null) $('debug').textContent = text;
  }

  underwater(on: boolean) { document.body.classList.toggle('wet', on); }

  private buildInventory() {
    const grid = $('blocks');
    for (const cat of ['Nature', 'Building', 'Colour', 'Decoration'] as const) {
      const h = document.createElement('h3');
      h.textContent = cat;
      const row = document.createElement('div');
      row.className = 'row';
      for (const b of BLOCKS) {
        if (!b || b.category !== cat) continue;
        const el = slotElement(b.id);
        el.onclick = () => this.onPick(b.id);
        el.onmouseenter = () => { this.hovered = b.id; $('hovername').textContent = b.name; };
        el.onmouseleave = () => { this.hovered = 0; $('hovername').textContent = ''; };
        row.append(el);
      }
      grid.append(h, row);
    }
  }

  private buildSettings() {
    const s = this.settings, box = $('options');
    const changed = () => this.onSettings(s);
    const slider = (label: string, key: 'distance' | 'fov' | 'sensitivity' | 'volume', min: number, max: number, unit: string) => {
      const l = document.createElement('label');
      l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" value="${s[key]}"><output>${s[key]}${unit}</output>`;
      const input = l.querySelector('input')!;
      input.oninput = () => { s[key] = +input.value; l.querySelector('output')!.textContent = `${input.value}${unit}`; changed(); };
      box.append(l);
    };
    const toggle = (label: string, key: 'fancy' | 'autoJump' | 'bobbing') => {
      const l = document.createElement('label');
      l.innerHTML = `<span>${label}</span><input type="checkbox" ${s[key] ? 'checked' : ''}>`;
      const input = l.querySelector('input')!;
      input.onchange = () => { s[key] = input.checked; changed(); };
      box.append(l);
    };
    slider('View distance', 'distance', 4, 16, ' chunks');
    slider('Field of view', 'fov', 60, 100, '°');
    slider('Look speed', 'sensitivity', 10, 150, '%');
    slider('Volume', 'volume', 0, 100, '%');
    toggle('Sharper shadows and image', 'fancy');
    toggle('Hop up blocks automatically', 'autoJump');
    toggle('Camera bobbing', 'bobbing');
  }
}

function slotElement(id: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'slot';
  el.title = '';
  const img = new Image();
  img.src = itemIcon(id);
  img.alt = BLOCKS[id].name;
  img.draggable = false;
  el.append(img);
  return el;
}
