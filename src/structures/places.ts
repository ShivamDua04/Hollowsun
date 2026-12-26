import * as B from '../blocks';
import type { Marker, Site } from '../core/contract';
import type { Noise } from '../noise';
import { hash3, lerp, smoothstep } from '../noise';
import { type Column, type WorldGen, settle } from '../worldgen';
import { buildArena } from './arenas/index';
import type { Brush } from './brush';
import { makeDungeon, pickTheme } from './dungeon/dungeon';
import type { Feature, Pad } from './feature';
import { CS, SEA, gridKey } from './grid';
import { GRAVE } from './layout';
import { makeHeraldCourt } from './heralds';
import { HERALDS } from '../actors/heralds/roster';
import { FOOTPRINT, type LandmarkKind, chooseKind, makeLandmark, makeShrine } from './landmarks';
import { Roads } from './roads';
import { makeSanctuary } from './sanctuary';
import { shapeAnchor } from './shape';

const DUNGEON_CELL = 210, LANDMARK_CELL = 68;
/** Farthest a dungeon or landmark can draw from its centre. */
const DUNGEON_REACH = 84, LANDMARK_REACH = 46;
/** Chunk caches are dropped when they grow past this, so long walks do not leak. */
const CACHE = 6000;
/** Things that look right rising out of the water. */
const DROWNED: LandmarkKind[] = ['hand', 'sword', 'gate', 'hand'];

/** Everything that matters to one chunk. */
interface Local { pads: Pad[]; build: Feature[]; guards: Feature[]; markers: Marker[] | null }

/**
 * Where everything important is. Pure functions of the seed, usable on any thread.
 * Positions come from sparse grids, so any spot can be answered without generating the world.
 */
export class Places {
  readonly spawn: { x: number; z: number } = GRAVE;
  readonly major: readonly Site[];
  readonly roads: Roads;
  /** Where each Herald waits. */
  readonly heralds: Site[] = [];
  private fixed: Feature[] = [];
  private dungeons = new Map<number, Feature | null>();
  private landmarks = new Map<number, Feature | null>();
  private locals = new Map<number, Local>();
  private lastKey = NaN;
  private last: Local | null = null;

  constructor(private gen: WorldGen, private noise: Noise) {
    this.roads = new Roads(gen.anchors, noise, (x, z) => { const c = gen.raw(Math.round(x), Math.round(z)); this.shapeAnchors(Math.round(x), Math.round(z), c); return c.h; });
    const majors = gen.anchors.map((a) => (a.sovereign ? buildArena(a, gen.seed) : makeSanctuary(a)));
    this.major = majors.map((f) => f.site!);
    this.fixed.push(...majors);
    this.placeRoadShrines();
    this.placeHeralds();
    this.placeFirstDungeon();
  }

  // --- Terrain ------------------------------------------------------------

  private shapeAnchors(x: number, z: number, c: Column) {
    for (const a of this.gen.anchors) if (Math.abs(x - a.x) < 140 && Math.abs(z - a.z) < 140) shapeAnchor(a, x, z, c, this.noise);
  }

  /** Terrain with arenas and roads but without the smaller places, which are positioned on top of it. */
  private base(x: number, z: number): Column {
    const c = this.gen.raw(x, z);
    this.shapeBase(x, z, c);
    return settle(c);
  }
  private shapeBase(x: number, z: number, c: Column) {
    this.shapeAnchors(x, z, c);
    const road = this.roads.at(x, z);
    if (!road) return;
    c.h = lerp(c.h, road.y, Roads.weight(road.dist, road.bridge));
    c.road = road.dist;
  }
  private ground = (x: number, z: number) => this.base(Math.round(x), Math.round(z)).h;

