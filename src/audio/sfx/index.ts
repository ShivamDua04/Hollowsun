import type { SfxName } from '../../core/contract';
import { COMBAT } from './combat';
import { CREATURES } from './creatures';
import { POWERS } from './powers';
import type { Recipe } from './recipe';
import { GROUND, WORLD, type GroundName } from './world';

export { NUKE_BLAST } from './powers';
export type { GroundName } from './world';

const NAMED: Record<SfxName, Recipe> = { ...COMBAT, ...POWERS, ...CREATURES, ...WORLD };
export type SoundId = SfxName | GroundName;
export const RECIPES: Record<SoundId, Recipe> = { ...NAMED, ...GROUND };
/** Rendered first, because they are needed within seconds of starting. */
export const FIRST: SoundId[] = ['click', 'open', 'swing', 'hit', 'dash', 'jump', 'talk', 'soft-grass', 'soft-stone', 'hard-grass', 'parry', 'guard', 'hurt', 'whisper', 'enemyHurt'];
