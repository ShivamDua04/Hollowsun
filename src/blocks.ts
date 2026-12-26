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
  'blackstone', 'blackstone_bricks', 'cracked_bricks', 'bone', 'bone_top', 'crimson_log', 'crimson_top', 'crimson_leaves', 'pale_log', 'pale_top', 'pale_leaves', 'rune_stone', 'ember_rock', 'obsidian', 'storm_slate', 'storm_crystal', 'void_stone', 'void_glass', 'gilded_brick', 'soul_lantern', 'spider_lily', 'pale_reed', 'grave_soil', 'frost_brick', 'blood_crystal', 'roof_tile', 'dark_planks', 'paper_screen', 'hollow_ore', 'sunshard_ore', 'ash', 'iron_grate', 'cursed_cloth', 'moss_brick',
  'crack0', 'crack1', 'crack2', 'crack3', 'crack4', 'crack5',
] as const;
export type Tile = (typeof TILES)[number];
export const tileIndex = (t: Tile) => TILES.indexOf(t);

/** 'thin' blocks are small boxes that nothing collides with: chains, candles, paper charms. */
export type Shape = 'air' | 'cube' | 'leaves' | 'glass' | 'plant' | 'torch' | 'liquid' | 'thin';
export type SoundKind = 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'glass' | 'cloth';

export interface Block {
  id: number;
  name: string;
  shape: Shape;
  /** Texture layers: +X, -X, +Y, -Y, +Z, -Z */
  faces: number[];
  light: number;
  /** Colour of the light it gives off, as relative RGB. */
  glow: readonly [number, number, number];
  /** Parts of a 'thin' block, in sixteenths. */
  boxes: readonly ThinBox[];
  /** Seconds to break. Infinity means unbreakable. */
  hardness: number;
  sound: SoundKind;
  /** Which tint colours the texture. */
  tint: 'none' | 'grass' | 'oak' | 'birch' | 'spruce';
  /** Falls when unsupported. */
  gravity: boolean;
  category: 'Nature' | 'Building' | 'Colour' | 'Decoration' | null;
  /** Selection box, where the shape does not say enough. */
  hit?: readonly number[];
}

export interface ThinBox { from: readonly [number, number, number]; to: readonly [number, number, number]; layer: number; lit: boolean }
const thin = (tile: Tile, from: ThinBox['from'], to: ThinBox['to'], lit = false): ThinBox => ({ from, to, layer: tileIndex(tile), lit });

const WARM = [1.7, 1.16, 0.68] as const, VIOLET = [1.0, 0.45, 2.0] as const;

export const BLOCKS: Block[] = [];
const byKey = new Map<string, number>();

