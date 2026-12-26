/** Keyboard, mouse and pointer-lock state. */
export class Input {
  private keys = new Set<string>();
  left = false;
  right = false;
  dx = 0;
  dy = 0;
  locked = false;
  onKey: (code: string, e: KeyboardEvent) => void = () => {};
  onButton: (button: number) => void = () => {};
  onButtonUp: (button: number) => void = () => {};
  onKeyUp: (code: string) => void = () => {};
  onWheel: (dir: number) => void = () => {};
  onLockChange: (locked: boolean) => void = () => {};
  onLockFailed: () => void = () => {};
  private wheel = 0;

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.onKey(e.code, e);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.onKeyUp(e.code);
      // macOS never reports key-up for keys released while Cmd is held.
      if (e.key === 'Meta') this.keys.clear();
    });
    addEventListener('blur', () => this.reset());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Browsers occasionally report one huge jump right after locking.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      // Ctrl+click is a right click on a Mac.
      const button = e.button === 0 && e.ctrlKey ? 2 : e.button;
      if (button > 2) e.preventDefault();
      if (button === 0) this.left = true;
      if (button === 2) this.right = true;
      this.onButton(button);
    });
    addEventListener('mouseup', (e) => {
      // The side buttons throw the chain, so they must not also go back a page.
      if (e.button > 2 && this.locked) e.preventDefault();
      this.onButtonUp(e.button === 0 && e.ctrlKey ? 2 : e.button);
      if (e.button === 0) { this.left = false; if (e.ctrlKey) this.right = false; }
      if (e.button === 2) this.right = false;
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

  down(...codes: string[]) { return codes.some((c) => this.keys.has(c)); }

  takeMouse(): [number, number] {
    const m: [number, number] = [this.dx, this.dy];
    this.dx = this.dy = 0;
    return m;
  }

  reset() {
    this.keys.clear();
    this.left = this.right = false;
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
