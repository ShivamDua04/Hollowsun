import type { Difficulty } from '../core/stakes';

/**
 * The Long Night: every Sovereign back to back on the build you have. It runs on a copy of the world that is
 * never saved, so the only thing it keeps are the records written here, in their own place.
 */

/** Set on `ctx.flags` for the whole of a Long Night. Systems that would change the story or the save hold back. */
export const TRIAL = 'trial';
/** Tells the next page load to start a Long Night instead of the title. */
export const TRIAL_START = 'hollowsun-night';
const RECORDS = 'hollowsun-records';

export interface NightPlan { heralds: boolean }
export type RecordKey = `${Difficulty}` | `${Difficulty}+heralds`;
export interface Records {
  /** Best times in seconds. */
  best: Partial<Record<RecordKey, number>>;
  /** Earned by the first night seen through, on any difficulty. */
  title: string | null;
}

export const NIGHT_TITLE = 'Who Outlasted the Night';
export const recordKey = (d: Difficulty, heralds: boolean): RecordKey => (heralds ? `${d}+heralds` : d);

export function readRecords(): Records {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS) ?? 'null') as Partial<Records> | null;
    return { best: r?.best && typeof r.best === 'object' ? r.best : {}, title: typeof r?.title === 'string' ? r.title : null };
  } catch { return { best: {}, title: null }; }
}

/** Writes a finished night. Returns whether it was a new best, and whether the title was earned just now. */
export function keepRecord(key: RecordKey, seconds: number): { best: boolean; first: boolean } {
  const r = readRecords(), was = r.best[key], first = !r.title, best = was === undefined || seconds < was;
  if (best) r.best[key] = Math.round(seconds * 10) / 10;
  r.title ??= NIGHT_TITLE;
  try { localStorage.setItem(RECORDS, JSON.stringify(r)); } catch { /* private browsing: the night still counts, it is just not kept */ }
  return { best, first };
}

/** Asks the next page load for a Long Night. */
export function askNight(plan: NightPlan) { sessionStorage.setItem(TRIAL_START, JSON.stringify(plan)); }
/** The night this page load was asked for, if any. Asking again needs a new request. */
export function takeNight(): NightPlan | null {
  const raw = sessionStorage.getItem(TRIAL_START);
  sessionStorage.removeItem(TRIAL_START);
  try { const p = JSON.parse(raw ?? 'null') as Partial<NightPlan> | null; return p ? { heralds: !!p.heralds } : null; } catch { return null; }
}

/** 754.2 -> "12:34.2" */
export function clock(seconds: number) {
  const tenths = Math.round(seconds * 10), m = Math.floor(tenths / 600), s = (tenths - m * 600) / 10;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
