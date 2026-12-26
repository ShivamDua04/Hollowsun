import type { HumanoidLook, WeaponId } from '../../../core/contract';
import type { PartialMods } from '../../mods';

/**
 * The people who are still alive out in the dark, and who will come to live at a hearth that is good enough.
 * They have lasted ninety-nine days without the sun, mostly by hiding. None of them knows what the player did.
 */
export type FolkId = 'hesk' | 'sabi' | 'pell' | 'noa' | 'kit' | 'daro';
/** What the base must have, besides a bedroll for each of them. */
export type Need = 'workbench' | 'roof' | 'light' | 'walls' | 'quiet' | 'strongbox';
/** Where they are first met. `nth` counts dungeons cleared or road lanterns lit. */
export type Found = { at: 'dungeon'; nth: number } | { at: 'lantern'; nth: number } | { at: 'landmark' } | { at: 'errand'; quest: string };
/** Story stages for the daily lines. */
export type Stage = 'early' | 'mid' | 'late' | 'turned' | 'over';
export type Tally = 'glass' | 'sinew' | 'lily' | 'stalker' | 'chest' | 'night';
type Say = readonly [who: string, text: string];

export interface Errand { title: string; detail: string; tally: Tally; goal: number; /** Handed over, rather than counted. */ give?: string; offer: readonly Say[]; done: readonly Say[] }
export interface FolkDef {
  id: FolkId; name: string; role: string; look: HumanoidLook;
  /** Fights in a raid, with this. The rest hide. */
  brave?: WeaponId;
  found: Found; needs: readonly Need[];
  /** First meeting, and what they say about the base when it is not good enough. */
  meet: readonly Say[]; want: string; yes: string;
  lines: Record<Stage, readonly string[]>;
  hurt: string; fled: string; raid: string; held: string; red: string;
  /** What they do for the player, in one line for the handbook. */
  gift: string;
  errand: Errand;
}

