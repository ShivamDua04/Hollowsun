import type { GameEvents } from '../core/contract';

const EVENTS = 2048, ERRORS = 60;
/** How far back a report looks, in seconds. */
export const LOOK_BACK = 60;

type Name = keyof GameEvents;
export interface Entry { at: number; time: number; event: string; detail: string }

/**
 * The last minute of game events and console trouble, for bug reports. Writing an entry stores three references and
 * two numbers in arrays made up front, so a busy fight costs nothing; the words are only worked out when a report is made.
 */
export class Journal {
  private names: (Name | null)[] = new Array<Name | null>(EVENTS).fill(null);
  private payloads: unknown[] = new Array<unknown>(EVENTS).fill(null);
  private real = new Float64Array(EVENTS);
  private game = new Float64Array(EVENTS);
  private head = 0;
  private trouble: Entry[] = [];

  constructor(private clock: () => number) {
    for (const level of ['error', 'warn'] as const) {
      const original = console[level].bind(console);
      console[level] = (...args: unknown[]) => { this.complain(level, args); original(...args); };
    }
    addEventListener('error', (e) => this.complain('uncaught', [e.error ?? e.message]));
    addEventListener('unhandledrejection', (e) => this.complain('rejected', [e.reason]));
  }

  note<K extends Name>(name: K, e: GameEvents[K]) {
    const i = this.head;
    this.names[i] = name; this.payloads[i] = e;
    this.real[i] = performance.now() / 1000; this.game[i] = this.clock();
    this.head = (i + 1) % EVENTS;
  }

  /** Everything from the last `LOOK_BACK` seconds, oldest first. */
  events(): Entry[] {
    const since = performance.now() / 1000 - LOOK_BACK, out: Entry[] = [];
    for (let n = 0; n < EVENTS; n++) {
      const i = (this.head + n) % EVENTS, name = this.names[i];
      if (!name || this.real[i] < since) continue;
      out.push({ at: +(this.real[i] - since - LOOK_BACK).toFixed(2), time: +this.game[i].toFixed(2), event: name, detail: describe(name, this.payloads[i]) });
    }
    return out;
  }

  errors(): Entry[] { return this.trouble.slice(); }

  private complain(level: string, args: unknown[]) {
    const text = args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack ?? ''}` : typeof a === 'string' ? a : safe(a))).join(' ').slice(0, 1200);
    this.trouble.push({ at: +(performance.now() / 1000).toFixed(2), time: +this.clock().toFixed(2), event: level, detail: text });
    if (this.trouble.length > ERRORS) this.trouble.shift();
  }
}

function safe(v: unknown): string { try { return JSON.stringify(v) ?? String(v); } catch { return String(v); } }

interface Named { kind?: string; id?: string | number; name?: string }
const who = (a: Named | null | undefined) => (a ? `${a.kind ?? '?'}${a.id !== undefined ? `#${a.id}` : ''}` : 'nobody');
const round = (n: number) => Math.round(n * 10) / 10;

/** One short line per event, in the words a developer would look for. */
function describe(name: Name, p: unknown): string {
  const e = p as Record<string, unknown>;
  switch (name) {
    case 'damage': { const d = p as GameEvents['damage']; return `${who(d.target)} took ${round(d.dealt)} ${d.info.element}${d.info.kind ? ` ${d.info.kind}` : ''} from ${who(d.info.source)}${d.info.crit ? ', crit' : ''}`; }
    case 'kill': { const d = p as GameEvents['kill']; return `${who(d.actor)} died${d.byPlayer ? ' to the player' : ''}`; }
    case 'parry': case 'blocked': case 'perfectDodge': return who((p as GameEvents['parry']).attacker);
    case 'reaction': { const d = p as GameEvents['reaction']; return `${d.id} on ${who(d.target)}`; }
    case 'swung': { const d = p as GameEvents['swung']; return `${d.kind}, landed ${d.landed}`; }
    case 'cast': { const d = p as GameEvents['cast']; return `${d.rite.id} at ${round(d.charge)}`; }
    case 'siteEntered': case 'dungeonCleared': return (p as GameEvents['siteEntered']).site.id;
    case 'chestOpened': return (p as GameEvents['chestOpened']).marker.id;
    case 'crafted': return (p as GameEvents['crafted']).recipe.id;
    case 'forged': case 'enchanted': { const s = (p as GameEvents['forged']).stack; return `${s.id} +${s.level ?? 0}`; }
    case 'riteLearned': return (p as GameEvents['riteLearned']).rite.id;
    case 'blockBroken': case 'blockPlaced': { const d = p as GameEvents['blockBroken']; return `${d.id} at ${d.x} ${d.y} ${d.z}`; }
    default: return Object.entries(e ?? {}).filter(([, v]) => typeof v !== 'object' || v === null).map(([k, v]) => `${k} ${String(v)}`).join(', ');
  }
}
