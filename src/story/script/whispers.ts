/** Vey, commenting. Each group is used up before any line is repeated. */
export const WHISPERS = {
  firstKill: ['He dropped so nicely. You have done this before. You have, actually. I will explain later.'],
  kill: ['Lovely.', 'He owed somebody money. I can tell.', 'I liked that one. Do another.', 'You cut to the left when you are nervous. It suits you.'],
  firstRite: ['Oh, that felt good. Did it feel good? You do not have to say. I was there.'],
  low: ['You are leaking.', 'Little help: the red part is meant to stay inside.', 'I would hate to have to find somebody else. The paperwork.', 'Back up. Breathe. You do not need to, but it looks better.'],
  idle: ['Are we admiring the view? It is black. There. I have admired it.', 'I counted your ribs again. Still all there. I will let you know.', 'If you stand still for long enough, they do start to put flowers on you.', 'I had a joke about eternity. It goes on a bit.'],
  night: ['This is the dark part. The other part was also dark, but this part means it.', 'They walk more at night. I think they are looking for their houses.', 'Hear that? No? Good. That is the best sound there is, at night.'],
  parry: ['Again. Again, do it again.', 'The look on his face! What there is of it.'],
  dungeon: ['Down we go. I love a cellar.', 'Somebody built this very carefully, to keep something in. I am sure it is fine now.', 'If a wall is breathing, we go round.'],
  shrine: ['A lantern. Sit, if you want. I do not care for them.', 'You always stop for the lamps. Every one. You do not even notice.'],
  landmark: ['People used to picnic here. I ate one. A picnic.', 'Somebody was proud of this once.', 'Pretty. In a "what happened here" sort of way.'],
  sanctuary: ['Home again. The monk is holding his breath. He always does, when I come in.'],
  death: ['Well. That happened.', 'I held on to your place. Try the other foot first.', 'Do you know what I admire about you? Neither do I, but there must be something.', 'You are getting very good at getting up.', 'That one is starting to think it is better than us.'],
  bossDeath: ['Was that you being brave or you being slow? From in here, it is hard to tell.', 'It has a tell. Everybody has one. Yours is dying.', 'Again. It is only a person with somebody else\'s light in it.'],
  level: ['You are getting heavier. In a good way. Like a door.', 'More room in here than there used to be. I have put up shelves.'],
  dread: ['You are full to the brim. Spend it before I do.'],
} as const;
export type WhisperId = keyof typeof WHISPERS;

/** After it leaves, somebody else keeps you company. */
export const IORI_WHISPERS: Partial<Record<WhisperId, readonly string[]>> = {
  low: ['Careful! Careful. Please.', 'You are allowed to run away, you know. I always did.'],
  idle: ['I like it here too. Take your time.', 'You are humming it wrong again.'],
  night: ['It is not so bad out here, with company.'],
  death: ['Get up. I am right here. Get up.', 'I know. Once more.'],
  bossDeath: ['It fights like you did when you were ten. All elbows. You can beat that.'],
  shrine: ['You lit this one in the snow once. I held the ladder.'],
  sanctuary: ['She has left the soup on. She always leaves the soup on.'],
};
