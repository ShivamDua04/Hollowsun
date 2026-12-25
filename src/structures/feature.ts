import type { Marker, Site } from '../core/contract';
import type { Brush } from './brush';
import { BONES, CRIMSON, MEADOW, ORCHARD, SCAR, SCORCH, STORM, TUNDRA, WASTE } from './grid';

/** Flattened ground under a feature. */
export interface Pad { x: number; z: number; y: number; flat: number; end: number }

/** Anything smaller than an arena: a landmark, wayside shrine, camp or dungeon. */
export interface Feature {
  site: Site | null;
  x: number; z: number;
  /** Farthest any part of it can be from (x, z). */
  reach: number;
  pad: Pad | null;
  markers: Marker[];
  draw(b: Brush): void;
  /** Whether a block belongs to it and must not be damaged. */
  guards?(x: number, y: number, z: number): boolean;
}

/** Collects markers with ids that stay the same for a given seed. Positions are block coordinates of the feet. */
export class MarkerList {
  readonly items: Marker[] = [];
  private counts = new Map<string, number>();
  constructor(readonly site: string, readonly tier: number) {}
  add(kind: Marker['kind'], type: string | undefined, x: number, y: number, z: number, yaw = 0, tier = this.tier) {
    const n = this.counts.get(kind) ?? 0;
    this.counts.set(kind, n + 1);
    this.items.push({ id: `${this.site}/${kind}-${n}`, kind, type, x: x + 0.5, y, z: z + 0.5, yaw, tier, site: this.site });
  }
}

/** Yaw that makes a model (facing -Z at yaw 0) look from one point to another. */
export const lookYaw = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(-(tx - fx), -(tz - fz));

/** Common enemies and elites that haunt each biome. */
export const HAUNTS: Record<number, { pack: string[]; elite: string }> = {
  [MEADOW]: { pack: ['husk', 'husk', 'mawling'], elite: 'gravewarden' },
  [CRIMSON]: { pack: ['husk', 'stalker', 'paperwitch'], elite: 'boneknight' },
  [ORCHARD]: { pack: ['paperwitch', 'husk', 'wailer'], elite: 'boneknight' },
  [BONES]: { pack: ['mawling', 'mawling', 'husk'], elite: 'boneknight' },
  [TUNDRA]: { pack: ['wailer', 'husk', 'stalker'], elite: 'gravewarden' },
  [STORM]: { pack: ['stalker', 'wailer', 'husk'], elite: 'gravewarden' },
  [SCORCH]: { pack: ['mawling', 'husk', 'mawling'], elite: 'gravewarden' },
  [WASTE]: { pack: ['stalker', 'paperwitch', 'wailer'], elite: 'boneknight' },
  [SCAR]: { pack: ['boneknight', 'stalker', 'wailer'], elite: 'gravewarden' },
};
export const hauntOf = (biome: number) => HAUNTS[biome] ?? HAUNTS[MEADOW];
