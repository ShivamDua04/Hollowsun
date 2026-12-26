import { RATE } from './dsp';
import { Lab } from './lab';

/** Each render has a thread of its own. More than this would take cores from the world generator. */
const AT_ONCE = 3;
/** Main-thread milliseconds a frame may spend building sounds and filing finished ones. */
const BUDGET = 3;

export interface Job { id: string; seconds: number; channels: 1 | 2; build: (l: Lab) => void; done: (b: AudioBuffer) => void }

/**
 * Renders sounds once, off the main thread, and hands back buffers.
 * Jobs are started from the frame loop, and finished ones are filed there too, a little each frame, so the game
 * never waits for them. Pinned jobs (the sounds of the first seconds) always go first; `hurry` puts others right behind.
 */
export class Bakery {
  private queue: Job[] = [];
  private finished: [Job, AudioBuffer][] = [];
  private busy = 0;
  private pinned = new Set<string>();

  add(job: Job) { this.queue.push(job); }

  /** These ids are rendered before anything else, whatever is hurried later. */
  pin(ids: readonly string[]) { for (const id of ids) this.pinned.add(id); this.hurry(ids); }

  /** Moves waiting jobs to the front, behind pinned ones, keeping their order. */
  hurry(ids: readonly string[]) {
    const want = new Set(ids), rank = (j: Job) => (this.pinned.has(j.id) ? 0 : want.has(j.id) ? 1 : 2);
    if (this.queue.some((j) => rank(j) < 2)) this.queue = [0, 1, 2].flatMap((r) => this.queue.filter((j) => rank(j) === r));
  }

  get idle() { return this.queue.length === 0 && this.busy === 0 && this.finished.length === 0; }

  pump() {
    const start = performance.now();
    // Filing first: a finished sound is one that can be heard now.
    while (this.finished.length && performance.now() - start < BUDGET) {
      const [job, b] = this.finished.shift()!;
      try { job.done(b); } catch (e) { console.error(`Could not keep the sound ${job.id}:`, e); }
    }
    while (this.busy < AT_ONCE && this.queue.length && performance.now() - start < BUDGET) this.start(this.queue.shift()!);
  }

  private start(job: Job) {
    this.busy++;
    const ctx = new OfflineAudioContext(job.channels, Math.ceil(job.seconds * RATE), RATE);
    let seed = 7;
    for (const c of job.id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    job.build(new Lab(ctx, ctx.destination, seed));
    ctx.startRendering().then((b) => { this.finished.push([job, b]); }).catch((e) => console.error(`Could not render the sound ${job.id}:`, e)).finally(() => { this.busy--; });
  }
}
