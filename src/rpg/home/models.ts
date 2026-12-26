import type * as THREE from 'three';
import { Sculpt } from '../world/sculpt';

/** Models face -Z and fill one cell, so that homes can be packed tightly. Each is built once and shared by every copy. */
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, draw: (s: Sculpt) => void) => {
  let g = cache.get(key);
  if (!g) { const s = new Sculpt(); draw(s); cache.set(key, (g = s.build())); }
  return g;
};

const INK = 0x17131c, IRON = 0x57505f, STONE = 0x4b4654, DARK = 0x2c2833, BONE = 0xcfc3ab, PAPER = 0xe6dcc4, RED = 0x9c1226, GOLD = 0xc59a4a, LACQUER = 0x4a1420, HOT = 0xff7a24;

/** A sunken hearth in a lacquer frame, with three bent irons to hold the kettle. */
export const hearthBase = () => once('hearth', (s) => {
  s.box(1.0, 0.1, 1.0, DARK, { at: [0, 0.05, 0] });
  for (const k of [-1, 1]) {
    s.box(1.04, 0.14, 0.13, LACQUER, { at: [0, 0.14, k * 0.455] }); s.box(0.13, 0.14, 0.8, LACQUER, { at: [k * 0.455, 0.14, 0] });
    for (const j of [-1, 1]) { s.box(0.17, 0.19, 0.17, INK, { at: [k * 0.45, 0.135, j * 0.45] }); s.gem(0.035, GOLD, { at: [k * 0.45, 0.24, j * 0.45] }, 0.7); }
  }
  // Ash bed, the ring of stones and what is burning.
  s.post(0.36, 0.39, 0.05, 9, 0x6a626c, { at: [0, 0.12, 0] });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.rock(0.075 + (i % 3) * 0.013, STONE, { at: [Math.cos(a) * 0.31, 0.17, Math.sin(a) * 0.31], turn: [i, i * 2, 0] }); }
  for (const [r, x] of [[0.5, 0], [2.6, 0.02], [4.6, -0.02]]) s.box(0.075, 0.07, 0.36, 0x2a1c1a, { at: [x, 0.2, 0], turn: [0.22, r, 0] });
  for (const [x, z, r] of [[0.03, 0.04, 0.085], [-0.09, -0.05, 0.065], [0.1, -0.07, 0.06], [-0.04, 0.12, 0.055]]) s.rock(r, HOT, { at: [x, 0.17, z], glow: 0.95 });
  // The irons meet over the fire.
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.52, x = Math.cos(a), z = Math.sin(a); s.rod([[x * 0.42, 0.2, z * 0.42], [x * 0.4, 0.62, z * 0.4], [x * 0.2, 1.12, z * 0.2], [-x * 0.03, 1.3, -z * 0.03], [-x * 0.08, 1.42, -z * 0.08]], 0.024, IRON, undefined, 5); }
  s.ring(0.06, 0.026, RED, { at: [0, 1.29, 0] }, 9); s.ring(0.055, 0.024, RED, { at: [0, 1.335, 0], turn: [0.2, 0, 0.1] }, 9);
  // Paper for the ones who do not come in.
  for (const [x, r] of [[-0.1, 0.14], [0.11, -0.12]]) { s.box(0.075, 0.12, 0.008, PAPER, { at: [x, 1.2, -0.17], turn: [0.1, 0, r] }); s.box(0.075, 0.12, 0.008, PAPER, { at: [x + 0.024, 1.09, -0.18], turn: [0.1, 0, r] }); }
  // Two cups: somebody is always expected.
  for (const [x, z] of [[-0.33, -0.42], [0.02, -0.46]]) s.post(0.05, 0.036, 0.075, 7, BONE, { at: [x, 0.25, z] });
});

/** Origin at the hook. */
export const KETTLE_HOOK: [number, number, number] = [0, 1.26, 0];
export const kettle = () => once('kettle', (s) => {
  s.rod([[0, 0, 0], [0.012, -0.12, 0], [0, -0.26, 0]], 0.011, INK, undefined, 4);
  s.rod([[-0.15, -0.46, 0], [-0.14, -0.31, 0], [0, -0.25, 0], [0.14, -0.31, 0], [0.15, -0.46, 0]], 0.014, IRON, undefined, 5);
  s.post(0.1, 0.17, 0.07, 9, IRON, { at: [0, -0.45, 0] }); s.post(0.18, 0.18, 0.1, 9, INK, { at: [0, -0.53, 0] }); s.post(0.18, 0.11, 0.08, 9, INK, { at: [0, -0.62, 0] });
  s.gem(0.032, GOLD, { at: [0, -0.4, 0] }); s.rod([[0.15, -0.55, 0], [0.24, -0.5, 0], [0.28, -0.41, 0]], 0.024, IRON, undefined, 5);
});

