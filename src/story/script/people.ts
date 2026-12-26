import type { Memory, NpcId, Script, Talk } from '../types';

const turned = (m: Memory) => m.has('turned'), before = (m: Memory) => !m.has('turned');
const over = (m: Memory) => m.has('ending:dawn') || m.has('ending:eclipse');

/** Conversations that happen once, most important first. */
export const TALKS: readonly Talk[] = [
  // --- First meetings ---------------------------------------------------
  { id: 'maren-first', who: 'maren', if: before, do: ['quest-done:lantern', 'hunts', 'prepare'], script: [
    ['Maren', 'No.'],
    ['Maren', 'No, no. I dug that deep. I put a stone on it.'],
    { ask: ['Maren', 'Are you going to bite anyone?'], options: [
      { say: 'Not today.', then: [['Maren', 'Then you are better company than most of what walks up that road.']] },
      { say: 'You buried me?', then: [['Maren', 'Somebody had to. You were lying across the path.']] },
      { say: 'You were crying.', flag: 'maren-rain', then: [['Maren', 'It was raining.'], ['Vey', 'It has not rained in ninety-nine days.']] },
    ] },
    ['Maren', 'Here is how it stands. Five of them out there, each with a piece of the sun inside. Sovereigns, they call themselves. Every night the dark comes in one more step, and this lantern does not get any bigger.'],
    ['Maren', 'People went out to kill them. I made the swords. Then I made the graves.'],
    ['Vey', 'Tell her we will do it. Cut one open and its piece goes back in the sky. Five pieces, one sun. I have done the arithmetic.'],
    { ask: ['Maren', 'Why do you keep looking at your chest?'], options: [
      { say: 'There is a voice in it.', flag: 'maren-knows', then: [['Maren', '...'], ['Maren', 'Do not tell the monk that.']] },
      { say: 'Heartburn.', then: [['Maren', 'You have not got a heart. I went to close your shirt, and I looked.']] },
    ] },
    ['Maren', 'If you are set on it, start with the swordsman, Kagerou. He is the only one of them who fights fair. The others are worse, and the farther out you go the worse they are.'],
    ['Maren', 'But not like that. Show me the sword. ...No. You could not cut soup with it.'],
    ['Maren', 'Here, iron, and a little ash. My forge is right there. Hit it until it is a sword again, then find a lantern on the road, then come back and look me in the eye.'],
    ['Maren', 'The fox sells flasks. The monk\'s altar puts a curse on a blade, the useful kind. Try to come back, I am tired of digging.'],
  ] },
  { id: 'tomo-first', who: 'tomo', if: before, script: [
    ['Tomo', 'Customer! Welcome back. I mean, welcome. We have never met.'],
    ['Tomo', 'Tomo, merchant. Everything I say is a lie, except the price. The price is sacred.'],
    { ask: ['Tomo', 'Ask me anything. I will answer promptly.'], options: [
      { say: 'Have we met?', flag: 'tomo-slip', then: [['Tomo', 'Never. You did not buy anything, either. Look at this lovely rope.']] },
      { say: 'Why the mask?', then: [['Tomo', 'I was born in it. It was a difficult birth.']] },
      { say: 'What do you know about the Sovereigns?', then: [['Tomo', 'Harmless. All five. Bring flowers. For the one on the spire, bring something metal and hold it over your head.']] },
    ] },
    ['Tomo', 'The dead drop ash when they fall over. I collect it. Do not think about why, I certainly do not.'],
  ] },
  { id: 'ash-first', who: 'brother-ash', if: before, script: [
    ['Brother Ash', 'Stop there. Please.'],
    ['Brother Ash', 'I know that step. You used to carry the lamp oil up on cold nights. You walked lighter. And there was only one of you.'],
    ['Vey', 'I do not like him. He listens.'],
    { ask: ['Brother Ash', 'Something is burning where your heart should be. Does it speak?'], options: [
      { say: 'Its name is Vey.', flag: 'ash-told', then: [['Brother Ash', 'Then it wants something. A thing without a name is only a fire.'], ['Vey', 'Rude. Accurate, but rude.']] },
      { say: 'No.', flag: 'ash-lied', then: [['Brother Ash', '...'], ['Brother Ash', 'You were a poor liar alive, too. It was one of the things I liked.']] },
      { say: 'Are you afraid of me?', then: [['Brother Ash', 'Of you? No, child.'], ['Brother Ash', 'Of your chest, yes.']] },
    ] },
    ['Brother Ash', 'The altar still answers. Lay a blade on it and it will bring out whatever the blade is afraid of.'],
    ['Brother Ash', 'And rest at the lanterns on the road, when you find them. Somebody may be waiting beside one. She asked me not to say who.'],
  ] },

  // --- Reasons to go ----------------------------------------------------
  // On the way back from the first road lantern, which is when she asked to be looked in the eye.
  { id: 'lead-kagerou', who: 'maren', if: (m) => before(m) && !m.slain.has('kagerou') && (m.has('prep:lamp') || m.n > 0), do: ['trail:kagerou'], script: [
    ['Maren', 'Kagerou. I made his sword. The first one, when he only had the one.'],
    ['Maren', 'He paid in full. Then he said sorry to it. Out loud, to the sword. I have sold blades to a hundred killers and nobody else ever apologised first.'],
    ['Maren', 'He was guarding somebody. Every fool in three valleys had sworn to have her head, and he met them on the road, one after another. He kept count. They told him to stop counting. He said somebody ought to.'],
    ['Maren', 'He will not respect you for being strong. Turn a blade aside, properly, face to face. Do it three times and you will have learned his language.'],
    { ask: ['Maren', 'Well? You did not walk all this way to hear me talk.'], options: [{ say: 'Let me use the forge.', do: 'panel:forge' }, { say: 'I should go.' }] },
  ] },
  { id: 'lead-raijuna', who: 'tomo', if: (m) => before(m) && m.n >= 1 && !m.slain.has('raijuna'), do: ['trail:raijuna'], script: [
    ['Tomo', 'The Bride of the Storm. Lovely girl. Terrible customer.'],
    ['Tomo', 'She ordered two rings and a bell. I delivered two rings and a bell. That is a lie. I delivered one ring. There was nobody there to collect the other.'],
    ['Tomo', 'He had gone round by sea to buy her a dress. Quicker by sea, he said. I sold him the boat.'],
    ['Vey', 'He is not lying. That is unsettling.'],
    ['Tomo', 'Here is the bell. Never rung. Rest by one of those road lanterns and ring it for her. She ought to hear it from somebody who is not about to hit her. No charge. I mean, forty ash. I mean, go away.'],
  ] },
  { id: 'lead-goroth', who: 'brother-ash', if: (m) => before(m) && m.n >= 1 && !m.slain.has('goroth'), do: ['trail:goroth'], script: [
    ['Brother Ash', 'You will be going to the Foundry. I should tell you that I ran away from it.'],
    ['Brother Ash', 'Goroth was my abbot. He carried the coal up himself, eleven hundred steps, because the novices had chilblains. He had the gentlest hands I ever knew. They were the size of shovels.'],
    ['Brother Ash', 'He took the light inside him to keep his city warm. I felt it on my face from forty miles off. I remember thinking, oh, that is nice.'],
    ['Brother Ash', 'His monks went down into the old places when it was over, and did not come up. Put one of those places to rest, any of them. Then go and tell him they are not cold any more.'],
  ] },
  { id: 'lead-shiora', who: 'maren', if: (m) => before(m) && m.n >= 2 && !m.slain.has('shiora'), do: ['trail:shiora'], script: [
    ['Maren', 'The cathedral. You have been there. You will not remember it.'],
    ['Maren', 'Your sister sang for that woman, two winters. Second row. Shiora used to walk her home, because the road was bad and the girl would not wear a proper coat.'],
    ['Vey', 'Interesting. You have a sister. How interesting.'],
    ['Maren', 'She cannot stand quiet. So give her some. Put down four of them without one of them laying a hand on you. No shouting, no clanging. I want her to hear you coming and hear nothing at all.'],
  ] },
  { id: 'lead-nihil', who: 'brother-ash', if: (m) => before(m) && m.n >= 3 && !m.slain.has('nihil'), do: ['trail:nihil'], script: [
    ['Brother Ash', 'There was a king who wanted to be forgotten. He sent for monks to help him do it. We were to sit with him, and look at him, and forget him.'],
    ['Brother Ash', 'I was the only one who managed it. I had to keep looking the whole time. That is what happened to my eyes.'],
    ['Brother Ash', 'I do not regret the eyes. I regret that it worked.'],
    ['Brother Ash', 'He missed some of it. People wrote things down. Find three things that anybody left behind, anywhere, and read them. Go to him with your head full of names.'],
  ] },

  // --- After each shard -------------------------------------------------
  { id: 'maren-1', who: 'maren', if: (m) => before(m) && m.n >= 1, script: [
    ['Maren', 'I saw it crack. I was hammering, and I had a shadow. I have not had a shadow in ninety-nine days.'],
    ['Maren', 'I made you a second grave, by the way. In case. You can stop looking at me like that, it is good practice.'],
  ] },
  { id: 'tomo-1', who: 'tomo', if: (m) => before(m) && m.n >= 1, script: [
    ['Tomo', 'One down! I never doubted you. I bet against you, but only a little, and only to be polite.'],
  ] },
  { id: 'ash-1', who: 'brother-ash', if: (m) => before(m) && m.n >= 1, script: [
    ['Brother Ash', 'It is a little warmer on the left side of my face. Thank you.'],
    { ask: ['Brother Ash', 'When he died, did the thing in your chest get louder, or quieter?'], options: [
      { say: 'Louder.', flag: 'ash-warned', then: [['Brother Ash', 'Then ask yourself where the light is going, child. It has to go through you to get to the sky.'], ['Vey', 'He is a very tiring old man.']] },
      { say: 'I did not notice.', then: [['Brother Ash', 'No. It would prefer that.']] },
    ] },
  ] },
  { id: 'maren-2', who: 'maren', if: (m) => before(m) && m.n >= 2, script: [
    ['Maren', 'You are standing straighter.'],
    { ask: ['Maren', 'You are humming, too. You never could hum. She was the one who hummed.'], options: [
      { say: 'Who was?', then: [['Maren', '...Ask the lanterns. I promised her I would keep my mouth shut, and it is killing me.']] },
      { say: 'It is not me humming.', flag: 'maren-knows', then: [['Maren', 'No. I did not think it was.']] },
    ] },
  ] },
  { id: 'tomo-2', who: 'tomo', if: (m) => before(m) && m.n >= 2, script: [
    ['Tomo', 'Two! Prices go up tomorrow. That is not a lie, it is just that there is no tomorrow. So they stay the same.'],
    { when: (m) => m.has('tomo-slip'), then: [['Tomo', 'You asked if we had met. I have been thinking about it. I have decided to keep lying to you.']] },
  ] },
  { id: 'ash-3', who: 'brother-ash', if: (m) => before(m) && m.n >= 3, script: [
    ['Brother Ash', 'Three. I can hear the sky creak at night. Like a door somebody is leaning on.'],
    ['Brother Ash', 'I have wondered who shut it. And I have wondered who opened it. It took me far too long to see that those were different questions.'],
  ] },
  { id: 'maren-3', who: 'maren', if: (m) => before(m) && m.n >= 3, script: [
    ['Maren', 'Do you eat? I have not seen you eat. I made soup, out of habit. For three.'],
    ['Maren', 'Take it anyway. Hold the bowl. It is the holding that does you good.'],
  ] },
  { id: 'tomo-4', who: 'tomo', if: (m) => before(m) && m.n >= 4, script: [
    ['Tomo', 'Four.'],
    ['Tomo', 'You know, I sold a candle once. Black one. It burned downwards. I told the customer exactly what it cost.'],
    ['Tomo', 'Forget I said that. It is a lie. Look, rope.'],
  ] },
  { id: 'maren-4', who: 'maren', if: (m) => before(m) && m.n >= 4, script: [
    ['Maren', 'One more. And then what? What happens to you, when the lights come back on?'],
    { ask: ['Maren', 'I only ask because I would need to know how deep.'], options: [
      { say: 'I stay.', then: [['Maren', 'Good. Good. I will clear out the back room. It is full of swords.']] },
      { say: 'I do not think I do.', flag: 'maren-braced', then: [['Maren', 'No.'], ['Maren', 'It is raining again. Go on, get out.']] },
    ] },
  ] },
  { id: 'ash-4', who: 'brother-ash', if: (m) => before(m) && m.n >= 4, script: [
    ['Brother Ash', 'I was rude to you when you came. I said there were two of you, as though that were your fault.'],
    ['Brother Ash', 'Whatever you did, child, you carried the oil up that hill every cold night for six years. I would like that written down somewhere.'],
  ] },

  // --- After the truth --------------------------------------------------
  { id: 'maren-turn', who: 'maren', if: (m) => turned(m) && !over(m), script: [
    ['Maren', 'I knew. Not all of it. I knew you had gone up that hill, and I knew what you looked like when you came down.'],
    { ask: ['Maren', 'I ought to hit you with something.'], options: [
      { say: 'You should.', then: [['Maren', 'I am sixty-eight. I would only hurt my wrist. Give me the sword.']] },
      { say: 'Why did you bury me?', then: [['Maren', 'Because she was already there, and I thought you would want to be next to her.'], ['Maren', 'Give me the sword.']] },
    ] },
    ['Maren', 'There. That is the best edge I have ever put on anything. I would like it back. I would like you to be the one who brings it.'],
  ], do: ['gift:maren'] },
  { id: 'tomo-turn', who: 'tomo', if: (m) => turned(m) && !over(m), do: ['gift:tomo'], script: [
    ['Tomo', 'You want to shout at me. People do. Usually about rope.'],
    ['Tomo', 'You came at night. You put her scarf on the counter to pay with. I said no, that is not the price. I said the price out loud, twice. You said, is that all?'],
    ['Tomo', 'I have worn this ever since. It is a stupid mask. You can see right through it.'],
    { ask: ['Tomo', 'Take these. For the Meridian.'], options: [
      { say: 'How much?', then: [['Tomo', 'Nothing.'], ['Tomo', 'And you know I never lie about that.']] },
      { say: 'I do not want anything from you.', then: [['Tomo', 'I know. It is free. I have never said that word before, it feels like being sick. Take them.']] },
    ] },
  ] },
  { id: 'ash-turn', who: 'brother-ash', if: (m) => turned(m) && !over(m), do: ['gift:ash'], script: [
    { when: (m) => m.has('ash-lied'), then: [['Brother Ash', 'You told me it did not speak. I knew. I should have said so louder. That is mine to carry, not yours.']], otherwise: [['Brother Ash', 'There is only one of you again. I had forgotten how quietly you stand.']] },
    ['Brother Ash', 'It will wear your face. It will use your hands. But it has never been tired, and never been sorry, and never carried anything heavy up a hill for somebody else.'],
    ['Brother Ash', 'So it does not know your best tricks.'],
    ['Brother Ash', 'I should like to hear one morning before I die. They have a sound. People forget.'],
  ] },
  { id: 'maren-dawn', who: 'maren', if: (m) => m.has('dawn-done'), script: [
    ['Maren', 'No.'],
    ['Maren', 'I dug that one even deeper.'],
    ['Maren', 'You are terrible at this. Do you know that? You have one job. ...Sit down. There is soup. There is so much soup.'],
  ] },
  { id: 'tomo-dawn', who: 'tomo', if: (m) => m.has('dawn-done'), script: [
    ['Tomo', 'You are not here. I am not surprised. I did not cry, and this is not a discount.'],
  ] },
  { id: 'ash-dawn', who: 'brother-ash', if: (m) => m.has('dawn-done'), script: [
    ['Brother Ash', 'It sounds like bread. Morning. I had been trying to think what it was like. It sounds like somebody else is already up, and there is bread.'],
  ] },
];

