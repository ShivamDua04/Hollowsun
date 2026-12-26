import { ACTION, ACTIONS, LEGACY, RESERVED, SLOTS, isAction, type ActionId } from './actions';

export type Device = 'keys' | 'pad';
export type Binds = Record<ActionId, string[]>;
export type PadBinds = Record<ActionId, string>;
/** What a rebind did, in words for the player. */
export type Outcome = { ok: true; note: string; other?: ActionId } | { ok: false; why: string };

const KEY_NAMES: Record<string, string> = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt',
  Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', CapsLock: 'Caps Lock', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Mouse0: 'Click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down',
};
/** `{action}`, the old movement and hotbar phrases, and a verb before an old key name: "Press Z", "Tap Shift". */
const SAY = /\{(\w+)\}|\bW A S D\b|\b1 to 9\b|\b(Press|press|Hold|hold|Tap|tap|with|or) (Right click|Click|Shift|Space|Tab|F8|[A-Z])\b(?![a-z'])/g;
/** Standard gamepad layout, named the Xbox way, which most pads print or copy. */
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →'];

/** "KeyW" to "W", "Mouse2" to "Right click", "Pad6+Pad4" to "LT + LB". */
export function codeName(code: string): string {
  if (!code) return 'None';
  if (code === 'Stick') return 'Left stick';
  if (code.includes('+')) return code.split('+').map(codeName).join(' + ');
  const pad = /^Pad(\d+)$/.exec(code);
  if (pad) return PAD_NAMES[+pad[1]] ?? `Button ${pad[1]}`;
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  const m = /^(?:Key|Digit)(.)$/.exec(code) ?? /^Numpad(.+)$/.exec(code);
  if (m) return code.startsWith('Numpad') ? `Num ${m[1]}` : m[1];
  return code;
}

const copyKeys = () => Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]])) as Binds;
const copyPad = () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.pad])) as PadBinds;

/**
 * Who presses what. One copy for the whole page, so that any line of text can name the current key.
 * The game reads actions through `action(code)` and `held(action)`; the interface through `label(action)` and `say(text)`.
 */
class Bindings {
  keys: Binds = copyKeys();
  pad: PadBinds = copyPad();
  /** What the player touched last: prompts show its buttons. */
  device: Device = 'keys';
  /** The controls page is waiting for a key: nothing else may take it. */
  waiting = false;
  /** While the controls page waits for a gamepad button, it gets every press first. */
  listening: ((code: string) => boolean) | null = null;
  private byCode = new Map<string, ActionId>();
  private listeners = new Set<() => void>();

  constructor() { this.index(); }

  /** Takes saved bindings. Anything missing, unknown or broken falls back to the default for that action. */
  load(keys: Partial<Record<string, string[]>> | undefined, pad: Partial<Record<string, string>> | undefined) {
    this.keys = copyKeys(); this.pad = copyPad();
    for (const [id, codes] of Object.entries(keys ?? {})) if (isAction(id) && Array.isArray(codes)) this.keys[id] = codes.filter((c) => typeof c === 'string' && !RESERVED.has(c)).slice(0, SLOTS);
    for (const [id, code] of Object.entries(pad ?? {})) if (isAction(id) && typeof code === 'string' && ACTION[id].pad !== 'Stick') this.pad[id] = code;
    // A save from another version may have handed one key to two actions: the first keeps it.
    const seen = new Set<string>();
    for (const a of ACTIONS) this.keys[a.id] = this.keys[a.id].filter((c) => !seen.has(c) && !!seen.add(c));
    this.index(); this.changed();
  }

  /** Only what differs from the defaults, so new defaults reach old players. */
  save(): { keys: Partial<Binds>; pad: Partial<PadBinds> } {
    const keys: Partial<Binds> = {}, pad: Partial<PadBinds> = {};
    for (const a of ACTIONS) {
      if (this.keys[a.id].join() !== a.keys.join()) keys[a.id] = [...this.keys[a.id]];
      if (this.pad[a.id] !== a.pad) pad[a.id] = this.pad[a.id];
    }
    return { keys, pad };
  }

  action(code: string): ActionId | null { return this.byCode.get(code) ?? null; }
  /** The pad action for a button, given the buttons held with it. A chord beats a single button. */
  padAction(button: number, held: (b: number) => boolean): ActionId | null {
    let single: ActionId | null = null;
    for (const a of ACTIONS) {
      const c = this.pad[a.id];
      if (!c || c === 'Stick') continue;
      const [first, second] = c.split('+');
      if (second) { if (second === `Pad${button}` && held(+first.slice(3))) return a.id; } else if (first === `Pad${button}`) single = single ?? a.id;
    }
    return single;
  }

  /** How to name an action now: its first key, or its gamepad button while the pad is in use. */
  label(id: ActionId): string {
    if (this.device === 'pad' && this.pad[id]) return codeName(this.pad[id]);
    return codeName(this.keys[id][0] ?? '');
  }

