import * as THREE from 'three';
import type { ChestType } from '../drops';
import { Sculpt } from './sculpt';

/** Models face -Z. Geometries are built once and shared by every copy in the world. */
const cache = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => Sculpt) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make().build()));
  return g;
};

const INK = 0x17131c, IRON = 0x3a3642, BONE = 0xcfc3ab, PAPER = 0xe6dcc4, SEAL = 0xb01026;

interface ChestLook { wood: number; dark: number; metal: number; light: number }
export const CHEST_LOOK: Record<ChestType, ChestLook> = {
  common: { wood: 0x4a3329, dark: 0x2a1d1b, metal: 0x6b6570, light: 0xffb45a },
  rare: { wood: 0x7a1426, dark: 0x3b0a16, metal: 0xd9a441, light: 0x7fb4ff },
  cursed: { wood: 0x241a30, dark: 0x120d1b, metal: 0xb9ad96, light: 0xb44dff },
};

/** A small coffin for things: tapered box, iron corners, paper seals over the seam. */
export const chestBody = (t: ChestType) => once(`chest-${t}`, () => {
  const c = CHEST_LOOK[t], s = new Sculpt();
  s.box(1.02, 0.1, 0.7, c.dark, { at: [0, 0.05, 0] });
  s.box(0.98, 0.44, 0.66, c.wood, { at: [0, 0.32, 0] });
  for (const x of [-0.36, 0, 0.36]) s.box(0.09, 0.46, 0.72, c.dark, { at: [x, 0.32, 0] });
  s.box(1.06, 0.07, 0.74, c.metal, { at: [0, 0.545, 0] });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      s.box(0.13, 0.5, 0.13, c.metal, { at: [x * 0.47, 0.32, z * 0.31] });
      s.gem(0.07, c.metal, { at: [x * 0.47, 0.08, z * 0.31] });
    }
    s.ring(0.09, 0.02, c.metal, { at: [x * 0.56, 0.34, 0], turn: [0, 0, Math.PI / 2] }, 10);
  }
  // The light inside, seen when the lid lifts.
  s.box(0.86, 0.02, 0.54, c.light, { at: [0, 0.585, 0], glow: 1 });
  if (t === 'cursed') {
    // Lower jaw.
    for (let i = 0; i < 8; i++) s.post(0.005, 0.045, 0.17 + (i % 3) * 0.03, 4, BONE, { at: [-0.4 + i * 0.114, 0.65, -0.36] });
    for (const x of [-1, 1]) for (let i = 0; i < 4; i++) s.post(0.005, 0.04, 0.15, 4, BONE, { at: [x * 0.52, 0.64, -0.22 + i * 0.15] });
  }
  return s;
});

/** Origin at the hinge, at the back of the box. */
export const chestLid = (t: ChestType) => once(`lid-${t}`, () => {
  const c = CHEST_LOOK[t], s = new Sculpt(), z = -0.37;
  const roof: [number, number][] = [[-0.37, 0], [0.37, 0], [0.33, 0.15], [0.14, 0.27], [-0.14, 0.27], [-0.33, 0.15]];
  s.slab(roof, 1.04, c.wood, { at: [0, 0, z], turn: [0, Math.PI / 2, 0] });
  const band = roof.map(([x, y]) => [x * 1.05, y * 1.09 - 0.005] as [number, number]);
  for (const x of [-0.45, 0.45]) s.slab(band, 0.1, c.metal, { at: [x, 0, z], turn: [0, Math.PI / 2, 0] });
  s.slab(band, 0.05, c.dark, { at: [0, 0, z], turn: [0, Math.PI / 2, 0] });
  s.box(0.2, 0.2, 0.05, c.metal, { at: [0, 0, z * 2 - 0.01] });
  s.gem(0.065, c.light, { at: [0, 0, z * 2 - 0.045], glow: 0.9 }, 1.3);
  if (t === 'cursed') {
    for (let i = 0; i < 7; i++) s.post(0.045, 0.005, 0.18, 4, BONE, { at: [-0.35 + i * 0.117, -0.08, z * 2 + 0.01] });
    for (const x of [-0.2, 0.2]) { s.gem(0.085, 0x0a070e, { at: [x, 0.2, z * 1.6] }); s.gem(0.045, 0xff2040, { at: [x, 0.2, z * 1.75], glow: 1 }); }
    for (const x of [-1, 1]) s.rod([[x * 0.4, 0.2, z], [x * 0.56, 0.42, z - 0.04], [x * 0.46, 0.62, z - 0.16]], 0.045, BONE);
  }
  if (t === 'rare') s.rod([[-0.3, 0.26, z], [-0.16, 0.36, z], [0, 0.31, z], [0.16, 0.36, z], [0.3, 0.26, z]], 0.028, c.metal);
  return s;
});

