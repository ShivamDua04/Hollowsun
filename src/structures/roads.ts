import * as B from '../blocks';
import type { Noise } from '../noise';
import { clamp, smoothstep } from '../noise';
import type { Brush } from './brush';
import { CS, SEA, gridKey } from './grid';
import { type Anchor, NEEDLE_DROP } from './layout';
import { stoneLantern } from './parts';

interface Node { x: number; z: number; y: number; bridge: number; s: number }
export interface RoadHit { dist: number; y: number; bridge: number; /** Distance along the road, from the sanctuary. */ s: number; road: number }

const BUCKET = 32, REACH = 18;
/** Half-width of the paved part. */
export const ROAD_HALF = 2.6;

/** Pilgrim roads from the gates of the sanctuary to every arena. Terrain is graded to fit them. */
export class Roads {
  private buckets = new Map<number, [Node, Node, number][]>();
  readonly nodes: Node[][] = [];

  constructor(anchors: Anchor[], noise: Noise, height: (x: number, z: number) => number) {
    const home = anchors[0];
    anchors.slice(1).forEach((a, i) => this.lay(home, a, i, noise, height));
  }

  private lay(home: Anchor, to: Anchor, road: number, noise: Noise, height: (x: number, z: number) => number) {
    const out = to.facing + Math.PI;
    // Leave by the nearest of the four gates.
    const gate = Math.round(out / (Math.PI / 2)) * (Math.PI / 2);
    const gx = Math.round(Math.cos(gate)), gz = Math.round(Math.sin(gate));
    const end = to.gate, c = Math.cos(to.facing), s = Math.sin(to.facing);
    const from = [home.x + gx * 41 + Math.cos(out) * 9, home.z + gz * 41 + Math.sin(out) * 9], last = [to.x + c * (end + 42), to.z + s * (end + 42)];
    const len = Math.hypot(last[0] - from[0], last[1] - from[1]), steps = Math.round(len / 6);
    const pts: number[][] = [[home.x + gx * 34, home.z + gz * 34], [home.x + gx * 40, home.z + gz * 40]];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, sway = noise.n2(t * 3.1 + road * 17.3, road * 5.7) * 58 * Math.sin(Math.PI * t);
      pts.push([from[0] + (last[0] - from[0]) * t - s * sway, from[1] + (last[1] - from[1]) * t + c * sway]);
    }
    for (let d = end + 36; d >= end; d -= 6) pts.push([to.x + c * d, to.z + s * d]);

