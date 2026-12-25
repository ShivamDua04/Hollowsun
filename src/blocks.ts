/** Block registry shared by the main thread and the workers. */

export const TILES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobble', 'sand', 'sandstone', 'sandstone_top', 'gravel',
  'snow', 'snow_side', 'ice', 'bedrock',
  'oak_log', 'oak_top', 'birch_log', 'birch_top', 'spruce_log', 'spruce_top',
  'oak_leaves', 'birch_leaves', 'spruce_leaves',
  'oak_planks', 'birch_planks', 'spruce_planks',
  'coal_ore', 'iron_ore', 'gold_ore', 'diamond_ore',
  'glass', 'bricks', 'stone_bricks', 'lamp', 'torch',
  'tall_grass', 'poppy', 'dandelion', 'cornflower', 'dead_bush',
  'cactus_side', 'cactus_top', 'bookshelf', 'marble', 'water',
  'wool_white', 'wool_red', 'wool_orange', 'wool_yellow', 'wool_green', 'wool_blue', 'wool_purple', 'wool_black',
  'crack0', 'crack1', 'crack2', 'crack3', 'crack4', 'crack5',
] as const;
export type Tile = (typeof TILES)[number];
export const tileIndex = (t: Tile) => TILES.indexOf(t);

export type Shape = 'air' | 'cube' | 'leaves' | 'glass' | 'plant' | 'torch' | 'liquid';
export type SoundKind = 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'glass' | 'cloth';

export interface Block {
  id: number;
  name: string;
  shape: Shape;
  /** Texture layers: +X, -X, +Y, -Y, +Z, -Z */
  faces: number[];
  light: number;
  /** Seconds to break. Infinity means unbreakable. */
  hardness: number;
  sound: SoundKind;
  /** Which tint colours the texture. */
  tint: 'none' | 'grass' | 'oak' | 'birch' | 'spruce';
  /** Falls when unsupported. */
  gravity: boolean;
  category: 'Nature' | 'Building' | 'Colour' | 'Decoration' | null;
}

export const BLOCKS: Block[] = [];
const byKey = new Map<string, number>();

type Opts = Partial<Omit<Block, 'id' | 'name' | 'faces'>>;
function def(id: number, key: string, name: string, tex: Tile | [Tile, Tile, Tile], o: Opts = {}) {
  const [top, side, bottom] = Array.isArray(tex) ? tex : [tex, tex, tex];
  const t = tileIndex(top), s = tileIndex(side), b = tileIndex(bottom);
  BLOCKS[id] = {
    id, name, faces: [s, s, t, b, s, s],
    shape: 'cube', light: 0, hardness: 0.35, sound: 'stone', tint: 'none', gravity: false, category: 'Building', ...o,
  };
  byKey.set(key, id);
  return id;
}