/** Paper talismans pasted across the seam. They burn away when it opens. */
export const chestSeals = (t: ChestType) => once(`seals-${t}`, () => {
  const s = new Sculpt();
  for (const [x, lean, h] of t === 'common' ? [[0.24, 0.1, 0.3]] : [[-0.27, -0.12, 0.36], [0.27, 0.14, 0.34]]) {
    s.box(0.13, h, 0.012, PAPER, { at: [x, 0.52, -0.415], turn: [0.06, 0, lean] });
    // An eye over a falling stroke.
    s.gem(0.038, SEAL, { at: [x, 0.6, -0.424], turn: [0, 0, lean] }, 0.6);
    for (const [dy, r] of [[0.52, 0.5], [0.47, -0.5], [0.42, 0.5]]) s.box(0.075, 0.02, 0.014, SEAL, { at: [x - (dy - 0.52) * lean, dy, -0.42], turn: [0.06, 0, lean + r] });
  }
  return s;
});

/** Wayside lantern: a crooked iron staff over a cracked grave plinth. The lantern hangs from its tip. */
export const shrineBase = () => once('shrine', () => {
  const s = new Sculpt(), STONE = 0x4b4654, DARK = 0x2c2833;
  s.post(0.95, 1.08, 0.16, 8, DARK, { at: [0, 0.08, 0] });
  s.post(0.68, 0.78, 0.16, 8, STONE, { at: [0, 0.24, 0], turn: [0, 0.35, 0] });
  s.ring(0.84, 0.022, 0xff9a3c, { at: [0, 0.165, 0], glow: 0.9 }, 32);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; s.box(0.05, 0.02, 0.14, 0xff9a3c, { at: [Math.cos(a) * 0.9, 0.165, Math.sin(a) * 0.9], turn: [0, -a, 0], glow: 0.8 }); }
  // The staff grows out of a split headstone.
  s.slab([[-0.3, 0], [0.26, 0], [0.29, 0.78], [0.12, 0.98], [0.02, 0.8], [-0.1, 1.02], [-0.28, 0.86]], 0.17, STONE, { at: [0.02, 0.3, 0.42], turn: [0.07, 0.05, 0.03] });
  for (const y of [0.62, 0.76, 0.9]) s.box(0.26, 0.03, 0.02, DARK, { at: [0, y, 0.32 + (y - 0.62) * 0.06] });
  s.rod([[0.34, 0.25, 0.34], [0.42, 0.95, 0.38], [0.33, 1.75, 0.33], [0.44, 2.4, 0.3], [0.3, 2.86, 0.12], [0.02, 2.96, -0.1], [-0.13, 2.8, -0.16]], 0.048, INK, undefined, 6);
  s.rod([[0.38, 1.35, 0.35], [0.56, 1.5, 0.37], [0.6, 1.7, 0.33]], 0.026, INK); s.rod([[0.42, 2.3, 0.31], [0.62, 2.42, 0.27], [0.6, 2.62, 0.25]], 0.022, INK);
  // Red cord with paper streamers.
  s.ring(0.085, 0.034, 0x9c1226, { at: [0.36, 1.12, 0.36], turn: [0.1, 0, 0.1] }, 10); s.ring(0.08, 0.03, 0x9c1226, { at: [0.35, 1.19, 0.355], turn: [-0.1, 0, 0] }, 10);
  for (const [x, y, r] of [[0.27, 0.95, 0.12], [0.45, 0.97, -0.1]]) { s.box(0.1, 0.15, 0.01, PAPER, { at: [x, y, 0.27], turn: [0, 0, r] }); s.box(0.1, 0.15, 0.01, PAPER, { at: [x + 0.03, y - 0.14, 0.27], turn: [0, 0, r] }); }
  // Candles left by whoever came before.
  for (const [x, z, h] of [[-0.42, -0.3, 0.2], [-0.52, -0.12, 0.13], [-0.3, -0.45, 0.11], [0.38, -0.4, 0.17], [0.52, -0.24, 0.1], [-0.5, 0.18, 0.15]]) s.post(0.045, 0.06, h, 7, BONE, { at: [x, 0.32 + h / 2, z] });
  for (const [x, z, r] of [[-0.95, 0.4, 0.17], [0.98, 0.3, 0.13], [0.8, -0.7, 0.15], [-0.75, -0.75, 0.12]]) s.rock(r, DARK, { at: [x, 0.07, z] });
  return s;
});
export const CANDLES: [number, number, number][] = [[-0.42, 0.53, -0.3], [-0.52, 0.46, -0.12], [-0.3, 0.44, -0.45], [0.38, 0.5, -0.4], [0.52, 0.43, -0.24], [-0.5, 0.48, 0.18]];