export const FOLK: readonly FolkDef[] = [
  {
    id: 'hesk', name: 'Hesk', role: 'Nail-smith', brave: 'mournweight',
    look: { height: 1.82, skin: 0x9c6a4d, hair: 0x2a1c16, hairStyle: 'bald', eyes: 0xffb067, outfit: 'coat', primary: 0x3a2a24, secondary: 0x1c1418, accent: 0xff7a1f, scarf: true },
    found: { at: 'dungeon', nth: 1 }, needs: ['workbench'],
    meet: [['Hesk', 'Took your time.'], ['Hesk', 'They kept me down here to make nails. For coffins. Ninety-nine days of nails. I do not think they understood what coffins are for.'], ['Hesk', 'Hesk. I work iron. Better than this.']],
    want: 'A bed of my own and a workbench by the fire. I am not hammering on my knee.',
    yes: 'Right. I will follow the smoke.',
    lines: {
      early: ['Maren once told me my nails were too pretty. She was right.', 'Bring me iron. I will charge you less than I should.', 'That sword of yours. Who sharpened it, a goat?'],
      mid: ['You smell of somebody\'s last argument. Good iron, then.', 'The sky cracked again. I was asleep and it still woke me.'],
      late: ['Five shards. The fire burns differently. Do not ask me how. I just work here.'],
      turned: ['Something with your face walked past the wall last night. It waved. I did not wave back.', 'You talk to yourself less. I miss it, a bit.'],
      over: ['Still here. Still making nails. Different reasons now.'],
    },
    hurt: 'They got my arm. The other one still works. Give it a day.',
    fled: 'I walked to the lantern to cool off. I am cool.',
    raid: 'Get behind me. No. Get in front of me.', held: 'That is the nail in it.', red: 'Red sky. Red glass comes down with it. Bring me some.',
    gift: 'Your forge, at home. Upgrades cost 15% less ash, 25% after his errand.',
    errand: { title: 'Red iron', detail: 'Bring Hesk 3 Eclipse Glass', tally: 'glass', goal: 3, give: 'eclipse-glass',
      offer: [['Hesk', 'There is glass that falls on red nights. Hot all the way through. Bring me three and I will show you how a forge should be run.']],
      done: [['Hesk', 'Hm. Still warm. ...Yes.'], ['Hesk', 'From now on I take a quarter off. Do not tell Maren.']] },
  },
  {
    id: 'sabi', name: 'Sabi', role: 'Cook',
    look: { height: 1.66, skin: 0xd8b090, hair: 0x3a2420, hairStyle: 'bob', eyes: 0xc08050, outfit: 'kimono', primary: 0x5a3a30, secondary: 0x241a1c, accent: 0xc8102e },
    found: { at: 'lantern', nth: 2 }, needs: ['roof'],
    meet: [['Sabi', 'Oh. You are not dead. Sit down, there is soup.'], ['Sabi', 'I kept cooking for the inn. Nobody came for ninety-nine days. You are the first who has not tried to bite me.'], ['Sabi', 'I am Sabi. I cook. I would like a roof to do it under.']],
    want: 'A roof over the fire, so the ash stays out of the pot. And a bed that is not the floor.',
    yes: 'I will bring the pot. The pot comes first.',
    lines: {
      early: ['Eat something. You look like a grave somebody forgot to fill.', 'I used to cook for forty. Now it is you. You eat like forty, so it works out.'],
      mid: ['The wolves are thin this year. So is the soup.', 'You came home smelling of thunder. Wash before you eat.'],
      late: ['I put out five cups by accident. Old habit. Sit anyway.'],
      turned: ['You have stopped thanking your chest before you eat. I noticed.', 'Eat. Whatever you are going to do, do it full.'],
      over: ['There is nothing left to save the food for. So eat.'],
    },
    hurt: 'They had the pot. I had the ladle. Nobody won.',
    fled: 'I ran to the lantern. I am not proud. I took the pot.',
    raid: 'I am under the table. I am fine. Shout when it is over.', held: 'Is it over? Good. The soup is ruined. I will make more.', red: 'Red night. I am not going out. You are, by the look of you. Eat first.',
    gift: 'One meal after each rest at the hearth. It lasts ten minutes.',
    errand: { title: 'Wolf stew', detail: 'Bring Sabi 4 Beast Sinew', tally: 'sinew', goal: 4, give: 'beast-sinew',
      offer: [['Sabi', 'My mother\'s stew needs wolf. Four sinews. Do not tell me how you got them.']],
      done: [['Sabi', 'That is the smell. That is exactly the smell.'], ['Sabi', 'I can make red broth now too. It needs a piece of that red glass. Do not ask what it does to the glass.']] },
  },
  {
    id: 'pell', name: 'Pell', role: 'Herbalist',
    look: { height: 1.6, skin: 0xc8b4a0, hair: 0xe8e4dc, hairStyle: 'long', eyes: 0x9ab080, outfit: 'robe', primary: 0x3a3a2e, secondary: 0x1e1c18, accent: 0xc9b46a, cape: true },
    found: { at: 'errand', quest: 'small-lights' }, needs: ['light'],
    meet: [['Pell', 'The monk said somebody lit the road again. I walked it. My knees have opinions.'], ['Pell', 'Pell. I grow things that should not grow without a sun. Mostly out of spite.'], ['Pell', 'Your flask smells wrong. Give me a fire and some light, and it will not.']],
    want: 'Light. Three lamps at least near the fire. Plants are not fools, and nor am I. And a bed.',
    yes: 'I will take the road. It is lit now. You did that.',
    lines: {
      early: ['What? Oh. No, I heard you. I was pretending.', 'Red lilies grow on graves now. They like the company.'],
      mid: ['Ember and frost make steam. Steam makes everyone cough. Even them.', 'Drink your flask. Do not admire it.'],
      late: ['The seeds think it is spring. Somebody should tell them.'],
      turned: ['The monk is afraid of your chest. I am not. There is nothing in it now. I can tell.'],
      over: ['Now the seeds have to make up their minds.'],
    },
    hurt: 'I fell over. That was not them, that was me. Then them.',
    fled: 'I went back to the lantern for a while. Old knees, quick feet.',
    raid: 'Is that them? I cannot hear a thing. Lucky me.', held: 'Did we win? Say it louder.', red: 'Bring me back anything red. Not blood.',
    gift: 'Flasks heal 20% more while she is home. One more flask, for good, after her errand.',
    errand: { title: 'Six lilies', detail: 'Bring Pell 6 Red Spider Lilies', tally: 'lily', goal: 6, give: 'block:71',
      offer: [['Pell', 'Six red lilies. With the root. Without the root. Six.']],
      done: [['Pell', 'Good roots. These ones were angry.'], ['Pell', 'There. One more flask. You carry it. I am not.']] },
  },
  {
    id: 'noa', name: 'Noa', role: 'Scout', brave: 'widowpike',
    look: { height: 1.62, skin: 0xe0c4a8, hair: 0x1c1418, hairStyle: 'ponytail', eyes: 0xd8e0e8, outfit: 'coat', primary: 0x2a2a34, secondary: 0x141218, accent: 0x9ab4c8, scarf: true },
    found: { at: 'landmark' }, needs: ['walls'],
    meet: [['Noa', 'Stop. You are loud. They can hear you three hills off.'], ['Noa', 'I have been out here since the light went. I know where things are. I know where not to go.'], ['Noa', 'Noa. If you have walls, I would like to be behind them.']],
    want: 'Walls on every side of the fire. And a bed I can find in the dark.',
    yes: 'I know the way. I knew it before you did.',
    lines: {
      early: ['Stalkers blink. Count two, then turn around.', 'I marked a place for you. Do not go at night. Fine. Go at night.'],
      mid: ['You are getting quieter. Still loud. Quieter.'],
      late: ['The dead walk the roads now like they are looking for somebody.'],
      turned: ['I saw it at the edge of the light. It walks like you. It is better at it.'],
      over: ['Nothing left to scout. I keep looking anyway.'],
    },
    hurt: 'Clipped me. I will be fine tomorrow.',
    fled: 'I went to the lantern to watch the road. Somebody had to.',
    raid: 'From the dark side. Always the dark side.', held: 'That is all of them. I counted.', red: 'Red night. There is a light out there that is not ours. I marked it.',
    gift: 'Marks a place you have not found on your map, once a day.',
    errand: { title: 'The blinking one', detail: 'Put down 3 Stalkers', tally: 'stalker', goal: 3,
      offer: [['Noa', 'The thing that took my brother blinks. Stalkers. Kill three. I will know if it was the right one.'], ['Noa', 'I will not. Kill three.']],
      done: [['Noa', 'Was it him? It does not matter. Thank you.'], ['Noa', 'Here. Everything I know around here. It is on your map now.']] },
  },
  {
    id: 'kit', name: 'Kit', role: 'A child who tells stories',
    look: { height: 1.28, skin: 0xe8d0b8, hair: 0x6a4a30, hairStyle: 'wild', eyes: 0x9fd8a0, outfit: 'rags', primary: 0x4a3a40, secondary: 0x241c22, accent: 0xe3122c },
    found: { at: 'dungeon', nth: 2 }, needs: ['quiet'],
    meet: [['Kit', 'Shut the lid. ...Oh. You are not one of them.'], ['Kit', 'I was in the chest. All the good things are kept in chests. So I got in.'], ['Kit', 'I am Kit. I know stories. Gran told me all of them. Some of them are true now.']],
    want: 'A bed. And a Quiet house. Gran said a house should be Quiet, or better.',
    yes: 'I will go now. I am fast. I am very fast.',
    lines: {
      early: ['Gran said the sun was eaten by something polite. It said thank you.', 'Do you have a sister? I had a gran. It is not the same.'],
      mid: ['Gran said the dead still breathe before they hit. Out of habit.', 'I counted your scars. I lost count. Sorry.'],
      late: ['Gran said the sun had six bites taken out of it. You only count five. Count again.'],
      turned: ['I knew it was six. Nobody listens to me.'],
      over: ['Is this the end of the story? Gran never got to this bit.'],
    },
    hurt: 'I hid. They found the chest. I hid somewhere else.',
    fled: 'I ran to the lantern. Maren gave me a hammer to hold. I did not need it.',
    raid: 'I am in the chest. Do not open it.', held: 'Can I come out?', red: 'Gran said on red nights the treasure is hungry too. That is a joke. Treasure is not hungry.',
    gift: 'A story a day, about a Sovereign or a mix of powers, with something true in it.',
    errand: { title: 'The paper crane', detail: 'Open 3 chests and look for Kit\'s crane', tally: 'chest', goal: 3,
      offer: [['Kit', 'I lost my paper crane. It is in a chest somewhere. All the good things are. Open three.']],
      done: [['Kit', 'That is it! It is squashed. It is fine. It is a crane, it can fly squashed.'], ['Kit', 'Here. Gran\'s ash. She said it was for somebody brave. You will do.']] },
  },
  {
    id: 'daro', name: 'Daro', role: 'Carpenter', brave: 'twinfangs',
    look: { height: 1.9, skin: 0xc8a888, hair: 0x4a3a34, hairStyle: 'spiky', eyes: 0xa89c8c, outfit: 'coat', primary: 0x4a3426, secondary: 0x201814, accent: 0xcfc3ab },
    found: { at: 'lantern', nth: 4 }, needs: ['strongbox'],
    meet: [['Daro', 'I made coffins. Business was good. Then it was not, because nobody stayed in them.'], ['Daro', 'Daro. I can make a wall stand up. Give my tools a box and I will keep yours standing.']],
    want: 'A strongbox near the fire, for the tools. And a bed. Not a coffin. I know the difference.',
    yes: 'I will bring a saw. Two saws.',
    lines: {
      early: ['Stone holds. Wood argues. Dirt just gives up.', 'I made Wil\'s crib, Maren\'s boy. I did not make his coffin. I am glad about that, it turns out.'],
      mid: ['Your walls have holes in them. I counted. I like counting.'],
      late: ['I have stopped measuring you for a box. It felt rude.'],
      turned: ['Whatever you did, the walls do not care. That is what I like about walls.'],
      over: ['Wood again. Not boxes. Chairs. People sit in chairs.'],
    },
    hurt: 'Took a nail through the hand. My own nail. That is just rude.',
    fled: 'I went to the lantern. I needed to look at a wall that was not falling down.',
    raid: 'Hold the door. I will hold the other door.', held: 'Right. Let me see what they broke.', red: 'Red night. I nailed the shutters. I do not think the shutters will help.',
    gift: 'Mends the dirt and wood the dead dig through in a raid, once it is over.',
    errand: { title: 'Put them back', detail: 'Put 12 of the dead to rest at night', tally: 'night', goal: 12,
      offer: [['Daro', 'I have twelve boxes and nobody in them. Put twelve of the dead down. At night, when they are hungry. It is fairer.']],
      done: [['Daro', 'Twelve. Good. I will not make the boxes. I am out of that trade.'], ['Daro', 'Here. What they paid me with. I have no use for it.']] },
  },
];
export const FOLK_BY_ID = new Map(FOLK.map((f) => [f.id, f]));

