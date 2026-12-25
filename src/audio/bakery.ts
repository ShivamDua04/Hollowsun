import { RATE } from './dsp';
import { Lab } from './lab';

/** Each render has a thread of its own. More than this would take cores from the world generator. */
const AT_ONCE = 2;

export interface Job { id: string; seconds: number; channels: 1 | 2; build: (l: Lab) => void; done: (b: AudioBuffer) => void }

/**
 * Renders sounds once, off the main thread, and hands back buffers.
 * Jobs are started from the frame loop, a few at a time, so the game never waits for them.
 */
export class Bakery {
  private queue: Job[] = [];
  private busy = 0;

  add(job: Job) { this.queue.push(job); }
  /** Moves waiting jobs to the front, keeping their order. */
  hurry(ids: readonly string[]) {
    if (this.queue.some((j) => ids.includes(j.id))) this.queue = [...this.queue.filter((j) => ids.includes(j.id)), ...this.queue.filter((j) => !ids.includes(j.id))];
  }

  pump() {
    const job = this.busy < AT_ONCE ? this.queue.shift() : undefined;
    if (!job) return;
    this.busy++;
    const ctx = new OfflineAudioContext(job.channels, Math.ceil(job.seconds * RATE), RATE);
    let seed = 7;
    for (const c of job.id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    job.build(new Lab(ctx, ctx.destination, seed));
    ctx.startRendering().then(job.done).catch((e) => console.error(`Could not render the sound ${job.id}:`, e)).finally(() => { this.busy--; });
  }
}