/** Origin at the hook it swings from. */
export const LANTERN_HOOK: [number, number, number] = [-0.13, 2.8, -0.16];
export const shrineLantern = () => once('lantern', () => {
  const s = new Sculpt();
  s.ring(0.07, 0.016, INK, { at: [0, -0.07, 0], turn: [Math.PI / 2, 0, 0] }, 10);
  s.post(0.05, 0.33, 0.17, 6, INK, { at: [0, -0.21, 0] });
  s.post(0.36, 0.36, 0.035, 6, IRON, { at: [0, -0.31, 0] });
  s.post(0.21, 0.17, 0.42, 6, 0xffa552, { at: [0, -0.54, 0], glow: 0.92 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.box(0.028, 0.45, 0.028, INK, { at: [Math.sin(a) * 0.205, -0.54, Math.cos(a) * 0.205], turn: [0, a, 0] }); }
  s.post(0.22, 0.1, 0.09, 6, INK, { at: [0, -0.8, 0] });
  s.gem(0.045, 0x9c1226, { at: [0, -0.89, 0] }, 1.4);
  s.box(0.05, 0.3, 0.02, 0x9c1226, { at: [0, -1.06, 0] });
  return s;
});

/** Maren's forge: a kneeling furnace with a mouth of coals, and an anvil on a stump. */
export const forgeModel = () => once('forge', () => {
  const s = new Sculpt(), STONE = 0x3c3744, DARK = 0x231f2a, HOT = 0xff5a14;
  s.box(1.9, 0.18, 1.25, DARK, { at: [0, 0.09, 0.35] });
  s.post(0.86, 1.02, 0.95, 6, STONE, { at: [0, 0.62, 0.45], turn: [0, Math.PI / 6, 0] });
  s.post(0.36, 0.84, 0.55, 6, DARK, { at: [0, 1.36, 0.45], turn: [0, Math.PI / 6, 0] });
  s.post(0.24, 0.34, 1.0, 6, STONE, { at: [0, 2.05, 0.5], turn: [0, Math.PI / 6, 0] });
  s.post(0.34, 0.26, 0.12, 6, IRON, { at: [0, 2.56, 0.5], turn: [0, Math.PI / 6, 0] });
  for (const y of [1.08, 1.62]) s.ring(y > 1.5 ? 0.42 : 0.9, 0.035, IRON, { at: [0, y, 0.45] }, 6);
  // The mouth.
  s.slab([[-0.42, 0], [0.42, 0], [0.42, 0.34], [0.2, 0.56], [-0.2, 0.56], [-0.42, 0.34]], 0.1, INK, { at: [0, 0.32, -0.42] });
  s.slab([[-0.33, 0], [0.33, 0], [0.33, 0.27], [0.16, 0.45], [-0.16, 0.45], [-0.33, 0.27]], 0.04, HOT, { at: [0, 0.36, -0.475], glow: 0.85 });
  for (let i = 0; i < 5; i++) s.box(0.035, 0.46, 0.05, INK, { at: [-0.26 + i * 0.13, 0.58, -0.51] });
  for (const x of [-0.5, 0.5]) s.rod([[x, 0.25, -0.38], [x * 1.12, 0.7, -0.5], [x * 0.7, 1.05, -0.48]], 0.05, IRON);
  for (const [x, z, r] of [[-0.2, -0.62, 0.09], [0.02, -0.68, 0.11], [0.2, -0.6, 0.08]]) s.rock(r, HOT, { at: [x, 0.22, z], glow: 0.7 });
  // Anvil, off to one side and turned to the smith.
  const ax = 1.12, az = -0.55;
  s.post(0.25, 0.31, 0.42, 8, 0x3d2a22, { at: [ax, 0.21, az] }); s.ring(0.29, 0.02, IRON, { at: [ax, 0.31, az] }, 8);
  s.post(0.14, 0.24, 0.16, 4, IRON, { at: [ax, 0.5, az] });
  s.box(0.26, 0.17, 0.52, 0x56505f, { at: [ax, 0.66, az] });
  s.post(0.005, 0.12, 0.34, 6, 0x56505f, { at: [ax, 0.68, az - 0.42], turn: [-Math.PI / 2, 0, 0] });
  s.box(0.045, 0.035, 0.44, HOT, { at: [ax + 0.02, 0.765, az + 0.02], turn: [0, 0.3, 0], glow: 0.95 });
  s.box(0.05, 0.05, 0.5, 0x4a3329, { at: [ax - 0.06, 0.8, az + 0.18], turn: [0.1, -0.7, 0] }); s.box(0.13, 0.13, 0.22, IRON, { at: [ax + 0.1, 0.84, az], turn: [0.1, 0.86, 0] });
  // Unfinished swords leaning on the wall.
  for (const [x, r] of [[-0.98, 0.16], [-1.12, 0.05], [-1.22, -0.07]]) { s.box(0.055, 0.95, 0.016, 0x8d8896, { at: [x, 0.6, 0.12], turn: [0.2, 0, r] }); s.box(0.16, 0.035, 0.04, INK, { at: [x - r * 0.45, 1.07, 0.22], turn: [0.2, 0, r] }); }
  return s;
});

/** Brother Ash's altar: a slab held up by hands, with a socket for whatever is being asked. */
export const altarBase = () => once('altar', () => {
  const s = new Sculpt(), STONE = 0x2b2534, EDGE = 0x43394f, RITE = 0xa64dff;
  s.post(1.05, 1.18, 0.14, 6, STONE, { at: [0, 0.07, 0] }); s.ring(0.94, 0.02, RITE, { at: [0, 0.145, 0], glow: 0.85 }, 36);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = Math.cos(a), z = Math.sin(a);
    s.gem(0.045, RITE, { at: [x * 0.94, 0.16, z * 0.94], glow: 0.9 }, 0.6);
    // Arms reach up from the floor, fingers against the slab.
    s.rod([[x * 0.72, 0.12, z * 0.72], [x * 0.5, 0.42, z * 0.42], [x * 0.6, 0.74, z * 0.42]], 0.062, BONE, undefined, 5);
    for (const f of [-0.09, 0, 0.09]) s.rod([[x * 0.6 + f * z * 0.4, 0.72, z * 0.42 - f * x], [x * 0.7 + f * z, 0.83, z * 0.5 - f * x], [x * 0.68 + f * z, 0.93, z * 0.49 - f * x]], 0.02, BONE, undefined, 4);
  }
  s.box(1.6, 0.14, 0.92, STONE, { at: [0, 0.9, 0] }); s.box(1.68, 0.05, 1.0, EDGE, { at: [0, 0.98, 0] });
  s.ring(0.27, 0.018, RITE, { at: [0, 1.01, 0], glow: 0.9 }, 24); s.ring(0.19, 0.01, RITE, { at: [0, 1.01, 0], glow: 0.7 }, 3);
  s.box(0.42, 0.62, 0.012, 0x6d0f20, { at: [0, 0.68, -0.51] }); s.slab([[-0.21, 0], [0.21, 0], [0, -0.16]], 0.012, 0x6d0f20, { at: [0, 0.38, -0.51] });
  s.gem(0.07, 0xd9a441, { at: [0, 0.7, -0.525] }, 1.6);
  for (const [x, z, h] of [[-0.62, 0.28, 0.24], [-0.7, 0.08, 0.15], [-0.52, 0.36, 0.13], [0.62, 0.3, 0.2], [0.7, 0.12, 0.28], [0.54, 0.38, 0.12]]) s.post(0.04, 0.052, h, 7, BONE, { at: [x, 1 + h / 2, z] });
  s.box(0.3, 0.05, 0.22, 0x5b1220, { at: [0.52, 1.03, -0.22], turn: [0, 0.4, 0] }); s.box(0.27, 0.055, 0.2, PAPER, { at: [0.52, 1.035, -0.22], turn: [0, 0.4, 0] });
  return s;
});
export const ALTAR_CANDLES: [number, number, number][] = [[-0.62, 1.26, 0.28], [-0.7, 1.17, 0.08], [-0.52, 1.15, 0.36], [0.62, 1.22, 0.3], [0.7, 1.3, 0.12], [0.54, 1.14, 0.38]];

