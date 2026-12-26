import type { Bakery } from '../bakery';
import { level, slice } from '../dsp';
import { FIRST, RECIPES, type SoundId } from './index';

/** Seconds of sound one job renders at most. */
const CHUNK = 4.5;

/** Rendered sound effects, matched in loudness. */
export class SfxBank {
  private takes = new Map<SoundId, AudioBuffer[]>();
  private waiting = new Map<SoundId, () => void>();
  private last = new Map<SoundId, number>();

  constructor(private bakery: Bakery) {
    for (const id of Object.keys(RECIPES) as SoundId[]) this.order(id);
    bakery.pin(FIRST.map((id) => `sfx-${id}`));
  }

  ready(ids: readonly SoundId[]) { return ids.every((id) => this.takes.has(id)); }

  /** A random take, never the same twice running. If it is not rendered yet, `later` runs when it is. */
  take(id: SoundId, later: () => void): AudioBuffer | null {
    const all = this.takes.get(id);
    if (!all) { this.waiting.set(id, later); this.bakery.hurry([`sfx-${id}`]); return null; }
    let i = Math.floor(Math.random() * all.length);
    if (all.length > 1 && i === this.last.get(id)) i = (i + 1) % all.length;
    this.last.set(id, i);
    return all[i];
  }

  /** Long sounds with many takes are split into a few jobs, so they render side by side and the first is heard sooner. */
  private order(id: SoundId) {
    const r = RECIPES[id], step = r.seconds + 0.05, per = Math.max(1, Math.floor(CHUNK / step)), all: AudioBuffer[] = [];
    for (let from = 0; from < r.takes; from += per) {
      const n = Math.min(per, r.takes - from);
      this.bakery.add({
        id: `sfx-${id}`, seconds: step * n, channels: r.stereo ? 2 : 1,
        build: (l) => { for (let i = 0; i < n; i++) { l.origin = i * step; r.make(l, from + i); } },
        done: (b) => {
          for (let i = 0; i < n; i++) all.push(level(slice(b, i * step, r.seconds), r.level));
          this.takes.set(id, all);
          this.waiting.get(id)?.();
          this.waiting.delete(id);
        },
      });
    }
  }
}
