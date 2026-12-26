import type { SovereignId } from '../../core/contract';
import type { Reward, Say, Script, Tally } from '../types';

export type CourtId = Exclude<SovereignId, 'vey'>;
interface Court {
  hunt: { detail: string; notes: readonly string[] };
  /** Something to do first, given by whoever knew them. */
  trail: { title: string; detail: string; tally: Tally; goal: number; note: string; done: Say; reward: Reward };
  /** Spoken while walking up to the court. `prepared` is added if the trail was finished. */
  approach: readonly Say[]; prepared: Say;
  /** What the shard still remembers once the fight is over. */
  shard: Script;
}

export const COURTS: Record<CourtId, Court> = {
  kagerou: {
    hunt: { detail: 'Find Kagerou, the Thousandth Cut, and take his shard', notes: [
      'A duelist in a cracked white mask. He killed nine hundred and ninety-nine people to protect one.', 'Maren says he fights fair, which makes him the place to start.'] },
    trail: { title: 'His language', detail: 'Parry three attacks', tally: 'parry', goal: 3, note: 'Maren says he respects one thing only: a blade turned aside, face to face. Raise your guard just before the hit lands.',
      done: ['Vey', 'There. You speak sword now. With an accent, but he will be flattered.'], reward: { xp: 60, ash: 80, items: [['ember-flask', 1]] } },
    approach: [['Vey', 'All those swords. One for everyone he put in the ground. He planted them himself, handle up, so they could reach.'], ['Vey', 'There is an empty space in the middle. Do not stand in it. It is not for you.']],
    prepared: ['Vey', 'He counts under his breath. When he stops counting, that is when to be somewhere else.'],
    shard: [
      ['', 'The shard is warm. There is still somebody in it.'],
      ['Kagerou', 'Ah. So that is what it feels like from this side.'],
      ['Kagerou', 'Nine hundred and ninety-nine. Every one of them was coming for her. I was so fast, by the end, that I had stopped needing to look.'],
      ['Kagerou', 'The last one came up behind me in the dark. Quietly. I did not turn round.'],
      ['Kagerou', 'She was bringing me my dinner.'],
      { ask: ['Kagerou', 'You crossed blades with me. Tell me honestly. Was I any good?'], options: [
        { say: 'You were the best I have ever seen.', flag: 'mercy:kagerou', then: [['Kagerou', 'Then it was a waste of the best. Yes. That is worse, and it is true. Thank you.']] },
        { say: 'Good men look.', flag: 'cold:kagerou', then: [['Kagerou', 'Yes.'], ['Kagerou', 'That is the whole of it. I have been trying to say it in fewer words.']] },
      ] },
      ['Kagerou', 'I know that voice you carry. It asked me what I would pay to keep her safe.'],
      ['Vey', 'He is raving. It is the blood loss.'],
      ['Kagerou', 'Ask it how it knew your name.'],
    ],
  },
  raijuna: {
    hunt: { detail: 'Climb to Raijuna, Bride of the Storm, and take her shard', notes: [
      'She waits at a broken shrine on a spire, dressed for a wedding. The storm over her has not moved in four years.', 'The groom had gone round by sea.'] },
    trail: { title: 'One bell, never rung', detail: 'Rest at a road lantern and ring the wedding bell', tally: 'shrine', goal: 1, note: 'Tomo had the bell all along. Rest at any lantern on the road and ring it for her.',
      done: ['Vey', 'Hear that? Up on the spire. The thunder missed a beat.'], reward: { xp: 90, ash: 120, items: [['storm-glass', 3], ['dread-vial', 1]] } },
    approach: [['Vey', 'Look at the clouds. They are not moving. She is holding them there by the hem.'], ['Vey', 'Four years with her arms up. And people say romance is dead. Well. In this case.']],
    prepared: ['Vey', 'She heard the bell. She will look at the door before every big one. Use that.'],
    shard: [
      ['', 'The shard hums, like a wire in the wind.'],
      ['Raijuna', 'Is it him? Is he here?'],
      ['Raijuna', 'He said he would come when the storm stopped. So I stopped it. I held it still, up here, so that he could find the road.'],
      ['Raijuna', 'It was the storm that had his boat, was it not.'],
      ['', 'It is not really a question.'],
      ['Raijuna', 'Four years. I have been holding it in place for four years. I think I have been holding it on top of him.'],
      { ask: ['Raijuna', 'This is foolish. Would you say it? Just so that somebody has.'], options: [
        { say: 'I do.', flag: 'mercy:raijuna', then: [['Raijuna', 'Oh.'], ['Raijuna', 'Oh, that is a nice voice to hear it in.']] },
        { say: 'He is not coming.', flag: 'cold:raijuna', then: [['Raijuna', 'No. Thank you. Everyone else kept saying soon.']] },
      ] },
      ['Raijuna', 'There was a guest nobody had invited. It sat in his chair. It was so kind to me. It had no face, so I gave it one.'],
      ['Raijuna', 'Do not do that.'],
      ['Vey', 'Weddings. Everybody gets so emotional.'],
    ],
  },
  goroth: {
    hunt: { detail: 'Go down to Goroth, the Furnace Saint, and take his shard', notes: [
      'An abbot who took the light inside himself so that his city would not freeze.', 'It did not freeze.'] },
    trail: { title: 'They are not cold now', detail: 'Lay a dungeon to rest', tally: 'dungeon', goal: 1, note: 'His monks went down into the old places afterwards and did not come up. Brother Ash asks you to put one of those places to rest before you face him.',
      done: ['Vey', 'All quiet down there. I counted forty pairs of sandals by the door. Do not tell the monk the number.'], reward: { xp: 140, ash: 180, items: [['ember-core', 3], ['ember-flask', 1]] } },
    approach: [['Vey', 'Can you smell that? Bread and hot iron. This was a city. It had a very good bakery.'], ['Vey', 'He will apologise when he hits you. He means it, too. It does not help.']],
    prepared: ['Vey', 'When you tell him they are at peace, he will slow down to listen. He always listens. That is what was wrong with him.'],
    shard: [
      ['', 'The shard is hot enough to hurt. You hold on to it.'],
      ['Goroth', 'Is it warm? Where they are?'],
      ['Goroth', 'The sun went, and the winter stayed. The children\'s hands went blue. I had the only fire for forty miles, so I made it bigger.'],
      ['Goroth', 'And they were warm. For one whole night every one of them was warm. I went from door to door, and I checked.'],
      ['Goroth', 'In the morning there were no doors.'],
      { ask: ['Goroth', 'Little one. Would you put your hand here, on the iron? It is only that nobody has stood close for such a long time.'], options: [
        { say: 'Put your hand on the iron.', flag: 'mercy:goroth', then: [['', 'It burns. You leave it there.'], ['Goroth', 'There. Oh, but you are cold. I am sorry. I never could tell who was cold.']] },
        { say: 'Keep your hand to yourself.', flag: 'cold:goroth', then: [['Goroth', 'Sensible. You will live longer than the kind ones. I made certain of that.']] },
      ] },
      ['Goroth', 'The voice told me that fire is only love with the door left open.'],
      ['Vey', 'That was a good line, though.'],
      ['', 'It takes Vey a moment to notice what it has said.'],
    ],
  },
  shiora: {
    hunt: { detail: 'Silence Shiora, Conductor of the Pale Choir, and take her shard', notes: [
      'She conducts in a frozen cathedral. Nobody in the choir has breathed since winter, and they have not missed a note.', 'Your sister used to sing there.'] },
    trail: { title: 'A rest of four bars', detail: 'Kill four enemies in a row without being hit', tally: 'clean', goal: 4, note: 'Maren wants her to hear you coming, and hear nothing. Any blow that lands on you starts the count again.',
      done: ['Vey', 'Four of them, and not one sound out of you. I have goosebumps. I have borrowed yours.'], reward: { xp: 190, ash: 240, items: [['frost-tear', 3], ['dread-vial', 1]] } },
    approach: [['Vey', 'Do you hear it? One chord. It has been the same chord since winter.'], ['Vey', 'You are walking in time with it. Stop that. It is not a compliment.']],
    prepared: ['Vey', 'She is conducting you as well. Come in off the beat. She cannot bear it.'],
    shard: [
      ['', 'The shard is cold, and for once there is no sound at all.'],
      ['Shiora', 'Stop. Stop. From the top.'],
      ['Shiora', '...No. No, leave it. Listen to that.'],
      ['Shiora', 'Nothing. Not one note. I was so afraid of it, and it is only quiet.'],
      ['Shiora', 'There was a girl in the second row, with a lily in her hair. She hummed when she thought no one could hear. One winter she stopped coming, and after that every silence had her shape. So I did not let the others stop.'],
      { ask: ['Shiora', 'She was always humming the same tune. I never found out how it ended.'], options: [
        { say: 'Hum the rest of it.', flag: 'mercy:shiora', then: [['', 'You did not know that you knew it.'], ['Shiora', 'Oh. It resolves. Of course it does.']] },
        { say: 'Nobody knows how it ended.', flag: 'cold:shiora', then: [['Shiora', 'No. I suppose they do not.'], ['Vey', 'You did, though. I felt you know it.']] },
      ] },
      ['Shiora', 'I scored the last piece for five voices. When I listened back there was always a sixth, humming underneath.'],
      ['Vey', 'What? I have a nice voice.'],
    ],
  },
  nihil: {
    hunt: { detail: 'Find Nihil, the King Who Is Not There, and take the shard', notes: [
      'A king who gave up his name to end a war. It worked. Then it went on working.', 'Nobody remembers what he looked like, least of all him.'] },
    trail: { title: 'A head full of names', detail: 'Read three things that people left behind', tally: 'lore', goal: 3, note: 'Brother Ash says the king missed some of it. People write things down. Look in camps, graveyards and dungeons.',
      done: ['Vey', 'So many names. You are full of other people. It is getting crowded in here.'], reward: { xp: 240, ash: 300, items: [['void-silk', 3], ['ember-flask', 1]] } },
    approach: [['Vey', 'The hall is upside down. He thought that if nobody could find the floor, nobody would kneel.'], ['Vey', 'I would rather not go in. That is not a joke. I do not have one.']],
    prepared: ['Vey', 'Say the names out loud when it gets heavy. He lets go of anything that has one.'],
    shard: [
      ['', 'The shard weighs nothing. When you look straight at it, it is not there.'],
      ['Nihil', 'We are... one moment. There was a word for what we are.'],
      ['Nihil', 'The war was about a name. Whose name would be on the gate. My people were eating the bark off trees, for a name. So I took mine down.'],
      ['Nihil', 'Off the gate, and off the coins, and out of the songs. Then off my children, who had it too.'],
      ['Nihil', 'It was very peaceful. Nobody came to dinner. Nobody knew whose house it was.'],
      { ask: ['Nihil', 'Before I go, would you lend me one? Any name at all. I will give it straight back.'], options: [
        { say: 'Take mine.', flag: 'mercy:nihil', then: [['', 'You tell him your name.'], ['Nihil', 'That is a good one. It sounds like somebody being called in for supper.'], ['Nihil', 'Here. Hold on to it. Do not let that thing have it too.']] },
        { say: 'Kings do not borrow.', flag: 'cold:nihil', then: [['Nihil', 'No. It is true, we never do give things back.']] },
      ] },
      ['Nihil', 'I gave the voice my name, and it gave me quiet. What did you give it?'],
      ['Vey', 'Can we go? I should like to go.'],
    ],
  },
};
export const COURT_IDS = Object.keys(COURTS) as CourtId[];

/** Said after the shard goes back, by how many have. */
export const COUNTED: Record<number, { title: string; subtitle: string; say: readonly Say[] }> = {
  1: { title: 'The first shard', subtitle: 'The sky remembers a little', say: [['Vey', 'One. Look up. See it crack? That is us. We did that.']] },
  2: { title: 'The second shard', subtitle: 'Shadows, for the first time in ninety-nine days', say: [['Vey', 'Two. I can taste colours again. You must be so proud of me. Of us. I said us.']] },
  3: { title: 'The third shard', subtitle: 'The dark takes a step back', say: [['Vey', 'Three. You are getting easier to wear.'], ['Vey', 'Walk with. Easier to walk with.']] },
  4: { title: 'The fourth shard', subtitle: 'Somewhere, a bird tries a note', say: [['Vey', 'Four. Do you ever think about what we will do afterwards? I do. I think about it all the time.']] },
  5: { title: 'The fifth shard', subtitle: 'Go home', say: [['Vey', 'Five.'], ['Vey', 'Can we walk back slowly? Just this once?']] },
};
