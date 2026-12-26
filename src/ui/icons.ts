import { ELEMENT_COLOR, type Element, type RiteDef, type Site } from '../core/contract';
import { hex } from './dom';

const svg = (body: string, box = '0 0 64 64') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
const f = (d: string, o = 1) => `<path d="${d}" fill="currentColor" opacity="${o}"/>`;
const turn = (n: number, body: string, from = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${from + (360 / n) * i} 32 32)">${body}</g>`).join('');

const CRESCENT = 'M12 54 C10 30 26 10 54 8 C34 18 22 32 12 54Z';
export const BOLT = 'M38 4 L16 36 L29 36 L22 60 L48 26 L35 26Z', FLAME = 'M32 4 C40 18 52 24 48 42 C46 54 38 60 32 60 C22 60 14 52 16 40 C18 32 24 32 24 22 C30 26 32 34 32 38 C38 30 34 16 32 4Z';
export const SHARD = 'M32 2 L42 26 L36 62 L26 40 L22 22Z', DROP = 'M32 4 C42 22 52 32 48 46 C44 58 20 58 16 46 C12 32 22 22 32 4Z', EYE = 'M4 32 Q32 8 60 32 Q32 56 4 32Z M32 20 A12 12 0 1 0 32 44 A12 12 0 1 0 32 20Z';

/** Six drawings per school, from its first small technique to its Domain. */
const RITE: Record<Element, string[]> = {
  steel: [f('M30 4 L36 4 L36 44 L30 44Z M20 44 L46 44 L46 50 L20 50Z M30 50 L36 50 L36 62 L30 62Z')],
  cleave: [f(CRESCENT), f(CRESCENT) + `<g transform="matrix(-1 0 0 1 64 0)">${f(CRESCENT, 0.6)}</g>`, [0, 9, 18].map((d, i) => `<g transform="translate(${d - 6} ${d - 8})">${f(CRESCENT, 1 - i * 0.28)}</g>`).join(''),
    f('M4 14 L60 10 L4 18Z M4 32 L62 28 L4 36Z M4 50 L60 46 L4 54Z M14 4 L10 62 L18 4Z M44 2 L50 62 L52 2Z'), turn(6, f('M30 2 L36 6 L33 30 Z')), f('M2 32 Q32 6 62 32 Q32 58 2 32Z M32 14 L26 32 L32 50 L38 32Z') + f('M4 6 L60 56 L54 60Z', 0.55)],
  storm: [f(BOLT), f('M58 4 L36 20 L44 24 L20 38 L28 42 L4 60 L34 46 L27 41 L50 28 L42 23Z'), `<g transform="translate(-13 2) scale(.9)">${f(BOLT)}</g><g transform="translate(18 2) scale(.9)">${f(BOLT, 0.6)}</g>`,
    f('M30 60 L30 34 L12 18 L18 16 L8 4 L32 26 L34 4 L38 26 L56 8 L48 22 L54 22 L36 38 L36 60Z'), turn(5, f('M32 2 L25 16 L31 16 L28 28 L39 13 L33 13Z')), f('M32 6 A26 26 0 1 0 33 6Z M32 13 A19 19 0 1 1 31 13Z') + `<g transform="translate(13 13) scale(.6)">${f(BOLT)}</g>`],
  ember: [f(FLAME), f('M60 6 C40 10 18 22 6 46 C20 34 28 34 32 30 C28 42 20 50 12 58 C38 52 54 32 60 6Z'), `<g transform="translate(0 12) scale(.7)">${f(FLAME, 0.6)}</g><g transform="translate(20 2) scale(.7)">${f(FLAME)}</g>`,
    f('M32 2 L38 24 L58 12 L46 32 L62 44 L42 42 L40 62 L30 44 L12 58 L20 38 L2 32 L22 26 L12 8 L28 20Z'), f('M4 58 L18 30 L24 40 L32 12 L40 40 L46 30 L60 58Z') + f('M28 2 L36 2 L34 10 L30 10Z', 0.6), f('M32 30 C10 30 6 12 20 6 C26 0 38 0 44 6 C58 12 54 30 32 30Z M26 32 L38 32 L40 50 L52 60 L12 60 L24 50Z')],
  frost: [f(SHARD), turn(6, f('M30 32 L30 4 L32 1 L34 4 L34 32Z M32 14 L24 7 L26 5 L32 10 L38 5 L40 7Z')), `<g transform="translate(-14 6) scale(.85)">${f(SHARD, 0.6)}</g><g transform="translate(6 0)">${f(SHARD)}</g><g transform="translate(30 14) scale(.75)">${f(SHARD, 0.6)}</g>`,
    f('M2 60 L10 24 L18 44 L30 4 L38 40 L46 20 L62 60Z'), f('M32 2 L58 17 L58 47 L32 62 L6 47 L6 17Z M32 10 L14 21 L14 43 L32 54 L50 43 L50 21Z') + f('M32 18 L40 32 L32 46 L24 32Z'), turn(8, f('M29 26 L32 0 L35 26Z')) + f('M32 20 L42 32 L32 44 L22 32Z')],
  void: [f('M32 6 A26 26 0 1 0 33 6Z M32 14 A18 18 0 1 1 31 14Z') + f('M32 22 A10 10 0 1 0 33 22Z', 0.7), f(EYE), turn(3, f('M32 32 C32 10 48 4 60 12 C48 12 42 20 40 32Z')), f('M4 32 L26 28 L32 4 L38 28 L60 32 L38 36 L32 60 L26 36Z'),
    f('M6 6 L28 28 L22 30Z M58 6 L36 28 L42 30Z M6 58 L28 36 L22 34Z M58 58 L36 36 L42 34Z') + f('M32 24 A8 8 0 1 0 33 24Z'), f('M32 2 A30 30 0 1 0 33 2Z M32 8 A24 24 0 1 1 31 8Z') + `<g transform="translate(9.6 9.6) scale(.7)">${f(EYE)}</g>`],
  blood: [f(DROP), f('M10 4 L20 8 L14 60 L8 56Z M28 2 L38 6 L32 62 L26 58Z M46 4 L56 8 L50 60 L44 56Z'), `<g transform="translate(0 14) scale(.65)">${f(DROP, 0.6)}</g><g transform="translate(22 0) scale(.75)">${f(DROP)}</g>`,
    f('M4 22 L14 34 L20 26 L28 40 L32 28 L36 40 L44 26 L50 34 L60 22 L52 50 L32 60 L12 50Z') + f('M8 8 L28 20 L10 18Z M56 8 L36 20 L54 18Z'), f('M32 60 C2 40 2 12 18 10 C26 10 30 16 32 22 C34 16 38 10 46 10 C62 12 62 40 32 60Z') + '<path d="M36 8 L26 30 L38 32 L28 56" stroke="#08060b" stroke-width="4" fill="none"/>', turn(7, f('M29 24 L32 0 L36 22Z')) + f(`M32 18 A14 14 0 1 0 33 18Z`)],
};