/** Said when there is nothing new. Chosen by how far things have come. */
export const IDLE: Record<Exclude<NpcId, 'iori'>, (m: Memory) => readonly string[]> = {
  maren: (m) => m.has('dawn-done') ? ['The light gets in my eyes when I work. I am not complaining. I am never going to complain about that.', 'You could fix the fence, if you are going to keep being alive.']
    : turned(m) ? ['Go on. Before I think of a reason.', 'I left the lid off yours. Seemed optimistic, one way or the other.']
      : m.n >= 3 ? ['Three meals, one mouth. I will learn.', 'Iron rings different now. Higher. As if it can see where the hammer is.', 'You used to come back tired. I liked that better.']
        : m.n >= 1 ? ['You are late. You are never on time and you are always late, that is what being dead is.', 'Mind the blade. It is sharper than you are.', 'I stopped counting graves at forty. Then I started again, because somebody ought to.']
          : ['Kagerou first. Then we will see if I have to dig.', 'The dead come up the road most nights. I know most of their names. It does not slow my arm.', 'If it is the handle again, you are holding it wrong.'],
  tomo: (m) => m.has('dawn-done') ? ['Half price, today only. It is always going to be today only, now. That is how days work!', 'My name really is Tomo. That one was true. I was saving it.']
    : turned(m) ? ['I will be here. That is not a lie. I checked it twice.', 'If you lose, I am going to be so annoyed about the rope.']
      : m.n >= 3 ? ['Business is excellent. Nobody has come in for a week.', 'I am not worried about you. This is just how my hands are.', 'Everything here fell off a cart. I was driving the cart.']
        : ['This belonged to a duke. That is a lie, but he was a very tall man.', 'I have never cheated anyone who deserved it.', 'The mask? What mask?', 'No refunds. No returns. You being the exception.'],
  'brother-ash': (m) => m.has('dawn-done') ? ['The left side and the right side. Both warm.', 'I am not praying. I am only sitting. It turns out they were the same thing.']
    : turned(m) ? ['I will sit with your sister while you are gone. We do not say much. It is very good company.', 'Do not fight it because you are angry. It eats that.']
      : m.n >= 3 ? ['It is learning how you breathe. I can hear it practising.', 'The altar flinched when you came in. I pretended not to notice, for its sake.', 'There were two footsteps when you woke. There are two now. But they are in time with each other.']
        : ['Mind the third step. It has been loose since I could see it.', 'I keep the candles for the ones who will not come back. It is a large order.', 'Do not feed it when it says please.'],
};

