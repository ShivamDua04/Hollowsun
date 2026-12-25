import * as THREE from 'three';
import type { HumanoidLook } from '../core/contract';

/**
 * Faces and masks are painted on a canvas: left half colour, right half glow; top row eyes open, bottom row closed.
 * The head projects the painting straight from the front, see FACE_BOX.
 */
export const FACE_BOX = { x: 0.122, y0: -0.062, y1: 0.182 } as const;
const S = 256;
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const shade = (c: number, k: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

type Draw = (x: CanvasRenderingContext2D, glow: boolean, closed: boolean) => void;
/** Mirrors a drawing to both sides of the face. x runs outwards from the middle. */
const both = (x: CanvasRenderingContext2D, fn: (side: number) => void) => {
  for (const s of [1, -1]) { x.save(); x.translate(S / 2, 0); x.scale(s, 1); fn(s); x.restore(); }
};
const shape = (x: CanvasRenderingContext2D, c: string, pts: number[][], stroke?: number) => {
  x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) { if (p.length === 2) x.lineTo(p[0], p[1]); else x.quadraticCurveTo(p[0], p[1], p[2], p[3]); }
  if (stroke) { x.lineWidth = stroke; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = c; x.stroke(); } else { x.closePath(); x.fillStyle = c; x.fill(); }
};

const soft = (l: HumanoidLook) => l.outfit === 'dress' || l.hairStyle === 'bob';

function drawEyes(look: HumanoidLook, x: CanvasRenderingContext2D, glow: boolean, closed: boolean) {
  const wide = soft(look), glowing = look.eyeGlow ?? 0, iris = css(look.eyes), brow = css(shade(look.hair, 0.55));
  const y = 118, h = wide ? 30 : 21;
  both(x, () => {
    if (closed) { if (!glow) shape(x, '#0a070a', [[22, y + 12], [44, y + (wide ? 24 : 18), 72, y + 8]], 7); return; }
    const eye = [[20, y + 6], [30, y - h * 0.62, 52, y - h * 0.62], [70, y - h * 0.6, 77, y - 2], [66, y + h * 0.62, 46, y + h * 0.68], [28, y + h * 0.6, 20, y + 6]];
    x.save();
    x.beginPath(); x.moveTo(eye[0][0], eye[0][1]); for (const p of eye.slice(1)) x.quadraticCurveTo(p[0], p[1], p[2], p[3]); x.clip();
    if (!glow) { x.fillStyle = glowing > 0.6 ? css(shade(look.eyes, 0.22)) : '#e9e3e6'; x.fillRect(0, 0, S, S); x.fillStyle = 'rgba(20,8,30,0.45)'; x.fillRect(0, y - h, S, h * 0.72); }
    const cx = 47, ry = h * 0.8, rx = wide ? 14.5 : 12;
    const g = x.createRadialGradient(cx, y + 4, 1, cx, y, ry);
    if (glow) { g.addColorStop(0, `rgba(255,255,255,${glowing})`); g.addColorStop(1, `rgba(200,200,200,${glowing * 0.75})`); } else { g.addColorStop(0, css(shade(look.eyes, 1.55))); g.addColorStop(0.6, iris); g.addColorStop(1, css(shade(look.eyes, 0.45))); }
    x.fillStyle = g; x.beginPath(); x.ellipse(cx, y, rx, ry, 0, 0, 7); x.fill();
    x.fillStyle = glow ? '#000' : '#0c0508'; x.beginPath(); x.ellipse(cx, y + 1, 3.6, ry * 0.52, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(cx + 5, y - 7, 3.6, 4.4, 0, 0, 7); x.fill();
    x.restore();
    if (glow) return;
    // Heavy upper lid with a flick, thin lower lid, brow angled down to the nose.
    shape(x, '#0a070a', [[15, y + 5], [28, y - h * 0.86, 52, y - h * 0.84], [73, y - h * 0.8, 86, y - 10], [76, y - 3], [68, y - h * 0.5, 50, y - h * 0.52], [32, y - h * 0.5, 15, y + 5]]);
    shape(x, 'rgba(30,8,16,0.75)', [[34, y + h * 0.66], [48, y + h * 0.82, 66, y + h * 0.4]], 2.4);
    if (wide) { shape(x, '#0a070a', [[76, y - 8], [90, y - 20]], 3.4); shape(x, '#0a070a', [[72, y - 14], [83, y - 27]], 3); }
    shape(x, brow, wide ? [[20, y - 32], [48, y - 45, 82, y - 33], [48, y - 39, 20, y - 28]] : [[11, y - 20], [44, y - 41, 86, y - 40], [80, y - 34], [44, y - 32, 14, y - 11]]);
  });
}

function drawFace(look: HumanoidLook, streak: boolean): Draw {
  const line = 'rgba(60,18,26,0.85)', blush = 'rgba(150,40,50,0.16)';
  return (x, glow, closed) => {
    drawEyes(look, x, glow, closed);
    if (glow) return;
    // Nose and mouth stay tiny, the way they are drawn in ink.
    shape(x, line, [[131, 149], [128, 157], [133, 159]], 2.6);
    shape(x, line, soft(look) ? [[116, 188], [128, 193, 140, 188]] : [[111, 190], [130, 187, 145, 191]], 3.4);
    both(x, () => { const g = x.createRadialGradient(62, 152, 2, 62, 152, 26); g.addColorStop(0, blush); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(30, 120, 70, 60); });
    if (streak) {
      // The hero's mark: a cracked line under one eye.
      shape(x, '#6d0f1c', [[176, 137], [181, 152], [174, 160], [180, 178]], 4);
      shape(x, '#6d0f1c', [[178, 153], [188, 160]], 2.6);
    }
    if (look.height > 1.95) shape(x, 'rgba(90,30,34,0.8)', [[72, 84], [86, 118], [82, 150]], 5);
  };
}

/** Slit eyes shared by the masks. */
const slits = (x: CanvasRenderingContext2D, glow: boolean, look: HumanoidLook, pts: number[][]) => both(x, () => {
  if (!glow) shape(x, '#08050a', pts);
  x.save(); x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) { if (p.length === 2) x.lineTo(p[0], p[1]); else x.quadraticCurveTo(p[0], p[1], p[2], p[3]); } x.closePath(); x.clip();
  const c = pts.reduce((a, p) => [a[0] + p[p.length - 2] / pts.length, a[1] + p[p.length - 1] / pts.length], [0, 0]);
  x.fillStyle = glow ? `rgba(255,255,255,${Math.max(0.75, look.eyeGlow ?? 0)})` : css(look.eyes);
  x.beginPath(); x.ellipse(c[0], c[1], 9, 7, 0, 0, 7); x.fill();
  x.restore();
});

