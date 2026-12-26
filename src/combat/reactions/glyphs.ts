import type { StatusKind } from '../../core/contract';
import { BOLT, DROP, EYE, FLAME, SHARD } from '../../ui/icons';

export interface Glyph { kind: StatusKind; name: string; color: number; path: string; from: string }

const FLAKE = [0, 60, 120, 180, 240, 300].map((d) => {
  const r = (d * Math.PI) / 180, p = (x: number, y: number) => `${(32 + x * Math.cos(r) - y * Math.sin(r)).toFixed(1)} ${(32 + x * Math.sin(r) + y * Math.cos(r)).toFixed(1)}`;
  return `M${p(-3, 0)} L${p(-3, -13)} L${p(-10, -20)} L${p(-7, -23)} L${p(-3, -19)} L${p(-3, -29)} L${p(3, -29)} L${p(3, -19)} L${p(7, -23)} L${p(10, -20)} L${p(3, -13)} L${p(3, 0)}Z`;
}).join(' ');
const WEIGHT = 'M26 4 L38 4 L38 26 L52 26 L32 48 L12 26 L26 26Z M10 52 L54 52 L54 60 L10 60Z';
/** Three stars over a head. */
const STARS = [[32, 12, 10], [13, 30, 8], [51, 30, 8]].map(([x, y, r]) => `M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3}Z`).join(' ') + ' M14 50 Q32 40 50 50 L50 56 Q32 46 14 56Z';
/** A leg with a break across the ankle. */
const LIMP = 'M24 2 L36 2 L36 34 L28 40 L24 34Z M28 46 L38 38 L38 50 L54 52 L54 62 L24 62 L24 50Z';

/** Marks shown over an enemy, in this order, and in the handbook. */
export const GLYPHS: readonly Glyph[] = [
  { kind: 'frozen', name: 'Frozen', color: 0xe8fcff, path: SHARD, from: 'Needle Choir, a Frost Bell, Rimeheart. A Sovereign only ices over, which is enough' },
  { kind: 'burn', name: 'Burning', color: 0xff8a2a, path: FLAME, from: 'Fire rites, Cinder Pots, Emberbite' },
  { kind: 'shock', name: 'Sparking', color: 0x7cc0ff, path: BOLT, from: 'Lightning rites, Stormcall' },
  { kind: 'chill', name: 'Chilled', color: 0xa8f0ff, path: FLAKE, from: 'Frost rites, Rimeheart, and anyone whose blow you dodge at the last moment' },
  { kind: 'bleed', name: 'Bleeding', color: 0xff3350, path: DROP, from: 'Blood rites, the deeper cleave rites, Redthirst' },
  { kind: 'gravity', name: 'Held', color: 0xb27aff, path: WEIGHT, from: 'Void rites, Gravewell' },
  { kind: 'marked', name: 'Branded', color: 0xffcf6b, path: EYE, from: 'Grudge Doll, or rites once you know Branded. Takes 30% more damage' },
  { kind: 'bared', name: 'Bared', color: 0xfff4dc, path: `${EYE} M30 20 L34 20 L34 44 L30 44Z`, from: "Bellows Stance and Mourner's Knot. Every heavy cut that lands is a counter" },
  { kind: 'dazed', name: 'Dazed', color: 0xfff0b8, path: STARS, from: 'A full heavy with a greatsword, hammer or rapier, or any heavy that lands while they wind up. Its next attack comes late, or not at all' },
  { kind: 'hobbled', name: 'Hobbled', color: 0xff8a5a, path: LIMP, from: 'A full heavy with a katana, spear, scythe or twin blades. Slow, and it cannot lunge or dash' },
  { kind: 'blind', name: 'Blind', color: 0xf2f4f8, path: `${EYE} M8 2 L62 56 L56 62 L2 8Z`, from: 'Steam' },
];
export const glyphSvg = (path: string) => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
