import type * as THREE from 'three';
import { waterLevel } from '../../blocks';
import type { Ctx } from '../../core/contract';
import { BIOMES } from '../../worldgen';
import type { Homestead } from '../../rpg/home/homestead';
import type { Land } from '../music/score';

type Spot = { x: number; y: number; z: number };
/** What the ear can tell about where it is. Read a few times a second, never per sound. */
export interface Surroundings {
  ear: Spot & { yaw: number };
  /** 0 under a roof, 1 under the open sky. */
  exposure: number;
  /** 0 outside, 1 deep in rock with stone overhead. */
  enclosed: number;
  /** 0 at the sea, 1 high on a peak. */
  height: number;
  land: Land;
  night: boolean;
  dungeon: boolean; sanctuary: boolean;
  /** The Last Lantern, and how far it is. */
  lantern: Spot | null; lanternDistance: number;
  water: Spot | null; hearth: Spot | null; grave: Spot | null;
  /** The ear is under water. */
  under: boolean;
}

const LANDS: [RegExp, Land][] = [[/tundra|snow|frost/i, 'snow'], [/scorch|desert|waste|ember/i, 'ember'], [/sea|shore|marsh|mire/i, 'marsh'], [/orchard|crimson|blossom/i, 'blossom'], [/storm|scar|peak/i, 'peak']];
const landOf = (biome: number): Land => LANDS.find(([m]) => m.test(BIOMES[biome] ?? ''))?.[1] ?? 'plain';

/** Keeps a picture of the surroundings up to date, a little at a time. */
export class Senses {
  readonly now: Surroundings = {
    ear: { x: 0, y: 0, z: 0, yaw: 0 }, exposure: 1, enclosed: 0, height: 0.3, land: 'plain', night: false, dungeon: false, sanctuary: false,
    lantern: null, lanternDistance: Infinity, water: null, hearth: null, grave: null, under: false,
  };
  private clock = 0;
  private water = { x: 0, y: 0, z: 0 }; private lantern = { x: 0, y: 0, z: 0 }; private hearth = { x: 0, y: 0, z: 0 };

  constructor(private game: Ctx) {}

  update(real: number, ear: THREE.Vector3, yaw: number) {
    const s = this.now, { world } = this.game;
    s.ear.x = ear.x; s.ear.y = ear.y; s.ear.z = ear.z; s.ear.yaw = yaw;
    const x = Math.floor(ear.x), y = Math.floor(ear.y), z = Math.floor(ear.z);
    s.under = waterLevel(world.get(x, y, z)) > 0;
    if ((this.clock -= real) > 0) return;
    this.clock = 0.25;
    const k = 0.35, [sky] = world.lightAt(x, Math.min(127, Math.max(0, y)), z);
    let roof = 0;
    for (let h = 2; h <= 14 && !roof; h += 2) if (world.isSolid(x, y + h, z)) roof = 1 - h / 20;
    s.exposure += (Math.min(1, Math.max(0, (sky - 0.25) / 0.6)) - s.exposure) * k;
    s.enclosed += ((sky < 0.35 ? roof : 0) - s.enclosed) * k;
    s.height = Math.min(1, Math.max(0, (ear.y - 50) / 55));
    const col = world.gen.column(x, z);
    s.land = s.height > 0.85 ? 'peak' : landOf(col.biome);
    s.night = this.game.sky.isNight;

    const sites = this.game.sites(ear.x, ear.z, 170);
    s.dungeon = sites.some((v) => v.kind === 'dungeon' && Math.hypot(v.x - ear.x, v.z - ear.z) < v.radius + 6) && s.enclosed > 0.2;
    const home = sites.find((v) => v.kind === 'sanctuary');
    s.lanternDistance = home ? Math.hypot(home.x - ear.x, home.z - ear.z) : Infinity;
    s.lantern = home ? Object.assign(this.lantern, { x: home.x, y: home.y + 6, z: home.z }) : null;
    s.sanctuary = !!home && s.lanternDistance < home.radius;

    const h = this.game.rpg.homestead as Homestead, fire = h.hearth;
    s.hearth = fire && !h.doused && Math.hypot(fire.x - ear.x, fire.z - ear.z) < 30 ? Object.assign(this.hearth, { x: fire.x + 0.5, y: fire.y + 0.5, z: fire.z + 0.5 }) : null;
    let grave: Spot | null = null, best = 24;
    for (const g of this.game.rpg.graves) { const d = Math.hypot(g.pos.x - ear.x, g.pos.y - ear.y, g.pos.z - ear.z); if (d < best) { best = d; grave = g.pos; } }
    s.grave = grave;
    s.water = this.findWater(x, y, z);
  }

  /** The nearest water on a coarse grid around the ear, or null. About sixty block reads. */
  private findWater(x: number, y: number, z: number): Spot | null {
    const w = this.game.world;
    let best = Infinity, found = false;
    for (let dx = -12; dx <= 12; dx += 4) for (let dz = -12; dz <= 12; dz += 4) for (const dy of [-4, -1, 1]) {
      if (waterLevel(w.get(x + dx, y + dy, z + dz)) <= 0) continue;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; found = true; this.water.x = x + dx + 0.5; this.water.y = y + dy + 0.5; this.water.z = z + dz + 0.5; }
    }
    return found ? this.water : null;
  }
}
