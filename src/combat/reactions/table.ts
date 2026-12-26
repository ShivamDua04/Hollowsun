import type { Element, StatusKind } from '../../core/contract';

export type ReactionId = 'shatter' | 'grave' | 'coldwire' | 'backdraft' | 'whiteout' | 'eatensun' | 'cauterise' | 'redcircuit';
/** What arrives: an element, or 'cut' for a heavy weapon blow or a cleave rite. */
export type Trigger = Element | 'cut';

export interface ReactionDef {
  id: ReactionId; name: string; element: Element;
  /** Colour of the name when its own would drown in a red sky. */
  ink?: Element;
  /** Mark the enemy has to carry, and what has to hit it. */
  carried: Element | 'ice'; trigger: Trigger;
  /** The two elements may also come the other way round. */
  eitherWay?: boolean;
  /** For the handbook: the recipe, what it does, what it is good for, and the line shown before it is found. */
  recipe: string; text: string; use: string; hint: string;
  /** Marks spent on everyone it touches. */
  spends: StatusKind[];
  /** Seconds before it can happen again anywhere. */
  rest: number;
}

/** First match wins, so the blows that need a heavy cut come first. */
export const REACTIONS: readonly ReactionDef[] = [
  { id: 'shatter', name: 'Shatter', element: 'frost', carried: 'ice', trigger: 'cut', spends: ['frozen', 'chill'], rest: 0.4,
    recipe: 'Frozen, then a heavy cut', hint: 'Someone frozen solid is one good blow away from being several people.',
    text: 'The ice breaks and takes them with it. Shards hit up to six others and leave them chilled.', use: 'Freeze the one in the middle.' },
  { id: 'grave', name: 'Shared Grave', element: 'void', carried: 'void', trigger: 'cut', spends: ['gravity'], rest: 0.4,
    recipe: 'Held by gravity, then a heavy cut', hint: 'The weight ties them together. A heavy cut does not care which one it lands on.',
    text: 'Everyone held is cut by the same blow, wherever they stand.', use: 'One full swing for a whole crowd.' },
  { id: 'coldwire', name: 'Cold Wire', element: 'storm', carried: 'frost', trigger: 'storm', eitherWay: true, spends: ['shock', 'chill', 'frozen'], rest: 0.4,
    recipe: 'Chilled and lightning. Standing in water counts as chilled', hint: 'Lightning likes the cold. It likes water even more.',
    text: 'The current runs through everyone who is chilled or wet, and stops them where they stand.', use: 'Interrupts all of them at once, even the ones far away.' },
  { id: 'backdraft', name: 'Backdraft', element: 'ember', carried: 'storm', trigger: 'ember', eitherWay: true, spends: ['burn', 'shock'], rest: 0.4,
    recipe: 'Burning and lightning', hint: 'A spark, and something already on fire.',
    text: 'It goes up, and so do they. Small ones are thrown into the air. Large ones lose their balance.', use: 'Breaks a guard you cannot break by hand.' },
  { id: 'whiteout', name: 'Whiteout', element: 'steel', carried: 'frost', trigger: 'ember', eitherWay: true, spends: ['burn', 'chill', 'frozen'], rest: 2,
    recipe: 'Chilled and fire. Standing on ice counts as chilled', hint: 'Put fire on ice and nobody can see a thing. Nobody else, that is.',
    text: 'Steam. Everyone inside is blind and forgets where you are.', use: 'Walk away, drink, or walk behind them.' },
  { id: 'eatensun', name: 'Eaten Sun', element: 'ember', carried: 'void', trigger: 'ember', eitherWay: true, spends: ['burn', 'gravity'], rest: 1.5,
    recipe: 'Held by gravity and fire', hint: 'Fire is light. You know what swallows light.',
    text: 'The fire falls inwards and drags everyone near it along. Then it closes.', use: 'Turns a scattered fight into a small one.' },
  { id: 'cauterise', name: 'Cauterise', element: 'blood', ink: 'ember', carried: 'blood', trigger: 'ember', eitherWay: true, spends: ['bleed', 'burn'], rest: 3,
    recipe: 'Bleeding and fire', hint: 'An open wound and a hot iron. One of you will feel better.',
    text: 'The wound closes. On you, not on them. Gives back 8% of your health.', use: 'A flask you do not have to stop for.' },
  { id: 'redcircuit', name: 'Red Circuit', element: 'blood', ink: 'cleave', carried: 'blood', trigger: 'storm', eitherWay: true, spends: ['bleed', 'shock'], rest: 4,
    recipe: 'Bleeding and lightning', hint: 'Blood is a wire. Follow it back to who is holding the sword.',
    text: 'The current runs home through the blood. You get 14 Dread.', use: 'Pays for the next rite.' },
];
export const REACTION: ReadonlyMap<string, ReactionDef> = new Map(REACTIONS.map((r) => [r.id, r]));

/** The element a status belongs to. Others never react. */
export const MARK_OF: Partial<Record<StatusKind, Element>> = { burn: 'ember', shock: 'storm', chill: 'frost', frozen: 'frost', bleed: 'blood', gravity: 'void' };

export const foundFlag = (id: string) => `reaction:${id}`;
