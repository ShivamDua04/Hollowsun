/**
 * Boss behaviour is written as generator scripts. `yield 0.4` waits 0.4 seconds of game time,
 * a bare `yield` waits one frame and returns that frame's dt.
 */
export type Script = Generator<number | undefined, void, number>;

export class Runner {
  private gen: Script | null;
  private wait = 0;
  private running = false;
  constructor(gen: Script | null = null) { this.gen = gen; }
  get busy() { return this.gen !== null; }
  run(gen: Script) { this.stop(); this.gen = gen; }
  /** Ends the script and lets its `finally` blocks clean up, even when called from inside the script. */
  stop() {
    const gen = this.gen;
    this.gen = null; this.wait = 0;
    if (!this.running) gen?.return();
  }
  tick(dt: number) {
    if (dt <= 0) return;
    this.wait -= dt;
    while (this.gen && this.wait <= 0) {
      const gen: Script = this.gen;
      this.running = true;
      const r = gen.next(dt);
      this.running = false;
      if (this.gen !== gen) { gen.return(); return; }
      if (r.done) { this.gen = null; return; }
      if (!r.value) { this.wait = 0; return; }
      this.wait += r.value;
    }
  }
}

export type Ease = (t: number) => number;
export const smooth: Ease = (t) => t * t * (3 - 2 * t);
export const outCubic: Ease = (t) => 1 - (1 - t) ** 3;
export const inCubic: Ease = (t) => t * t * t;
/** Overshoots a little, for snapping into a strike. */
export const outBack: Ease = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Calls `fn` with 0..1 over `seconds`, ending exactly at 1. */
export function* over(seconds: number, fn: (k: number, dt: number) => void): Script {
  let t = 0;
  while (t < seconds) { const dt = yield; t += dt; fn(Math.min(1, t / seconds), dt); }
}
