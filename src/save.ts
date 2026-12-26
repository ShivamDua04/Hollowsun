import type { Edits } from './world';
import type { GameMode } from './core/contract';
import type { SavedStakes } from './core/stakes';

export interface SaveState {
  seed: number; time: number; mode: GameMode;
  player: { x: number; y: number; z: number; yaw: number; pitch: number; flying: boolean };
  spawn: [number, number, number]; flags: string[];
  /** Missing in saves from before difficulty existed, which are Normal. */
  stakes?: SavedStakes;
  /** Each system's own data, keyed by name. */
  systems: Record<string, unknown>;
}

const DB = 'hollowsun', STORE = 'world';

/** IndexedDB storage. Only changed blocks are saved, since terrain can be regenerated from the seed. */
export class SaveStore {
  private constructor(private db: IDBDatabase) {}

  static open(): Promise<SaveStore> {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(new SaveStore(r.result));
      r.onerror = () => reject(r.error);
    });
  }

  load(): Promise<{ state: SaveState; edits: Map<number, Edits> } | null> {
    return new Promise((resolve, reject) => {
      const edits = new Map<number, Edits>();
      let state: SaveState | null = null;
      const r = this.db.transaction(STORE).objectStore(STORE).openCursor();
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return resolve(state && { state, edits });
        if (c.key === 'state') state = c.value as SaveState;
        else edits.set(c.key as number, c.value as Edits);
        c.continue();
      };
      r.onerror = () => reject(r.error);
    });
  }

  write(state: SaveState, changed: Iterable<[number, Edits]>): Promise<void> {
    return this.run((s) => {
      s.put(state, 'state');
      for (const [k, e] of changed) s.put(e, k);
    });
  }

  clear(): Promise<void> { return this.run((s) => s.clear()); }

  /** Everything at once, for a save loaded from a file. */
  replace(state: SaveState, edits: Iterable<[number, Edits]>): Promise<void> {
    return this.run((s) => {
      s.clear();
      s.put(state, 'state');
      for (const [k, e] of edits) s.put(e, k);
    });
  }

  private run(fn: (s: IDBObjectStore) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const t = this.db.transaction(STORE, 'readwrite');
      fn(t.objectStore(STORE));
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
    });
  }
}
