import type { SovereignId } from '../../core/contract';
import type { Script, Say } from '../types';

/** Everyone around the lantern, after the fifth. */
export const TURN: Script = [
  ['Maren', 'You did it. It is so bright. Come here, let me look at you. Why is nobody cheering?'],
  ['Brother Ash', 'Because it is still in there.'],
  ['Vey', 'Rude.'],
  ['Iori', 'Tell them, Vey. Or I will.'],
  ['Vey', 'And we were having such a nice time.'],
  ['Vey', 'All right. Ninety-nine days before we met, somebody walked up the hill behind this lantern, with a black candle and a receipt from a fox.'],
  ['Tomo', 'I told them the price. I never lie about the price.'],
  { ask: ['Brother Ash', 'What was the price, Tomo?'], options: [
    { say: 'Say it.', then: [['Tomo', 'Every tomorrow there was.']] },
    { say: 'I remember the price.', flag: 'remembered', then: [['', 'Nobody in the room breathes. Some of you were not going to anyway.'], ['Tomo', 'Every tomorrow there was.']] },
  ] },
];

/** The hill. Played over darkness. */
export const HILL: Script = [
  ['', 'Snow on the hill. A candle that burns downwards.'],
  ['', 'In the yard below, a small lamp is still lit. They carried it in with her, in the night.'],
  ['Vey', 'What would you pay?'],
  ['You', 'All of it. Take tomorrow. Take every one there is. Just give her back.'],
  ['', 'And the sun went out, like an eye closing.'],
  ['Iori', 'Nobody stole it. You opened the sky, and you paid with it.'],
  ['Vey', 'I took the first bite. But it was too much, even for me. So I passed the rest around. Five sad people, five shards.'],
  ['Vey', 'Three of them had said yes to me years ago. The swordsman, the bride, the king. It leaves a hole, and I know where I left every one.'],
  ['Vey', 'The other two came after you. An abbot whose city was freezing in the dark. A conductor who had lost a girl from the second row. So those two are a little bit yours.'],
  ['Vey', 'And then you and I spent such a lovely while collecting them.'],
  ['Vey', 'You counted the Sovereigns. Everybody counts five. Nobody ever counts the mouth that did the asking.'],
  { ask: ['Vey', 'You are angry. You are allowed to be. Say something.'], options: [
    { say: 'You used me.', flag: 'turn-used', then: [['Vey', 'Yes. And I liked it. I liked you. Both of those are true, and the second one was not in the plan.']] },
    { say: 'You promised to bring her back.', flag: 'turn-promise', then: [['Vey', 'I did bring her back. Look at her. You never said warm.']] },
    { say: 'I said tomorrow. I always said tomorrow.', flag: 'turn-tomorrow', then: [['Vey', '...'], ['Vey', 'Yes. That is why it tasted of you.']] },
  ] },
];

export const PARTING: Script = [
  ['Maren', 'You came back down with a hole in you. You said sorry, and then you fell over. I have waited a long time to ask what for.'],
  ['Maren', 'That lamp of hers was still burning when we carried her in. I hung it up over the yard. It has never gone out. You have been living under it.'],
  ['Vey', 'I am nearly full. One sixth to go, and I have been sitting in it this whole time. It is the part with you in.'],
  ['Vey', 'I have left the fire on for you. You would fall over without it, and then who would I talk to?'],
  ['Vey', 'Keep the rites. I mean it. Nobody has ever fought me before, they only ever said yes. I should like to know what it feels like.'],
  ['Vey', 'Come to the Black Meridian. I will wear something nice.'],
  ['', 'Something steps out of your chest. It has your face, and it is smiling with it.'],
  ['Iori', 'It is going to look like you. That is the worst part. You will want to hit it much too hard.'],
];

export const MERIDIAN_APPROACH: readonly Say[] = [
  ['Vey', 'You came. I knew you would. You have never once been able to leave a thing alone.'],
  ['Vey', 'I put the lamps out so that you would not have to see my face. Your face. We will sort out whose it is.'],
];

/** Vey says these while losing. Lines depend on what was said in the grave. */
export const VEY_PHASE: Record<number, Script> = {
  2: [
    { when: (m) => m.has('vey-thanked'), then: [['Vey', 'You said thank you. In the box. Nobody ever had. I still think about it.']], otherwise: [{ when: (m) => m.has('vey-out'), then: [['Vey', 'You told me to get out, that first night. Best advice you ever gave.']], otherwise: [['Vey', 'You asked me who I was. Nobody ever asks. They only ask how much.']] }] },
  ],
  3: [['Vey', 'Say yes. Just once more. I would be so good to you.']],
};
/** The shown-mercy return the favour. */
export const MERCY_AID: Record<Exclude<SovereignId, 'vey'>, string> = {
  kagerou: 'Behind you. I am looking, this time.', raijuna: 'I do. I do. Get up, I do.', goroth: 'Here, little one. This much is warm, and no more.', shiora: 'From the top. I will come in under you.', nihil: 'I have your name safe. Here. Take it back.',
};

