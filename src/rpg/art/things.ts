import { GARB_ART } from './garbs';
import { dot, fill, line, type Layer } from './layer';

const down: Layer['line'] = [50, 15, 50, 88];

/** A stoppered flask: glass, liquid up to `level`, neck and seal. */
const flask = (liquid: [string, string], glow: string, body: string, level: number, tie: string): Layer[] => [
  fill(body, ['#4a4458', '#1a1622'], { line: [28, 30, 74, 90] }),
  { d: `M20 ${level}L80 ${level}L80 92L20 92Z@${body}`, fill: liquid, line: [50, level, 50, 90], glow },
  line(body, '#d8d0e0', 1.6, { alpha: 0.55 }), fill('M42 20L58 20L57 36L43 36Z', ['#6b6478', '#2a2433']), fill('M40 12L60 12L58 22L42 22Z', ['#8a6a4a', '#3a261c']),
  line('M41 31C46 34 54 34 59 31', tie, 3.4), line('M58 32C64 36 62 42 67 45', tie, 2.4),
];
const ROUND = 'M43 34C24 40 18 56 22 70C26 86 38 90 50 90C62 90 74 86 78 70C82 56 76 40 57 34Z', TALL = 'M43 34L32 48L30 84Q32 90 50 90Q68 90 70 84L68 48L57 34Z', SQUAT = 'M42 34L24 54L20 72L30 88L70 88L80 72L76 54L58 34Z';

const star = (x: number, y: number, r: number, inner = 0.22) => { let d = ''; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, k = i % 2 ? r * inner : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; } return `${d}Z`; };