/** Squat, iron-bound and tied shut. Nothing like the coffins that chests are made from. */
export const strongboxBody = () => once('strongbox', (s) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.post(0.06, 0.085, 0.13, 6, INK, { at: [x * 0.37, 0.065, z * 0.25] }); s.box(0.1, 0.46, 0.1, IRON, { at: [x * 0.42, 0.35, z * 0.29] }); }
  s.box(0.86, 0.46, 0.6, LACQUER, { at: [0, 0.35, 0] });
  for (const y of [0.17, 0.55]) s.box(0.92, 0.055, 0.66, IRON, { at: [0, y, 0] });
  for (const x of [-0.2, 0.2]) s.box(0.07, 0.4, 0.63, INK, { at: [x, 0.36, 0] });
  for (const x of [-0.42, -0.2, 0.2, 0.42]) for (const y of [0.17, 0.55]) s.gem(0.026, GOLD, { at: [x, y, -0.34] }, 1);
  for (const x of [-1, 1]) s.rod([[x * 0.46, 0.42, -0.12], [x * 0.53, 0.36, -0.08], [x * 0.53, 0.36, 0.08], [x * 0.46, 0.42, 0.12]], 0.02, GOLD, undefined, 5);
  // What shines when it opens.
  s.box(0.78, 0.02, 0.52, 0xffb45a, { at: [0, 0.585, 0], glow: 1 });
});
/** Origin at the hinge. */
export const LID_HINGE: [number, number, number] = [0, 0.59, 0.31];
export const strongboxLid = () => once('strongbox-lid', (s) => {
  s.box(0.92, 0.09, 0.66, LACQUER, { at: [0, 0.045, -0.31] }); s.box(0.76, 0.07, 0.5, LACQUER, { at: [0, 0.12, -0.31] });
  s.box(0.96, 0.035, 0.7, IRON, { at: [0, 0.03, -0.31] });
  for (const x of [-0.2, 0.2]) { s.box(0.075, 0.03, 0.54, INK, { at: [x, 0.165, -0.31] }); s.box(0.075, 0.1, 0.03, INK, { at: [x, 0.09, -0.645] }); }
  // A round lock with an eye in it, and red cord knotted through.
  s.post(0.115, 0.115, 0.035, 12, GOLD, { at: [0, -0.03, -0.665], turn: [Math.PI / 2, 0, 0] }); s.gem(0.06, INK, { at: [0, -0.03, -0.685] }, 0.55); s.gem(0.028, 0xff2e3c, { at: [0, -0.03, -0.7], glow: 0.9 }, 1);
  s.rod([[-0.44, 0.13, -0.31], [-0.15, 0.185, -0.31], [0.15, 0.185, -0.31], [0.44, 0.13, -0.31]], 0.024, RED); s.ring(0.07, 0.022, RED, { at: [-0.055, 0.2, -0.31], turn: [0.3, 0, 0.35] }, 9); s.ring(0.07, 0.022, RED, { at: [0.055, 0.2, -0.31], turn: [-0.3, 0, -0.35] }, 9);
  for (const [x, r] of [[-0.03, 0.12], [0.035, -0.1]]) s.box(0.03, 0.2, 0.014, RED, { at: [x, -0.21, -0.68], turn: [0, 0, r] });
});