/** After the last blow. The final question sets everything that follows. */
export const LAST: Script = [
  ['Vey', 'Ow.'],
  ['Vey', 'I taught you that one.'],
  ['Vey', 'I was never hungry for the light, you know. I only wanted to see what you all kept getting up for.'],
  ['Vey', 'It was each other. It was breakfast. Honestly. It was ridiculous.'],
  { when: (m) => m.has('vey-thanked'), then: [['Vey', 'Thank you. There, I said it back. You were right, it is quite nice.']] },
  ['', 'It lies down in your shadow and is quiet. In your hands is the whole of the sun. It is much smaller than you thought.'],
  { when: (m) => m.mercies.length >= 3, then: [['', 'You can feel the others in it. They are not pulling away from you.']] },
  { when: (m) => m.has('iori-promise'), then: [['Iori', 'You said not until you had brought me back. I need you to hear me now. You cannot. It was a lovely thing to want.']] },
];
export const CHOICE: Script = [
  { ask: ['Iori', 'There is only one chest it has ever fitted into. So you have to say what happens to it.'], options: [
    { say: 'Give it back to the sky.', then: [
      ['Iori', 'You know what that means. The flame is all that is holding you up.'],
      { ask: ['Iori', 'You could wait. You could do it later. Nobody would blame you.'], options: [
        { say: 'I said tomorrow. This is tomorrow.', do: 'end:dawn', then: [['Iori', '...'], ['Iori', 'Come on, then. I will walk with you. It is not far.']] },
        { say: 'Let me think.', do: 'choose-again' },
      ] },
    ] },
    { say: 'Keep it.', then: [
      ['Vey', 'Oh. Oh, you are going to say yes.'],
      { ask: ['Iori', 'Please look at me while you do it.'], options: [
        { say: 'Swallow the sun.', do: 'end:eclipse', then: [['', 'You look at her. You do it anyway.'], ['', 'It goes down easily. It has been there before.']] },
        { say: 'Let me think.', do: 'choose-again' },
      ] },
    ] },
  ] },
];

// --- Dawn ---------------------------------------------------------------

export const DAWN_GOODBYES: Record<'maren' | 'tomo' | 'brother-ash' | 'iori', Script> = {
  maren: [
    ['Maren', 'I left the lid off.'],
    { when: (m) => m.has('maren-braced'), then: [['Maren', 'You told me, before the last one. I went and cleared out the back room anyway. I do not know why. It is a very clean room.']], otherwise: [['Maren', 'I cleared out the back room for you. It does not matter. It needed doing.']] },
    { ask: ['Maren', 'Is there anything you want on the stone?'], options: [
      { say: '"Late."', then: [['Maren', 'Hah.'], ['Maren', 'Yes. All right. I will carve it small.']] },
      { say: 'Just my name.', then: [['Maren', 'It is a good name. I never told you I liked it.']] },
      { say: '"It was raining."', if: (m) => m.has('maren-rain'), then: [['Maren', '...Get in the ground, you horrible child, before I change my mind.']] },
    ] },
  ],
  tomo: [['Tomo', 'I am not upset. I was never fond of you. I have not got a single thing in my eye, behind this mask, which is a very good mask.'], ['Tomo', 'Safe journey. That one is true.']],
  'brother-ash': [['Brother Ash', 'I can feel it on my hands already. It is coming up through the ground where you walk.'], ['Brother Ash', 'I had it written down, you know. About the oil, and the hill, and the six years. Somebody will read it.']],
  iori: [['Iori', 'I am not going to say anything clever.'], ['Iori', 'Budge up when you get there. You always took the whole bed.']],
};
export const DAWN: Script = [
  ['', 'Maren fills it in herself. She will not let anybody help.'],
  { when: (m) => m.has('gift:tomo'), then: [['', 'Tomo leaves the mask on the stone. Nobody had known how young he was.']], otherwise: [['', 'Tomo stands well back, and holds his hat, and for once does not say anything at all.']] },
  ['', 'Brother Ash sits outside with his face turned up. He stays there all morning. It is the first one there has been.'],
  { when: (m) => m.mercies.length >= 3, then: [['', 'On the hill, for as long as it takes the light to cross it, a few people stand in the grass. A swordsman. A bride. They are looking the right way. Then there is only grass.']] },
  ['', 'And down on the road past the bridge, a small lamp goes out. Not because of the wind. It is only that nobody needs it now.'],
  ['Iori', 'Morning.'],
  ['You', '...Morning.'],
];

// --- Eclipse ------------------------------------------------------------

/** What they left when they went. */
export const LEFT_BEHIND: readonly { npc: 'maren' | 'tomo' | 'brother-ash'; prompt: string; script: Script }[] = [
  { npc: 'maren', prompt: 'Look at the hammer', script: [['', 'She left the hammer. She would never leave the hammer. There is no note.'], ['', 'Two shovels are missing from the wall.']] },
  { npc: 'tomo', prompt: 'Look at the mask', script: [['', 'A fox mask, with a price tag tied to it.'], ['', '"Everything."']] },
  { npc: 'brother-ash', prompt: 'Look at the candles', script: [['', 'He lit one for each person who would not be coming back. He must have started early this morning.'], ['', 'There is one with your name on. It is still burning.']] },
];
export const ECLIPSE: Script = [
  ['', 'You put it out the way she would have. Gently, with two fingers.'],
  ['Iori', 'I lit that so that you could find the way home.'],
  ['', 'She does not say it angrily. She says it like somebody putting down a heavy bag.'],
  ['', 'Then you are the only light there is. Everything that is left in the dark turns round to look at you, and kneels.'],
  { when: (m) => m.mercies.length >= 3, then: [['', 'In your chest, five voices are asking to be let out. You told each of them something kind, once. You find that you remember every word.']] },
  ['', 'You rule all of it. It is very large. It is very quiet.'],
  ['', 'One night, a long way off, somebody climbs a hill with a candle. They are crying. They say a name.'],
  ['You', 'What would you pay?'],
];

/** Stands in for Vey once it has gone. */
export const HOLLOW_CHEST = 'It is very quiet in your chest.';
