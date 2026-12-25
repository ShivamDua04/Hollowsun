import type { SovereignId } from '../core/contract';

/** Ink-cut busts, drawn as flat shapes: ink, bone and one accent colour each. View box 200 x 240. */
const INK = '#08060b', DEEP = '#15101a', BONE = '#eee3cf', SHADE = '#a99c8c', RED = '#e3122c', GREY = '#5b5260';

const p = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d: string, stroke: string, w: number, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="miter" ${more}/>`;
/** A face turned slightly to the left, with a hard shadow down its right side. */
const face = (skin: string, shade: string) => p('M66 82 L134 80 L138 122 L126 154 L104 172 L88 168 L70 146 L63 118Z', skin) + p('M112 80 L134 80 L138 122 L126 154 L104 172 L98 170 L114 146 L106 124 L116 108Z', shade);
const neck = (skin: string) => p('M86 150 L122 146 L128 196 L82 198Z', skin);
const eye = (x: number, y: number, c: string, s = 1) => p(`M${x - 11 * s} ${y - 2} L${x + 10 * s} ${y - 6 * s} L${x + 7 * s} ${y + 3 * s} L${x - 6 * s} ${y + 4 * s}Z`, INK) + p(`M${x - 5 * s} ${y - 2} L${x + 6 * s} ${y - 4 * s} L${x + 3 * s} ${y + 2.5 * s} L${x - 3 * s} ${y + 2.5 * s}Z`, c);

const DRAW: Record<string, [accent: string, art: string]> = {
  vey: [RED,
    p('M100 6 L116 48 L142 26 L140 66 L176 54 L158 98 L190 112 L164 138 L182 176 L150 178 L158 240 L42 240 L50 178 L16 180 L38 140 L8 116 L42 98 L22 56 L62 68 L56 24 L84 50Z', RED, 'opacity=".5"')
    + p('M101 26 L114 66 L134 46 L134 82 L162 74 L148 106 L172 118 L150 138 L164 166 L140 168 L148 240 L52 240 L60 168 L34 168 L50 140 L26 118 L54 104 L38 72 L68 84 L66 44 L88 68Z', INK)
    + p('M58 98 L92 112 L88 122 L70 120Z', RED) + p('M76 108 L84 112 L80 119Z', '#fff1e0') + p('M146 92 L110 111 L114 121 L134 116Z', RED) + p('M126 105 L118 111 L123 118Z', '#fff1e0')
    + p('M52 136 L72 146 L100 151 L130 145 L152 132 L138 164 L118 180 L98 184 L78 178 L62 162Z', RED)
    + p('M58 140 L68 145 L70 157 L77 148 L86 150 L89 164 L96 151 L106 151 L110 165 L115 149 L125 147 L129 158 L134 144 L146 138 L134 162 L126 160 L121 172 L114 164 L106 179 L99 168 L91 179 L85 164 L78 172 L72 160 L66 160Z', '#fff1e0')],
  voice: [RED,
    p('M100 40 L112 80 L134 62 L132 100 L160 96 L146 126 L168 142 L144 160 L152 240 L48 240 L58 160 L34 144 L56 126 L42 98 L70 102 L66 64 L90 84Z', RED, 'opacity=".45"')
    + p('M100 62 L111 96 L128 82 L126 114 L148 112 L136 136 L154 148 L134 164 L140 240 L60 240 L68 164 L48 150 L66 134 L56 112 L78 116 L74 82 L91 100Z', INK)
    + p('M72 134 L94 143 L90 150 L78 147Z', RED) + p('M130 130 L108 142 L112 149 L122 146Z', RED)],
  maren: ['#ff7a1f',
    p('M150 20 L190 34 L182 62 L142 48Z', GREY) + p('M158 46 L168 50 L146 150 L134 146Z', '#4a2d1c')
    + p('M70 52 L92 22 L118 24 L130 50Z', SHADE) + p('M88 14 L116 10 L128 26 L112 38 L90 34Z', BONE) + neck('#9c6a4d')
    + p('M18 240 L30 198 L78 180 L104 206 L130 178 L174 194 L186 240Z', DEEP) + p('M66 240 L70 190 L84 186 L102 208 L124 184 L138 190 L144 240Z', '#6b3f25') + line('M70 192 L62 178 M138 190 L146 176', '#6b3f25', 9)
    + face('#c48a66', '#7d4c34') + p('M56 96 L60 60 L88 40 L118 40 L142 62 L144 98 L132 82 L108 70 L80 74 L68 88Z', BONE) + p('M108 40 L118 40 L142 62 L144 98 L132 82 L118 74 L124 58Z', SHADE)
    + line('M66 104 L92 108', BONE, 6) + line('M106 107 L130 100', BONE, 6) + eye(82, 118, '#ffb067', 0.9) + eye(118, 116, '#ffb067', 0.9)
    + line('M98 116 L92 138 L102 141', '#7d4c34', 3) + line('M82 153 L108 151', '#4a2418', 4) + line('M74 130 L62 142 M80 132 L70 150', '#7d4c34', 2.5)
    + line('M122 84 L128 128 L120 142', '#5a2d20', 4) + line('M118 98 L132 96 M120 112 L133 110 M118 126 L130 126', '#5a2d20', 2.5)],
  tomo: ['#ffb82e',
    p('M8 78 L60 34 L100 14 L142 34 L194 76 L132 66 L66 66Z', '#3b2a1c') + line('M100 14 L70 65 M100 14 L130 65 M100 14 L40 68 M100 14 L162 68', '#6a4c2e', 2.5) + neck(DEEP)
    + p('M22 240 L38 196 L84 178 L118 178 L166 196 L180 240Z', '#7a1420') + p('M84 178 L102 214 L120 178 L128 240 L76 240Z', INK) + line('M64 186 L84 240 M140 186 L122 240', '#ffb82e', 4)
    + p('M58 74 L48 44 L82 66 L120 66 L154 42 L146 76 L146 108 L124 142 L102 170 L80 142 L58 108Z', BONE) + p('M120 66 L154 42 L146 76 L146 108 L124 142 L102 170 L104 128 L122 104Z', SHADE)
    + p('M56 54 L74 67 L62 74Z', RED) + p('M147 52 L128 67 L141 74Z', RED)
    + p('M64 98 L92 110 L86 118 L72 112Z', INK) + p('M140 96 L112 110 L118 118 L132 111Z', INK) + p('M66 95 L95 107 L92 111 L66 100Z', RED) + p('M138 93 L109 107 L112 111 L138 98Z', RED)
    + p('M78 106 L86 111 L80 113Z', '#ffb82e') + p('M126 105 L118 111 L124 113Z', '#ffb82e')
    + p('M94 154 L110 154 L102 166Z', INK) + line('M102 74 L102 92 M92 78 L96 92 M112 78 L108 92', RED, 4) + line('M66 122 L84 130 M64 130 L82 137 M138 122 L120 130 M140 130 L122 137', RED, 2.5)],
  'brother-ash': ['#a8f0ff',
    p('M30 240 L36 120 L58 54 L100 20 L144 52 L166 118 L176 240Z', '#2b2530') + p('M100 20 L144 52 L166 118 L176 240 L132 240 L140 130 L128 78Z', '#1a151e') + p('M56 122 L70 74 L100 48 L132 72 L146 120 L138 170 L104 196 L66 172Z', INK)
    + face('#d8c5b1', '#8d7c70') + p('M58 98 L142 92 L144 118 L60 122Z', BONE) + p('M112 94 L142 92 L144 118 L118 119Z', SHADE) + line('M60 106 L142 101 M60 114 L143 110', '#8d7c70', 1.8)
    + p('M78 102 L92 101 L90 122 L80 128Z', '#3a3038') + p('M112 100 L126 98 L123 126 L116 134Z', '#3a3038')
    + line('M98 124 L93 140 L102 143', '#8d7c70', 3) + line('M88 156 L110 154', '#5e4a44', 3.5) + p('M60 176 L102 200 L142 174 L150 240 L52 240Z', '#3a333f')
    + [70, 80, 91, 103, 115, 126, 135].map((x, i) => `<circle cx="${x}" cy="${192 + [0, 10, 17, 20, 17, 10, 0][i]}" r="6.5" fill="#a8f0ff" opacity="${0.55 + (i % 2) * 0.4}"/>`).join('')],
  iori: ['#bfeaff',
    p('M44 240 L36 150 L44 84 L70 46 L102 34 L138 46 L160 88 L166 160 L158 240Z', '#dff4ff', 'opacity=".22"') + p('M50 232 L46 140 L52 86 L74 54 L102 44 L132 54 L150 90 L156 150 L150 236 L128 200 L76 200Z', '#8fb4c9')
    + neck('#e9f6fb') + p('M52 240 L62 198 L90 186 L104 210 L120 184 L144 198 L156 240Z', '#f4fbff') + p('M90 186 L104 210 L120 184 L112 240 L96 240Z', '#b9dced')
    + face('#f7fdff', '#b9d6e4') + p('M58 128 L56 84 L78 56 L104 50 L132 58 L146 86 L146 132 L134 96 L122 82 L112 100 L100 80 L84 104 L78 88 L66 108Z', '#cfe6f2') + p('M112 52 L132 58 L146 86 L146 132 L134 96 L122 82 L118 66Z', '#8fb4c9')
    + line('M72 122 L82 127 L94 124', '#36566b', 3.5) + line('M108 123 L119 126 L130 119', '#36566b', 3.5) + line('M98 130 L95 142 L101 144', '#9dbccc', 2.5) + line('M92 155 L104 156', '#6d8ea0', 3)
    + line('M140 72 L160 56 M140 72 L164 70 M140 72 L158 88 M140 72 L150 48 M140 72 L134 50', RED, 3.5) + `<circle cx="140" cy="72" r="5" fill="${RED}"/>`],
  kagerou: ['#ff2e3c',
    p('M20 60 L30 54 L70 210 L62 214Z M186 48 L176 44 L142 206 L150 210Z M4 118 L12 110 L58 226 L50 230Z M198 112 L190 106 L150 222 L158 226Z', SHADE) + p('M58 70 L30 40 L70 44 L62 12 L96 34 L112 4 L126 34 L160 18 L148 50 L182 62 L148 80Z', INK) + line('M30 40 L70 44 L62 12 L96 34 L112 4 L126 34 L160 18 L148 50 L182 62', RED, 2)
    + neck(DEEP) + p('M12 240 L30 196 L82 172 L102 204 L124 170 L174 192 L192 240Z', '#b80f24') + p('M82 172 L102 204 L124 170 L134 178 L112 240 L92 240 L72 180Z', INK) + line('M30 196 L44 240 M174 192 L160 240', '#5c0714', 6)
    + p('M62 74 L104 64 L142 72 L144 118 L128 152 L104 176 L82 156 L62 122Z', BONE) + p('M112 66 L142 72 L144 118 L128 152 L104 176 L102 168 L118 140 L110 116 L120 96Z', SHADE)
    + p('M68 106 L94 114 L90 122 L74 118Z', INK) + p('M138 102 L112 114 L116 122 L132 116Z', INK) + p('M80 112 L88 115 L84 119Z', RED) + p('M126 109 L119 114 L123 118Z', RED)
    + line('M118 64 L110 84 L124 94 L112 110', INK, 3) + line('M124 94 L144 88', INK, 2.5) + p('M136 128 L128 152 L114 166 L120 146 L112 138 L126 136Z', INK) + line('M86 134 L84 154', RED, 4)
    + p('M56 84 L70 58 L104 48 L144 62 L150 92 L134 74 L118 84 L108 66 L92 88 L84 70 L70 90Z', INK)],
  raijuna: ['#6fb7ff',
    [[100, 22], [48, 44], [152, 44], [20, 92], [180, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" fill="${INK}" stroke="#6fb7ff" stroke-width="4"/><path d="M${x - 8} ${y - 5} q8 -7 9 2 q0 7 -6 5 M${x + 8} ${y + 5} q-8 7 -9 -2" stroke="#6fb7ff" stroke-width="2.5" fill="none"/>`).join('') + line('M20 92 Q28 30 100 22 Q172 30 180 92', '#6fb7ff', 2.5)
    + p('M26 240 L46 150 L60 86 L100 54 L142 86 L156 150 L176 240Z', '#e8f1ff') + p('M100 54 L142 86 L156 150 L176 240 L120 240 L128 140Z', '#9fb9dd') + face('#cfdcf0', '#7a90b5')
    + p('M58 92 L100 62 L144 90 L150 170 L104 194 L52 172Z', '#f4f8ff', 'opacity=".72"') + p('M112 70 L144 90 L150 170 L104 194 L122 140Z', '#a9c2e6', 'opacity=".75"')
    + eye(82, 122, '#6fb7ff') + eye(120, 120, '#6fb7ff') + line('M84 130 L80 170 M120 128 L126 168', '#6fb7ff', 3) + line('M94 158 L108 157', '#34486b', 3)
    + p('M70 70 L100 46 L132 70 L122 74 L100 60 L80 76Z', '#ffd45c') + line('M66 178 L100 200 L142 176 M60 200 L100 220 L150 198', '#ffd45c', 3)],
  goroth: ['#ff7a1f',
    p('M0 240 L8 150 L46 120 L154 118 L192 148 L200 240Z', '#2c2226') + p('M8 150 L46 120 L70 148 L60 192 L2 206Z', '#4a3a3a') + p('M192 148 L154 118 L130 148 L142 192 L198 206Z', '#392b2d')
    + p('M54 122 L58 56 L84 26 L116 24 L144 54 L148 120 L126 168 L100 180 L74 168Z', '#5a4646') + p('M116 24 L144 54 L148 120 L126 168 L100 180 L104 130 L118 90Z', '#2f2325')
    + p('M62 86 L96 98 L96 110 L64 102Z M142 84 L106 98 L106 110 L140 100Z', '#ffd06a') + p('M66 90 L94 100 L94 107 L68 100Z M138 88 L108 100 L108 107 L136 98Z', '#ff7a1f')
    + p('M94 112 L108 112 L104 172 L98 172Z', '#ff7a1f') + line('M76 122 L88 162 M128 120 L116 162 M84 118 L92 164 M120 117 L112 164', '#ff7a1f', 3)
    + line('M100 24 L100 88', '#120c0e', 5) + p('M84 26 L100 2 L116 24 L100 36Z', '#ffd06a') + p('M84 192 L102 182 L120 192 L114 224 L102 236 L90 224Z', '#ff7a1f') + p('M93 198 L102 192 L111 198 L108 216 L102 222 L96 216Z', '#fff0c0')
    + line('M10 176 L40 188 L70 218 M190 176 L160 188 L134 218', '#120c0e', 11) + line('M10 176 L40 188 L70 218 M190 176 L160 188 L134 218', '#8a7468', 5, 'stroke-dasharray="11 6"')],
  shiora: ['#a8f0ff',
    p('M160 8 L166 10 L128 210 L122 208Z', '#f4fbff') + p('M46 160 L40 90 L62 46 L102 28 L142 44 L162 88 L158 160 L134 148 L70 150Z', INK) + line('M62 46 L102 28 L142 44', '#a8f0ff', 2) + neck('#dfe9ee')
    + p('M20 240 L38 200 L84 180 L102 218 L122 178 L166 198 L184 240Z', INK) + p('M84 180 L102 218 L122 178 L114 240 L92 240Z', '#eef6f8') + p('M88 192 L102 202 L116 191 L118 208 L102 203 L87 209Z', '#4a8fa8') + line('M84 180 L66 212 L88 240 M122 178 L140 210 L118 240', '#a8f0ff', 2)
    + face('#fbfeff', '#bdd0d8') + p('M54 130 L56 78 L78 50 L104 44 L134 54 L148 84 L146 128 L136 88 L66 96Z', INK) + line('M66 95 L136 87', '#a8f0ff', 2)
    + p('M70 114 L94 120 L88 128 L76 125Z M132 112 L108 119 L113 127 L126 123Z', INK) + p('M79 118 L88 121 L83 125Z M123 116 L115 120 L119 124Z', '#a8f0ff')
    + line('M84 128 L82 150 M118 127 L120 148', '#4a8fa8', 2.5) + p('M94 154 L108 153 L101 160Z', '#25505f') + line('M72 104 L84 112 L78 138 L88 150 L84 160', '#25505f', 2)],
  nihil: ['#9a4dff',
    p('M100 14 L104 56 L114 20 L118 58 L134 30 L130 64 L150 48 L138 76 L62 76 L50 48 L70 64 L66 30 L82 58 L86 20 L96 56Z', BONE) + p('M100 14 L104 56 L114 20 L118 58 L134 30 L130 64 L150 48 L138 76 L104 76Z', SHADE) + p('M60 72 L140 72 L144 86 L56 86Z', '#c49a3c')
    + p('M14 240 L34 170 L50 100 L70 82 L132 82 L152 100 L168 170 L188 240Z', '#2a1842') + p('M132 82 L152 100 L168 170 L188 240 L134 240 L144 150Z', '#170b28') + p('M62 100 L102 88 L142 100 L146 150 L122 186 L102 196 L80 186 L58 150Z', '#030205')
    + [[82, 120, 1], [122, 116, 1.2], [102, 142, 0.8], [76, 150, 0.6], [130, 146, 0.7], [104, 168, 0.6], [44, 188, 0.7], [160, 196, 0.8], [58, 220, 0.6], [142, 224, 0.6]].map(([x, y, s]) => p(`M${x - 13 * s} ${y} Q${x} ${y - 11 * s} ${x + 13 * s} ${y} Q${x} ${y + 9 * s} ${x - 13 * s} ${y}Z`, '#c79bff') + `<circle cx="${x}" cy="${y}" r="${4.4 * s}" fill="${INK}"/>`).join('')],
  you: [RED,
    p('M52 96 L28 82 L54 70 L34 42 L68 52 L66 16 L94 40 L112 8 L122 42 L154 24 L146 58 L178 64 L150 88 L152 118 L52 122Z', '#1b161f') + line('M28 82 L54 70 L34 42 L68 52 L66 16 L94 40 L112 8 L122 42 L154 24 L146 58 L178 64', RED, 2) + neck('#8f8177')
    + p('M16 240 L34 200 L80 184 L126 182 L170 198 L186 240Z', INK) + p('M60 176 L104 190 L144 170 L150 198 L108 214 L58 202Z', RED) + p('M108 214 L150 198 L166 240 L130 240Z', '#8d0b1c') + face('#d9cabb', '#84766d')
    + eye(82, 118, SHADE) + eye(119, 116, '#ff3a4c', 1.15) + line('M70 110 L94 112 M108 111 L132 104', INK, 4) + line('M98 122 L93 138 L101 141', '#84766d', 3) + line('M88 154 L108 153', '#4c3e3a', 3.5)
    + p('M58 116 L58 76 L88 50 L122 50 L146 80 L144 112 L132 86 L122 108 L110 78 L96 112 L86 82 L72 106Z', '#1b161f')],
};

