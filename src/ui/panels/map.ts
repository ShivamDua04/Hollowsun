import { BIOMES } from '../../worldgen';
import type { Ctx, Site } from '../../core/contract';
import type { Story } from '../../story/story';
import { button, el } from '../dom';
import { siteIcon } from '../icons';
import { pins } from '../../world/pins';
import { roman } from './items';

const PX = 64, STEP = 5, SPAN = PX * STEP; // one tile is 64 pixels of 5 blocks each
/** Ink-map colours, matched by words in the biome name so new biomes still get something sensible. */
const INKS: [RegExp, [number, number, number]][] = [
  [/ocean|sea|water|lake/i, [13, 11, 24]], [/beach|sand|desert|dune|bone/i, [142, 124, 104]], [/snow|frost|pale|ice/i, [176, 176, 188]], [/mountain|peak|spire|storm/i, [86, 78, 98]],
  [/crimson|maple|blood|red/i, [124, 24, 38]], [/ember|ash|burn|cinder|calder/i, [92, 60, 52]], [/void|violet/i, [62, 40, 92]], [/birch|blossom/i, [118, 92, 104]], [/forest|wood/i, [70, 40, 52]], [/plain|field|meadow|grass|moor/i, [66, 56, 62]],
];

/** Terrain drawn from the generator a little at a time. Tiles survive closing the map. */
class Terrain {
  private tiles = new Map<string, { c: HTMLCanvasElement; row: number }>();
  private inks = BIOMES.map((b) => INKS.find(([re]) => re.test(b))?.[1] ?? [74, 62, 70]);
  constructor(private ctx: Ctx) {}

  tile(tx: number, tz: number) {
    const k = `${tx},${tz}`;
    let t = this.tiles.get(k);
    if (!t) { const c = document.createElement('canvas'); c.width = c.height = PX; t = { c, row: 0 }; this.tiles.set(k, t); }
    return t;
  }

  /** Works on the given tiles in order until the time is up. Returns true if anything was drawn. */
  work(list: [number, number][], ms: number): boolean {
    const end = performance.now() + ms, gen = this.ctx.world.gen;
    let any = false;
    for (const [tx, tz] of list) {
      const t = this.tile(tx, tz);
      if (t.row >= PX) continue;
      const x = t.c.getContext('2d')!, img = x.createImageData(PX, 1);
      while (t.row < PX) {
        const wz = tz * SPAN + t.row * STEP;
        let west = gen.column(tx * SPAN - STEP, wz).h;
        for (let i = 0; i < PX; i++) {
          const c = gen.column(tx * SPAN + i * STEP, wz), ink = this.inks[c.biome] ?? [74, 62, 70], slope = c.h - west;
          west = c.h;
          const contour = c.h % 9 === 0 ? 0.8 : 1, k = Math.max(0.35, (0.72 + (c.h - 50) * 0.009 + slope * 0.07) * contour);
          img.data.set([ink[0] * k, ink[1] * k, ink[2] * k, 255], i * 4);
        }
        x.putImageData(img, 0, t.row++);
        any = true;
        if (performance.now() > end) return true;
      }
    }
    return any;
  }
}
let terrain: Terrain | null = null;

export class MapPanel {
  readonly root = el('div', 'map-panel');
  private c = el('canvas'); private marks = el('div', 'marks'); private info = el('div', 'legend');
  private x = 0; private z = 0; private zoom = 1; private dirty = true;
  private story: Story;

  constructor(private ctx: Ctx, private travel: (at: { x: number; y: number; z: number }) => void) {
    terrain ??= new Terrain(ctx);
    this.story = ctx.story as Story;
    this.x = ctx.player.pos.x; this.z = ctx.player.pos.z;
    const view = el('div', 'view', this.c, this.marks);
    this.root.append(view, this.info);
    let drag: { x: number; y: number } | null = null;
    view.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button')) { drag = { x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); } });
    view.addEventListener('pointermove', (e) => { if (!drag) return; const k = this.blocks; this.x -= (e.clientX - drag.x) * k; this.z -= (e.clientY - drag.y) * k; drag = { x: e.clientX, y: e.clientY }; this.dirty = true; });
    view.addEventListener('pointerup', () => { drag = null; });
    view.addEventListener('wheel', (e) => { this.zoom = Math.max(0.45, Math.min(4, this.zoom * Math.exp(-e.deltaY * 0.002))); this.dirty = true; }, { passive: true });
    this.legend(null);
  }

  /** Blocks per CSS pixel. */
  private get blocks() { return 1.7 / this.zoom * (900 / innerHeight); }