/** Everything that is not a weapon or a block. Ids match items.ts and charms.ts. */
export const THINGS: Record<string, Layer[]> = {
  ...GARB_ART,
  // --- Tools ---
  gravepick: [
    fill('M30 90L70 26L77 31L38 95Z', ['#7a5238', '#2c1a16']), line('M41 80L47 84M46 72L52 76M51 64L57 68', '#c8b088', 2.4),
    fill('M20 26C42 8 72 12 92 50C84 42 76 38 66 37L58 25C46 22 34 23 20 26Z', ['#d9d5de', '#4a4456']), fill('M20 26C42 14 70 16 92 50C72 24 46 20 20 26Z', '#f6f3ee'), fill('M58 23L73 31L68 42L54 33Z', ['#6b5a4a', '#2b2028']), line('M62 27L66 39', '#c8102e', 2.4),
  ],

  // --- Materials ---
  'hollow-iron': [
    fill('M14 62L30 42L66 38L86 52L70 74L32 80Z', ['#8f8aa0', '#2b2735']), fill('M30 42L66 38L86 52L50 58Z', ['#d4d0dc', '#8a8498']), fill('M50 58L86 52L70 74L44 79Z', '#3a3546'),
    fill('M36 48Q50 40 66 46Q58 54 44 53Z', '#0d0a12'), fill('M28 26L44 16L74 20L80 32L58 38L34 38Z', ['#b4aec2', '#4c465a']), fill('M28 26L44 16L74 20L54 28Z', '#e2deea'), line('M22 66L36 62M58 70L66 60', '#c8102e', 1.8, { glow: '#ff2e3c' }),
  ],
  'bone-shard': [
    fill('M24 84L16 72L46 40L60 50L34 82Z', ['#efe3c8', '#8a775f']), fill('M46 40L58 14L70 8L74 20L62 50Z', ['#fff6e0', '#a8957a']), fill('M56 88L50 78L72 56L88 52L84 64L66 86Z', ['#e4d6b8', '#7c6a54']),
    line('M30 74L48 52M60 40L66 18M62 80L78 60', '#6d5b48', 2), fill('M52 44L58 48L54 53L48 48Z', '#3a2c26'),
  ],
  'spirit-thread': [
    fill('M30 20L70 20L66 30L34 30ZM30 80L70 80L66 70L34 70Z', ['#7a5238', '#2c1a16']), fill('M35 30L65 30Q74 50 65 70L35 70Q26 50 35 30Z', ['#f0ecff', '#7a78b8'], { glow: '#b8b4ff' }),
    line('M34 36Q50 42 66 35M31 44Q50 51 69 43M30 52Q50 59 70 51M32 61Q50 67 68 60', '#5a588e', 1.8), line('M66 42C84 36 74 22 88 14C94 24 84 30 90 40', '#e6e2ff', 2.6, { glow: '#b8b4ff' }),
  ],
  cinder: [
    fill('M18 66L26 40L46 26L70 30L84 52L76 76L50 86L28 82Z', ['#4a4048', '#0f0b10']), fill('M26 40L46 26L70 30L52 44Z', '#6a5c62'), fill('M36 60L48 48L64 52L68 64L54 74L40 70Z', ['#ffe08a', '#ff4a10'], { glow: '#ff7a1f' }),
    line('M36 60L24 58M64 52L76 46M54 74L52 84M48 48L46 36', '#ff7a1f', 2.6, { glow: '#ff7a1f' }),
  ],
  'beast-sinew': [
    line('M22 24C40 18 34 44 52 42C74 40 62 66 82 74', '#6e2230', 13), line('M22 24C40 18 34 44 52 42C74 40 62 66 82 74', '#e08a80', 8), line('M22 22C39 17 35 42 52 40C73 38 63 64 82 72', '#ffd6c8', 2),
    line('M18 56C34 50 36 74 56 72', '#6e2230', 9), line('M18 56C34 50 36 74 56 72', '#c86a62', 5), fill('M14 16L28 18L24 32L14 30Z', ['#fff0d8', '#a8906e']), fill('M76 66L90 72L86 84L74 80Z', ['#fff0d8', '#a8906e']),
  ],
  'storm-glass': [
    fill('M50 6L68 34L62 88L40 92L30 40Z', ['#e8f6ff', '#1e4a9c'], { alpha: 0.96 }), fill('M50 6L68 34L52 42Z', '#ffffff'), fill('M52 42L68 34L62 88Z', '#4d92ea'), fill('M22 58L36 48L40 92L26 84Z', ['#b8dcff', '#1c3f86']), fill('M72 50L84 62L76 86L62 88Z', ['#a4d0ff', '#17387a']),
    line('M52 16L44 38L54 44L42 66L52 70L46 88', '#ffffff', 2.8, { glow: '#6fb7ff' }),
  ],
  'ember-core': [
    fill('M50 8C66 26 88 38 82 64C78 84 62 92 50 92C36 92 20 84 18 62C18 48 28 42 32 28C38 34 40 38 42 42C48 34 50 20 50 8Z', ['#ffb03a', '#a01808'], { line: down, glow: '#ff7a1f' }),
    fill('M50 38C60 50 70 56 66 70C63 80 56 84 50 84C42 84 34 78 34 68C34 60 42 58 50 38Z', ['#fff6c8', '#ff8a1a'], { line: down }), fill(dot(50, 69, 8), '#ffffff', { glow: '#ffe08a' }), line('M24 66L34 60M76 68L66 62M40 88L44 78', '#4a0a08', 2.6),
  ],
  'frost-tear': [
    fill('M50 6C62 32 78 48 78 66C78 82 65 92 50 92C35 92 22 82 22 66C22 48 38 32 50 6Z', ['#f4feff', '#3a8ab4'], { glow: '#a8f0ff' }), fill('M50 6C56 30 62 48 60 66C58 80 54 88 50 92C35 92 22 82 22 66C22 48 38 32 50 6Z', ['#ffffff', '#8adcf4'], { alpha: 0.75 }),
    line('M50 40L50 78M34 50L66 68M66 50L34 68M44 44L50 50L56 44M44 74L50 68L56 74', '#ffffff', 2.4, { glow: '#ffffff' }), line('M32 60C32 72 38 80 46 84', '#ffffff', 3, { alpha: 0.8 }),
  ],
  'void-silk': [
    fill('M14 30C34 10 50 34 66 20C78 12 88 20 88 32C74 34 84 50 72 58C62 66 76 78 62 90C52 80 40 92 28 80C36 66 18 62 24 48C26 40 16 38 14 30Z', ['#7a3ad0', '#0a0612'], { glow: '#9a4dff' }),
    line('M24 34C40 28 50 44 66 34C74 30 80 30 84 30M30 52C44 46 52 60 68 50M36 76C46 68 52 80 62 72', '#c79aff', 2.4), fill(`${star(40, 42, 5)}${star(58, 62, 6)}${star(66, 40, 3.6)}${star(44, 68, 3.6)}`, '#ffffff', { glow: '#ffffff' }),
  ],
  'blood-amber': [
    fill('M50 8L78 26L84 60L60 90L32 86L16 54L26 22Z', ['#ff6a4a', '#5a0410'], { glow: '#c4002f' }), fill('M50 8L78 26L56 38L26 22Z', '#ffb49a'), fill('M56 38L78 26L84 60L62 62Z', '#d02030'),
    fill('M30 56Q46 38 64 54Q48 72 30 56Z', '#ffe4b0'), fill(dot(47, 55, 7), '#7a0616'), fill('M47 48L49.6 55L47 62L44.4 55Z', '#12040a'), line('M26 22L30 56L32 86M62 62L60 90', '#ff9a84', 1.4, { alpha: 0.7 }),
  ],
  'sun-splinter': [
    fill('M58 4L66 40L50 96L38 52Z', ['#fff6c0', '#e06a10'], { glow: '#ffa53a' }), fill('M58 4L52 46L50 96L38 52Z', '#ffffff', { alpha: 0.85 }), fill('M26 44L34 60L30 82L20 66Z', ['#ffe08a', '#c04a08'], { glow: '#ffa53a' }), fill('M74 50L82 60L74 84L68 68Z', ['#ffe08a', '#c04a08'], { glow: '#ffa53a' }),
  ],
  'sun-shard': [
    fill(star(50, 48, 46, 0.12), '#ffcf6a', { glow: '#ff8a1a', alpha: 0.9 }), fill('M50 8L70 30L74 62L52 92L30 66L28 32Z', ['#fffbe0', '#ff7a10'], { glow: '#ffb040' }), fill('M50 8L52 50L28 32Z', '#ffffff'), fill('M52 50L74 62L52 92Z', '#e04a10'), fill('M50 8L70 30L52 50Z', '#ffe08a'),
    fill('M44 44L52 34L60 46L56 60L46 60Z', '#16080a'), line('M44 44L52 34L60 46L56 60L46 60Z', '#ffffff', 1.8, { glow: '#ffe08a' }),
  ],

  // --- Consumables ---
  'ember-flask': [...flask(['#fff0a0', '#ff5a10'], '#ff7a1f', ROUND, 48, '#c8102e'), fill('M50 50C56 58 62 64 58 74C55 80 45 80 42 74C38 66 48 62 50 50Z', '#fffbe0', { glow: '#ffd060' })],
  'dread-vial': [...flask(['#c98aff', '#2a0660'], '#8a2bff', TALL, 44, '#6d4aa8'), fill('M34 66Q50 50 66 66Q50 82 34 66Z', '#f2e6ff', { glow: '#c98aff' }), fill('M50 57L54 66L50 75L46 66Z', '#120420')],
  'crimson-tonic': [...flask(['#ff6a70', '#6a0414'], '#ff2e3c', SQUAT, 52, '#e8dcc0'), line('M50 82L50 62M50 62C40 62 38 52 32 54M50 62C60 62 62 52 68 54M50 62C46 54 44 50 42 46M50 62C54 54 56 50 58 46', '#ffd0c8', 2.4)],
  gravesalt: [
    fill('M22 44C20 70 24 90 50 90C76 90 80 70 78 44Q64 34 50 36Q36 34 22 44Z', ['#8a7a68', '#2e2420']), fill('M34 40L24 22Q50 10 76 22L66 40Z', ['#a89680', '#4a3c34']), line('M28 41Q50 48 72 41', '#c8102e', 4), fill('M28 24Q50 12 72 24L62 32Q50 26 38 32Z', '#f4efe4'),
    fill('M42 56L58 56L58 64Q50 74 50 80Q50 74 42 64Z', '#e8e4da', { alpha: 0.9 }), fill(`${dot(20, 88, 2.6)}${dot(28, 93, 2)}${dot(80, 91, 2.4)}`, '#f4efe4'),
  ],
  'storm-tea': [
    fill('M18 46L82 46C82 72 70 86 50 86C30 86 18 72 18 46Z', ['#4a5a86', '#161a30']), fill('M18 46Q50 58 82 46Q50 36 18 46Z', ['#bfe2ff', '#2f6fd0'], { glow: '#6fb7ff' }), fill('M34 86L66 86L62 93L38 93Z', '#2a3050'),
    line('M36 64L46 58L44 70L56 62L54 76L66 66', '#9accff', 2.4, { glow: '#6fb7ff' }), line('M36 34C30 26 42 22 36 12M52 34C46 24 60 20 52 8M68 34C62 26 74 22 68 12', '#d8ecff', 3, { alpha: 0.75 }),
  ],
  'seers-ink': [
    fill('M26 50L74 50L82 78Q80 90 50 90Q20 90 18 78Z', ['#4a3a6a', '#0e0a18']), fill('M38 38L62 38L64 52L36 52Z', ['#6a5a88', '#201830']), fill('M34 70Q50 54 66 70Q50 86 34 70Z', '#f2e6ff', { glow: '#9a4dff' }), fill(dot(50, 70, 6), '#5a1ab0'), fill(dot(50, 70, 2.6), '#0a0612'),
    fill('M54 40L78 4L88 8L62 42Z', ['#f4efe4', '#8a8298']), fill('M54 40L58 34L64 38L60 46Z', '#120c1a'), line('M66 26L82 6', '#6a6078', 1.4),
  ],
  'cinder-pot': [
    fill('M24 48C14 66 24 90 50 90C76 90 86 66 76 48Q50 36 24 48Z', ['#7a4a38', '#1c0e10']), fill('M30 40L70 40L74 50Q50 58 26 50Z', ['#9a6a50', '#3a201a']), line('M34 60L44 70L38 80M62 58L56 70L66 82', '#ff7a1f', 3, { glow: '#ff7a1f' }),
    line('M50 42C50 30 60 30 58 18', '#d8c8a0', 3.4), fill(star(59, 14, 14, 0.3), ['#ffffff', '#ff7a1f'], { glow: '#ffa53a' }),
  ],
  'frost-bell': [
    fill('M50 14C70 16 70 44 74 64L84 76L16 76L26 64C30 44 30 16 50 14Z', ['#eafcff', '#3a7a9c'], { glow: '#a8f0ff' }), fill('M50 14C58 18 58 44 60 76L16 76L26 64C30 44 30 16 50 14Z', '#ffffff', { alpha: 0.4 }), fill('M42 76L58 76L56 88L44 88Z', ['#8ac4dc', '#1c4a64']), line('M50 14L50 6M44 6L56 6', '#5a7a8c', 4),
    line('M50 34L50 60M39 40L61 54M61 40L39 54', '#2a6a8a', 2.6), line('M10 40Q4 52 10 64M90 40Q96 52 90 64', '#d8f8ff', 2.6),
  ],
  'homeward-candle': [
    fill('M36 46L64 46L66 86L34 86Z', ['#fff4dc', '#a8906e'], { line: [34, 0, 68, 0] }), fill('M36 46Q50 40 64 46L64 58Q60 54 58 64Q54 70 52 56Q46 50 42 60Q38 64 36 54Z', '#fffaf0'), fill('M22 82L78 82L72 94L28 94Z', ['#6a5c72', '#1e1826']),
    line('M50 46L50 38', '#1a1218', 3), fill('M50 6C60 20 62 26 58 34C55 40 45 40 42 34C38 26 46 20 50 6Z', ['#fff6c0', '#ff7a1f'], { line: [50, 6, 50, 40], glow: '#ffa53a' }), line('M34 74Q50 80 66 74', '#c8102e', 3.4),
  ],
  'ash-urn': [
    fill('M36 34C16 44 18 70 34 88L66 88C82 70 84 44 64 34Z', ['#8a8294', '#26202c']), fill('M32 24L68 24L64 36L36 36Z', ['#a8a0b2', '#3c3444']), fill('M40 14L60 14L66 24L34 24Z', '#d9a441'), line('M24 56Q50 66 76 56', '#d9a441', 3.6), line('M56 38L62 50L54 56L62 72L56 86', '#ffa860', 2.4, { glow: '#ff8a30' }),
    fill(dot(50, 60, 6), '#d9a441'), fill(dot(50, 60, 3), '#2a1a10'),
  ],

  // --- Charms ---
  'paper-heart': [fill('M50 88L14 50L18 26L36 16L50 28L64 16L82 26L86 50Z', ['#ff6a74', '#8a0c20']), fill('M50 28L36 16L18 26L50 52Z', '#ff9a9c'), fill('M50 28L64 16L82 26L50 52Z', '#e02a40'), fill('M14 50L50 52L50 88Z', '#c01a30'), line('M50 28L50 88M18 26L50 52L82 26', '#ffd0c8', 1.4), line('M50 28C48 16 52 10 50 4', '#e8dcc0', 2.6)],
  'fox-coin': [fill(dot(50, 50, 40), ['#ffe39a', '#8a5414']), line(dot(50, 50, 33), '#6a3a0c', 2.4), fill('M24 26L38 36L62 36L76 26L74 54L50 78L26 54Z', ['#fff3cc', '#c8862c']), fill('M36 48L46 53L36 56ZM64 48L54 53L64 56Z', '#3a1408'), fill('M46 68L54 68L50 74Z', '#3a1408'), line('M50 38L50 48M34 60L24 62M66 60L76 62', '#c8102e', 2.6)],
  'bone-abacus': [fill('M12 16L22 16L22 88L12 88ZM78 16L88 16L88 88L78 88Z', ['#7a5238', '#2c1a16']), line('M18 30L82 30M18 52L82 52M18 74L82 74', '#8a8298', 2.6), ...[[30, 30], [42, 30], [70, 30], [30, 52], [58, 52], [70, 52], [40, 74], [52, 74], [64, 74]].map(([x, y]) => fill(dot(x, y, 7.4), ['#fff6e0', '#9a866c'], { line: [x - 6, y - 6, x + 6, y + 6] })), fill(dot(58, 30, 7.4), '#c8102e', { glow: '#ff2e3c' })],
  'mawling-tooth': [fill('M34 26C52 20 70 26 72 34C70 60 58 82 34 94C44 72 32 48 34 26Z', ['#fff8e6', '#a08a6c']), fill('M34 26C52 20 70 26 72 34C64 40 44 40 34 34Z', ['#8a2a34', '#3a0a14']), line('M50 44C52 58 46 74 40 84', '#c8b696', 2.4), line('M38 22C30 8 68 4 66 24', '#54303a', 3.4), fill('M58 60C62 60 62 66 56 72Z', '#c8102e')],
  'diggers-lamp': [line('M34 26C30 4 70 4 66 26', '#8a8298', 3.4), fill('M32 22L68 22L74 34L26 34Z', ['#6a6478', '#221e2a']), fill('M30 34L70 34L66 78L34 78Z', ['#fff0b0', '#e07a14'], { line: down, glow: '#ffb040' }), fill('M26 78L74 78L70 90L30 90Z', ['#6a6478', '#221e2a']), line('M30 34L34 78M70 34L66 78M50 34L50 78', '#1c1822', 3.6), fill('M50 44C56 54 58 60 54 68L46 68C42 60 46 54 50 44Z', '#ffffff', { glow: '#ffffff' })],
  'black-candle': [fill('M34 42L66 42L68 88L32 88Z', ['#4a4058', '#0c0810'], { line: [30, 0, 70, 0] }), fill('M34 42Q50 36 66 42L66 60Q62 54 58 72Q54 78 52 54Q44 48 42 64Q36 70 34 52Z', ['#6a5c7c', '#1c1626']), line('M50 42L50 34', '#d8d0c0', 2.6), fill('M50 2C62 18 64 24 59 33C55 39 45 39 41 33C36 24 46 18 50 2Z', ['#ff5a6a', '#1a040a'], { line: [50, 40, 50, 0], glow: '#ff2e3c' }), fill('M28 86L72 86L78 94L22 94Z', ['#b8a88c', '#4a3c34'])],
  'storm-anklet': [line('M50 20C16 20 10 74 50 80C90 74 84 20 50 20Z', '#22345e', 14), line('M50 20C16 20 10 74 50 80C90 74 84 20 50 20Z', '#8ab4f0', 9), line('M46 18C18 20 14 60 34 74', '#e8f4ff', 2.4), fill('M54 60L70 78L58 80L66 97L42 80L54 78L44 64Z', ['#ffffff', '#4a92ff'], { glow: '#6fb7ff' }), fill(`${dot(24, 34, 4.4)}${dot(76, 34, 4.4)}${dot(50, 19, 4.8)}`, '#e9c46a')],
  'crow-feather': [fill('M78 6C44 12 20 40 26 78C48 74 78 48 78 6Z', ['#5a5a86', '#0c0a18']), fill('M78 6C60 24 40 50 26 78C48 74 78 48 78 6Z', '#1c1a30'), line('M78 6C56 34 38 58 18 94', '#e8e4f0', 2.6), line('M60 24L46 26M50 38L34 42M42 52L28 58M64 28L68 38M54 42L58 52M44 58L50 64', '#8a88b8', 1.8), line('M22 86L30 90', '#c8102e', 4)],
  'hollow-tongue': [fill('M14 30Q50 6 86 30Q80 46 66 44Q50 36 34 44Q20 46 14 30Z', ['#4a3a4a', '#140c16']), fill('M36 36Q50 30 64 36L66 70Q64 94 50 94Q36 94 34 70Z', ['#e06a90', '#5a1030'], { line: down }), line('M50 42L50 84', '#8a1c44', 2.6), fill('M24 32L30 44L36 34ZM42 28L46 38L50 28ZM52 28L56 38L60 28ZM66 34L70 44L76 32Z', '#fff2dc'), line('M42 58Q50 64 58 58M42 70Q50 76 58 70', '#c98aff', 2.4, { glow: '#9a4dff' })],
  'monks-knot': [line('M50 14C20 14 20 44 50 48C80 52 80 82 50 82C20 82 20 52 50 48C80 44 80 14 50 14Z', '#5a1420', 13), line('M50 14C20 14 20 44 50 48C80 52 80 82 50 82C20 82 20 52 50 48C80 44 80 14 50 14Z', '#e8a03a', 8), line('M46 13C24 16 24 40 46 46M54 50C76 56 76 78 54 81', '#fff0c0', 2), line('M44 84L38 98M50 84L50 99M56 84L62 98', '#c8102e', 3.4), fill(dot(50, 48, 7), ['#ffffff', '#b8a07a'])],
  'mirror-shard': [fill('M42 4L76 24L68 62L80 84L40 96L22 60L30 34Z', ['#f4fcff', '#5a8ab0'], { glow: '#a8f0ff' }), fill('M42 4L76 24L46 50Z', '#ffffff'), fill('M46 50L68 62L80 84L40 96Z', '#7ab0cc'), line('M42 4L46 50L68 62M46 50L22 60M46 50L40 96', '#1c3a50', 2), fill('M48 34L64 30L58 42Z', '#c8102e', { alpha: 0.9 }), line('M28 44L36 40M52 74L60 70', '#ffffff', 2.6)],
  'hunger-beads': [...Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * Math.PI * 2 - Math.PI / 2, x = 50 + Math.cos(a) * 31, y = 44 + Math.sin(a) * 31; return fill(dot(+x.toFixed(1), +y.toFixed(1), 8.4), i % 3 ? ['#e0384a', '#4a0612'] as [string, string] : ['#fff0d4', '#96806a'] as [string, string], { line: [x - 6, y - 7, x + 5, y + 7] }); }), fill('M40 74L60 74L54 98L46 98Z', ['#c8102e', '#4a0612']), fill('M38 44Q50 34 62 44Q50 58 38 44Z', '#1a060c'), line('M41 44L45 49L49 43L53 49L58 44', '#fff2dc', 2)],
  'glass-oath': [fill('M50 6L62 46L56 72L44 72L38 46Z', ['#ffffff', '#b44dff'], { glow: '#b44dff', alpha: 0.95 }), fill('M50 6L52 72L44 72L38 46Z', '#ffffff', { alpha: 0.8 }), fill('M28 68L72 68L68 77L32 77Z', ['#5a3c7c', '#160c20']), fill('M45 77L55 77L54 96L46 96Z', '#241630'), line('M56 24L48 36L58 44L46 56', '#5a1a8c', 1.8), fill('M20 30L28 38L22 48L16 40ZM78 26L84 36L76 44L72 34ZM74 58L80 64L74 70Z', ['#f4e4ff', '#9a4dff'], { glow: '#b44dff' })],
  'nail-of-spite': [fill('M34 10L66 10L70 22L58 28L54 82L49 97L45 82L42 28L30 22Z', ['#8a8298', '#1c1622'], { line: [32, 0, 70, 0] }), fill('M34 10L66 10L70 22L30 22Z', '#b8b0c4'), line('M46 32L48 80', '#d8d0e0', 1.8), line('M24 46C40 38 62 60 78 48M26 58C42 50 60 70 76 60', '#7a1a2c', 4.6), fill('M48 86C44 90 44 98 49 99C54 98 53 90 48 86Z', '#ff2e3c', { glow: '#ff2e3c' }), line('M42 15L58 15', '#b44dff', 2.4, { glow: '#b44dff' })],
  'drowned-bell': [fill('M50 16C68 18 68 44 74 62L84 74L16 74L26 62C32 44 32 18 50 16Z', ['#5a8a86', '#0c1c2a']), line('M30 56Q50 64 70 56M34 40Q50 46 66 40', '#b8e0c8', 2.4), fill('M40 74L60 74L56 88L44 88Z', '#1c2c3a'), line('M50 16L50 6M42 6L58 6', '#4a6a70', 4), fill('M58 74C70 78 64 90 72 97C60 97 52 88 50 74ZM28 74C22 82 30 88 24 96C36 94 38 84 36 74Z', ['#2a6a7a', '#06141c']), fill(dot(50, 32, 5), '#b44dff', { glow: '#b44dff' }), line('M38 24C30 40 32 52 26 64', '#9ac8b8', 2)],
  'thousandth-petal': [...[0, 60, 120, 180, 240, 300].map((r): Layer => { const a = (r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), p = (x: number, y: number) => `${(50 + x * c - y * s).toFixed(1)} ${(50 + x * s + y * c).toFixed(1)}`; return fill(`M${p(0, 0)}C${p(-20, -14)} ${p(-14, -40)} ${p(0, -44)}C${p(14, -40)} ${p(20, -14)} ${p(0, 0)}Z`, r === 120 ? ['#ffffff', '#ffc8c8'] : ['#ff5a6a', '#8a0a20'], { glow: r === 120 ? '#ffffff' : undefined }); }), line('M50 50L34 32M50 50L50 26M50 50L66 32M50 50L36 62M50 50L64 64', '#ffd9a0', 1.8), fill(dot(50, 50, 7), ['#fff0b0', '#d9862c'], { glow: '#ffa53a' })],
  'storm-vow': [line(dot(50, 58, 28), '#7a5414', 11), line(dot(50, 58, 28), '#ffd876', 6.4), line('M30 40Q50 26 70 40', '#fff6d0', 2), fill('M50 6L64 20L50 38L36 20Z', ['#ffffff', '#3b82ff'], { glow: '#6fb7ff' }), fill('M50 6L50 38L36 20Z', '#ffffff'), line('M20 84L30 74L28 88L40 80M80 84L70 74L74 90L62 82', '#9accff', 2.6, { glow: '#6fb7ff' })],
  'saints-cinder': [line('M50 6C42 14 42 20 50 26', '#8a7a68', 3), fill('M50 22L78 40L74 74L50 94L26 74L22 40Z', ['#8d7d78', '#241a1c']), fill('M50 34L66 46L63 68L50 80L37 68L34 46Z', ['#fff6c0', '#ff4a10'], { glow: '#ff7a1f', line: down }), fill('M37 42L63 42L63 55L54 55L54 75L46 75L46 55L37 55Z', '#241a1c'), line('M28 44L34 50M72 44L66 50M30 70L38 66M70 70L62 66', '#ff7a1f', 2, { glow: '#ff7a1f' })],
  'choir-mask': [fill('M50 8C76 8 84 30 80 52C76 76 62 92 50 94C38 92 24 76 20 52C16 30 24 8 50 8Z', ['#ffffff', '#9ab4c8']), fill('M50 8C76 8 84 30 80 52C76 76 62 92 50 94Z', '#c4d6e2', { alpha: 0.7 }), fill('M28 42Q36 34 44 43Q36 47 28 42ZM56 43Q64 34 72 42Q64 47 56 43Z', '#101828'), fill(`M43 66Q50 60 57 66Q56 80 50 80Q44 80 43 66Z`, '#101828'), line('M36 48L34 66M64 48L66 62', '#69c4e4', 2.6, { glow: '#a8f0ff' }), line('M58 10L52 24L60 32L56 40', '#3a5468', 2), fill('M50 14L53 20L50 26L47 20Z', '#69c4e4', { glow: '#a8f0ff' })],
  'nameless-crown': [fill('M12 32L28 54L34 18L46 50L50 8L54 50L66 18L72 54L88 32L80 84L20 84Z', ['#6a4a9c', '#0c0716'], { glow: '#9a4dff' }), fill('M20 74L80 74L78 90L22 90Z', ['#c8a868', '#4a3420']), ...[[34, 18], [50, 8], [66, 18], [12, 32], [88, 32]].map(([x, y]) => fill(dot(x, y, 4.2), '#e3c8ff', { glow: '#9a4dff' })), fill('M36 64Q50 50 64 64Q50 78 36 64Z', '#f2e6ff'), fill('M50 56L54 64L50 72L46 64Z', '#2a0660'), line('M30 82L38 82M46 82L54 82M62 82L70 82', '#1a1008', 3)],

  'drummers-knot': [fill('M20 86L70 14L79 20L29 92Z', ['#9a7a54', '#2a1a14']), fill('M70 14L79 20L74 27L65 21Z', '#d9cfbc'), line('M38 54C26 44 32 32 44 38C56 44 52 60 38 54ZM44 46C52 36 64 42 58 52', '#e2d4b4', 3.2), line('M41 58L33 78M45 58L43 80M49 57L54 76', '#b8a88a', 2.2), fill(dot(72, 72, 13), ['#e8f4ff', '#2a5ab0'], { glow: '#6fb7ff' }), line('M64 64L74 70L66 75L78 82', '#ffffff', 2.4, { glow: '#6fb7ff' })],
  'kettle-lid': [line('M42 22C38 14 48 10 44 2M56 24C52 16 62 12 58 4', '#d8d0c8', 2.2, { alpha: 0.55 }), fill('M14 68Q50 22 86 68Z', ['#7a7a86', '#1a1a20']), fill('M24 60Q50 32 64 40Q46 40 30 62Z', '#a4a4b0', { alpha: 0.6 }), fill('M8 66L92 66L87 77L13 77Z', ['#4a4a54', '#121216']), fill(dot(50, 36, 8), ['#9a9aa4', '#2a2a30']), line('M28 62L38 50L44 56M62 60L70 48', '#ff7a1f', 2.2, { glow: '#ff7a1f' }), line('M16 72L84 72', '#ff9a3a', 1.2, { glow: '#ff7a1f', alpha: 0.7 })],
  'second-voice': [fill('M50 14C70 14 76 32 73 50C70 70 60 84 50 86C40 84 30 70 27 50C24 32 30 14 50 14Z', ['#ffffff', '#9ab4c8']), fill('M50 14C70 14 76 32 73 50C70 70 60 84 50 86Z', '#c4d6e2', { alpha: 0.7 }), fill('M34 42Q40 36 46 43Q40 46 34 42ZM54 43Q60 36 66 42Q60 46 54 43Z', '#101828'), fill(dot(50, 66, 7), ['#e8fbff', '#69c4e4'], { glow: '#a8f0ff' }), line('M82 20L82 44M82 20L92 24', '#a8f0ff', 2.4, { glow: '#a8f0ff' }), fill(dot(78, 46, 4.5), '#a8f0ff', { glow: '#a8f0ff' })],
  'falling-circle': [line('M64 20A32 32 0 1 0 80 40', '#1a0e2a', 13), line('M64 20A32 32 0 1 0 80 40', '#2c1a44', 6), line('M66 24A28 28 0 1 0 77 38', '#9a4dff', 1.6, { glow: '#9a4dff' }), fill('M42 46L54 42L60 52L52 60L40 56Z', ['#4a3a5a', '#120c18']), line('M48 66L48 84M42 72L48 66L54 72', '#e9dcff', 2.4, { glow: '#9a4dff' }), fill(dot(74, 22, 4), '#e9dcff', { glow: '#9a4dff' })],
  'borrowed-button': [fill(dot(50, 48, 30), ['#4a3632', '#0c0808']), line(dot(50, 48, 24), '#7a5a4e', 2.2), fill(`${dot(41, 39, 4.5)}${dot(59, 39, 4.5)}${dot(41, 57, 4.5)}${dot(59, 57, 4.5)}`, '#0a0606'), line('M41 39L59 57M59 39L41 57', '#ff2e3c', 3, { glow: '#ff2e3c' }), line('M59 57C70 68 64 82 80 94', '#ff2e3c', 2, { glow: '#c4002f' }), line('M32 30Q50 20 68 30', '#a08070', 1.6, { alpha: 0.6 })],

  // --- Furniture ---
  hearth: [
    fill('M50 60L90 74L50 94L10 74Z', ['#6a2432', '#1e0a10']), fill('M50 65L78 75L50 88L22 75Z', ['#4a4450', '#141018']), fill('M50 34C58 48 66 54 63 68C60 78 40 78 37 68C35 58 44 52 50 34Z', ['#fff0a0', '#ff4a10'], { line: down, glow: '#ff7a1f' }),
    line('M18 72L50 10L82 72M50 10L50 84', '#8a8298', 3.6), line('M44 18L56 18', '#c8102e', 5), fill('M36 42Q50 34 64 42L62 54Q50 62 38 54Z', ['#5a5264', '#120e16']), line('M40 40Q50 26 60 40', '#8a8298', 2.4), line('M62 48L71 41', '#5a5264', 4), fill(`${dot(30, 76, 4)}${dot(42, 83, 4)}${dot(60, 82, 4)}${dot(71, 76, 4)}`, '#8a8298'),
  ],
  strongbox: [
    fill('M14 44L86 44L84 86L16 86Z', ['#7a2436', '#24080e']), fill('M12 26Q50 12 88 26L88 46L12 46Z', ['#9a3046', '#3a0e18']), line('M13 46L87 46M15 84L85 84', '#8a8298', 5), line('M28 20L28 86M72 20L72 86', '#17121c', 6), line('M12 26Q50 12 88 26', '#8a8298', 4),
    fill(dot(50, 50, 12), ['#ffe39a', '#8a5414']), fill('M41 50Q50 42 59 50Q50 58 41 50Z', '#1a0a10'), fill(dot(50, 50, 2.8), '#ff2e3c', { glow: '#ff2e3c' }), line('M47 62L44 80M53 62L57 78', '#c8102e', 3.4), fill(`${dot(28, 46, 2.6)}${dot(72, 46, 2.6)}${dot(28, 84, 2.6)}${dot(72, 84, 2.6)}`, '#e9c46a'),
  ],
  'trophy-stand': [
    fill('M47 4L54 12L53 56L47 56Z', ['#ffffff', '#7a7486'], { glow: '#ff5a3c' }), fill('M38 54L62 54L60 59L40 59Z', '#c59a4a'), fill('M47 58L53 58L53 72L47 72Z', '#5a1420'), fill('M30 68L70 68L66 86L34 86Z', ['#7a7486', '#2a2432']), fill('M20 86L80 86L86 95L14 95Z', ['#4a4454', '#16121c']), fill('M26 62L74 62L70 70L30 70Z', ['#5a5264', '#1e1826']),
    line('M34 64C32 54 38 50 45 50M66 64C68 54 62 50 55 50', '#efe3c8', 4.4), fill('M43 72L57 72L57 84L50 90L43 84Z', ['#c8102e', '#5a0a18']), fill('M50 74L53 79L50 84L47 79Z', '#e9c46a'), line('M30 66L70 66', '#ff5a3c', 2, { glow: '#ff5a3c' }),
  ],

  // --- Keepsakes ---
  'headstone-chip': [fill('M24 92L20 30C22 10 60 4 74 22L80 58L66 70L70 90Z', ['#a8a2b0', '#3c3644']), fill('M74 22L80 58L66 70L70 90L60 92L64 66L68 30Z', '#2c2734'), line('M32 34L58 32M32 46L60 44M34 58L50 57', '#1c1822', 3.4), line('M52 57L62 56', '#c8102e', 3.4, { glow: '#ff2e3c' }), line('M40 92L46 78L38 70', '#1c1822', 2)],
  'iori-ribbon': [fill('M50 44C30 14 6 26 14 48C18 60 40 56 50 48Z', ['#ff7a86', '#8a0c20']), fill('M50 44C70 14 94 26 86 48C82 60 60 56 50 48Z', ['#ff5a6a', '#6a0818']), fill('M46 50C44 68 30 74 24 94L36 88L42 96C46 78 52 66 52 50Z', ['#e02a40', '#6a0818']), fill('M50 50C54 66 66 72 76 90L64 88L60 96C54 80 48 66 50 50Z', ['#c01a30', '#5a0614']), fill('M42 38L58 38L58 54L42 54Z', ['#ffa0a4', '#a01428'])],
  'cracked-mask': [fill('M50 8C78 8 84 32 80 54C76 76 62 90 50 94C38 90 24 76 20 54C16 32 22 8 50 8Z', ['#fffaf0', '#a89c8c']), fill('M24 42L46 50L28 54ZM76 42L54 50L72 54Z', '#1a0a10'), line('M62 10L54 28L64 40L56 58L66 72L58 90', '#1a0a10', 2.8), fill('M64 40L80 36L80 54L66 72L56 58Z', '#3a2c30', { alpha: 0.55 }), line('M36 60L34 84M40 66L39 80', '#c8102e', 2.8, { glow: '#ff2e3c' }), line('M42 74Q50 70 56 75', '#1a0a10', 2)],
  'wedding-veil': [fill('M50 8C80 12 82 44 90 90L78 82L68 94L56 84L46 94L34 83L22 93L10 88C18 44 20 12 50 8Z', ['#f4f8ff', '#5a6a9c'], { alpha: 0.95 }), line('M50 12C40 34 36 60 34 82M52 12C58 34 62 60 68 90M46 14C30 36 24 60 18 86', '#a8b8e0', 1.8), fill('M22 93L30 70L40 88ZM78 82L74 64L88 88Z', '#1c1826'), line('M30 24Q50 34 70 24', '#e9c46a', 4), fill(`${dot(38, 27, 3.4)}${dot(50, 30, 4)}${dot(62, 27, 3.4)}`, '#ffffff', { glow: '#6fb7ff' })],
  'saints-rosary': [...Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 + Math.PI / 2, x = +(50 + Math.cos(a) * 32).toFixed(1), y = +(38 + Math.sin(a) * 29).toFixed(1); return fill(dot(x, y, 6), i % 4 === 2 ? ['#ffe08a', '#ff4a10'] as [string, string] : ['#7a6660', '#1c1214'] as [string, string], { line: [x - 5, y - 5, x + 4, y + 5], glow: i % 4 === 2 ? '#ff7a1f' : undefined }); }), fill('M46 64L54 64L54 82L46 82Z', '#6a4a30'), fill('M33 80L67 80L64 97L36 97Z', ['#d8b078', '#5a3820']), line('M40 88L60 88', '#ff7a1f', 2.6, { glow: '#ff7a1f' })],
  'silent-score': [fill('M20 12L70 8L82 20L84 90L24 94Z', ['#fdf6e4', '#a8987c']), fill('M70 8L82 20L71 22Z', '#8a7a60'), line('M28 32L76 29M28 37L76 34M28 42L76 39M28 60L77 57M28 65L77 62M28 70L77 67', '#4a3c34', 1.4), fill('M36 34L46 33.4L46 37L36 37.6ZM56 33L66 32.4L66 36L56 36.6ZM36 62L46 61.4L46 65L36 65.6ZM56 61L66 60.4L66 64L56 64.6Z', '#1a1218'), line('M30 82C44 74 54 88 72 80', '#69c4e4', 2.6, { glow: '#a8f0ff' })],
  'scratched-name': [fill('M34 6L68 10L64 94L30 90Z', ['#e8d8b4', '#7a6446']), line('M50 18L49 30M42 24L58 25M44 36L56 37L50 48M42 54L58 55M50 50L49 66M44 72L56 73L46 84', '#1a1218', 3.4), line('M30 26L70 46M68 24L30 52M32 50L68 74M66 54L32 78M36 66L62 88', '#7a2bff', 3, { glow: '#9a4dff' })],
};