/** Display names mapped to drawings. Anyone else gets the voice in the dark. */
const NAMES: Record<string, string> = { '???': 'voice', 'brother ash': 'brother-ash', ash: 'brother-ash' };
export const portraitKey = (who: string) => { const k = who.toLowerCase(); return NAMES[k] ?? (k in DRAW ? k : null); };
export const accentOf = (who: string) => DRAW[portraitKey(who) ?? '']?.[0] ?? BONE;

export function portrait(who: string): string | null {
  const key = portraitKey(who);
  if (!key) return null;
  const [accent, art] = DRAW[key], dots = `d-${key}`;
  return `<svg viewBox="0 0 200 240" aria-hidden="true"><defs><pattern id="${dots}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="3.5" cy="3.5" r="1.7" fill="${accent}"/></pattern><linearGradient id="${dots}-g" x1="0" y1="1" x2=".6" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".8" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${dots}-m"><rect width="200" height="240" fill="url(#${dots}-g)"/></mask></defs>`
    + `<rect width="200" height="240" fill="#1a121b"/><path d="M0 0H200V60L0 170Z" fill="${accent}" opacity=".16"/><rect width="200" height="240" fill="url(#${dots})" mask="url(#${dots}-m)" opacity=".7"/>${art}</svg>`;
}
export const sovereignArt = (id: SovereignId) => portrait(id)!;
