import type { Marker, Site, SovereignId } from '../core/contract';
import type { WorldGen } from '../worldgen';

/**
 * Where everything important is. Pure functions of the seed, usable on any thread.
 * STUB: fixed sites with no buildings. Owned by the world agent.
 */
export class Places {
  readonly spawn: { x: number; z: number };
  private list: Site[] = [];

  constructor(private gen: WorldGen) {
    this.spawn = { x: 0, z: 0 };
    const add = (id: string, kind: Site['kind'], name: string, x: number, z: number, radius: number, tier: number, sovereign?: SovereignId) =>
      this.list.push({ id, kind, name, x, y: this.gen.column(x, z).h + 1, z, radius, tier, sovereign });
    add('sanctuary', 'sanctuary', 'The Last Lantern', 0, 0, 26, 1);
    (['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil'] as SovereignId[]).forEach((s, i) => {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2, r = 330 + i * 40;
      add(`arena-${s}`, 'arena', s, Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 30, i + 1, s);
    });
  }

  /** All one-of-a-kind sites (sanctuary, arenas, finale). */
  get major(): readonly Site[] { return this.list; }
  near(x: number, z: number, radius: number): Site[] {
    return this.list.filter((s) => Math.hypot(s.x - x, s.z - z) <= radius + s.radius)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  markersIn(_cx: number, _cz: number): Marker[] { return []; }
  /** Blocks that neither the player nor craters may damage. */
  isProtected(x: number, _y: number, z: number): boolean {
    return this.list.some((s) => s.kind !== 'landmark' && Math.hypot(s.x - x, s.z - z) <= s.radius);
  }
  /** Writes structure blocks into a freshly generated chunk. */
  build(_out: Uint8Array, _cx: number, _cz: number): void {}
}
