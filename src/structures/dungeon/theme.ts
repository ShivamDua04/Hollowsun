import * as B from '../../blocks';
import { hash3 } from '../../noise';
import type { Texture } from '../parts';

export type ThemeId = 'ossuary' | 'foundry' | 'palms' | 'choir';

/** Materials, light and inhabitants of one kind of dungeon. */
export interface Theme {
  id: ThemeId;
  names: string[];
  boss: string; bossName: string;
  wall: Texture; floor: Texture;
  /** Contrasting frame around doors, dais and pillars. */
  trim: number; pillar: Texture;
  /** Main coloured light, and the block a hanging lamp uses. */
  light: number; lamp: number;
  /** What lies at the bottom of pits. */
  pit: Texture;
  screen: number;
  pack: string[]; ranged: string; elite: string;
}

const mix = (a: number, b: number, share: number, c = a, shareC = 0, salt = 0): Texture => (x, y, z) => { const r = hash3(x, y, z, 31 + salt); return r < share ? b : r > 1 - shareC ? c : a; };

export const THEMES: Record<ThemeId, Theme> = {
  ossuary: {
    id: 'ossuary', names: ['The Marrow Halls', 'Cradle of the Unburied', 'The Thousand Skulls'], boss: 'dirgebearer', bossName: 'Dirgebearer',
    wall: (x, y, z) => (((y % 9) + 9) % 9 === 4 ? (hash3(x, y, z, 2) < 0.75 ? B.BONE : B.BLACKSTONE) : mix(B.BLACKSTONE_BRICKS, B.CRACKED_BRICKS, 0.22, B.BONE, 0.012)(x, y, z)),
    floor: mix(B.BLACKSTONE, B.CRACKED_BRICKS, 0.3, B.BONE, 0.015), trim: B.BONE, pillar: () => B.BONE,
    light: B.RUNE_STONE, lamp: B.SOUL_LANTERN, pit: mix(B.BONE, B.RUNE_STONE, 0.05), screen: B.BONE,
    pack: ['husk', 'husk', 'mawling'], ranged: 'wailer', elite: 'boneknight',
  },
  foundry: {
    id: 'foundry', names: ['The Drowned Foundry', 'Pilgrim’s Furnace', 'The Hammer Below'], boss: 'ironpilgrim', bossName: 'The Iron Pilgrim',
    wall: mix(B.BLACKSTONE_BRICKS, B.OBSIDIAN, 0.12, B.CRACKED_BRICKS, 0.15), floor: mix(B.BLACKSTONE_BRICKS, B.BLACKSTONE, 0.3, B.IRON_GRATE, 0),
    trim: B.GILDED_BRICK, pillar: (_x, y) => (((y % 6) + 6) % 6 === 0 ? B.GILDED_BRICK : B.OBSIDIAN),
    light: B.EMBER_ROCK, lamp: B.EMBER_ROCK, pit: mix(B.EMBER_ROCK, B.OBSIDIAN, 0.45), screen: B.IRON_GRATE,
    pack: ['mawling', 'husk', 'husk'], ranged: 'wailer', elite: 'gravewarden',
  },
  palms: {
    id: 'palms', names: ['The House of Open Hands', 'The Pleading Dark', 'Temple of a Thousand Palms'], boss: 'manyhands', bossName: 'Many-Hands',
    wall: (x, y, z) => { const v = ((y % 7) + 7) % 7; return v === 0 ? B.CRIMSON_LOG : v === 3 && hash3(x, y, z, 5) < 0.16 ? B.PAPER_SCREEN : mix(B.DARK_PLANKS, B.CURSED_CLOTH, 0.05, B.BLACKSTONE, 0.08)(x, y, z); },
    floor: mix(B.DARK_PLANKS, B.BLACKSTONE_BRICKS, 0.12), trim: B.CRIMSON_LOG, pillar: () => B.CRIMSON_LOG,
    light: B.BLOOD_CRYSTAL, lamp: B.SOUL_LANTERN, pit: mix(B.CURSED_CLOTH, B.BLOOD_CRYSTAL, 0.12), screen: B.PAPER_SCREEN,
    pack: ['husk', 'stalker', 'husk'], ranged: 'paperwitch', elite: 'boneknight',
  },
  choir: {
    id: 'choir', names: ['The Muted Nave', 'Crypt of the Held Note', 'The Glass Lungs'], boss: 'dirgebearer', bossName: 'Dirgebearer',
    wall: mix(B.FROST_BRICK, B.ICE, 0.12, B.STONE, 0.1), floor: mix(B.STONE, B.FROST_BRICK, 0.35, B.ICE, 0.02), trim: B.MARBLE, pillar: () => B.MARBLE,
    light: B.STORM_CRYSTAL, lamp: B.STORM_CRYSTAL, pit: mix(B.ICE, B.STORM_CRYSTAL, 0.08), screen: B.FROST_BRICK,
    pack: ['wailer', 'husk', 'stalker'], ranged: 'wailer', elite: 'gravewarden',
  },
};
