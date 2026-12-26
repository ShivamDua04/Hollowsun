import type { ActionId } from './actions';
import { binds } from './keys';

/** Below this a stick reads as centred: worn sticks rest a little off. */
const DEADZONE = 0.16;
/** Triggers are analogue; this far down counts as pressed. */
const TRIGGER = 0.35;
/** Menu movement repeats while a stick or d-pad is held: first after this, then every `REPEAT`. */
const DELAY = 0.38, REPEAT = 0.13;
const BUTTONS = 17;

/** Menu keys the pad stands in for while a menu, panel or dialogue is open. */
export type MenuKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'accept' | 'back' | 'pause';

/** Reads one gamepad each frame through the Gamepad API, in the standard layout. */
export class Pad {
  /** Movement from the left stick: x right, y forward, each -1..1. */
  readonly move = { x: 0, y: 0 };
  /** Look from the right stick, already curved: -1..1. */
  readonly look = { x: 0, y: 0 };
  onPress: (a: ActionId) => void = () => {};
  onRelease: (a: ActionId) => void = () => {};
  onMenu: (k: MenuKey) => void = () => {};
  private down = new Uint8Array(BUTTONS);
  private was = new Uint8Array(BUTTONS);
  /** The action each held button started, so letting go ends the same one even if a modifier changed meanwhile. */
  private started: (ActionId | null)[] = new Array<ActionId | null>(BUTTONS).fill(null);
  private nav: MenuKey | null = null;
  /** The left trigger went down while listening, and nothing else yet. */
  private chord = false;
  private navWait = 0;

  /** Whether an action's pad button (or chord) is held. */
  held(a: ActionId) {
    for (let b = 0; b < BUTTONS; b++) if (this.down[b] && this.started[b] === a) return true;
    return false;
  }

  /** `menus` is true while play is not under the player's control: the pad then moves focus instead. */
  update(real: number, menus: boolean) {
    const pads = navigator.getGamepads?.() ?? [];
    let p: Gamepad | null = null;
    for (const g of pads) if (g?.connected) { p = g; break; }
    this.was.set(this.down);
    if (!p) { this.down.fill(0); this.move.x = this.move.y = this.look.x = this.look.y = 0; this.flush(); return; }
    let active = false;
    for (let b = 0; b < BUTTONS; b++) {
      const btn = p.buttons[b], v = btn ? (b === 6 || b === 7 ? btn.value > TRIGGER : btn.pressed) : false;
      this.down[b] = v ? 1 : 0;
      if (v) active = true;
    }
    stick(p.axes[0] ?? 0, p.axes[1] ?? 0, this.move); this.move.y = -this.move.y;
    stick(p.axes[2] ?? 0, p.axes[3] ?? 0, this.look);
    if (this.move.x || this.move.y || this.look.x || this.look.y) active = true;
    if (active) binds.setDevice('pad');
    for (let b = 0; b < BUTTONS; b++) {
      if (this.down[b] && !this.was[b]) this.press(b, menus);
      else if (!this.down[b] && this.was[b]) this.release(b);
    }
    if (menus) this.navigate(real); else this.nav = null;
  }

  private press(b: number, menus: boolean) {
    const code = `Pad${b}`;
    const listen = binds.listening;
    if (listen) {
      // While the controls page listens, the left trigger waits: let go alone it is itself, held it begins a chord.
      if (b === 6) { this.chord = true; return; }
      if (listen(this.down[6] ? `Pad6+${code}` : code)) { this.chord = false; return; }
    }
    if (b === 9) { this.onMenu('pause'); return; }
    if (menus) {
      if (b === 0) this.onMenu('accept');
      else if (b === 1) this.onMenu('back');
      return;
    }
    const a = binds.padAction(b, (m) => !!this.down[m]);
    this.started[b] = a;
    if (a) this.onPress(a);
  }

  private release(b: number) {
    if (b === 6 && this.chord) { this.chord = false; if (binds.listening?.('Pad6')) return; }
    const a = this.started[b];
    this.started[b] = null;
    if (a) this.onRelease(a);
  }

  /** Ends every held action, as when the pad is unplugged or a menu opens. */
  flush() { for (let b = 0; b < BUTTONS; b++) if (this.started[b]) this.release(b); }

  private navigate(real: number) {
    const d = this.down, x = this.move.x, y = this.move.y;
    const want: MenuKey | null = d[12] || y > 0.6 ? 'ArrowUp' : d[13] || y < -0.6 ? 'ArrowDown' : d[14] || x < -0.6 ? 'ArrowLeft' : d[15] || x > 0.6 ? 'ArrowRight' : null;
    if (want !== this.nav) { this.nav = want; this.navWait = DELAY; if (want) this.onMenu(want); return; }
    if (!want) return;
    this.navWait -= real;
    if (this.navWait <= 0) { this.navWait = REPEAT; this.onMenu(want); }
  }
}

/** A radial deadzone, rescaled so the edge of the zone is zero, and a gentle curve for fine aim near the centre. */
function stick(x: number, y: number, out: { x: number; y: number }) {
  const m = Math.hypot(x, y);
  if (m < DEADZONE) { out.x = out.y = 0; return; }
  const s = Math.min(1, (m - DEADZONE) / (1 - DEADZONE)), k = (s * (0.35 + 0.65 * s)) / m;
  out.x = x * k; out.y = y * k;
}
