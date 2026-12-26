/** A point of interest that is not a site: someone waiting to be asked home, or a cache that opens tonight only. */
export interface Pin { x: number; z: number; name: string; kind: 'survivor' | 'cache' }

/** Whoever has pins to show adds a source here. The map and the compass read them all. */
export const PINS = new Set<() => readonly Pin[]>();

export function pins(): Pin[] { const out: Pin[] = []; for (const f of PINS) out.push(...f()); return out; }
