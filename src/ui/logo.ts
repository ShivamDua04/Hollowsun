import { measure, paintStroke, paintWord, splatter } from './brush';
import { el } from './dom';

const BONE = '#f1e8d6', CRIMSON = '#e3122c';

function canvas(w: number, h: number, cls: string) {
  const k = Math.min(2, devicePixelRatio || 1), c = el('canvas', cls);
  c.width = w * k; c.height = h * k;
  const x = c.getContext('2d')!;
  x.scale(k, k);
  return [c, x] as const;
}

/** The eaten sun as one brush circle: a crimson corona around nothing. */
export function paintEclipse(): HTMLElement {
  const S = 760, m = S / 2, [c, x] = canvas(S, S, 'eclipse-ink');
  const disc = x.createRadialGradient(m, m, 120, m, m, 300);
  disc.addColorStop(0, '#020104'); disc.addColorStop(0.86, '#040207'); disc.addColorStop(1, 'rgba(4,2,7,0)');
  x.fillStyle = disc;
  x.beginPath(); x.arc(m, m, 300, 0, 7); x.fill();
  const arc = (r: number, from: number, to: number, wobble = 0) => {
    const pts: number[] = [];
    for (let i = 0; i <= 16; i++) { const a = from + ((to - from) * i) / 16, q = r + Math.sin(i * 1.7) * wobble; pts.push(m + Math.cos(a) * q, m + Math.sin(a) * q); }
    return pts;
  };
  x.globalAlpha = 0.5;
  paintStroke(x, arc(296, -2.3, 3.4, 7), 62, { color: '#5c0714', seed: 11, dry: 0.7 });
  x.globalAlpha = 1;
  paintStroke(x, arc(284, -2.45, 3.25, 4), 58, { color: CRIMSON, seed: 5, dry: 0.62 });
  paintStroke(x, arc(268, -2.2, 0.6, 2), 15, { color: '#ff6a4d', seed: 9, dry: 0.8 });
  // Cracks where the light still gets out.
  for (const [a, len, w] of [[-0.55, 150, 9], [0.95, 96, 7], [2.5, 128, 8], [-1.95, 82, 6]]) {
    let r = 264, b = a;
    for (let i = 0; i < 4; i++) {
      const r1 = r - len / 4, b1 = a + [0.09, -0.05, 0.12, 0.02][i] * (len / 100);
      const p0 = [m + Math.cos(b) * r, m + Math.sin(b) * r], p1 = [m + Math.cos(b1) * r1, m + Math.sin(b1) * r1];
      paintStroke(x, [...p0, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, p1[0] + (p1[0] - p0[0]) * 0.1, p1[1] + (p1[1] - p0[1]) * 0.1], w * (1 - i * 0.18) * 1.5, { color: '#ff3a3a', seed: 40 + i, dry: 0.1 });
      r = r1; b = b1;
    }
  }
  splatter(x, m + 210, m - 190, 130, 46, { color: CRIMSON, seed: 4 });
  splatter(x, m - 250, m + 160, 100, 26, { color: CRIMSON, seed: 8 });
  return c;
}

/** The name, cut in two by a single stroke of a sword. */
export function paintTitle(): HTMLElement {
  const text = 'HOLLOWSUN', w = measure(text), padX = 40, padY = 46, W = Math.ceil(w + padX * 2), H = 100 + padY * 2, Z = 1.6;
  const half = (top: boolean) => {
    const [c, x] = canvas(W * Z, H * Z, `title-half ${top ? 'top' : 'bottom'}`);
    x.scale(Z, Z);
    // The cut runs from low on the left to high on the right.
    const l = padY + 78, r = padY + 34;
    x.beginPath();
    if (top) { x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, r - 0.7); x.lineTo(0, l - 0.7); } else { x.moveTo(0, H); x.lineTo(W, H); x.lineTo(W, r + 0.7); x.lineTo(0, l + 0.7); }
    x.clip();
    x.translate(padX, padY);
    paintWord(x, text, { color: BONE, seed: 3, dry: 0.42, weight: 1.12 });
    return c;
  };
  const box = el('div', { class: 'title-word', attr: { role: 'img', 'aria-label': text } }, half(false), half(true), el('i', 'title-cut'));
  box.style.setProperty('--ratio', String(W / H));
  return box;
}
