import type { SovereignId } from '../../core/contract';

/**
 * The Heralds: one servant of each court, posted on the road to it. Each fights with a small, forgiving
 * copy of its Sovereign's trick, so the trick is learned before it matters. Plain data, safe to import anywhere.
 */
export type HeraldId = 'ukon' | 'tetsubin' | 'suzu' | 'enso' | 'borrowed';
export interface HeraldDef {
  id: HeraldId;
  /** Actor kind and marker type. */
  kind: `herald-${HeraldId}`;
  name: string; title: string;
  /** The court it serves, and whose road it stands on. */
  serves: SovereignId;
  /** The place it waits in. */
  place: string;
  /** The charm it leaves, once. */
  charm: string;
  /** What it teaches, for the handbook, in the order it shows up. */
  tells: readonly string[];
  /** Said when it sees you, and as it goes. */
  greet: string; last: string;
  /** Vey, the first time the place comes into view. */
  vey: string;
}

export const HERALDS: readonly HeraldDef[] = [
  {
    id: 'ukon', kind: 'herald-ukon', name: 'Ukon', title: 'Who Keeps the Bride’s Time', serves: 'raijuna', place: 'Where the Drummers Wait', charm: 'drummers-knot',
    tells: [
      'He counts his thrusts on the drums at his back. The third drum is slow to light, and so is the third thrust. Guard when it lights, not before.',
      'Parry the third and he reels for a long while.',
      'When he hits the big drum, a ring runs along the ground. Jump it.',
      'When he plants his spare spear and the sky goes white, stand by the spear.',
    ],
    greet: 'Too early. She is not ready. Nobody goes up until the drum says.', last: 'Keep... playing...',
    vey: 'A drummer. Raijuna’s. He has kept time for a wedding for ninety-nine days. Admire the stamina.',
  },
  {
    id: 'tetsubin', kind: 'herald-tetsubin', name: 'Tetsubin', title: 'The Kettle That Prayed', serves: 'goroth', place: 'The Cold Kiln', charm: 'kettle-lid',
    tells: [
      'His kiln-brick plates soak most of a light cut, and light cuts never break one. Only a heavy cut cracks them.',
      'Each plate that breaks leaves him reeling. With none left, he is soft.',
      'He pours out burning slag that stays on the ground. Fight off it.',
    ],
    greet: 'The abbot said keep the water hot. The abbot did not say for whom.', last: 'Cold. Finally. Thank you.',
    vey: 'One of Goroth’s monks. He boiled the water. Then the water boiled him. Then he kept going.',
  },
  {
    id: 'suzu', kind: 'herald-suzu', name: 'Suzu', title: 'The Second Voice', serves: 'shiora', place: 'The Empty Choir Stall', charm: 'second-voice',
    tells: [
      'She sings in threes: quick, quick, and a long one. Dodge the long one.',
      'When the music stops, there are three of her. Only the one who hums is real. Listen, and look for the breath.',
      'Strike the real one and she breaks. Strike a copy and it bursts into ice.',
    ],
    greet: 'I know the whole part. I have always known the whole part.', last: 'Was that... on the note?',
    vey: 'The understudy. Shiora never fell ill, so she never sang. Not one night.',
  },
  {
    id: 'enso', kind: 'herald-enso', name: 'Ensō', title: 'Who Fell Upwards', serves: 'nihil', place: 'The Circle That Fell Up', charm: 'falling-circle',
    tells: [
      'When the circle behind him closes, down goes away. You rise. Look for the pale islands below and drift over one before down comes back.',
      'The dark hole breathes in, then out. Walk away while it breathes in.',
      'Stones he throws can be dodged through. They come in twos.',
    ],
    greet: 'The king drew a circle and stood inside it. I was outside. I am still outside.', last: 'Down. There it is. I missed it.',
    vey: 'Nihil’s geometer. Drew the king a perfect circle, and forgot which side was up.',
  },
  {
    id: 'borrowed', kind: 'herald-borrowed', name: 'The Borrowed', title: 'It Learned to Walk Like You', serves: 'vey', place: 'The Coat Left on the Road', charm: 'borrowed-button',
    tells: [
      'It raises your guard. Cut into it and it answers at once. Wait, and it gets bored and opens up.',
      'Its dodge always comes out behind you, after a breath. Turn with it.',
      'It throws your own rites back. The colour says which.',
    ],
    greet: 'You left this on the road. I kept it warm.', last: 'Take it back, then. It never fit.',
    vey: 'Oh. That. I tried you on before you woke up. It did not take. I left it here.',
  },
];
export const HERALD_BY_KIND: ReadonlyMap<string, HeraldDef> = new Map(HERALDS.map((h) => [h.kind, h]));
/** Where a Herald waits: a site of its own. */
export const heraldSite = (h: HeraldDef) => `herald-${h.id}`;
