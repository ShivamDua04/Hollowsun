import type * as THREE from 'three';
import { SOVEREIGNS, type QuestView } from '../core/contract';
import { COURTS, COURT_IDS } from './script/sovereigns';
import { SIDES } from './script/sides';
import type { QuestDef, QuestState, Tally } from './types';

const DEFS: readonly QuestDef[] = [
  { id: 'wake', chapter: 'Prologue', title: 'Get up', detail: 'Walk to the lantern light', notes: ['You woke in a grave with your own name on it. There is a voice where your heart was. It says its name is Vey, and that it is on your side.'] },
  { id: 'lantern', chapter: 'The Last Lantern', title: 'The living', detail: 'Speak with Maren, the smith', notes: ['One light is left in the whole of the dark, and a few stubborn people underneath it.', 'Whoever buried you is here.'] },
  { id: 'prepare', chapter: 'The Last Lantern', title: 'Not like that', detail: 'Get ready for the first Sovereign', notes: ['Maren took one look at your sword and laughed, which she says she has not done since the sun went out.', 'The forge makes a weapon stronger. Skill points come with every level. Lanterns refill your flasks and mark where you wake up.', 'Iron and ash come from the dead. Better things come from chests, and from whatever guards the old places.', 'You can go to Kagerou whenever you like. He will not mind. She will.'] },
  ...COURT_IDS.flatMap((id): QuestDef[] => {
    const c = COURTS[id], chapter = SOVEREIGNS[id].name;
    return [
      { id: `hunt:${id}`, chapter, title: SOVEREIGNS[id].title, detail: c.hunt.detail, notes: c.hunt.notes },
      { id: `trail:${id}`, chapter, title: c.trail.title, detail: c.trail.detail, notes: [c.trail.note, 'You do not have to do this first. It will help.'], tally: c.trail.tally, goal: c.trail.goal, reward: c.trail.reward },
    ];
  }),
  { id: 'turn', chapter: 'The turn', title: 'Go home', detail: 'Go back to the Last Lantern', notes: ['Five shards are back in the sky. Vey has gone quiet, and keeps asking you to walk more slowly.'] },
  { id: 'meridian', chapter: 'The Sixth Mouth', title: 'The Black Meridian', detail: 'Take your face back from Vey', notes: ['Nobody stole the sun. You paid with it, to bring Iori back. Vey took the first bite, and you have been feeding it ever since.', 'It is waiting for you with your own face on. It knows everything that it taught you.', 'The others may have something to say before you go.'] },
  { id: 'dawn', chapter: 'Tomorrow', title: 'Lie down', detail: 'Say what you want to say, then go back to your grave', notes: ['The sun goes back. So do you. There is no hurry, for once.'] },
  { id: 'eclipse', chapter: 'No tomorrow', title: 'The last light', detail: 'Go to the Last Lantern and put it out', notes: ['There is a sun in your chest, and one small lamp in all the world that is not yours.'] },
  ...SIDES,
];

/** Every quest, what state it is in, and which one the player is following. */
export class QuestLog {
  readonly states = new Map<string, QuestState>();
  private defs = new Map(DEFS.map((d) => [d.id, d]));
  private cache: QuestView[] | null = null;
  tracked: string | null = null;

  /** `now` may replace the written detail with something that changes during play. */
  constructor(private target: (id: string, s: QuestState) => THREE.Vector3 | undefined, private now: (id: string) => string | undefined = () => undefined) {}

  def(id: string) { return this.defs.get(id)!; }
  is(id: string, state?: QuestState['state']) { const s = this.states.get(id); return state ? s?.state === state : !!s; }
  get live() { return [...this.states.values()].filter((s) => s.state !== 'done'); }
  private isLive(id: string) { const s = this.states.get(id); return !!s && s.state !== 'done'; }

  open(id: string): boolean {
    if (this.states.has(id)) return false;
    this.states.set(id, { id, count: 0, state: 'open' });
    if (!this.tracked || !this.isLive(this.tracked)) this.tracked = id;
    this.dirty();
    return true;
  }
  close(id: string): boolean {
    if (!this.isLive(id)) return false;
    this.states.get(id)!.state = 'done';
    if (this.tracked === id) this.tracked = this.live[0]?.id ?? null;
    this.dirty();
    return true;
  }
  track(id: string) { if (this.isLive(id)) { this.tracked = id; this.dirty(); } }

  /** Changes a running count. Returns the quests that have just reached their goal. */
  tally(kind: Tally, change: (now: number) => number): string[] {
    const reached: string[] = [];
    for (const s of this.live) {
      const d = this.def(s.id);
      if (d.tally !== kind || s.state !== 'open') continue;
      const next = Math.min(d.goal!, change(s.count));
      if (next === s.count) continue;
      s.count = next;
      if (next >= d.goal!) { s.state = 'ready'; reached.push(s.id); }
      this.dirty();
    }
    return reached;
  }

  dirty() { this.cache = null; }

  get views(): readonly QuestView[] {
    return (this.cache ??= [...this.states.values()].map((s): QuestView => {
      const d = this.def(s.id), count = d.goal && d.goal > 1 && s.state === 'open' ? ` (${s.count}/${d.goal})` : '', done = s.state === 'done';
      return { id: s.id, title: d.title, chapter: d.chapter, detail: s.state === 'ready' && d.back ? d.back : (!done && this.now(s.id)) || d.detail + count, done, active: !done, target: done ? undefined : this.target(s.id, s) };
    }));
  }
  get trackedView(): QuestView | null { return this.views.find((v) => v.id === this.tracked && !v.done) ?? null; }

  serialize() { return { states: [...this.states.values()].map((s) => ({ ...s })), tracked: this.tracked }; }
  restore(d: { states: QuestState[]; tracked: string | null }) {
    this.states.clear();
    for (const s of d.states) if (this.defs.has(s.id)) this.states.set(s.id, { ...s });
    this.tracked = d.tracked;
    this.dirty();
  }
}
