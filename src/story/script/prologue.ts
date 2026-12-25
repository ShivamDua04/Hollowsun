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

/** Lessons happen in play. Each has something to say, keys to show, and a way of being finished in tutorial.ts. */
export const LESSONS = {
  walk: { say: ['There. That black thing was the sun. We will get to that.', 'Legs. Excellent. Some people come back without.'], keys: ['W', 'A', 'S', 'D'], text: 'Walk to the lantern light' },
  cut: { say: ['Someone is coming. He used to be a baker. He is not bringing bread.', 'You were buried with a sword. Manners say you should use it.'], keys: ['Click'], text: 'Cut' },
  dodge: { say: ['Oh, that was lovely. Another one. She swings wide, so do not be where it lands.'], keys: ['Shift'], text: 'Tap to dodge through the blow' },
  guard: { say: ['Or stand your ground. Raise the blade just before the hit and watch their face.'], keys: ['Right click'], text: 'Guard. Just before the hit, it becomes a parry' },
  rite: { say: ['Feel that, climbing up your arm? That is Dread. Fear with nowhere to go. It comes to you now.', 'So spend it. I will lend you something of mine. Say nothing to the monk.'], keys: ['Q'], text: 'Spend Dread on a rite' },
  lantern: { say: ['See? We are going to be so good together.', 'That light ahead is the last one there is. Go and be nice to the people.'], keys: ['Hold Shift'], text: 'Run to the Last Lantern' },
} as const;
export type LessonId = keyof typeof LESSONS;
