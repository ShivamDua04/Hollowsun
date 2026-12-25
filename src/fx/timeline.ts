/** Yields seconds to wait. Yielding 0 resumes next frame. Each `yield` returns the time step. */
export type Script = Generator<number, void, number>;

export interface Playing { readonly done: boolean; cancel(): void }

/** Runs generator scripts on game time, so hitstop, slow motion and pausing apply to them. */
export class Timeline {
  private running: { script: Script; wait: number; done: boolean }[] = [];

  play(script: Script): Playing {
    const item = { script, wait: 0, done: false };
    this.step(item, 0);
    if (!item.done) this.running.push(item);
    return { get done() { return item.done; }, cancel: () => { if (!item.done) { item.done = true; script.return(); } } };
  }

  private step(item: { script: Script; wait: number; done: boolean }, dt: number) {
    item.wait -= dt;
    for (let guard = 0; item.wait <= 0 && !item.done && guard < 100; guard++) {
      try {
        const r = item.script.next(dt);
        if (r.done) item.done = true;
        else if (r.value <= 0) { item.wait = 0; return; }
        else item.wait += r.value;
      } catch (e) { item.done = true; console.error('Effect script failed:', e); }
    }
  }

  update(dt: number) {
    if (dt <= 0 || !this.running.length) return;
    const batch = this.running;
    this.running = [];
    for (const item of batch) if (!item.done) this.step(item, dt);
    this.running = batch.filter((i) => !i.done).concat(this.running);
  }

  get busy() { return this.running.length > 0; }
}

/** Runs `fn` every frame for a while with progress 0..1. Use as `yield* over(0.5, (k, dt) => ...)`. */
export function* over(seconds: number, fn: (k: number, dt: number) => void): Script {
  let t = 0;
  while (t < seconds) { const dt = yield 0; t += dt; fn(Math.min(1, t / seconds), dt); }
}

/** Runs `fn` `count` times, `gap` seconds apart. */
export function* every(count: number, gap: number, fn: (i: number) => void): Script {
  for (let i = 0; i < count; i++) { fn(i); if (i < count - 1) yield gap; }
}
