import type { Score } from '../score';
import { combat } from './battle';
import { dialogue, dungeon, explore, night, sanctuary, title } from './calm';
import { dawn, death, eclipse, victory } from './moments';
import { SOVEREIGN_TRACKS } from './sovereigns';
import { vey } from './vey';

export const SCORE: Score = { title, explore, night, sanctuary, dungeon, combat, dialogue, victory, death, dawn, eclipse, ...SOVEREIGN_TRACKS, vey };