    let dist = 0;
    const raw = pts.map(([x, z]) => height(x, z));
    const nodes = pts.map(([x, z], i): Node => {
      if (i) dist += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
      let sum = 0, n = 0;
      for (let k = Math.max(0, i - 3); k <= Math.min(pts.length - 1, i + 3); k++) { sum += raw[k]; n++; }
      return { x, z, y: clamp(sum / n, SEA + 3, 98), bridge: raw[i] < SEA ? 1 : 0, s: dist };
    });
    // Both ends meet their place exactly, and nowhere is steeper than a comfortable stair.
    nodes[0].y = nodes[1].y = home.y;
    // The last stretch is level, so it cuts through a crater rim or carries over a moat.
    for (let i = nodes.length - 7; i < nodes.length; i++) nodes[i].y = to.y - (to.sovereign === 'raijuna' ? NEEDLE_DROP : 0);
    const limit = (from: number, to: number, step: number) => {
      for (let i = from; i !== to; i += step) {
        const a = nodes[i], b = nodes[i + step], m = Math.hypot(a.x - b.x, a.z - b.z) * 0.6;
        b.y = clamp(b.y, a.y - m, a.y + m);
      }
    };
    limit(1, nodes.length - 1, 1);
    limit(nodes.length - 1, 0, -1);
    this.nodes.push(nodes);

    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      const x0 = Math.floor((Math.min(a.x, b.x) - REACH) / BUCKET), x1 = Math.floor((Math.max(a.x, b.x) + REACH) / BUCKET);
      const z0 = Math.floor((Math.min(a.z, b.z) - REACH) / BUCKET), z1 = Math.floor((Math.max(a.z, b.z) + REACH) / BUCKET);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const k = gridKey(x, z), list = this.buckets.get(k);
        if (list) list.push([a, b, road]); else this.buckets.set(k, [[a, b, road]]);
      }
    }
  }

  private hit: RoadHit = { dist: 0, y: 0, bridge: 0, s: 0, road: 0 };
  /** Closest road within reach, or null. The result object is reused. */
  at(x: number, z: number): RoadHit | null {
    const list = this.buckets.get(gridKey(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
    if (!list) return null;
    let best = REACH * REACH, h: RoadHit | null = null;
    for (const [a, b, road] of list) {
      const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const ex = x - a.x - dx * t, ez = z - a.z - dz * t, d2 = ex * ex + ez * ez;
      if (d2 >= best) continue;
      best = d2; h = this.hit;
      h.y = a.y + (b.y - a.y) * t; h.bridge = a.bridge + (b.bridge - a.bridge) * t; h.s = a.s + (b.s - a.s) * t; h.road = road;
    }
    if (h) h.dist = Math.sqrt(best);
    return h;
  }

  /** Bridges where the ground falls away, and lanterns along the verge. */
  dress(b: Brush, height: (x: number, z: number) => number) {
    if (!this.at(b.ox + 8, b.oz + 8)) return;
    for (let z = b.oz; z < b.oz + CS; z++) for (let x = b.ox; x < b.ox + CS; x++) {
      const h = this.at(x, z);
      if (!h || h.dist > 4) continue;
      const deck = Math.floor(h.y), ground = this.groundIn(b, x, z);
      if (deck <= ground + 1 && !(h.bridge > 0.05 && deck > ground)) continue;
      if (h.dist < ROAD_HALF) {
        b.set(x, deck, z, B.DARK_PLANKS);
        for (let y = deck + 1; y < deck + 5; y++) b.set(x, y, z, B.AIR);
        if (h.dist < 0.8 && Math.floor(h.s) % 9 === 0) b.fill(x, ground, z, x, deck - 1, z, B.CRIMSON_LOG);
      } else if (h.dist < ROAD_HALF + 1.1) {
        b.set(x, deck, z, B.CRIMSON_LOG);
        const post = Math.floor(h.s) % 6 === 0;
        b.set(x, deck + 1, z, post ? B.CRIMSON_LOG : B.CHAIN);
        if (post) { b.set(x, deck + 2, z, Math.floor(h.s) % 18 === 0 ? B.SOUL_LANTERN : B.CRIMSON_LOG); b.fill(x, ground, z, x, deck - 1, z, B.CRIMSON_LOG); }
      }
    }
    this.nodes.forEach((nodes) => nodes.forEach((n, i) => {
      if (i < 4 || i > nodes.length - 6 || i % 4 || n.bridge || nodes[i + 1].bridge) return;
      const p = nodes[i - 1], l = Math.hypot(n.x - p.x, n.z - p.z) || 1, side = i % 8 ? 4 : -4;
      const x = Math.round(n.x - ((n.z - p.z) / l) * side), z = Math.round(n.z + ((n.x - p.x) / l) * side);
      if (b.near(x, z, 0)) stoneLantern(b, x, height(x, z) + 1, z);
    }));
  }
  private groundIn(b: Brush, x: number, z: number) {
    for (let y = 110; y > 0; y--) if (B.OPAQUE[b.get(x, y, z)]) return y;
    return 0;
  }

  /** How strongly the road overrides the terrain at a distance from its centre line. */
  static weight(dist: number, bridge: number) { return (1 - smoothstep(3.4, 14, dist)) * (1 - smoothstep(0.05, 0.6, bridge)); }
}
