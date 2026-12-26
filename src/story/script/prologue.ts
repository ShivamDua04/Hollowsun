import type { Script } from '../types';

/** Heard from inside the coffin. */
export const GRAVE: Script = [
  ['', 'Dirt. Dark. The taste of a coin.'],
  ['???', 'Oh, good. You are awake.'],
  ['???', 'Do not panic. Well, you can. But you will use up the air, and then we will have to have this conversation again.'],
  ['???', 'You have been dead for ninety-nine days. You were very good at it.'],
  { ask: ['???', 'I kept your place warm. The place where your heart was. I hope you do not mind.'], options: [
    { say: 'Who are you?', then: [['???', 'Vey. It is short for something longer and less polite.']] },
    { say: 'Get out of me.', flag: 'vey-out', then: [['???', 'And leave you with a hole? I was raised better than that. I was not raised. But still. Vey. Pleased to be in you.']] },
    { say: 'Thank you.', flag: 'vey-thanked', then: [['???', '...Nobody says that. Vey. My name is Vey.']] },
  ] },
  ['Vey', 'There is a lid above you. The woman who nailed it down was crying, so it is not a very good lid.'],
  ['Vey', 'Push.'],
];

/**
 * Lessons happen in play, and each one waits until it has really been done (see tutorial.ts).
 * `goal` is how many times. `help` replaces the text when someone has been stuck for a while.
 */
export interface Lesson { name: string; say: readonly string[]; keys: readonly string[]; text: string; goal?: number; help?: string }
export const LESSONS = {
  walk: { name: 'Walk', say: ['The stone at your head has your name on it. Spelled right, even.', 'And that black thing up there was the sun. Somebody ate it. We will get to that.'], keys: ['W', 'A', 'S', 'D'], text: 'Walk' },
  cut: { name: 'Cut', say: ['Since the light went out, the dead do not stay down. This one used to be a baker. He is not bringing bread.', 'You were buried with a sword. Manners say you should use it.'], keys: ['Click'], text: 'Cut. Click as each cut lands, four in a row', help: 'Walk up to him. Click, and click again when the blade hits' },
  heavy: { name: 'Heavy cut', say: ['Lovely. Now lean on it. Slow, and rude, and it knocks the balance out of them.', 'Once you start, you cannot dodge until it lands. Start it while they wind up and they will not finish.'], keys: ['Hold click'], text: 'Hold, then let go: a heavy cut', help: 'Keep the button down for a full second, then let go' },
  dodge: { name: 'Dodge', say: ['She swings wide, so do not be where it lands. Go through her, not away. Nothing can touch you halfway.', 'Four cuts, then step out. Anything big answers whoever keeps swinging.'], keys: ['Shift'], text: 'Tap to dodge as they swing', goal: 2, help: 'A short tap, while moving with W A S D. Holding it only makes you run' },
  guard: { name: 'Parry', say: ['Or stand your ground. A white spark on the blade means guard, as it lands. Late is better than early.', 'Any other colour, and a low bell, means do not be there.'], keys: ['Right click'], text: 'Guard the moment you see PARRY, or a white spark', help: 'Do not hold it. Let go, wait for PARRY to flash, then press' },
  finish: { name: 'Finish', say: ['See how he sways? A parry does that. So does hitting them until they break. Do not let him have his balance back.'], keys: ['E'], text: 'Parry, then step close and finish them', help: 'Parry on the flash, then press E or click while they sway' },
  heal: { name: 'Heal', say: ['You are leaking. Maren put a flask in the box with you. Sentimental woman.'], keys: ['Z'], text: 'Drink. It works in the middle of a fight too' },
  rite: { name: 'Rite', say: ['Feel that, climbing up your arm? That is Dread. Fear with nowhere to go. Every hit gives you more of it.', 'So spend it. I will lend you something of mine. Say nothing to the monk.'], keys: ['Q'], text: 'Spend Dread, the red bar, on a rite' },
  lantern: { name: 'The light', say: ['See? We are going to be so good together.', 'That light ahead is the last one there is. Go and be nice to the people.'], keys: ['Hold Shift'], text: 'Run to the Last Lantern' },
} satisfies Record<string, Lesson>;
export type LessonId = keyof typeof LESSONS;

/** At the edge of the light, if the lessons are not over. */
export const GATE: Script = [
  { ask: ['Vey', 'Before the nice people see us. You have been dead for ninety-nine days, and you hold that sword like a loaf. Shall I finish showing you?'], options: [
    { say: 'Show me.', do: 'lessons' },
    { say: 'I know how to fight.', do: 'skip-lessons', then: [['Vey', 'That is what the last one said. It is all in your journal, if you change your mind. Press J.']] },
  ] },
];
