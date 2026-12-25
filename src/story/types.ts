import type { SovereignId } from '../core/contract';

/** What the writing is allowed to know. */
export interface Memory {
  readonly flags: Set<string>;
  readonly slain: ReadonlySet<SovereignId>;
  /** Shards returned, 0..5. */
  readonly n: number;
  has(flag: string): boolean;
  /** Sovereigns who were shown kindness at the end. */
  readonly mercies: SovereignId[];
}

export type Say = readonly [who: string, text: string];
export interface Option { say: string; flag?: string; then?: Script; do?: string; if?: (m: Memory) => boolean }
export interface Ask { ask: Say; options: readonly Option[] }
export interface When { when: (m: Memory) => boolean; then: Script; otherwise?: Script }
export type Beat = Say | Ask | When;
export type Script = readonly Beat[];

export type NpcId = 'maren' | 'tomo' | 'brother-ash' | 'iori';
export interface Talk { id: string; who: NpcId; if?: (m: Memory) => boolean; script: Script; do?: readonly string[] }

/** Things the story counts. */
export type Tally = 'parry' | 'shrine' | 'dungeon' | 'clean' | 'lore' | 'kill' | 'iron' | 'chest' | 'parcel' | 'lily' | 'lampoil';
export interface Reward { xp?: number; ash?: number; items?: readonly (readonly [id: string, count: number])[] }
export interface QuestDef {
  id: string; title: string; chapter: string;
  /** Journal paragraphs. */
  notes: readonly string[];
  /** One line telling the player what to do now. */
  detail: string;
  tally?: Tally; goal?: number;
  /** Who to return to. Without one the quest ends by itself. */
  giver?: NpcId;
  back?: string;
  finish?: Script;
  reward?: Reward;
}
export interface QuestState { id: string; count: number; state: 'open' | 'ready' | 'done' }

export interface Note { id: string; title: string; text: string; by: string; /** Prefers places whose id contains one of these. */ near?: readonly string[]; /** Only at the marker of the same name. */ fixed?: true }
export interface Flame { id: string; x: number; y: number; z: number }