  /** Everywhere that burns for the player: road lanterns, and the hearth at home. */
  private get flames() { const h = this.ctx.rpg.homestead.hearth; return h ? [...this.story.lit, h.stand] : this.story.lit; }
  private walk(to: { x: number; y: number; z: number }) {
    const p = this.ctx.player.pos, here = this.flames.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < 14);
    if (Math.hypot(to.x - p.x, to.z - p.z) < 14) return el('p', 'hint', 'You are here. From this flame you can walk to any other.');
    return here && !this.ctx.combat.inCombat ? button(el('span', {}, 'Walk through the flame'), 'act', () => this.travel(to)) : el('p', 'hint', 'Stand at a lit shrine or your hearth to walk from one flame to another.');
  }

  private home() {
    const h = this.ctx.rpg.homestead.hearth, p = this.ctx.player.pos;
    if (h) this.info.replaceChildren(el('h2', {}, 'Your hearth'), el('p', {}, `Home, ${Math.round(Math.hypot(h.x - p.x, h.z - p.z))} m away`), this.walk(h.stand));
  }

  private legend(site: Site | null) {
    const p = this.ctx.player.pos, s = this.story, box: (HTMLElement | null)[] = [];
    if (site) {
      const lit = s.lit.find((l) => Math.hypot(l.x - site.x, l.z - site.z) < site.radius + 12);
      box.push(el('h2', {}, site.name), el('p', {}, `${{ sanctuary: 'Sanctuary', arena: 'Court of a Sovereign', dungeon: 'Dungeon', shrine: lit ? 'Lit shrine' : 'Dark shrine', landmark: 'Landmark' }[site.kind]}, ${Math.round(Math.hypot(site.x - p.x, site.z - p.z))} m away`));
      if (site.kind !== 'sanctuary' && site.kind !== 'shrine') box.push(el('p', {}, `Danger ${roman(site.tier)}`));
      if (lit) box.push(this.walk(lit));
    } else {
      const q = s.trackedQuest;
      box.push(el('h2', {}, 'The dark'), q ? el('p', {}, `${q.title}. ${q.detail}`) : null, el('p', 'hint', 'Drag to move, scroll to zoom. Choose a place to read about it.'), button(el('span', {}, 'Find me'), 'act', () => { this.x = p.x; this.z = p.z; this.dirty = true; }));
    }
    this.info.replaceChildren(...box.filter((b): b is HTMLElement => !!b));
  }

  update() {
    const W = this.root.firstElementChild!.clientWidth, H = this.root.firstElementChild!.clientHeight;
    if (!W) return;
    const dpr = Math.min(2, devicePixelRatio);
    if (this.c.width !== Math.round(W * dpr) || this.c.height !== Math.round(H * dpr)) { this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr); this.dirty = true; }
    const k = this.blocks, x0 = this.x - (W / 2) * k, z0 = this.z - (H / 2) * k, list: [number, number][] = [];
    for (let tz = Math.floor(z0 / SPAN); tz * SPAN < z0 + H * k; tz++) for (let tx = Math.floor(x0 / SPAN); tx * SPAN < x0 + W * k; tx++) list.push([tx, tz]);
    const far = ([tx, tz]: [number, number]) => Math.hypot((tx + 0.5) * SPAN - this.x, (tz + 0.5) * SPAN - this.z);
    list.sort((a, b) => far(a) - far(b));
    if (terrain!.work(list, 7)) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    const g = this.c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#0a070d'; g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    for (const [tx, tz] of list) g.drawImage(terrain!.tile(tx, tz).c, (tx * SPAN - x0) / k, (tz * SPAN - z0) / k, SPAN / k + 0.6, SPAN / k + 0.6);
    this.fog(g, x0, z0, W, H, k);
    this.place(x0, z0, W, H, k);
  }

  /** Land you have not walked stays under ink. */
  private fog(g: CanvasRenderingContext2D, x0: number, z0: number, W: number, H: number, k: number) {
    if (this.ctx.mode === 'builder') return;
    const cell = this.story.cell, w = Math.ceil((W * k) / cell) + 3, h = Math.ceil((H * k) / cell) + 3, cx = Math.floor(x0 / cell) - 1, cz = Math.floor(z0 / cell) - 1;
    const m = document.createElement('canvas'); m.width = w; m.height = h;
    const x = m.getContext('2d')!;
    x.fillStyle = 'rgba(7,5,10,.72)'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.story.walked.has(`${cx + i},${cz + j}`)) x.clearRect(i, j, 1, 1);
    g.imageSmoothingQuality = 'high';
    g.drawImage(m, (cx * cell - x0) / k, (cz * cell - z0) / k, (w * cell) / k, (h * cell) / k);
  }

  private place(x0: number, z0: number, W: number, H: number, k: number) {
    const s = this.story, p = this.ctx.player, q = s.trackedQuest?.target, out: HTMLElement[] = [], spots: Spot[] = [];
    const put = (e: HTMLElement, x: number, z: number) => { const l = (x - x0) / k, t = (z - z0) / k; if (l < 0 || t < 0 || l > W || t > H) return; e.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px) translate(-50%, -50%)`; out.push(e); spots.push({ e, x: l, y: t }); };
    const sites = new Map([...this.ctx.sites(this.x, this.z, Math.hypot(W, H) * k * 0.5), ...this.ctx.world.gen.structures.major].map((v) => [v.id, v]));
    for (const v of sites.values()) {
      if (this.ctx.mode === 'story' && !s.seen.has(v.id) && v.kind !== 'sanctuary') continue;
      const lit = v.kind === 'shrine' && s.lit.some((l) => Math.hypot(l.x - v.x, l.z - v.z) < v.radius + 12), done = v.sovereign && s.slain.has(v.sovereign);
      put(el('button', { class: `site ${v.kind}${lit ? ' lit' : ''}${done ? ' done' : ''}`, html: siteIcon(v.kind), attr: { type: 'button', 'aria-label': v.name }, on: { click: () => this.legend(v) } }, el('span', {}, v.name)), v.x, v.z);
    }
    const home = this.ctx.rpg.homestead.hearth;
    if (home) put(el('button', { class: 'site hearth', html: siteIcon('hearth'), attr: { type: 'button', 'aria-label': 'Your hearth' }, on: { click: () => this.home() } }, el('span', {}, 'Your hearth')), home.x, home.z);
    for (const n of pins()) put(el('div', { class: `site ${n.kind}`, html: siteIcon(n.kind), attr: { title: n.name } }, el('span', {}, n.name)), n.x, n.z);
    for (const g of this.ctx.rpg.graves) put(el('div', { class: 'site grave', html: siteIcon('grave'), attr: { title: 'Your grave' } }, el('span', {}, 'Your grave')), g.pos.x, g.pos.z);
    if (q) put(el('div', { class: 'goal', html: siteIcon('quest') }), q.x, q.z);
    const me = el('div', { class: 'me', html: siteIcon('player') });
    (me.firstElementChild as SVGElement).style.transform = `rotate(${-p.yaw}rad)`;
    put(me, p.pos.x, p.pos.z);
    this.marks.replaceChildren(...out);
    declutter(spots);
  }
}

interface Spot { e: HTMLElement; x: number; y: number }
type Box = [left: number, top: number, right: number, bottom: number];
/** Who gets to keep a name when names collide: the places that matter most to the player first. */
const RANK = ['hearth', 'grave', 'arena', 'sanctuary', 'dungeon', 'landmark', 'shrine'], MUST = 3;
const SIDES = ['below', 'above', 'right', 'left'] as const;
const meets = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Close places, such as a hearth next to a shrine, would print their names over each other.
 * Each name tries below its mark, then above, right and left, and is left for hovering when none is free.
 * Names never cover names.
 * Marks stacked on top of its own, like the player standing at the hearth, do not count against it.
 */
function declutter(spots: Spot[]) {
  const marks: (Box & { x: number; y: number })[] = [], words: Box[] = [], named: { spot: Spot; span: HTMLElement; w: number; h: number; half: number; rank: number }[] = [];
  for (const spot of spots) {
    // The icon, not the element: markers like the player arrow are blocks as wide as the map.
    const half = (spot.e.firstElementChild?.getBoundingClientRect().width ?? spot.e.offsetWidth) / 2 + 1, span = spot.e.querySelector('span');
    marks.push(Object.assign([spot.x - half, spot.y - half, spot.x + half, spot.y + half] as Box, { x: spot.x, y: spot.y }));
    const kind = RANK.findIndex((r) => spot.e.classList.contains(r));
    if (span && kind >= 0) { delete span.dataset.side; named.push({ spot, span, w: span.offsetWidth + 6, h: span.offsetHeight + 2, half, rank: kind }); }
  }
  named.sort((a, b) => a.rank - b.rank);
  for (const { spot: { x, y }, span, w, h, half, rank } of named) {
    // Shrine names only show on hover anyway; they must not push others aside.
    if (rank === RANK.length - 1) continue;
    const boxes: Box[] = [[x - w / 2, y + half, x + w / 2, y + half + h], [x - w / 2, y - half - h, x + w / 2, y - half], [x + half, y - h / 2, x + half + w, y + h / 2], [x - half - w, y - h / 2, x - half, y + h / 2]];
    const unworded = (b: Box) => !words.some((t) => meets(b, t));
    const clear = (b: Box) => unworded(b) && !marks.some((m) => (Math.abs(m.x - x) >= half || Math.abs(m.y - y) >= half) && meets(b, m));
    // Home, graves, courts and the sanctuary would rather cover a neighbour's mark than go without a name.
    let free = boxes.findIndex(clear);
    if (free < 0 && rank <= MUST) free = boxes.findIndex(unworded);
    span.dataset.side = free < 0 ? 'hidden' : SIDES[free];
    if (free >= 0) words.push(boxes[free]);
  }
}
