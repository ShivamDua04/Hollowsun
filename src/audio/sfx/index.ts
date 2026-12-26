import type { SfxName } from '../../core/contract';
import { AMBIENT, type AmbientName } from './ambient';
import { BLADE } from './blade';
import { CHAIN } from './chain';
import { COMBAT } from './combat';
import { CREATURES } from './creatures';
import { HOME } from './home';
import { POWERS } from './powers';
import { REACTIONS } from './reactions';
import type { Recipe } from './recipe';
import { GROUND, WORLD, type GroundName } from './world';

export { NUKE_BLAST } from './powers';
export type { GroundName } from './world';
export type { AmbientName } from './ambient';

/**
 * Every sound the game can ask for. To add one: name it in `SfxName` (src/core/contract.ts), then give it a recipe in
 * one of these files. The compiler refuses a name without a recipe, so nothing can be silently missing.
 */
const NAMED: Record<SfxName, Recipe> = { ...COMBAT, ...POWERS, ...CREATURES, ...WORLD, ...CHAIN, ...BLADE, ...HOME, ...REACTIONS };
export type SoundId = SfxName | GroundName | AmbientName;
export const RECIPES: Record<SoundId, Recipe> = { ...NAMED, ...GROUND, ...AMBIENT };
export const SFX_NAMES = Object.keys(NAMED) as SfxName[];
/** Rendered first, because they are needed within seconds of starting. */
export const FIRST: SoundId[] = ['click', 'open', 'swing', 'hit', 'dash', 'jump', 'talk', 'soft-grass', 'soft-stone', 'hard-grass', 'parry', 'guard', 'hurt', 'whisper', 'enemyHurt', 'lightTick', 'chainThrow'];
