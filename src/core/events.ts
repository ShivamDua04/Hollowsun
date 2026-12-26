import type { EventBus, GameEvents } from './contract';

/** `tap` hears every event first, for the bug report's journal. */
export function createEvents(tap?: <K extends keyof GameEvents>(name: K, e: GameEvents[K]) => void): EventBus {
  const map = new Map<string, Set<(e: never) => void>>();
  return {
    on(name, fn) {
      let set = map.get(name);
      if (!set) map.set(name, (set = new Set()));
      set.add(fn as (e: never) => void);
      return () => set.delete(fn as (e: never) => void);
    },
    emit<K extends keyof GameEvents>(name: K, e: GameEvents[K]) {
      tap?.(name, e);
      // One broken listener must not stop the others.
      for (const fn of [...(map.get(name) ?? [])]) {
        try { (fn as (e: GameEvents[K]) => void)(e); } catch (err) { console.error(`Listener for ${name} failed:`, err); }
      }
    },
  };
}