  /** Fits the terrain to everything built here. */
  shape(x: number, z: number, c: Column) {
    this.shapeBase(x, z, c);
    for (const p of this.local(x >> 4, z >> 4).pads) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d >= p.end) continue;
      const t = 1 - smoothstep(p.flat, p.end, d);
      c.h = lerp(c.h, p.y, t);
      c.pad = Math.max(c.pad, t > 0.55 ? 1 : t);
    }
  }

  // --- Placement ----------------------------------------------------------

  private tierAt(x: number, z: number): number {
    let best = 300, tier = 0;
    for (const a of this.gen.anchors) { const d = Math.hypot(x - a.x, z - a.z); if (a.sovereign && d < best) { best = d; tier = a.tier; } }
    return tier && best < 230 ? tier : Math.min(5, 1 + Math.floor(Math.hypot(x, z) / 190));
  }

  private placeRoadShrines() {
    this.gen.anchors.slice(1).forEach((a, i) => {
      const nodes = this.roads.nodes[i], total = nodes[nodes.length - 1].s;
      const at = (s: number, id: string, name: string) => {
        const k = Math.max(1, nodes.findIndex((n) => n.s >= s)), n = nodes[k], p = nodes[k - 1], dx = n.x - p.x, dz = n.z - p.z, l = Math.hypot(dx, dz) || 1;
        for (const side of [9, -9, 12, -12]) {
          const x = Math.round(n.x - (dz / l) * side), z = Math.round(n.z + (dx / l) * side);
          if (n.y < SEA + 1 || this.gen.raw(x, z).h < SEA - 1) continue;
          // The shrine opens towards the road.
          const tx = n.x - x, tz = n.z - z, rot = Math.abs(tx) > Math.abs(tz) ? (tx > 0 ? 3 : 1) : tz > 0 ? 0 : 2;
          this.fixed.push(makeShrine(id, x, Math.floor(n.y) + 1, z, rot, a.tier, name));
          return true;
        }
        return false;
      };
      const who = a.sovereign!;
      for (const f of [0.5, 0.44, 0.56, 0.38, 0.62]) if (at(total * f, `shrine-road-${who}`, 'Pilgrim’s Shrine')) break;
      for (const back of [24, 30, 36, 44, 54]) if (at(total - back, `shrine-gate-${who}`, 'The Last Shrine')) break;
    });
  }

  /** Each Herald waits beside the road to its court, past the pilgrim's shrine and short of the last one. */
  private placeHeralds() {
    const roads = this.gen.anchors.slice(1);
    for (const h of HERALDS) {
      const i = roads.findIndex((a) => a.sovereign === h.serves);
      if (i < 0) continue;
      const a = roads[i], nodes = this.roads.nodes[i], total = nodes[nodes.length - 1].s;
      const place = (s: number) => {
        const k = Math.max(1, nodes.findIndex((n) => n.s >= s)), n = nodes[k], p = nodes[k - 1], dx = n.x - p.x, dz = n.z - p.z, l = Math.hypot(dx, dz) || 1;
        for (const side of [17, -17, 21, -21]) {
          const x = Math.round(n.x - (dz / l) * side), z = Math.round(n.z + (dx / l) * side), c = this.gen.raw(x, z);
          if (n.y < SEA + 1 || c.h < SEA + 1 || Math.abs(c.h - n.y) > 7 || Math.hypot(x - a.x, z - a.z) < a.radius + 34) continue;
          if (this.fixed.some((f) => f.site && f.site.kind !== 'sanctuary' && f.site.kind !== 'arena' && Math.hypot(x - f.x, z - f.z) < 34)) continue;
          const tx = n.x - x, tz = n.z - z, rot = Math.abs(tx) > Math.abs(tz) ? (tx > 0 ? 3 : 1) : tz > 0 ? 0 : 2;
          const f = makeHeraldCourt(h, x, Math.round((Math.floor(n.y) + c.h) / 2) + 1, z, rot, a.tier);
          this.fixed.push(f); this.heralds.push(f.site!);
          return true;
        }
        return false;
      };
      for (const f of [0.74, 0.68, 0.8, 0.62, 0.86, 0.56]) if (place(total * f)) break;
    }
  }

  /** One easy dungeon is always within a short walk of home. */
  private placeFirstDungeon() {
    for (let k = 0; k < 90; k++) {
      const a = Math.PI / 2 + (hash3(k, 1, 7, this.gen.seed) - 0.5) * 6.28, d = 128 + (k % 9) * 8, x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
      const f = this.tryDungeon(x, z, 1, 'ossuary');
      if (f) { this.fixed.push(f); return; }
    }
  }

  private tryDungeon(x: number, z: number, tier: number, theme?: 'ossuary'): Feature | null {
    const c = this.base(x, z);
    if (c.h < SEA + 5 || c.h > 92 || c.road < 90) return null;
    for (const a of this.gen.anchors) if (Math.hypot(x - a.x, z - a.z) < (a.sovereign ? a.radius + 62 : 122)) return null;
    for (const f of this.fixed) if ((f.site?.kind === 'shrine' || f.site?.id.startsWith('herald-')) && Math.hypot(x - f.x, z - f.z) < 40) return null;
    return makeDungeon(this.gen.seed, x, z, theme ?? pickTheme(c.biome, hash3(x, 9, z, this.gen.seed)), tier, this.ground);
  }

  private dungeonCell(gx: number, gz: number): Feature | null {
    const k = gridKey(gx, gz), hit = this.dungeons.get(k);
    if (hit !== undefined) return hit;
    let found: Feature | null = null;
    const first = this.fixed.find((f) => f.site?.kind === 'dungeon');
    for (let i = 0; i < 5 && !found; i++) {
      const x = Math.round((gx + 0.5 + (hash3(gx, i, gz, this.gen.seed ^ 0xd1) - 0.5) * 0.24) * DUNGEON_CELL), z = Math.round((gz + 0.5 + (hash3(gx, i + 20, gz, this.gen.seed ^ 0xd1) - 0.5) * 0.24) * DUNGEON_CELL);
      if (first && Math.hypot(x - first.x, z - first.z) < 170) continue;
      found = this.tryDungeon(x, z, this.tierAt(x, z));
    }
    this.dungeons.set(k, found);
    return found;
  }

  private landmarkCell(gx: number, gz: number): Feature | null {
    const k = gridKey(gx, gz), hit = this.landmarks.get(k);
    if (hit !== undefined) return hit;
    let found: Feature | null = null;
    for (let i = 0; i < 3 && !found; i++) found = this.tryLandmark(gx, gz, i);
    if (this.landmarks.size > CACHE) this.landmarks.clear();
    this.landmarks.set(k, found);
    return found;
  }

  private tryLandmark(gx: number, gz: number, i: number): Feature | null {
    const seed = this.gen.seed ^ 0x1a2b, x = Math.round((gx + 0.18 + hash3(gx, i, gz, seed) * 0.64) * LANDMARK_CELL), z = Math.round((gz + 0.18 + hash3(gx, i + 20, gz, seed) * 0.64) * LANDMARK_CELL);
    const c = this.base(x, z), wet = c.h <= SEA + 1, roll = hash3(gx, i + 40, gz, seed);
    if (c.h > 100 || (wet && (i > 0 || roll > 0.4 || c.h < SEA - 14 || c.h > SEA - 3))) return null;
    const kind = wet ? DROWNED[Math.floor(roll * 10) % 4] : chooseKind(c.biome, roll);
    if (!kind) return null;
    const need = FOOTPRINT[kind];
    if (c.road < need + 4) return null;
    for (const a of this.gen.anchors) if (Math.hypot(x - a.x, z - a.z) < need + (a.sovereign ? a.radius + (a.sovereign === 'goroth' ? 40 : 28) : 66)) return null;
    if (this.fixed.some((f) => f.site?.kind !== 'arena' && f.site?.kind !== 'sanctuary' && Math.hypot(x - f.x, z - f.z) < need + 26)) return null;
    for (const d of this.dungeonsIn(x - 60, z - 60, x + 60, z + 60)) if (Math.hypot(x - d.x, z - d.z) < need + 30) return null;
    const f = makeLandmark(kind, seed, x, z, c.biome, this.tierAt(x, z), c.h);
    if (wet) { f.pad = null; f.markers = []; }
    return f;
  }

  private *dungeonsIn(x0: number, z0: number, x1: number, z1: number): Iterable<Feature> {
    for (let gz = Math.floor(z0 / DUNGEON_CELL); gz <= Math.floor(z1 / DUNGEON_CELL); gz++) for (let gx = Math.floor(x0 / DUNGEON_CELL); gx <= Math.floor(x1 / DUNGEON_CELL); gx++) { const f = this.dungeonCell(gx, gz); if (f) yield f; }
  }
  private *landmarksIn(x0: number, z0: number, x1: number, z1: number): Iterable<Feature> {
    for (let gz = Math.floor(z0 / LANDMARK_CELL); gz <= Math.floor(z1 / LANDMARK_CELL); gz++) for (let gx = Math.floor(x0 / LANDMARK_CELL); gx <= Math.floor(x1 / LANDMARK_CELL); gx++) { const f = this.landmarkCell(gx, gz); if (f) yield f; }
  }

  /** Collects what touches a chunk, once. */
  private local(cx: number, cz: number): Local {
    const k = gridKey(cx, cz);
    if (k === this.lastKey) return this.last!;
    let l = this.locals.get(k);
    if (!l) {
      if (this.locals.size > CACHE) this.locals.clear();
      l = { pads: [], build: [], guards: [], markers: null };
      const x0 = cx * CS, z0 = cz * CS, x1 = x0 + CS - 1, z1 = z0 + CS - 1;
      const touches = (x: number, z: number, r: number) => x + r >= x0 && x - r <= x1 && z + r >= z0 && z - r <= z1;
      const visit = (f: Feature) => {
        if (f.pad && touches(f.pad.x, f.pad.z, f.pad.end)) l!.pads.push(f.pad);
        if (!touches(f.x, f.z, f.reach)) return;
        l!.build.push(f);
        if (f.guards) l!.guards.push(f);
      };
      for (const f of this.landmarksIn(x0 - LANDMARK_REACH, z0 - LANDMARK_REACH, x1 + LANDMARK_REACH, z1 + LANDMARK_REACH)) visit(f);
      for (const f of this.dungeonsIn(x0 - DUNGEON_REACH, z0 - DUNGEON_REACH, x1 + DUNGEON_REACH, z1 + DUNGEON_REACH)) visit(f);
      this.fixed.forEach(visit);
      this.locals.set(k, l);
    }
    this.lastKey = k; this.last = l;
    return l;
  }

  // --- Public queries -----------------------------------------------------

  /** Sites whose edge is within `radius` of a point, closest first. */
  near(x: number, z: number, radius: number): Site[] {
    const out: [number, Site][] = [], r = radius + 24;
    const visit = (f: Feature) => { if (f.site) { const d = Math.hypot(f.site.x - x, f.site.z - z); if (d <= radius + f.site.radius) out.push([d, f.site]); } };
    this.fixed.forEach(visit);
    for (const f of this.landmarksIn(x - r, z - r, x + r, z + r)) visit(f);
    for (const f of this.dungeonsIn(x - r, z - r, x + r, z + r)) visit(f);
    return out.sort((a, b) => a[0] - b[0]).map(([, s]) => s);
  }

  /** Markers whose feet are inside a chunk. */
  markersIn(cx: number, cz: number): readonly Marker[] {
    const l = this.local(cx, cz);
    return (l.markers ??= l.build.flatMap((f) => f.markers.filter((m) => Math.floor(m.x) >> 4 === cx && Math.floor(m.z) >> 4 === cz)));
  }

  /** Blocks that neither the player nor craters may damage. */
  isProtected(x: number, y: number, z: number): boolean {
    for (const f of this.local(x >> 4, z >> 4).guards) if (f.guards!(x, y, z)) return true;
    return false;
  }

  /** Writes structure blocks into a freshly generated chunk. */
  build(b: Brush) {
    this.roads.dress(b, (x, z) => this.gen.column(x, z).h);
    for (const f of this.local(b.ox >> 4, b.oz >> 4).build) f.draw(b);
    for (const m of this.markersIn(b.ox >> 4, b.oz >> 4)) if (m.kind === 'enemy' || m.kind === 'elite' || m.kind === 'lore') this.makeRoom(b, Math.floor(m.x), m.y, Math.floor(m.z));
  }

  /** Nobody may start inside a prop or over a hole, whatever was drawn there. */
  private makeRoom(b: Brush, x: number, y: number, z: number) {
    for (let k = 0; k < 2; k++) if (B.SOLID[b.get(x, y + k, z)]) b.set(x, y + k, z, B.AIR);
    if (!B.SOLID[b.get(x, y - 1, z)]) b.set(x, y - 1, z, B.GRAVE_SOIL);
  }
}