function drawMask(look: HumanoidLook): Draw | null {
  const red = css(look.accent), ink = '#120b10';
  switch (look.mask) {
    case 'fox': return (x, glow) => {
      slits(x, glow, look, [[26, 122], [46, 104, 82, 100], [72, 120, 48, 128], [34, 128, 26, 122]]);
      if (glow) return;
      both(x, () => {
        shape(x, red, [[20, 104], [50, 88, 88, 82], [56, 98, 26, 116]]);
        shape(x, red, [[58, 150], [84, 146, 104, 134]], 5); shape(x, red, [[56, 164], [82, 164, 100, 156]], 5);
        shape(x, ink, [[0, 186], [14, 196, 34, 184]], 4);
      });
      shape(x, red, [[128, 44], [140, 66], [128, 88], [116, 66]]);
      shape(x, ink, [[116, 166], [128, 162, 140, 166], [128, 180]]);
    };
    case 'blank': return (x, glow) => {
      slits(x, glow, look, [[26, 122], [50, 110, 74, 118], [50, 130, 26, 122]]);
      if (glow) return;
      shape(x, ink, [[150, 20], [142, 58], [154, 84], [146, 128], [162, 152], [150, 184], [160, 226]], 4.4);
      shape(x, ink, [[162, 152], [186, 160], [200, 150]], 3); shape(x, ink, [[150, 184], [130, 194]], 3);
      shape(x, ink, [[154, 84], [178, 92], [190, 84]], 2.6); shape(x, ink, [[146, 110], [128, 124]], 2.2);
      shape(x, red, [[74, 134], [72, 160], [78, 190]], 7);
    };
    case 'oni': return (x, glow) => {
      slits(x, glow, look, [[18, 126], [44, 104, 82, 98], [76, 124, 46, 130], [28, 134, 18, 126]]);
      if (glow) return;
      both(x, () => {
        shape(x, ink, [[8, 106], [40, 84, 94, 74], [92, 88], [44, 98, 12, 120]]);
        shape(x, ink, [[0, 178], [46, 168, 76, 184], [60, 214, 0, 212]]);
        for (const k of [8, 24, 40]) shape(x, '#eadfca', [[k, 177], [k + 13, 177], [k + 6, 190]]);
        shape(x, '#eadfca', [[46, 206], [58, 200], [60, 160]]);
        shape(x, ink, [[20, 146], [40, 154, 58, 146]], 4);
      });
    };
    case 'half': return (x, glow, closed) => {
      drawEyes(look, x, glow, closed);
      if (glow) return;
      // Covers nose to chin like a duelist's face guard.
      shape(x, css(shade(look.primary, 0.7)), [[0, 140], [70, 154, 128, 136], [186, 154, 256, 140], [256, 246], [0, 246]]);
      shape(x, red, [[0, 140], [70, 154, 128, 136], [186, 154, 256, 140]], 4);
      for (let i = -3; i <= 3; i++) shape(x, 'rgba(0,0,0,0.65)', [[128 + i * 15, 178], [128 + i * 12, 206]], 5);
    };
    case 'veil': return (x, glow) => {
      // Only the eyes show through the cloth, and a mark like a closed gate.
      slits(x, glow, look, [[24, 122], [44, 104, 80, 108], [66, 132, 24, 122]]);
      if (glow) return;
      for (const [y, w] of [[34, 10], [54, 22], [74, 14]]) shape(x, red, [[128 - w, y], [128, y + 7, 128 + w, y]], 4);
      shape(x, red, [[128, 20], [128, 92]], 3);
      both(x, () => shape(x, red, [[52, 142], [54, 176, 44, 206]], 3));
    };
    default: return null;
  }
}

const cache = new Map<string, THREE.CanvasTexture>();
export function faceTexture(look: HumanoidLook, streak = false): THREE.Texture {
  const key = [look.skin, look.hair, look.eyes, look.eyeGlow, look.accent, look.primary, look.mask, soft(look), look.height > 1.95, streak].join();
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const x = c.getContext('2d')!, draw = drawMask(look) ?? drawFace(look, streak);
  for (const closed of [false, true]) for (const glow of [false, true]) {
    x.save();
    x.beginPath(); x.rect(glow ? S : 0, closed ? S : 0, S, S); x.clip();
    x.translate(glow ? S : 0, closed ? S : 0);
    if (glow) { x.fillStyle = '#000'; x.fillRect(0, 0, S, S); }
    draw(x, glow, closed);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
/** Maps a head-space point to the painting. The back of the head is sent below it, where the canvas is empty. */
export function faceUv(x: number, y: number, z: number): [number, number] {
  return [0.5 + x / (FACE_BOX.x * 2), z > 0.02 ? -1 : (y - FACE_BOX.y0) / (FACE_BOX.y1 - FACE_BOX.y0)];
}