/** A grave marker cut down to a plinth. Whatever it was for, it holds swords now. */
export const PLINTH = 0.46;
export const trophyBase = () => once('trophy', (s) => {
  s.post(0.45, 0.5, 0.12, 8, DARK, { at: [0, 0.06, 0], turn: [0, Math.PI / 8, 0] }); s.post(0.32, 0.4, 0.24, 8, STONE, { at: [0, 0.24, 0], turn: [0, Math.PI / 8, 0] }); s.post(0.39, 0.33, 0.1, 8, DARK, { at: [0, 0.41, 0], turn: [0, Math.PI / 8, 0] });
  s.ring(0.29, 0.014, 0xff5a3c, { at: [0, 0.462, 0], glow: 0.95 }, 28); s.ring(0.45, 0.012, 0xff5a3c, { at: [0, 0.125, 0], glow: 0.8 }, 32);
  // Six bone fingers close around the grip.
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52, x = Math.cos(a), z = Math.sin(a); s.rod([[x * 0.26, 0.44, z * 0.26], [x * 0.25, 0.58, z * 0.25], [x * 0.13, 0.7, z * 0.13], [x * 0.085, 0.76, z * 0.085]], 0.022, BONE, undefined, 5); s.gem(0.03, BONE, { at: [x * 0.255, 0.57, z * 0.255] }); }
  s.box(0.2, 0.3, 0.012, 0x7a1024, { at: [0, 0.3, -0.385], turn: [-0.16, 0, 0] }); s.slab([[-0.1, 0], [0.1, 0], [0, -0.09]], 0.012, 0x7a1024, { at: [0, 0.153, -0.409], turn: [-0.16, 0, 0] }); s.gem(0.042, GOLD, { at: [0, 0.31, -0.395] }, 1.6);
  for (const [x, z, h] of [[0.34, -0.26, 0.12], [0.39, -0.12, 0.07], [-0.37, -0.2, 0.09]]) s.post(0.03, 0.04, h, 7, BONE, { at: [x, 0.12 + h / 2, z] });
});
export const TROPHY_CANDLES: [number, number, number][] = [[0.34, 0.25, -0.26], [0.39, 0.2, -0.12], [-0.37, 0.22, -0.2]];

/** A straw mat with a folded red blanket and a hard pillow. Longer than its cell, as people are. */
export const bedroll = () => once('bedroll', (s) => {
  s.box(0.82, 0.06, 1.86, 0x6b5a3e, { at: [0, 0.03, 0] });
  for (let i = -3; i <= 3; i++) s.box(0.84, 0.02, 0.05, 0x8a7550, { at: [0, 0.065, i * 0.26] });
  s.box(0.78, 0.09, 1.0, RED, { at: [0, 0.11, 0.36] }); s.box(0.8, 0.05, 0.16, 0x7a0e1e, { at: [0, 0.17, -0.12] });
  s.box(0.06, 0.1, 1.0, LACQUER, { at: [0.38, 0.12, 0.36] }); s.box(0.06, 0.1, 1.0, LACQUER, { at: [-0.38, 0.12, 0.36] });
  s.box(0.5, 0.12, 0.28, PAPER, { at: [0, 0.12, -0.7], turn: [0.08, 0, 0] }); s.box(0.52, 0.03, 0.3, BONE, { at: [0, 0.19, -0.7] });
  s.post(0.05, 0.04, 0.07, 7, BONE, { at: [0.5, 0.04, -0.75] });
});

/** A scarred table with a vice, a hammer and a saw, and nails driven in where they will be found. */
export const workbench = () => once('workbench', (s) => {
  s.box(0.96, 0.09, 0.66, 0x3a2620, { at: [0, 0.83, 0] }); s.box(0.98, 0.03, 0.68, 0x2a1c18, { at: [0, 0.775, 0] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.09, 0.78, 0.09, DARK, { at: [x * 0.42, 0.39, z * 0.27] });
  s.box(0.86, 0.06, 0.52, 0x2a1c18, { at: [0, 0.2, 0] });
  for (const [x, z] of [[-0.2, -0.1], [0.12, 0.08], [-0.05, 0.18]]) s.box(0.2, 0.04, 0.12, IRON, { at: [x, 0.25, z] });
  s.box(0.16, 0.14, 0.14, IRON, { at: [0.36, 0.94, -0.2] }); s.box(0.04, 0.04, 0.22, INK, { at: [0.36, 0.95, -0.36] });
  s.box(0.05, 0.03, 0.34, 0x6a4a30, { at: [-0.18, 0.89, -0.05], turn: [0, 0.5, 0] }); s.box(0.14, 0.07, 0.06, IRON, { at: [-0.26, 0.9, -0.18], turn: [0, 0.5, 0] });
  s.slab([[-0.2, 0], [0.18, 0], [0.18, 0.07], [-0.2, 0.12]], 0.008, 0xb8b0bc, { at: [0.05, 0.88, 0.16], turn: [Math.PI / 2, 0, 0.2] });
  for (const [x, z] of [[0.3, 0.2], [0.24, 0.24], [0.33, 0.12], [-0.38, 0.22]]) s.post(0.008, 0.008, 0.06, 4, IRON, { at: [x, 0.9, z] });
  s.box(0.7, 0.02, 0.02, HOT, { at: [0, 0.79, -0.33], glow: 0.4 });
});