/** Sabi's meals. The last one needs her errand done and a piece of Eclipse Glass. */
export interface Meal { id: string; name: string; text: string; mods: PartialMods; glass?: boolean }
export const MEALS: readonly Meal[] = [
  { id: 'bread', name: 'Ash bread', text: '12% less damage taken', mods: { defense: 0.12 } },
  { id: 'stew', name: 'Wolf stew', text: '30 more health', mods: { maxHp: 30 } },
  { id: 'tea', name: 'Lily tea', text: '20% more Dread', mods: { dreadGain: 0.2 } },
  { id: 'broth', name: 'Red broth', text: '10% more damage from blades and rites', mods: { attack: 0.1, rite: 0.1 }, glass: true },
];
export const MEAL_SECONDS = 600;

/** What Kit's gran said about each Sovereign before the tell. */
export const GRAN: Record<string, string> = {
  kagerou: 'Gran said the swordsman bows before the big one. That is how you know he is fair.',
  raijuna: 'Gran said the bride never looks at you. She looks at where you will be.',
  goroth: 'Gran said the saint is slow, but the floor is not.',
  shiora: 'Gran said the conductor cannot bear a rest. So give her one.',
  nihil: 'Gran said the king is not there. So do not look where he is.',
  vey: 'Gran said the last one has your face. I said that is silly. She did not laugh.',
};
