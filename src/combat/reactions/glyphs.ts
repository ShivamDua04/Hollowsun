import type { StatusKind } from '../../core/contract';
import { BOLT, DROP, EYE, FLAME, SHARD } from '../../ui/icons';

export interface Glyph { kind: StatusKind; name: string; color: number; path: string; from: string }

const FLAKE = [0, 60, 120, 180, 240, 300].map((d) => {
  const r = (d * Math.PI) / 180, p = (x: number, y: number) => `${(32 + x * Math.cos(r) - y * Math.sin(r)).toFixed(1)} ${(32 + x * Math.sin(r) + y * Math.cos(r)).toFixed(1)}`;
  return `M${p(-3, 0)} L${p(-3, -13)} L${p(-10, -20)} L${p(-7, -23)} L${p(-3, -19)} L${p(-3, -29)} L${p(3, -29)} L${p(3, -19)} L${p(7, -23)} L${p(10, -20)} L${p(3, -13)} L${p(3, 0)}Z`;
}).join(' ');
const WEIGHT = 'M26 4 L38 4 L38 26 L52 26 L32 48 L12 26 L26 26Z M10 52 L54 52 L54 60 L10 60Z';

/** Marks shown over an enemy, in this order, and in the handbook. */
export const GLYPHS: readonly Glyph[] = [
  { kind: 'frozen', name: 'Frozen', color: 0xe8fcff, path: SHARD, from: 'Needle Choir, a Frost Bell, Rimeheart. A Sovereign only ices over, which is enough' },
  { kind: 'burn', name: 'Burning', color: 0xff8a2a, path: FLAME, from: 'Fire rites, Cinder Pots, Emberbite' },
  { kind: 'shock', name: 'Sparking', color: 0x7cc0ff, path: BOLT, from: 'Lightning rites, Stormcall' },
  { kind: 'chill', name: 'Chilled', color: 0xa8f0ff, path: FLAKE, from: 'Frost rites, Rimeheart, and anyone whose blow you dodge at the last moment' },
  { kind: 'bleed', name: 'Bleeding', color: 0xff3350, path: DROP, from: 'Blood rites, the deeper cleave rites, Redthirst' },
  { kind: 'gravity', name: 'Held', color: 0xb27aff, path: WEIGHT, from: 'Void rites, Gravewell' },
  { kind: 'marked', name: 'Branded', color: 0xffcf6b, path: EYE, from: 'Grudge Doll, or rites once you know Branded. Takes 30% more damage' },
  { kind: 'blind', name: 'Blind', color: 0xf2f4f8, path: `${EYE} M8 2 L62 56 L56 62 L2 8Z`, from: 'Steam' },
];
export const glyphSvg = (path: string) => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`;
