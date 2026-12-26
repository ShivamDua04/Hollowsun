import { binds } from './controls/keys';

/**
 * Keyboard, mouse and pointer-lock state. Keys and mouse buttons are reported alike as codes ("KeyW", "Mouse0"),
 * so either can be bound to any action.
 */
export class Input {
  private held = new Set<string>();
  dx = 0;
  dy = 0;
  locked = false;
  /** A key or mouse button went down. Not called for key repeats. */
  onPress: (code: string, e: KeyboardEvent | MouseEvent) => void = () => {};
  onRelease: (code: string) => void = () => {};
  onWheel: (dir: number) => void = () => {};
  onLockChange: (locked: boolean) => void = () => {};
  onLockFailed: () => void = () => {};
  private wheel = 0;

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code)) e.preventDefault();
      binds.setDevice('keys');
      if (!e.repeat) this.onPress(e.code, e);
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      this.onRelease(e.code);
      // macOS never reports key-up for keys released while Cmd is held.
      if (e.key === 'Meta') this.held.clear();
    });
    addEventListener('blur', () => this.reset());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Browsers occasionally report one huge jump right after locking.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      if (e.movementX || e.movementY) binds.setDevice('keys');
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button > 2) e.preventDefault();
      binds.setDevice('keys');
      const code = mouseCode(e);
      this.held.add(code);
      this.onPress(code, e);
    });
    addEventListener('mouseup', (e) => {
      // The side buttons may throw the chain, so they must not also go back a page.
      if (e.button > 2 && this.locked) e.preventDefault();
      const code = mouseCode(e);
      // Ctrl may be let go before the button, so a right click from Ctrl+click ends either way.
      for (const c of e.button === 0 ? ['Mouse0', 'Mouse2'] : [code]) if (this.held.delete(c)) this.onRelease(c);
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => {
      if (!this.locked) return;
      e.preventDefault();
      // Trackpads send many small deltas, so add them up into steps.
      this.wheel += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(this.wheel) > 38) { this.onWheel(Math.sign(this.wheel)); this.wheel = 0; }
    }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
      if (!this.locked) this.reset();
      this.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => this.onLockFailed());
  }

  /** Whether this key or mouse button is held. */
  down(code: string) { return this.held.has(code); }

  takeMouse(): [number, number] {
    const m: [number, number] = [this.dx, this.dy];
    this.dx = this.dy = 0;
    return m;
  }

  reset() {
    this.held.clear();
    this.dx = this.dy = 0;
  }

  async lock() {
    try {
      await this.el.requestPointerLock();
    } catch {
      this.onLockFailed();
    }
  }

  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
}

/** Ctrl+click is a right click on a Mac. */
export const mouseCode = (e: MouseEvent) => `Mouse${e.button === 0 && e.ctrlKey ? 2 : e.button}`;