/** Floats and turns above the altar. */
export const altarHeart = () => once('altar-heart', () => new Sculpt().gem(0.17, 0xb765ff, { glow: 0.8 }, 1.7).gem(0.2, 0x120a1c, { turn: [0, 0.78, 0] }, 1.1));
export const altarHalo = () => once('altar-halo', () => {
  const s = new Sculpt();
  s.ring(0.46, 0.012, 0xb765ff, { glow: 0.9 }, 40);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.slab([[-0.035, 0], [0.035, 0], [0, 0.13 + (i % 3) * 0.05]], 0.012, 0xb765ff, { at: [Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46], turn: [0, -a + Math.PI / 2, 0], glow: 0.85 }); }
  return s;
});

/** Where the player fell: a long mound of grave soil ringed with stones, their own blade snapped and driven in, and a lantern left burning at the foot. */
export const graveModel = () => once('grave', () => {
  const s = new Sculpt(), SOIL = 0x2e2228, LOAM = 0x46343a, ASH = 0x8a8088, STEEL = 0xc9c4d2, CORD = 0xb0142a, FIRE = 0xff4a34, INKY = 0x16121a;
  for (const [x, z, r, sq] of [[0, 0.05, 0.62, 0.5], [0.06, -0.5, 0.5, 0.46], [-0.05, 0.6, 0.48, 0.42], [0.28, 0.15, 0.36, 0.5], [-0.3, -0.15, 0.38, 0.46]]) s.rock(r, x > 0 ? LOAM : SOIL, { at: [x, 0.02, z] }, sq);
  // Pale stones laid round it by whoever dug it. Possibly you.
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = 0.09 + (i % 3) * 0.02; s.rock(r, i % 2 ? ASH : 0x6b6470, { at: [Math.sin(a) * 0.72, 0.03, Math.cos(a) * 1.18], turn: [0, a, 0] }); }
  // The blade, broken a hand above the guard and pushed in at the head of the grave.
  const lean: [number, number, number] = [0.14, 0.3, -0.12], at = (y: number): [number, number, number] => [0.02 - Math.sin(lean[2]) * y, 0.3 + y, -0.86 + Math.sin(lean[0]) * y];
  s.slab([[-0.055, -0.3], [0.055, -0.3], [0.055, 0.5], [0.018, 0.42], [-0.006, 0.56], [-0.055, 0.47]], 0.018, STEEL, { at: at(0), turn: lean });
  s.box(0.24, 0.04, 0.08, INKY, { at: at(0.02), turn: lean });
  s.post(0.028, 0.028, 0.34, 6, 0x2a1c1a, { at: at(-0.17), turn: lean });
  for (let i = 0; i < 5; i++) s.ring(0.032, 0.01, CORD, { at: at(-0.04 - i * 0.065), turn: lean }, 8);
  s.box(0.04, 0.34, 0.01, CORD, { at: [0.05, 0.3, -0.78], turn: [0.25, 0.3, 0.18] });
  // The lantern at the foot.
  const [lx, ly, lz] = GRAVE_LANTERN;
  s.post(0.15, 0.17, 0.06, 6, INKY, { at: [lx, 0.07, lz] });
  s.post(0.12, 0.105, 0.28, 6, FIRE, { at: [lx, ly, lz], glow: 1 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.box(0.022, 0.29, 0.022, INKY, { at: [lx + Math.sin(a) * 0.125, ly, lz + Math.cos(a) * 0.125] }); }
  s.post(0.03, 0.16, 0.1, 6, INKY, { at: [lx, ly + 0.19, lz] });
  s.ring(0.045, 0.01, INKY, { at: [lx, ly + 0.27, lz], turn: [Math.PI / 2, 0, 0] }, 8);
  return s;
});
/** Where the lantern's flame burns, in the model's own space. */
export const GRAVE_LANTERN: [number, number, number] = [0.22, 0.24, 1.0];