  /**
   * Puts the current keys into a line of text. `{flask}` becomes the flask key, and old lines that name a default key
   * ("Press Z", "Hold Shift") are rewritten too, so text written before keys could be changed stays true.
   */
  say(text: string): string {
    // One pass, so a key name put in is never read again as an old one.
    return text.replace(SAY, (all, id: string | undefined, verb: string | undefined, k: string | undefined) => {
      if (id) return isAction(id) ? this.label(id) : all;
      if (all === 'W A S D') return this.device === 'pad' ? 'the left stick' : (['forward', 'left', 'back', 'right'] as const).map((a) => this.label(a)).join(' ');
      if (all === '1 to 9') return `${this.label('slot1')} to ${this.label('slot9')}`;
      return verb && k && LEGACY[k] ? `${verb} ${this.label(LEGACY[k])}` : all;
    });
  }

  /** A key name from a lesson ("Hold B", "Right click", an action id) as it should read now. */
  glyph(k: string): string {
    if (isAction(k)) return this.label(k);
    const hold = /^Hold (.+)$/.exec(k);
    if (hold && LEGACY[hold[1]]) return `Hold ${this.label(LEGACY[hold[1]])}`;
    return LEGACY[k] ? this.label(LEGACY[k]) : k;
  }

  /**
   * Gives `code` to slot `slot` of an action. If another action had it, that one gets this slot's old key in exchange.
   * Refused for reserved keys, and when the exchange would leave the other action with no key at all.
   */
  bind(id: ActionId, slot: number, code: string): Outcome {
    if (RESERVED.has(code)) return { ok: false, why: `${codeName(code)} is kept for the game itself.` };
    const mine = this.keys[id], old = mine[slot] ?? '', owner = this.action(code);
    if (owner === id) {
      const at = mine.indexOf(code);
      if (at === slot) return { ok: true, note: 'No change.' };
      if (slot < mine.length) [mine[at], mine[slot]] = [mine[slot], mine[at]]; else { mine.splice(at, 1); mine.push(code); }
      this.index(); this.changed();
      return { ok: true, note: `${ACTION[id].name}: ${mine.map(codeName).join(', ')}.` };
    }
    let note = `${ACTION[id].name}: ${codeName(code)}.`;
    if (owner && owner !== id) {
      const theirs = this.keys[owner], at = theirs.indexOf(code);
      if (!old && theirs.length === 1) return { ok: false, why: `${codeName(code)} is the only key for ${ACTION[owner].name}. Give that another key first.` };
      if (old) theirs[at] = old; else theirs.splice(at, 1);
      note += old ? ` ${ACTION[owner].name} now uses ${codeName(old)}.` : ` ${ACTION[owner].name} keeps ${codeName(theirs[0])}.`;
    }
    if (slot < mine.length) mine[slot] = code; else mine.push(code);
    this.index(); this.changed();
    return { ok: true, note, other: owner && owner !== id ? owner : undefined };
  }

  /** Clears a slot. The last key of an action cannot be cleared. */
  clear(id: ActionId, slot: number): Outcome {
    const mine = this.keys[id];
    if (slot >= mine.length) return { ok: true, note: 'No change.' };
    if (mine.length === 1) return { ok: false, why: `${ACTION[id].name} needs at least one key.` };
    mine.splice(slot, 1);
    this.index(); this.changed();
    return { ok: true, note: `${ACTION[id].name}: ${codeName(mine[0])} only.` };
  }

  /** Gives a gamepad button or chord to an action, swapping with whichever action had it. */
  bindPad(id: ActionId, code: string): Outcome {
    if (RESERVED.has(code)) return { ok: false, why: `${codeName(code)} always pauses.` };
    const owner = ACTIONS.find((a) => a.id !== id && this.pad[a.id] === code)?.id, old = this.pad[id];
    this.pad[id] = code;
    if (owner) this.pad[owner] = old;
    this.changed();
    return { ok: true, note: `${ACTION[id].name}: ${codeName(code)}.${owner ? ` ${ACTION[owner].name} now uses ${codeName(old)}.` : ''}`, other: owner };
  }

  reset() { this.keys = copyKeys(); this.pad = copyPad(); this.index(); this.changed(); }

  setDevice(d: Device) { if (d !== this.device) { this.device = d; this.changed(); } }

  /** Called whenever a binding or the device changes. Returns a function that stops it. */
  watch(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  private index() {
    this.byCode.clear();
    for (const a of ACTIONS) for (const c of this.keys[a.id]) this.byCode.set(c, a.id);
  }

  private changed() {
    // Every <kbd data-action> on the page follows the binding without being rebuilt.
    for (const k of document.querySelectorAll<HTMLElement>('kbd[data-action]')) { const id = k.dataset.action!; if (isAction(id)) k.textContent = this.label(id); }
    for (const fn of this.listeners) fn();
  }
}

export const binds = new Bindings();

/** A key cap that names an action and follows its binding. */
export function kbd(id: ActionId) {
  const k = document.createElement('kbd');
  k.dataset.action = id; k.textContent = binds.label(id);
  return k;
}