/** A rite's drawing depends on its school and its place within it. */
export function riteIcon(rite: RiteDef, all: readonly RiteDef[]): string {
  const set = RITE[rite.school], i = rite.domain ? set.length - 1 : Math.max(0, all.filter((r) => r.school === rite.school && !r.domain).indexOf(rite)) % Math.max(1, set.length - 1);
  return svg(set[i]);
}
export const elementIcon = (e: Element) => svg(RITE[e][0]);
export const elementColor = (e: Element) => hex(ELEMENT_COLOR[e]);

export type Mark = Site['kind'] | 'hearth' | 'grave' | 'quest' | 'player' | 'survivor' | 'cache';
const SITE: Record<Mark, string> = {
  sanctuary: f('M26 4 L38 4 L38 12 L50 18 L46 50 L38 56 L38 62 L26 62 L26 56 L18 50 L14 18 L26 12Z M24 22 L26 46 L38 46 L40 22Z'),
  arena: f('M8 6 L16 4 L58 50 L52 52 L58 60 L54 62 L46 56 L42 60Z M56 6 L48 4 L36 18 L42 24Z M6 50 L22 32 L28 38 L16 52 L20 60 L14 62 L10 56 L4 60Z'),
  dungeon: f('M6 60 L6 26 Q32 -6 58 26 L58 60 L46 60 L46 32 Q32 14 18 32 L18 60Z M27 34 L37 34 L37 60 L27 60Z'),
  shrine: f('M2 8 Q32 18 62 8 L60 20 L52 20 L54 62 L45 62 L44 36 L20 36 L19 62 L10 62 L12 20 L4 20Z M20 21 L20 28 L44 28 L44 21Z'),
  landmark: f('M32 8 L54 32 L32 56 L10 32Z M32 20 L21 32 L32 44 L43 32Z'),
  hearth: f('M2 34 L32 4 L62 34 L54 34 L54 60 L10 60 L10 34Z M32 24 C38 34 44 38 42 47 C40 54 24 54 22 47 C20 40 28 36 32 24Z'),
  grave: f('M20 62 L20 26 Q20 8 32 8 Q44 8 44 26 L44 62Z M29 18 L35 18 L35 26 L42 26 L42 32 L35 32 L35 48 L29 48 L29 32 L22 32 L22 26 L29 26Z M10 62 L54 62 L54 58 L10 58Z'),
  quest: f('M32 2 L62 32 L32 62 L2 32Z'),
  player: f('M32 2 L56 60 L32 46 L8 60Z'),
  survivor: f('M32 4 A10 10 0 1 0 33 4Z M16 62 L20 34 Q32 26 44 34 L48 62 L38 62 L36 44 L28 44 L26 62Z'),
  cache: f('M32 2 A30 30 0 1 0 33 2Z M32 12 A20 20 0 1 1 31 12Z') + f('M14 30 L50 30 L50 52 L14 52Z M10 24 L54 24 L54 32 L10 32Z', 0.9),
};
export const siteIcon = (k: Mark) => svg(SITE[k]);
export const SUN = svg('<path d="M32 8a24 24 0 1 1-20 11" fill="none" stroke="currentColor" stroke-width="7"/>');
