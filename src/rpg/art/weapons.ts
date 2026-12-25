import type { WeaponId } from '../../core/contract';
import { dot, fill, line, type Layer } from './layer';

const STEEL: [string, string] = ['#f4f1ea', '#6d6a7c'], DARK: [string, string] = ['#5a5468', '#1d1925'], BONE: [string, string] = ['#f1e6cd', '#927f68'];
const across: Layer['line'] = [40, 0, 62, 0];

const grip = (top: number, end: number, wrap: string, core = '#1a141f'): Layer[] => {
  const out = [fill(`M46 ${top}L54 ${top}L54.6 ${end}L45.6 ${end}Z`, core)];
  for (let y = top + 3; y < end - 3; y += 6) out.push(line(`M46 ${y}L54 ${y + 5}M54 ${y}L46 ${y + 5}`, wrap, 1.8));
  return out;
};

/**
 * Weapon silhouettes, drawn upright with the tip above and laid diagonally by the painter.
 * They may run from y -14 to 114, since the diagonal of the icon is longer than its side.
 */
const ART: Record<WeaponId, () => Layer[]> = {
  gravebrand: () => [
    fill('M45.5 72C44 44 44.5 14 47.5 -3C49.5 -9 53 -13 57 -15C56 -4 55.5 30 55 72Z', STEEL, { line: across }),
    fill('M52 71C52.4 36 53 6 57 -15C55.6 -2 55.5 30 55 72Z', '#fffdf6'),
    line('M47.5 60L50 50L47.6 42L50.4 31L48.6 24', '#c8102e', 1.7, { glow: '#ff2e3c' }),
    fill('M36 70L63 68.5L65 73L61 77L38 78L34 74Z', ['#6b5a4a', '#2b2028']), ...grip(77, 108, '#8e1a2c'),
    fill('M45 107L56 107L54 113L47 113Z', '#6b5a4a'), fill('M53 108C62 105 68 112 77 103C75 113 66 118 55 112Z', ['#d01734', '#5a0a1a']),
  ],
  mournweight: () => [
    fill('M34 66L33 8L40 -9L52 -14L66 -4L67 66L60 72L40 72Z', ['#8d8799', '#2c2734'], { line: [34, 0, 70, 40] }),
    fill('M61 70L60 2L66 -4L67 66Z', '#e9e4dc'), fill('M33 8L38 6L39 68L34 66Z', '#4a4456'),
    fill('M44 58L44 14Q50 4 56 14L56 58Z', '#17121d'), line('M50 9L50 58M44 24L56 24M44 40L56 40', '#77708a', 1.8),
    fill(dot(50, 24, 3.4), '#d8cdb4'), fill('M26 70L74 70L71 79L58 77L50 83L42 77L29 79Z', DARK), ...grip(81, 108, '#6e6880'), fill('M42 107L58 107L55 115L45 115Z', DARK),
  ],
  twinfangs: () => [
    // Two short blades, crossed.
    fill('M27 64C20 40 24 14 40 -2C38 14 40 40 37 63Z', ['#ff5a68', '#5a0a18'], { line: [22, 0, 42, 20] }), fill('M34 62C33 38 34 14 40 -2C38 14 40 40 37 63Z', '#ffe1da'),
    fill('M73 64C80 40 76 14 60 -2C62 14 60 40 63 63Z', ['#ff5a68', '#5a0a18'], { line: [60, 0, 80, 20] }), fill('M66 62C67 38 66 14 60 -2C62 14 60 40 63 63Z', '#ffe1da'),
    fill('M20 62L42 60L42 67L22 70Z', BONE), fill('M80 62L58 60L58 67L78 70Z', BONE),
    fill('M28 68L37 67L41 95L33 98Z', '#231821'), fill('M72 68L63 67L59 95L67 98Z', '#231821'), line('M29 74L38 78M31 82L39 86M71 74L62 78M69 82L61 86', '#c22a3c', 2),
    fill(dot(37, 99, 4), BONE), fill(dot(63, 99, 4), BONE),
  ],
  widowpike: () => [
    fill('M47.8 34L52.2 34L52.4 114L47.6 114Z', ['#54303a', '#1c1118'], { line: across }), line('M48 80L52 84M52 80L48 84M48 90L52 94M52 90L48 94', '#b8b0c4', 1.5),
    fill('M50 -15L58 10L55 32L45 32L42 10Z', STEEL, { line: across }), fill('M50 -15L58 10L55 32L51 32Z', '#fffdf6'),
    fill('M43 30L32 22L36 34L28 40L42 41Z', DARK), fill('M57 30L68 22L64 34L72 40L58 41Z', DARK), fill('M43 30L57 30L56 43L44 43Z', ['#7c7488', '#2c2734']),
    fill('M44 43C30 50 36 60 26 70C40 68 40 56 49 50Z', ['#1c1722', '#3f3548']), fill('M56 43C64 50 60 58 68 66C56 66 56 56 51 50Z', ['#2a2331', '#4d425a']),
  ],
  lastharvest: () => [
    fill('M53 6L58 6L52 114L46 114Z', ['#4b3a44', '#17111a'], { line: across }), line('M50 60L55 64M50 72L54 76M49 84L53 88', '#a49a86', 1.8),
    fill('M60 4C36 -16 8 -6 -4 26C16 8 38 8 56 20Z', ['#f7ecdc', '#7a2433'], { line: [0, 0, 50, 26] }), fill('M-4 26C10 4 36 -2 56 12L56 20C38 8 16 8 -4 26Z', '#ff3a4c', { glow: '#ff2e3c' }),
    fill('M50 0L64 -3L66 22L51 25Z', BONE), fill(dot(57, 8, 2.6), '#120c14'), line('M53 17L56 20L59 16L62 19', '#120c14', 1.6),
    fill('M62 0L74 -8L68 8Z', BONE), fill('M46 112L52 112L49 118Z', BONE),
  ],
  thousandcuts: () => [
    fill('M45 72C42 44 43 14 47 -4C49 -10 53 -13 57 -15C55 2 56 38 55 72Z', ['#ffe9e4', '#8e1026'], { line: across }), fill('M52 71C53 36 53 6 57 -15C55 2 56 38 55 72Z', '#ffffff', { glow: '#ff2e3c' }),
    // Afterimages of the cuts it has not made yet.
    line('M36 60C32 38 34 16 40 0M64 62C64 40 64 18 66 2', '#ff2e3c', 2, { glow: '#ff2e3c', alpha: 0.85 }), line('M29 50C27 36 28 22 32 10M71 52C71 38 71 24 73 14', '#ff2e3c', 1.4, { alpha: 0.5 }),
    fill(dot(50, 74, 10), ['#f0d9a4', '#7a4a1c']), fill(`${dot(50, 74, 6)}`, '#2a0a12'), fill('M50 66L52 74L50 82L48 74ZM42 74L50 72L58 74L50 76Z', '#e8324a'), ...grip(82, 108, '#f3ead8', '#7a0f22'), fill('M45 107L55 107L54 113L46 113Z', '#d9a441'),
  ],
  stormpiercer: () => [
    fill('M48 36L52 36L52.4 114L47.6 114Z', ['#c9d8f2', '#2c3a66'], { line: across }), fill(dot(50, 114, 3.4), '#e9c46a'),
    fill('M52 -16L63 8L54 10L60 34L43 14L51 12L43 -2Z', ['#ffffff', '#3b82ff'], { glow: '#6fb7ff', line: [44, -10, 60, 34] }),
    line('M40 40C30 32 30 20 38 12M60 42C72 34 72 20 64 12', '#e9c46a', 3), fill(dot(34, 26, 4.6), ['#ffe9ac', '#a06a1c']), fill(dot(69, 27, 4.6), ['#ffe9ac', '#a06a1c']),
    fill('M42 34L58 34L55 46L45 46Z', ['#ffe9ac', '#8a5a1c']), line('M50 52L46 60L53 64L48 74', '#a9d4ff', 2, { glow: '#6fb7ff' }),
  ],
  furnacemaul: () => [
    fill('M46.5 26L53.5 26L54 114L46 114Z', ['#4a3d3d', '#171114'], { line: across }), line('M46 70L54 74M46 80L54 84M46 90L54 94', '#b06a2c', 2.2), fill('M44 108L56 108L54 116L46 116Z', '#5a4a44'),
    fill('M14 -8L42 -12L58 -12L86 -8L90 14L86 36L58 40L42 40L14 36L10 14Z', ['#6e6060', '#1c1518'], { line: [14, -10, 84, 40] }), fill('M10 14L14 -8L24 -9L22 37L14 36ZM90 14L86 -8L76 -9L78 37L86 36Z', ['#8d7d78', '#3a2d2c']),
    fill('M32 -2L68 -2L72 14L66 30L34 30L28 14Z', ['#fff0a8', '#ff4a10'], { glow: '#ff7a1f', line: [50, -4, 50, 32] }), line('M38 -4L38 32M46 -4L46 32M54 -4L54 32M62 -4L62 32', '#1c1518', 3.4),
    line('M16 20L26 12M74 6L84 16M80 28L72 34', '#ff7a1f', 1.8, { glow: '#ff7a1f' }),
  ],
  choirglass: () => [
    fill('M48.2 66L49.6 -14L50.6 -14L52.4 66Z', ['#ffffff', '#7fd0ea'], { line: across, glow: '#a8f0ff' }), fill('M46 66L50 26L54 66Z', ['#eafcff', '#69aecb'], { line: across, alpha: 0.95 }),
    line('M36 78C30 62 44 58 50 66C56 58 70 62 64 78', '#e8edf4', 2.8), line('M34 72C26 82 40 92 50 84C60 92 74 82 66 72', '#b9c3d4', 2.4), fill('M40 66L60 66L56 72L44 72Z', ['#ffffff', '#8492ac']),
    ...grip(74, 100, '#d8dee8', '#1a1c2a'), fill('M50 98L56 105L50 114L44 105Z', ['#ffffff', '#69c4e4'], { glow: '#a8f0ff' }), fill(`${dot(38, 40, 1.8)}${dot(62, 30, 1.6)}${dot(40, 14, 1.4)}${dot(59, 6, 1.8)}`, '#d8f8ff', { glow: '#a8f0ff' }),
  ],
  nullcrown: () => [
    fill('M40 68L36 40L41 34L35 12L42 6L40 -6L50 -15L60 -6L58 6L65 12L59 34L64 40L60 68Z', ['#5a3c8c', '#0c0714'], { line: [36, -10, 64, 60] }), fill('M50 -8L54 8L50 26L54 44L50 66L46 44L50 26L46 8Z', ['#e3c8ff', '#7a2bff'], { glow: '#9a4dff', line: [50, -8, 50, 66] }),
    // The crown of hands is the guard.
    fill('M22 60L27 74L50 80L73 74L78 60L70 66L66 54L59 67L50 56L41 67L34 54L30 66Z', BONE), fill(`${dot(50, 71, 3)}${dot(38, 70, 2)}${dot(62, 70, 2)}`, '#9a4dff', { glow: '#9a4dff' }), ...grip(79, 106, '#6d4aa8', '#120a1c'), fill('M50 104L57 110L50 117L43 110Z', ['#c79aff', '#4a1a8c']),
  ],
  sixthmouth: () => [
    fill('M44 72C40 48 42 20 45 2C48 -8 54 -13 60 -16C57 0 60 38 57 72Z', ['#3a1220', '#0a0408'], { line: across }), fill('M54 71C56 36 55 6 60 -16C57 0 60 38 57 72Z', '#ff2038', { glow: '#ff1030' }),
    // Mouths along the flat.
    ...[8, 26, 44, 61].flatMap((y) => [fill(`M44 ${y}Q50 ${y - 6} 55 ${y}Q50 ${y + 7} 44 ${y}Z`, '#ff3a50', { glow: '#ff1030' }), line(`M45.5 ${y - 0.4}L47.6 ${y + 2}L49.6 ${y - 1}L51.6 ${y + 2}L53.6 ${y - 0.4}`, '#fff2e2', 1.3)]),
    fill('M30 66C38 76 40 70 50 74C60 70 64 78 74 64C72 80 60 82 50 81C40 82 32 80 30 66Z', ['#8c1228', '#22060e']), fill(dot(50, 76, 3.8), '#ffd76a', { glow: '#ffa020' }), fill('M50 72.6L51.4 76L50 79.4L48.6 76Z', '#120408'),
    ...grip(81, 108, '#c4002f', '#0c0608'), fill('M45 107C46 116 56 118 62 110C56 111 55 108 55 107Z', '#8c1228'),
  ],
};
export const weaponArt = (id: WeaponId): Layer[] => ART[id]();
