import type { Bakery } from '../bakery';
import { level, slice } from '../dsp';
import { FIRST, RECIPES, type SoundId } from './index';

/** Rendered sound effects, matched in loudness. */
export class SfxBank {
  private takes = new Map<SoundId, AudioBuffer[]>();
  private waiting = new Map<SoundId, () => void>();
  private last = new Map<SoundId, number>();

  constructor(private bakery: Bakery) {
    for (const id of new Set([...FIRST, ...(Object.keys(RECIPES) as SoundId[])])) this.order(id);
  }

  /** A random take, never the same twice running. If it is not rendered yet, `later` runs when it is. */
  take(id: SoundId, later: () => void): AudioBuffer | null {
    const all = this.takes.get(id);
    if (!all) { this.waiting.set(id, later); this.bakery.hurry([`sfx-${id}`]); return null; }
    let i = Math.floor(Math.random() * all.length);
    if (all.length > 1 && i === this.last.get(id)) i = (i + 1) % all.length;
    this.last.set(id, i);
    return all[i];
  }

  private order(id: SoundId) {
    const r = RECIPES[id], step = r.seconds + 0.05;
    this.bakery.add({
      id: `sfx-${id}`, seconds: step * r.takes, channels: r.stereo ? 2 : 1,
      build: (l) => { for (let i = 0; i < r.takes; i++) { l.origin = i * step; r.make(l, i); } },
      done: (b) => {
        this.takes.set(id, Array.from({ length: r.takes }, (_, i) => level(slice(b, i * step, r.seconds), r.level)));
        this.waiting.get(id)?.();
        this.waiting.delete(id);
      },
    });
  }
}