type Opts = Partial<Omit<Block, 'id' | 'name' | 'faces'>>;
function def(id: number, key: string, name: string, tex: Tile | [Tile, Tile, Tile], o: Opts = {}) {
  const [top, side, bottom] = Array.isArray(tex) ? tex : [tex, tex, tex];
  const t = tileIndex(top), s = tileIndex(side), b = tileIndex(bottom);
  BLOCKS[id] = {
    id, name, faces: [s, s, t, b, s, s],
    shape: 'cube', light: 0, glow: WARM, boxes: [], hardness: 0.35, sound: 'stone', tint: 'none', gravity: false, category: 'Building', ...o,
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
export const OAK_PLANKS = def(18, 'oak_planks', 'Oak Planks', 'oak_planks', { sound: 'wood' });
def(19, 'birch_planks', 'Birch Planks', 'birch_planks', { sound: 'wood' });
def(20, 'spruce_planks', 'Spruce Planks', 'spruce_planks', { sound: 'wood' });
export const COAL_ORE = def(21, 'coal_ore', 'Coal Ore', 'coal_ore', { hardness: 0.65, category: 'Nature' });
export const IRON_ORE = def(22, 'iron_ore', 'Iron Ore', 'iron_ore', { hardness: 0.65, category: 'Nature' });
export const GOLD_ORE = def(23, 'gold_ore', 'Gold Ore', 'gold_ore', { hardness: 0.7, category: 'Nature' });
export const DIAMOND_ORE = def(24, 'diamond_ore', 'Diamond Ore', 'diamond_ore', { hardness: 0.8, category: 'Nature' });
def(25, 'glass', 'Glass', 'glass', { shape: 'glass', sound: 'glass', hardness: 0.15 });
def(26, 'bricks', 'Bricks', 'bricks', { hardness: 0.5 });
export const STONE_BRICKS = def(27, 'stone_bricks', 'Stone Bricks', 'stone_bricks', { hardness: 0.5 });
export const LAMP = def(28, 'lamp', 'Glow Lamp', 'lamp', { sound: 'glass', light: 15, hardness: 0.2, category: 'Decoration' });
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
export const WOOL_WHITE = 44, WOOL_RED = 45, WOOL_BLACK = 51;
(['white', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'black'] as const).forEach((c, i) =>
  def(44 + i, `wool_${c}`, `${c[0].toUpperCase()}${c.slice(1)} Block`, `wool_${c}`, { sound: 'cloth', hardness: 0.25, category: 'Colour' }));
export const BOOKSHELF = def(52, 'bookshelf', 'Bookshelf', ['oak_planks', 'bookshelf', 'oak_planks'], { sound: 'wood', category: 'Decoration' });
export const MARBLE = def(53, 'marble', 'Marble', 'marble', { hardness: 0.5 });

// --- Hollowsun blocks. World generation places these; the look agent paints them. ---
export const BLACKSTONE = def(54, 'blackstone', 'Blackstone', 'blackstone', { hardness: 0.6 });
export const BLACKSTONE_BRICKS = def(55, 'blackstone_bricks', 'Blackstone Bricks', 'blackstone_bricks', { hardness: 0.6 });
export const CRACKED_BRICKS = def(56, 'cracked_bricks', 'Cracked Blackstone Bricks', 'cracked_bricks', { hardness: 0.55 });
export const BONE = def(57, 'bone', 'Ancient Bone', ['bone_top', 'bone', 'bone_top'], { hardness: 0.45, category: 'Nature' });
export const CRIMSON_LOG = def(58, 'crimson_log', 'Crimson Maple Log', ['crimson_top', 'crimson_log', 'crimson_top'], { sound: 'wood', hardness: 0.4, category: 'Nature' });
export const CRIMSON_LEAVES = def(59, 'crimson_leaves', 'Crimson Leaves', 'crimson_leaves', { shape: 'leaves', sound: 'grass', hardness: 0.12, category: 'Nature' });
export const PALE_LOG = def(60, 'pale_log', 'Pale Log', ['pale_top', 'pale_log', 'pale_top'], { sound: 'wood', hardness: 0.4, category: 'Nature' });
export const PALE_LEAVES = def(61, 'pale_leaves', 'Pale Blossom', 'pale_leaves', { shape: 'leaves', sound: 'grass', hardness: 0.12, category: 'Nature' });
export const RUNE_STONE = def(62, 'rune_stone', 'Rune Stone', 'rune_stone', { glow: VIOLET, light: 9, hardness: 0.7, category: 'Decoration' });
export const EMBER_ROCK = def(63, 'ember_rock', 'Ember Rock', 'ember_rock', { glow: [2.3, 0.85, 0.2], light: 11, hardness: 0.6, category: 'Nature' });
export const OBSIDIAN = def(64, 'obsidian', 'Obsidian', 'obsidian', { sound: 'glass', hardness: 1.2, category: 'Nature' });
export const STORM_SLATE = def(65, 'storm_slate', 'Storm Slate', 'storm_slate', { hardness: 0.6, category: 'Nature' });
export const STORM_CRYSTAL = def(66, 'storm_crystal', 'Storm Crystal', 'storm_crystal', { sound: 'glass', glow: [0.5, 1.1, 2.0], light: 12, hardness: 0.5, category: 'Decoration' });
export const VOID_STONE = def(67, 'void_stone', 'Void Stone', 'void_stone', { hardness: 0.8, category: 'Nature' });
export const VOID_GLASS = def(68, 'void_glass', 'Void Glass', 'void_glass', { shape: 'glass', sound: 'glass', hardness: 0.3, glow: VIOLET, light: 4 });
export const GILDED_BRICK = def(69, 'gilded_brick', 'Gilded Brick', 'gilded_brick', { hardness: 0.6 });
export const SOUL_LANTERN = def(70, 'soul_lantern', 'Soul Lantern', 'soul_lantern', { sound: 'glass', light: 15, hardness: 0.2, category: 'Decoration' });
export const SPIDER_LILY = def(71, 'spider_lily', 'Red Spider Lily', 'spider_lily', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const PALE_REED = def(72, 'pale_reed', 'Pale Reed', 'pale_reed', { shape: 'plant', sound: 'grass', hardness: 0.03, category: 'Decoration' });
export const GRAVE_SOIL = def(73, 'grave_soil', 'Grave Soil', 'grave_soil', { sound: 'grass', hardness: 0.25, category: 'Nature' });
export const FROST_BRICK = def(74, 'frost_brick', 'Frost Brick', 'frost_brick', { sound: 'glass', hardness: 0.6 });
export const BLOOD_CRYSTAL = def(75, 'blood_crystal', 'Blood Crystal', 'blood_crystal', { sound: 'glass', glow: [2.5, 0.25, 0.4], light: 10, hardness: 0.5, category: 'Decoration' });
export const ROOF_TILE = def(76, 'roof_tile', 'Shrine Roof Tile', 'roof_tile', { hardness: 0.45 });
export const DARK_PLANKS = def(77, 'dark_planks', 'Lacquered Planks', 'dark_planks', { sound: 'wood' });
export const PAPER_SCREEN = def(78, 'paper_screen', 'Paper Screen', 'paper_screen', { sound: 'cloth', light: 5, hardness: 0.15 });
export const HOLLOW_ORE = def(79, 'hollow_ore', 'Hollow Ore', 'hollow_ore', { glow: VIOLET, light: 4, hardness: 0.75, category: 'Nature' });
export const SUNSHARD_ORE = def(80, 'sunshard_ore', 'Sunshard Ore', 'sunshard_ore', { glow: [2.0, 1.3, 0.4], light: 10, hardness: 0.9, category: 'Nature' });
export const ASH = def(81, 'ash', 'Ash', 'ash', { sound: 'sand', hardness: 0.18, category: 'Nature' });
export const IRON_GRATE = def(82, 'iron_grate', 'Iron Grate', 'iron_grate', { shape: 'glass', hardness: 0.8 });
export const CURSED_CLOTH = def(83, 'cursed_cloth', 'Cursed Cloth', 'cursed_cloth', { sound: 'cloth', hardness: 0.2, category: 'Colour' });
export const MOSS_BRICK = def(84, 'moss_brick', 'Overgrown Bricks', 'moss_brick', { hardness: 0.55 });

// --- Fine dressing: no collision, reuses existing tiles. ---
export const CHAIN = def(85, 'chain', 'Black Chain', 'blackstone', {
  shape: 'thin', hardness: 0.2, category: 'Decoration',
  boxes: [thin('blackstone', [6, 0, 7], [10, 7, 9]), thin('storm_slate', [7, 7, 6], [9, 16, 10])],
});
export const CANDLES = def(86, 'candles', 'Grave Candles', 'bone', {
  shape: 'thin', light: 9, hardness: 0.05, category: 'Decoration',
  boxes: [
    thin('bone', [4, 0, 5], [7, 7, 8]), thin('lamp', [5, 7, 6], [6, 9, 7], true), thin('bone', [9, 0, 8], [12, 4, 11]), thin('lamp', [10, 4, 9], [11, 6, 10], true),
    thin('bone', [8, 0, 3], [10, 3, 5]), thin('lamp', [8.5, 3, 3.5], [9.5, 5, 4.5], true),
  ],
});
export const CHARM = def(87, 'charm', 'Paper Charm', 'paper_screen', {
  shape: 'thin', sound: 'cloth', hardness: 0.05, category: 'Decoration',
  boxes: [thin('paper_screen', [5, 3, 7.5], [11, 16, 8.5]), thin('cursed_cloth', [7, 5, 7.2], [9, 13, 8.8])],
});

// --- Furniture: these hold the cell, the light and the pick's attention. The model itself comes from rpg/home. ---
const seat = (id: number, key: string, name: string, tex: Tile, height: number, o: Opts = {}) => def(id, key, name, tex, { shape: 'thin', hardness: 0.8, category: null, hit: [0.04, 0, 0.04, 0.96, height, 0.96], ...o });
export const HEARTH = seat(88, 'hearth', 'Hearth', 'blackstone', 0.95, { light: 14 });
export const COLD_HEARTH = seat(89, 'cold_hearth', 'Cold Hearth', 'blackstone', 0.95);
export const STRONGBOX = seat(90, 'strongbox', 'Strongbox', 'dark_planks', 0.85, { sound: 'wood' });
export const TROPHY_STAND = seat(91, 'trophy_stand', 'Trophy Stand', 'blackstone', 0.7);
export const BEDROLL = seat(92, 'bedroll', 'Bedroll', 'cursed_cloth', 0.25, { sound: 'cloth' });
export const WORKBENCH = seat(93, 'workbench', 'Workbench', 'dark_planks', 0.9, { sound: 'wood' });
/** Only its owner can move it: powers, water and sand leave it alone. */
export const isFurniture = (id: number) => id >= HEARTH && id <= WORKBENCH;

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

/** Share of red and blue in each block's light, as bytes. Green is the rest. */
export const GLOW_R = new Uint8Array(256), GLOW_B = new Uint8Array(256);
for (const b of BLOCKS) {
  if (!b) continue;
  const [r, g, bl] = b.glow, sum = r + g + bl;
  GLOW_R[b.id] = Math.round((r / sum) * 255); GLOW_B[b.id] = Math.round((bl / sum) * 255);
}

/** Selection/ray box for a block as [x0, y0, z0, x1, y1, z1] in 0..1. */
export function hitBox(id: number): readonly number[] {
  const { shape: s, hit } = BLOCKS[id];
  if (hit) return hit;
  if (s === 'plant') return [0.15, 0, 0.15, 0.85, 0.75, 0.85];
  if (s === 'torch') return [0.38, 0, 0.38, 0.62, 0.65, 0.62];
  if (s === 'thin') return [0.25, 0, 0.25, 0.75, 1, 0.75];
  return [0, 0, 0, 1, 1, 1];
}
