import type { ItemId, Rarity, WeaponId } from '../../core/contract';
import { ITEMS } from '../items';
import { RARITY_COLOR } from '../economy';
import type { Layer } from './layer';
import { THINGS } from './things';
import { weaponArt } from './weapons';

const SIZE = 128, INK = '#09060d';
type Pen = CanvasRenderingContext2D;

const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
function sheet(): [HTMLCanvasElement, Pen] {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return [c, c.getContext('2d')!];
}

function paint(x: Pen, l: Layer) {
  x.save();
  // `shape@mask` limits a shape to the inside of another one.
  const [shape, mask] = l.d.split('@');
  if (mask) x.clip(new Path2D(mask));
  const p = new Path2D(shape);
  x.globalAlpha = l.alpha ?? 1;
  x.lineJoin = x.lineCap = 'round';
  if (l.fill) {
    if (typeof l.fill === 'string') x.fillStyle = l.fill;
    else { const g = x.createLinearGradient(...(l.line ?? [22, 12, 78, 88])); g.addColorStop(0, l.fill[0]); g.addColorStop(1, l.fill[1]); x.fillStyle = g; }
    if (l.glow) { x.shadowColor = l.glow; x.shadowBlur = 16; }
    x.fill(p);
    x.shadowBlur = 0;
    if (!mask) { x.strokeStyle = INK; x.lineWidth = 1.5; x.stroke(p); }
  }
  if (l.stroke) {
    x.strokeStyle = l.stroke; x.lineWidth = l.width ?? 2;
    if (l.glow) { x.shadowColor = l.glow; x.shadowBlur = 12; }
    x.stroke(p);
  }
  x.restore();
}

/** The same picture in one flat colour. */
function tinted(src: HTMLCanvasElement, color: string) {
  const [c, x] = sheet();
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, SIZE, SIZE);
  return c;
}

/** Rare things carry a mark behind them: a brush stroke, claw marks, or the burning ring of the eaten sun. */
function emblem(x: Pen, rarity: Rarity) {
  if (rarity === 'common') return;
  const color = css(RARITY_COLOR[rarity]);
  x.save();
  x.scale(SIZE / 100, SIZE / 100);
  x.fillStyle = x.strokeStyle = color; x.shadowColor = color; x.shadowBlur = 10; x.lineCap = 'round';
  if (rarity === 'rare') { x.globalAlpha = 0.3; x.fill(new Path2D('M4 78C22 58 60 34 97 20C80 40 90 40 72 54C52 68 26 84 6 92C14 84 10 82 4 78Z')); }
  else if (rarity === 'cursed') { x.globalAlpha = 0.42; x.fill(new Path2D('M8 14C34 30 60 58 82 97C54 70 28 44 8 14ZM30 6C56 24 80 52 95 84C72 58 50 34 30 6ZM3 40C22 52 40 72 52 95C32 80 14 62 3 40Z')); }
  else {
    const ring = x.createRadialGradient(50, 50, 28, 50, 50, 49);
    ring.addColorStop(0, 'rgba(255,120,30,0)'); ring.addColorStop(0.35, 'rgba(255,90,30,.75)'); ring.addColorStop(0.55, 'rgba(255,180,70,.6)'); ring.addColorStop(1, 'rgba(255,80,30,0)');
    x.shadowBlur = 0; x.fillStyle = ring; x.fillRect(0, 0, 100, 100);
    x.fillStyle = '#ffb040'; x.globalAlpha = 0.55; x.beginPath();
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = 41 + ((i * 7) % 5) * 2; x.moveTo(50 + Math.cos(a - 0.05) * 36, 50 + Math.sin(a - 0.05) * 36); x.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); x.lineTo(50 + Math.cos(a + 0.05) * 36, 50 + Math.sin(a + 0.05) * 36); }
    x.fill();
  }
  x.restore();
}

function render(layers: readonly Layer[], rarity: Rarity, fit?: readonly [scale: number, down: number]): HTMLCanvasElement {
  const [art, a] = sheet();
  a.save();
  a.scale(SIZE / 100, SIZE / 100);
  a.translate(50, 50);
  if (fit) { a.rotate(Math.PI / 4); a.scale(fit[0], fit[0]); a.translate(0, fit[1]); } else a.scale(0.84, 0.84);
  a.translate(-50, -50);
  for (const l of layers) paint(a, l);
  a.restore();

  // Ink shadow and hatching on the side away from the light.
  a.globalCompositeOperation = 'source-atop';
  const shade = a.createLinearGradient(SIZE * 0.3, SIZE * 0.25, SIZE * 0.85, SIZE * 0.9);
  shade.addColorStop(0, 'rgba(9,6,13,0)'); shade.addColorStop(1, 'rgba(9,6,13,.5)');
  a.fillStyle = shade; a.fillRect(0, 0, SIZE, SIZE);
  a.strokeStyle = 'rgba(9,6,13,.3)'; a.lineWidth = 1.3;
  a.beginPath();
  for (let i = 0; i < 15; i++) { const k = SIZE * 1.12 + i * 6.5; a.moveTo(k - SIZE * 0.5, SIZE * 0.5); a.lineTo(k - SIZE, SIZE); }
  a.stroke();
  a.globalCompositeOperation = 'source-over';

  const [out, x] = sheet();
  emblem(x, rarity);
  const ink = tinted(art, INK), light = tinted(art, '#fff4e0');
  const [rim, r] = sheet();
  r.drawImage(light, 0, 0);
  r.globalCompositeOperation = 'destination-out';
  r.drawImage(ink, 1.6, 1.8);
  for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; x.drawImage(ink, Math.cos(t) * 2.6, Math.sin(t) * 2.6); }
  x.drawImage(art, 0, 0);
  x.globalAlpha = 0.6;
  x.drawImage(rim, 0, 0);
  return out;
}

const canvases = new Map<ItemId, HTMLCanvasElement>(), urls = new Map<ItemId, string>();
const UNKNOWN: Layer[] = [{ d: 'M50 8L88 50L50 92L12 50Z', fill: ['#4a4458', '#14101a'] }, { d: 'M38 38C38 24 62 24 62 38C62 50 50 48 50 60M50 72L50 73', stroke: '#e8dcc0', width: 6 }];

/** Painted icon for any item that is not a block, 128 pixels square on a transparent background. */
export function iconCanvas(id: ItemId): HTMLCanvasElement {
  let c = canvases.get(id);
  if (!c) {
    const def = ITEMS.get(id);
    c = def?.kind === 'weapon' ? weaponIcon(id as WeaponId) : render(THINGS[id] ?? UNKNOWN, def?.rarity ?? 'common');
    canvases.set(id, c);
  }
  return c;
}
/** The one place weapon icons are made, so real renders can replace the paintings later. */
export const weaponIcon = (id: WeaponId) => render(weaponArt(id), ITEMS.get(id)!.rarity, WIDE[id] ?? [0.9, 0]);
/** Scale and offset along the blade for weapons whose heads would leave the picture. */
const WIDE: Partial<Record<WeaponId, readonly [number, number]>> = { lastharvest: [0.74, 9], furnacemaul: [0.76, 5], stormpiercer: [0.86, 1], widowpike: [0.88, 0] };

export function itemArt(id: ItemId): string {
  let u = urls.get(id);
  if (!u) urls.set(id, (u = iconCanvas(id).toDataURL()));
  return u;
}
/** True if an item has its own painting, for tests. */
export const hasArt = (id: ItemId) => id in THINGS || ITEMS.get(id)?.kind === 'weapon';
