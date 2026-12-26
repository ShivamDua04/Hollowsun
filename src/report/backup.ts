import type { Edits } from '../world';
import type { SaveState } from '../save';

/** Save files carry this, so any later change of layout can still read the old ones. */
export const SAVE_FORMAT = 'hollowsun-save', SAVE_VERSION = 1;
export const REPORT_FORMAT = 'hollowsun-report';

export interface SaveFile {
  format: typeof SAVE_FORMAT; version: number;
  /** Which build of the game wrote it, and when. */
  build: string; saved: string;
  state: SaveState;
  /** Changed blocks per chunk: [chunk, [[cell, block], ...]]. */
  edits: [number, [number, number][]][];
}
export interface World { state: SaveState; edits: Map<number, Edits> }
export interface Read extends World { saved: string }

export function encode({ state, edits }: World): SaveFile {
  return { format: SAVE_FORMAT, version: SAVE_VERSION, build: __BUILD__, saved: new Date().toISOString(), state, edits: [...edits].map(([k, e]) => [k, [...e]]) };
}

/** A file name that says which world and when, and sorts by date. */
export function fileName(kind: 'save' | 'report', seed?: number) {
  const at = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  return `hollowsun-${kind}${seed === undefined ? '' : `-${seed}`}-${at}.json`;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown): v is number => Number.isInteger(v);

/**
 * Reads a save file, or a bug report, which holds one. Returns the world, or a sentence saying why it cannot be used.
 * Only the shape is checked here; each system already copes with data it does not know when it restores.
 */
export function decode(text: string): Read | string {
  let file: unknown;
  try { file = JSON.parse(text); } catch { return 'That file is not a HOLLOWSUN save.'; }
  if (!file || typeof file !== 'object') return 'That file is not a HOLLOWSUN save.';
  const top = file as Record<string, unknown>;
  const f = (top.format === REPORT_FORMAT ? top.save : top) as Record<string, unknown> | null;
  if (!f || typeof f !== 'object' || f.format !== SAVE_FORMAT) return 'That file is not a HOLLOWSUN save.';
  if (!int(f.version) || f.version < 1) return 'That save is damaged: it has no version.';
  if (f.version > SAVE_VERSION) return 'That save comes from a newer version of the game. Update the game first.';
  const s = f.state as Partial<SaveState> | undefined, p = s?.player;
  if (!s || typeof s !== 'object') return 'That save is damaged: the world is missing.';
  if (!int(s.seed) || (s.mode !== 'story' && s.mode !== 'builder') || !num(s.time)) return 'That save is damaged: the world has no seed.';
  if (!p || ![p.x, p.y, p.z, p.yaw, p.pitch].every(num) || typeof p.flying !== 'boolean') return 'That save is damaged: the player is missing.';
  if (!Array.isArray(s.spawn) || s.spawn.length !== 3 || !s.spawn.every(num)) return 'That save is damaged: there is nowhere to wake.';
  if (!Array.isArray(s.flags) || !s.flags.every((x) => typeof x === 'string')) return 'That save is damaged: its flags are broken.';
  if (!s.systems || typeof s.systems !== 'object' || Array.isArray(s.systems)) return 'That save is damaged: the systems are missing.';
  if (!Array.isArray(f.edits)) return 'That save is damaged: the blocks are missing.';
  const edits = new Map<number, Edits>();
  for (const chunk of f.edits as unknown[]) {
    if (!Array.isArray(chunk) || !int(chunk[0]) || !Array.isArray(chunk[1])) return 'That save is damaged: a chunk of blocks is broken.';
    const cells: Edits = new Map();
    for (const c of chunk[1] as unknown[]) {
      if (!Array.isArray(c) || !int(c[0]) || !int(c[1])) return 'That save is damaged: a block is broken.';
      cells.set(c[0], c[1]);
    }
    edits.set(chunk[0], cells);
  }
  return { state: s as SaveState, edits, saved: typeof f.saved === 'string' ? f.saved : '' };
}
