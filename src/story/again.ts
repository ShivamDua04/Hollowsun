import type { SovereignId } from '../core/contract';
import type { Script } from './types';

/**
 * New Game+. The same grave, the same world, and a hero who remembers how this goes.
 * What the flags keep is chosen here: anything not listed starts over.
 */

/** Things the player has learned, places they have lit, and the house rules of the interface. */
const KEEP = [/^tip:/, /^known:/, /^lesson:/, /^moment:/, /^reaction:/, /^prep:/, /^past:/, /\/shrine-\d+$/, /^killed$/, /^cast$/];

/** Rewrites the flags for the next walk. Kindness and the ending chosen are remembered under `past:`. */
export function carryOver(flags: Set<string>) {
  const ending = flags.has('ending:dawn') ? 'dawn' : flags.has('ending:eclipse') ? 'eclipse' : null;
  const keep = [...flags].filter((f) => KEEP.some((k) => k.test(f)) && !(ending && f.startsWith('past:last:')));
  for (const f of flags) if (f.startsWith('mercy:')) keep.push(`past:${f}`);
  if (ending) keep.push(`past:ending:${ending}`, `past:last:${ending}`);
  flags.clear();
  for (const f of keep) flags.add(f);
}

/** Heard from inside the coffin, the second time and every time after. */
export const AGAIN: Script = [
  ['', 'Dirt. Dark. The taste of a coin. You know this one.'],
  ['Vey', 'Oh. Oh, it is you. Again.'],
  { when: (m) => m.has('past:last:dawn'), then: [['Vey', 'You gave the sun back. It came back too. Apparently so did we.']], otherwise: [['Vey', 'You swallowed the sun. It did not agree with you. Here we are.']] },
  ['Vey', 'Everything they took from you is back where it was. Five shards, five Sovereigns, one of me.'],
  ['Vey', 'They are stronger this time. So are you. You kept your sword. I made sure.'],
  ['Maren', 'Somewhere above, a hammer stops. "That is twice I have buried you. Do not make it three."'],
  ['Vey', 'She will. She always does. Push.'],
];

/** What a Sovereign says on meeting someone who was kind to them last time. */
export const REMEMBERED: Record<Exclude<SovereignId, 'vey'>, string> = {
  kagerou: 'You. You said I was the best. I have been practising since.',
  raijuna: 'I know that voice. Say it again after, if there is an after.',
  goroth: 'Your hand. I remember it on the iron. It was cold. It still is.',
  shiora: 'You hummed the rest of it. I have not been able to stop hearing it.',
  nihil: 'I kept your name. I did not let it have it. Here, I will say it back.',
};
export const remembered = (has: (f: string) => boolean, id: SovereignId) => (id !== 'vey' && has(`past:mercy:${id}`) ? REMEMBERED[id] : null);
