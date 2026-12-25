import type { SovereignId } from '../core/contract';
import { hash3, rng } from '../noise';
import { CRIMSON, MEADOW, SCAR, SCORCH, STORM, TUNDRA, WASTE } from './grid';

/** A one-of-a-kind place. Its position depends only on the seed, so terrain can be shaped around it. */
export interface Anchor {
  id: string; name: string; sovereign: SovereignId | null; tier: number;
  x: number; z: number;
  /** Ground level: feet stand at y + 1. */
  y: number;
  /** Radius of the place itself. */
  radius: number;
  biome: number;
  /** Direction (atan2(z, x)) from the place towards the road that reaches it. */
  facing: number;
  /** Distance from the centre where the road stops and the place's own path begins. */
  gate: number;
}

/** How far the thunder shrine stands above the plain, which is also the length of its stair. */
export const NEEDLE_DROP = 26;

const PLACES: { id: SovereignId; name: string; radius: number; y: number; biome: number; distance: number }[] = [
  { id: 'kagerou', name: 'The Field of a Thousand Swords', radius: 32, y: 63, biome: CRIMSON, distance: 315 },
  { id: 'raijuna', name: 'The Broken Thunder Shrine', radius: 28, y: 94, biome: STORM, distance: 375 },
  { id: 'goroth', name: 'The Caldera Foundry', radius: 30, y: 59, biome: SCORCH, distance: 430 },
  { id: 'shiora', name: 'The Frozen Cathedral', radius: 28, y: 64, biome: TUNDRA, distance: 480 },
  { id: 'nihil', name: 'The Upturned Throne', radius: 30, y: 62, biome: WASTE, distance: 525 },
];
export const SANCTUARY_Y = 67;
/** The open grave where the story begins, south of the main gate. */
export const GRAVE = { x: 0, z: 53 };

export function makeLayout(seed: number): Anchor[] {
  const r = rng(seed ^ 0x5eed);
  const list: Anchor[] = [
    { id: 'sanctuary', name: 'The Last Lantern', sovereign: null, tier: 1, x: 0, z: 0, y: SANCTUARY_Y, radius: 38, biome: MEADOW, facing: Math.PI / 2, gate: 0 },
  ];
  // Six directions, none of them due south, where the grave is. Early Sovereigns are never next to the finale.
  const slots = [0, 1, 2, 3, 4, 5].map((k) => Math.PI / 2 + Math.PI / 6 + (k * Math.PI) / 3);
  const turn = Math.floor(r() * 6), flip = r() < 0.5 ? 1 : -1;
  const slot = (k: number) => slots[(((turn + flip * k) % 6) + 6) % 6] + (r() - 0.5) * 0.24;
  const add = (p: Omit<(typeof PLACES)[number], 'id'> & { id: SovereignId }, k: number, tier: number) => {
    const a = slot(k), d = p.distance + (r() - 0.5) * 24;
    const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    list.push({ id: `arena-${p.id}`, name: p.name, sovereign: p.id, tier, x, z, y: p.y, radius: p.radius, biome: p.biome, facing: Math.atan2(-z, -x), gate: p.radius + (p.id === 'raijuna' ? NEEDLE_DROP + 3 : 1) });
  };
  const order = [0, 2, 4, 1, 5];
  PLACES.forEach((p, i) => add(p, order[i], i + 1));
  add({ id: 'vey', name: 'The Black Meridian', radius: 34, y: 54, biome: SCAR, distance: 560 }, 3, 6);
  return list;
}

/** Seeded generator for something that lives at integer coordinates. */
export const rngAt = (seed: number, x: number, z: number, salt: number) => rng(Math.floor(hash3(x, salt, z, seed) * 4294967295));