export const AIR = def(0, 'air', 'Air', 'stone', { shape: 'air', category: null });
export const GRASS = def(1, 'grass', 'Grass', ['grass_top', 'grass_side', 'dirt'], { sound: 'grass', tint: 'grass', hardness: 0.25, category: 'Nature' });
export const DIRT = def(2, 'dirt', 'Dirt', 'dirt', { sound: 'grass', hardness: 0.22, category: 'Nature' });
export const STONE = def(3, 'stone', 'Stone', 'stone', { hardness: 0.55, category: 'Nature' });
export const COBBLE = def(4, 'cobble', 'Cobblestone', 'cobble', { hardness: 0.55 });
export const SAND = def(5, 'sand', 'Sand', 'sand', { sound: 'sand', hardness: 0.2, gravity: true, category: 'Nature' });
export const SANDSTONE = def(6, 'sandstone', 'Sandstone', ['sandstone_top', 'sandstone', 'sandstone_top'], { hardness: 0.45 });
export const GRAVEL = def(7, 'gravel', 'Gravel', 'gravel', { sound: 'sand', hardness: 0.25, gravity: true, category: 'Nature' });
export const SNOW = def(8, 'snow', 'Snow', 'snow', { sound: 'snow', hardness: 0.18, category: 'Nature' });
export const SNOWY = def(9, 'snowy', 'Snowy Grass', ['snow', 'snow_side', 'dirt'], { sound: 'snow', hardness: 0.25, category: 'Nature' });
export const ICE = def(10, 'ice', 'Ice', 'ice', { sound: 'glass', hardness: 0.3, category: 'Nature' });
export const BEDROCK = def(11, 'bedrock', 'Bedrock', 'bedrock', { hardness: Infinity, category: null });
export const OAK_LOG = def(12, 'oak_log', 'Oak Log', ['oak_top', 'oak_log', 'oak_top'], { sound: 'wood', hardness: 0.4, category: 'Nature' });
export const BIRCH_LOG = def(13, 'birch_log', 'Birch Log', ['birch_top', 'birch_log', 'birch_top'], { sound: 'wood', hardness: 0.4, category: 'Nature' });
export const SPRUCE_LOG = def(14, 'spruce_log', 'Spruce Log', ['spruce_top', 'spruce_log', 'spruce_top'], { sound: 'wood', hardness: 0.4, category: 'Nature' });
export const OAK_LEAVES = def(15, 'oak_leaves', 'Oak Leaves', 'oak_leaves', { shape: 'leaves', sound: 'grass', hardness: 0.12, tint: 'oak', category: 'Nature' });
export const BIRCH_LEAVES = def(16, 'birch_leaves', 'Birch Leaves', 'birch_leaves', { shape: 'leaves', sound: 'grass', hardness: 0.12, tint: 'birch', category: 'Nature' });
export const SPRUCE_LEAVES = def(17, 'spruce_leaves', 'Spruce Leaves', 'spruce_leaves', { shape: 'leaves', sound: 'grass', hardness: 0.12, tint: 'spruce', category: 'Nature' });
def(18, 'oak_planks', 'Oak Planks', 'oak_planks', { sound: 'wood' });
def(19, 'birch_planks', 'Birch Planks', 'birch_planks', { sound: 'wood' });
def(20, 'spruce_planks', 'Spruce Planks', 'spruce_planks', { sound: 'wood' });
export const COAL_ORE = def(21, 'coal_ore', 'Coal Ore', 'coal_ore', { hardness: 0.65, category: 'Nature' });
export const IRON_ORE = def(22, 'iron_ore', 'Iron Ore', 'iron_ore', { hardness: 0.65, category: 'Nature' });
export const GOLD_ORE = def(23, 'gold_ore', 'Gold Ore', 'gold_ore', { hardness: 0.7, category: 'Nature' });
export const DIAMOND_ORE = def(24, 'diamond_ore', 'Diamond Ore', 'diamond_ore', { hardness: 0.8, category: 'Nature' });
def(25, 'glass', 'Glass', 'glass', { shape: 'glass', sound: 'glass', hardness: 0.15 });
def(26, 'bricks', 'Bricks', 'bricks', { hardness: 0.5 });
def(27, 'stone_bricks', 'Stone Bricks', 'stone_bricks', { hardness: 0.5 });
def(28, 'lamp', 'Glow Lamp', 'lamp', { sound: 'glass', light: 15, hardness: 0.2, category: 'Decoration' });
export const TORCH = def(29, 'torch', 'Torch', 'torch', { shape: 'torch', sound: 'wood', light: 14, hardness: 0.05, category: 'Decoration' });
export const TALL_GRASS = def(30, 'tall_grass', 'Tall Grass', 'tall_grass', { shape: 'plant', sound: 'grass', tint: 'grass', hardness: 0.03, category: 'Decoration' });
export const POPPY = def(31, 'poppy', 'Poppy', 'poppy', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const DANDELION = def(32, 'dandelion', 'Dandelion', 'dandelion', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const CORNFLOWER = def(33, 'cornflower', 'Cornflower', 'cornflower', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const DEAD_BUSH = def(34, 'dead_bush', 'Dead Bush', 'dead_bush', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const CACTUS = def(35, 'cactus', 'Cactus', ['cactus_top', 'cactus_side', 'cactus_top'], { sound: 'cloth', hardness: 0.25, category: 'Nature' });
/** Water source. Ids 37..43 are flowing water with level 7..1. */
export const WATER = def(36, 'water', 'Water', 'water', { shape: 'liquid', hardness: Infinity, category: 'Decoration' });
for (let i = 37; i <= 43; i++) def(i, `flow${44 - i}`, 'Water', 'water', { shape: 'liquid', hardness: Infinity, category: null });
(['white', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'black'] as const).forEach((c, i) =>
  def(44 + i, `wool_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Block`, `wool_${c}`, { sound: 'cloth', hardness: 0.25, category: 'Colour' }));
def(52, 'bookshelf', 'Bookshelf', ['oak_planks', 'bookshelf', 'oak_planks'], { sound: 'wood', category: 'Decoration' });
def(53, 'marble', 'Marble', 'marble', { hardness: 0.5 });

export function blockId(key: string): number {
  const id = byKey.get(key);
  if (id === undefined) throw new Error(`Unknown block: ${key}`);
  return id;
}

/** 0 for non-water, 8 for a source, 1..7 for flowing water. */
export const waterLevel = (id: number) => (id === WATER ? 8 : id >= 37 && id <= 43 ? 44 - id : 0);
export const flowId = (level: number) => 44 - level;

// Flat lookup tables for the hot loops.
/** Fully hides neighbouring faces and blocks light. */
export const OPAQUE = new Uint8Array(256);
/** The player collides with it. */
export const SOLID = new Uint8Array(256);
/** Darkens nearby corners (ambient occlusion). */
export const OCCLUDES = new Uint8Array(256);
export const EMIT = new Uint8Array(256);
/** Extra light lost when passing through. */
export const ABSORB = new Uint8Array(256);
/** Can be overwritten when placing a block. */
export const REPLACEABLE = new Uint8Array(256);

for (const b of BLOCKS) {
  if (!b) continue;
  OPAQUE[b.id] = b.shape === 'cube' ? 1 : 0;
  SOLID[b.id] = b.shape === 'cube' || b.shape === 'leaves' || b.shape === 'glass' ? 1 : 0;
  OCCLUDES[b.id] = b.shape === 'cube' || b.shape === 'leaves' ? 1 : 0;
  EMIT[b.id] = b.light;
  ABSORB[b.id] = b.shape === 'leaves' ? 1 : b.shape === 'liquid' ? 1 : 0;
  REPLACEABLE[b.id] = b.shape === 'air' || b.shape === 'liquid' || b.id === TALL_GRASS || b.id === DEAD_BUSH ? 1 : 0;
}

/** Selection/ray box for a block as [x0, y0, z0, x1, y1, z1] in 0..1. */
export function hitBox(id: number): readonly number[] {
  const s = BLOCKS[id].shape;
  if (s === 'plant') return [0.15, 0, 0.15, 0.85, 0.75, 0.85];
  if (s === 'torch') return [0.38, 0, 0.38, 0.62, 0.65, 0.62];
  return [0, 0, 0, 1, 1, 1];
}