/** Vey answers when you talk to somebody after the fifth court but before going home. */

/** Iori speaks at the road lanterns, one meeting at a time. */
export const IORI: readonly { id: string; if: (m: Memory) => boolean; script: Script }[] = [
  { id: 'iori-1', if: before, script: [
    ['', 'Somebody is sitting on the far side of the flame. She is not casting a shadow. Neither are you, to be fair.'],
    ['Iori', 'You got tall.'],
    ['Iori', 'That was a joke. You are exactly the same. You are exactly, exactly the same.'],
    { ask: ['Iori', 'Do you know who I am?'], options: [
      { say: 'Iori.', flag: 'iori-known', then: [['Iori', 'Oh.'], ['Iori', 'I had a whole speech for if you said no. I can put it away now.']] },
      { say: 'No. I am sorry.', then: [['Iori', 'That is all right. I am your sister. You will get there, I am in no hurry. I am dead.']] },
      { say: 'How did you die?', flag: 'iori-asked', then: [['Iori', 'Badly timed question! Ask me something else.'], ['Vey', 'Yes. Do ask her something else.']] },
    ] },
    ['Iori', 'Is it nice to you? The one in there?'],
    ['Vey', 'I am always nice.'],
    ['Iori', 'I was not talking to you.'],
  ] },
  { id: 'iori-2', if: (m) => before(m) && m.n >= 1, script: [
    ['Iori', 'I felt that one go. He was so tired, the swordsman. All of them are so tired.'],
    ['Iori', 'Do you remember the road lamp? The one past the bridge. It went out every single night.'],
    ['Iori', 'And I would say, somebody should go and light it. And you would say...'],
    { ask: ['Iori', 'Go on. What did you always say?'], options: [
      { say: 'I will do it tomorrow.', flag: 'iori-tomorrow', then: [['Iori', 'I will do it tomorrow! Yes. In that exact voice.']] },
      { say: 'I do not remember.', then: [['Iori', 'Tomorrow. You always said tomorrow.']] },
    ] },
    ['Iori', 'It is fine. It was a very boring lamp.'],
  ] },
  { id: 'iori-3', if: (m) => before(m) && m.n >= 2, script: [
    ['Iori', 'They will all tell you they were tricked. They were, a bit.'],
    ['Iori', 'But something asked them a question on the worst night of their lives, and every one of them said yes.'],
    ['Iori', 'I am not cross with them. If you ask on the right night, everybody says yes.'],
    ['Vey', 'She is very wise, for somebody who went out without a coat.'],
    ['Iori', '...I never told you about the coat.'],
  ] },
  { id: 'iori-4', if: (m) => before(m) && m.n >= 3, script: [
    { ask: ['Iori', 'If I told you to stop, would you?'], options: [
      { say: 'Yes.', flag: 'iori-stop', then: [['Iori', 'Then I will not say it. It would not be fair. There are people who need the light, and I like them.']] },
      { say: 'Not until I bring you back.', flag: 'iori-promise', then: [['Iori', 'Oh.'], ['Iori', 'Oh, you really are exactly the same.']] },
    ] },
    ['Iori', 'Sit for a minute. You do not have to say anything. We used to do this. You would sharpen that knife and I would hum, and Maren would shout at us about the candles.'],
    ['', 'You sit. After a while you notice that Vey has not said a word.'],
  ] },
  { id: 'iori-5', if: (m) => before(m) && m.n >= 4, script: [
    ['Iori', 'It was the lamp, you know.'],
    ['Iori', 'It was icy, and it was nobody\'s fault. I am saying that part first because you never let me say it.'],
    ['Iori', 'You were asleep on the table. You had carried the oil all week. So I thought, I will just go and do it. It is only one lamp.'],
    { ask: ['Iori', 'I got it lit, though.'], options: [
      { say: 'I should have gone.', then: [['Iori', 'You should have worn a better scarf, too. We should all have done a lot of things. You were tired. That is not a crime.']] },
      { say: 'Say nothing.', then: [['Iori', 'I know. Me too.']] },
    ] },
    ['Iori', 'One more, and then you will know the rest. Please remember that I said it was nobody\'s fault.'],
  ] },
];
