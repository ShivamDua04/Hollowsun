/** World dimensions and biome ids, kept apart so terrain and structures can share them without import cycles. */
export const CS = 16;
export const CH = 128;
export const SEA = 48;
export const CHUNK_VOLUME = CS * CS * CH;
export const cellIndex = (x: number, y: number, z: number) => (y << 8) | (z << 4) | x;
/** Map key for any integer grid position. */
export const gridKey = (x: number, z: number) => (x + 0x100000) * 0x200000 + (z + 0x100000);

export const BIOMES = [
  'Ink Sea', 'Black Shore', 'Ashen Meadow', 'Crimson Wood', 'Pale Orchard', 'Bone Desert',
  'Glass Tundra', 'Storm Plateau', 'Scorched Reach', 'Nameless Waste', 'Meridian Scar',
] as const;
export const INK_SEA = 0, SHORE = 1, MEADOW = 2, CRIMSON = 3, ORCHARD = 4, BONES = 5, TUNDRA = 6, STORM = 7, SCORCH = 8, WASTE = 9, SCAR = 10;
