import * as THREE from 'three';
import { SOVEREIGNS, type Ctx, type Site, type SovereignId, type StoryApi } from '../core/contract';
import { elementColor, SUN } from '../ui/icons';
import type { UI } from '../ui/ui';
import { READY, TELLS, bestBlade, readyFor, readyText } from '../rpg/guide';
import { AGAIN } from './again';
import { Coach } from './coach';
import { Endings } from './endings';
import { floorNear } from './ground';
import { NAMES, People } from './people';
import { Pages } from './pages';
import { Prepare } from './prepare';
import { QuestLog } from './quests';
import { perform } from './runner';
import { NOTES } from './script/lore';
import { IDLE, IORI, TALKS } from './script/people';
import { GATE, GRAVE } from './script/prologue';
import { SECOND_STONE, SIDES } from './script/sides';
import { COUNTED, COURTS, COURT_IDS, type CourtId } from './script/sovereigns';
import { HILL, HOLLOW_CHEST, MERCY_AID, MERIDIAN_APPROACH, PARTING, TURN, VEY_PHASE } from './script/turn';
import { SecondStone } from './stone';
import { Tutorial } from './tutorial';
import type { Flame, Memory, Note, NpcId, QuestState, Reward, Say, Script, Tally } from './types';
import { Whisperer } from './whisperer';

const CELL = 48, LILY = 'block:71';
const WARES: [id: string, price: number][] = [['ember-flask', 45], ['dread-vial', 35]];
/** Finished quests whose next step announces itself, so a "Done" card would only crowd it. */
const SELF_EVIDENT = new Set(['lantern', 'prepare']);
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
interface Saved { quests: ReturnType<QuestLog['serialize']>; slain: SovereignId[]; talked: string[]; pages: [string, string][]; lit: Flame[]; seen: string[]; walked: string[]; deaths: number; scenes: string[] }

/**
 * The campaign. Listens to what happens in the world, keeps the quest log, and plays scenes
 * when nobody is trying to kill the player.
 */
export class Story implements StoryApi {
  readonly slain = new Set<SovereignId>();
  /** Places found, land walked and lanterns lit. Read by the map and compass. */
  readonly seen = new Set<string>(); readonly walked = new Set<string>(); readonly cell = CELL;
  readonly lit: Flame[] = [];
  readonly loreTotal = NOTES.length;
  deaths = 0;

  private memory: Memory;
  private log: QuestLog; private people: People; private pages: Pages; private voice: Whisperer; private endings: Endings;
  private talked = new Set<string>();
  /** Scenes waiting for a quiet moment. The one being played stays saved until it ends, so quitting never loses it. */
  private scenes: string[] = []; private current: string | null = null; private hold = 0; private playing = false;
  private lesson: Tutorial | null = null; private stone: SecondStone | null = null; private graveAt: THREE.Vector3 | null = null;
  private clock = 0; private begun = false;
  private duel: SovereignId | null = null; private lost = false;
  private prep: Prepare; private coach: Coach;

  constructor(private ctx: Ctx) {
    const slain = this.slain, flags = ctx.flags;
    this.memory = {
      flags, slain, has: (f) => flags.has(f),
      get n() { return COURT_IDS.filter((s) => slain.has(s)).length; },
      get mercies() { return COURT_IDS.filter((s) => flags.has(`mercy:${s}`)); },
    };
    this.log = new QuestLog((id, s) => this.target(id, s), (id) => this.now(id));
    this.coach = new Coach(ctx, () => !!this.lesson && !this.lesson.gone, this.lit);
    this.prep = new Prepare(ctx, this.lit, {
      maren: () => this.people.where('maren') ?? undefined,
      lamp: () => this.nearest('shrine'),
      loot: () => this.nearest('landmark', (s) => !this.seen.has(s.id)) ?? this.nearest('dungeon'),
    }, (r) => this.reward(r));
    this.people = new People(ctx, (id) => this.talkTo(id), (id) => this.news(id), () => flags.has('eclipse-walk'));
    this.pages = new Pages(ctx, (n) => this.read(n));
    this.voice = new Whisperer(ctx, this.memory);
    this.endings = new Endings(ctx, this.memory, { play: (s, then, dark) => this.play(s, then, dark), log: this.log, people: this.people, grave: () => this.grave, home: () => this.home });
    if (ctx.mode === 'story') this.listen();
    else ctx.events.on('siteEntered', ({ site }) => { this.seen.add(site.id); if (site.kind !== 'sanctuary') ctx.ui.banner({ title: site.name, kind: 'place' }); });
  }

  // --- For the interface --------------------------------------------------

  get quests() { return this.log.views; }
  get trackedQuest() { return this.ctx.mode === 'story' ? this.log.trackedView : null; }
  track(id: string) { this.log.track(id); }
  notes(id: string): readonly string[] {
    const [kind, who] = id.split(':') as [string, SovereignId], notes = this.log.def(id).notes;
    return kind === 'hunt' && !this.slain.has(who) ? [...notes, `A fair fight at ${readyText(who)}. You are level ${this.ctx.rpg.level}, with a +${bestBlade(this.ctx)}.`] : notes;
  }
  /** Sovereigns the player has heard enough about to read up on. */
  get known(): SovereignId[] { return (Object.keys(READY) as SovereignId[]).filter((id) => this.slain.has(id) || this.log.is(id === 'vey' ? 'meridian' : `hunt:${id}`)); }
  /** What the death screen should say. */
  lastWords() { return this.coach.lastWords(); }
  get lore(): Note[] { return this.pages.found; }
  /** 0 in the prologue, 1 to 5 while hunting, 6 after the fifth shard, 7 after an ending. */
  get chapter() {
    const m = this.memory;
    return m.has('ending:dawn') || m.has('ending:eclipse') ? 7 : m.n >= 5 ? 6 : this.log.is('lantern', 'done') ? m.n + 1 : 0;
  }
  animate(dt: number) { this.people.animate(dt); }
  /** The lessons are on, and own the screen. */
  get teaching() { return !!this.lesson && !this.lesson.gone && !this.lesson.learned; }

  // --- Places -------------------------------------------------------------

  private get ui() { return this.ctx.ui as UI; }
  private get home(): Site { return this.ctx.world.gen.structures.major.find((s) => s.kind === 'sanctuary')!; }
  private arena(id: SovereignId) { return this.ctx.world.gen.structures.major.find((s) => s.id === `arena-${id}`); }
  private get grave(): THREE.Vector3 { return (this.graveAt ??= this.findGrave()); }

  /** The world's own open grave, or the gentlest dry walk outside the walls. */
  private findGrave() {
    const gen = this.ctx.world.gen, s = gen.structures.spawn, h = this.home, at = (x: number, z: number) => new THREE.Vector3(x + 0.5, gen.column(x, z).h + 1, z + 0.5);
    if (Math.hypot(s.x - h.x, s.z - h.z) > h.radius) return at(s.x, s.z);
    let best = at(s.x, s.z), score = Infinity;
    const R = h.radius + 38;
    for (let k = 0; k < 24; k++) {
      const c = Math.cos((k / 24) * Math.PI * 2), z = Math.sin((k / 24) * Math.PI * 2);
      let bad = 0, last = gen.column(h.x, h.z).h;
      for (let r = 6; r <= R; r += 4) { const y = gen.column(Math.round(h.x + c * r), Math.round(h.z + z * r)).h; bad += Math.abs(y - last) + (y < 50 ? 12 : 0); last = y; }
      if (bad < score) { score = bad; best = at(Math.round(h.x + c * R), Math.round(h.z + z * R)); }
    }
    return best;
  }

  private nearest(kind: Site['kind'], ok: (s: Site) => boolean = () => true) {
    const p = this.ctx.player.pos, s = this.ctx.sites(p.x, p.z, 700).find((v) => v.kind === kind && v.tier <= 2 && ok(v));
    return s && new THREE.Vector3(s.x + 0.5, s.y, s.z + 0.5);
  }

  /** Quest lines that follow what the player is doing. */
  private now(id: string): string | undefined {
    if (id === 'wake' && this.lesson && !this.lesson.gone) return this.lesson.progress;
    if (id === 'prepare') return this.prep.current?.detail();
    const [kind, who] = id.split(':') as [string, SovereignId];
    if (kind === 'hunt' && !readyFor(this.ctx, who)) return `${this.log.def(id).detail} (best at ${readyText(who)})`;
    return undefined;
  }

  private target(id: string, s: QuestState): THREE.Vector3 | undefined {
    if (id === 'wake' && this.lesson && !this.lesson.learned && !this.lesson.gone) return undefined;
    if (id === 'prepare') return this.prep.current?.target?.();
    const [kind, who] = id.split(':'), h = this.home, d = this.log.def(id), p = this.ctx.player.pos, site = (v?: Site) => (v ? new THREE.Vector3(v.x + 0.5, v.y, v.z + 0.5) : undefined);
    if (s.state === 'ready' && d.giver) return this.people.where(d.giver) ?? site(h);
    if (kind === 'hunt') return site(this.arena(who as SovereignId));
    if (id === 'meridian') return site(this.arena('vey'));
    if (id === 'lantern') return this.people.where('maren') ?? site(h);
    if (id === 'dawn' || d.tally === 'lily') return this.grave;
    if (id === 'wake' || id === 'turn' || id === 'eclipse') return site(h);
    if (d.tally === 'dungeon') { const a = this.arena(who as SovereignId) ?? p; return site(this.ctx.sites(a.x, a.z, 600).find((v) => v.kind === 'dungeon' && !this.ctx.flags.has(`cleared:${v.id}`))); }
    if (d.tally === 'shrine' || d.tally === 'parcel' || d.tally === 'lampoil') return site(this.ctx.sites(p.x, p.z, 700).find((v) => v.kind === 'shrine' && !(d.tally === 'lampoil' && this.lit.some((l) => Math.hypot(l.x - v.x, l.z - v.z) < 14))));
    return undefined;
  }

  // --- Life cycle ---------------------------------------------------------

  begin(fresh: boolean) {
    if (this.ctx.mode !== 'story' || this.begun) return;
    this.begun = true;
    this.people.settle(this.home);
    this.ui.look = (who, out) => this.people.look(who, out);
    this.log.dirty();
    this.shine();
    this.endings.resume();
    if (fresh || !this.log.states.size) {
      this.log.open('wake');
      const { player } = this.ctx, g = this.grave, h = this.home;
      if (Math.hypot(player.pos.x - g.x, player.pos.z - g.z) > 6) { player.pos.copy(g); this.ctx.respawnAt(g.clone()); }
      player.yaw = Math.atan2(g.x - h.x, g.z - h.z); player.pitch = 0;
      this.scenes.unshift(this.ctx.stakes.cycle ? 'again' : 'grave');
      this.nextScene();
    } else if (this.log.is('wake', 'open') && !this.scenes.some((s) => s === 'grave' || s === 'again')) this.lesson = new Tutorial(this.ctx, this.home);
    // Worlds begun before Maren had anything to say about swords.
    else if (this.log.is('lantern', 'done') && !this.slain.size && !this.log.is('prepare')) this.act('prepare');
  }

  update(dt: number) {
    if (dt <= 0) return;
    if (this.ctx.mode !== 'story') { if ((this.clock -= dt) <= 0) { this.clock = 0.5; this.walk(); } return; }
    if (this.lesson) this.teach(dt);
    this.people.update(dt);
    this.pages.update(dt);
    this.voice.update(dt);
    this.coach.update(dt);
    this.endings.update();
    this.hold -= dt;
    if (this.scenes.length && !this.playing && this.hold <= 0 && this.calm) this.nextScene();
    if ((this.clock -= dt) > 0) return;
    this.clock = 0.5;
    this.walk();
    this.approach();
    this.count('iron', () => this.ctx.rpg.count('hollow-iron'));
    this.tendStone();
    if (this.log.is('prepare', 'open') && this.prep.update()) { this.complete('prepare'); this.log.track(this.log.is('trail:kagerou', 'open') ? 'trail:kagerou' : 'hunt:kagerou'); }
    if (!this.ctx.combat.inCombat) this.endings.resume();
    this.log.dirty(); // nearest shrines and dungeons move as the player does
  }

  private get calm() { const c = this.ctx; return !this.duel && !c.combat.inCombat && !c.combat.dead && !c.cam.inCinematic && !this.ui.talking && c.ui.screen === 'play'; }

  /** Ink lifts from the map where the player has been. */
  private walk() {
    const p = this.ctx.player.pos, x = Math.floor(p.x / CELL), z = Math.floor(p.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.walked.add(`${x + i},${z + j}`);
  }

  // --- What happens in the world ------------------------------------------

  private listen() {
    const { events, flags } = this.ctx, m = this.memory, one = (n: number) => n + 1;
    events.on('siteEntered', ({ site }) => this.enter(site));
    events.on('kill', ({ actor, byPlayer }) => {
      if (!byPlayer || actor.team === 'neutral') return;
      this.voice.say(flags.has('killed') ? 'kill' : 'firstKill'); flags.add('killed');
      this.count('kill', one); this.count('clean', one);
    });
    events.on('damage', ({ target, dealt }) => { if (target.kind === 'player' && dealt > 0) this.count('clean', () => 0); });
    events.on('parry', () => { this.count('parry', one); this.voice.say('parry'); });
    events.on('cast', () => { if (!flags.has('cast')) { flags.add('cast'); this.voice.say('firstRite'); } });
    events.on('levelUp', () => this.voice.say('level'));
    events.on('chestOpened', () => this.count('chest', one));
    events.on('dungeonCleared', ({ site }) => { flags.add(`cleared:${site.id}`); this.count('dungeon', one); });
    events.on('loreRead', () => this.count('lore', one));
    events.on('shrineRest', ({ id }) => this.rest(id));
    events.on('playerDeath', () => { this.deaths++; this.lost = !!this.duel; this.duel = null; this.ui.hush(); });
    events.on('respawn', () => { this.voice.say(this.lost ? 'bossDeath' : 'death', true); this.lost = false; });
    events.on('sovereignEngaged', ({ id }) => {
      this.duel = id;
      this.ui.hush();
      if (id === 'vey' || !flags.has(`ready:${id}`)) return;
      this.ctx.combat.dread = this.ctx.combat.maxDread;
      if (!m.has('turned')) this.whisper([COURTS[id].prepared]);
    });
    events.on('sovereignPhase', ({ id, phase }) => { if (id === 'vey') this.sixthPhase(phase); });
    events.on('sovereignSlain', ({ id }) => {
      this.duel = null;
      this.log.close('prepare');
      if (this.slain.has(id)) return;
      this.slain.add(id);
      this.ui.hush();
      if (id === 'vey') { this.log.close('meridian'); this.queue('last', 5); return; }
      this.log.open(`hunt:${id}`); this.log.close(`hunt:${id}`); this.log.close(`trail:${id}`);
      this.queue(`shard:${id}`, 5);
      this.shine();
    });
  }

  private enter(site: Site) {
    const fresh = !this.seen.has(site.id);
    this.seen.add(site.id);
    if (site.kind === 'sanctuary') {
      // Back from the road for the first time: the moment to hear about having a place of one's own.
      if (this.lit.length) this.ctx.flags.add('home:back');
      if (this.memory.n >= 5 && !this.memory.has('turned')) this.queue('turn', 1.2);
      else if (!this.log.is('wake', 'open')) this.voice.say('sanctuary');
    } else if (site.kind !== 'arena' && fresh) {
      this.ctx.ui.banner({ title: site.name, subtitle: { dungeon: 'Dungeon', shrine: 'A lantern on the road', landmark: undefined }[site.kind], kind: 'place' });
      this.voice.say(site.kind);
    }
  }

  /** The light is reached once the lessons are over, or by walking straight up to it. */
  private teach(dt: number) {
    const p = this.ctx.player.pos, h = this.home;
    this.lesson!.update(dt);
    const gap = Math.hypot(p.x - h.x, p.z - h.z), { learned } = this.lesson!;
    if (learned) { if (gap < (this.ctx.actors.hostiles('player', p, 20).length ? 15 : h.radius - 2)) this.arrive(); }
    // The light is easy to walk to by accident, so ask before letting the lessons go.
    else if (gap < (this.asked ? 14 : h.radius + 5) && !this.playing && !this.ctx.cam.inCinematic && !this.ctx.combat.dead && !this.ctx.hero.current && !this.ctx.actors.hostiles('player', p, 14).length) this.play(GATE); // never in the middle of a fight
  }

  /** Said yes to the lessons once already, so do not keep asking at the edge of the village. */
  private asked = false;
  /** Back down the road, where there is room to practise, and beside the open grave rather than in it. */
  private stepBack() {
    this.asked = true;
    const { ctx } = this, p = ctx.player, h = this.home, g = this.grave, d = Math.hypot(g.x - h.x, g.z - h.z) || 1, r = Math.min(d, h.radius + 24), ux = (g.x - h.x) / d, uz = (g.z - h.z) / d, x = h.x + ux * r - uz * 8, z = h.z + uz * r + ux * 8;
    p.pos.set(x, floorNear(ctx.world, x, z, p.pos.y) ?? ctx.world.topSolid(Math.floor(x), Math.floor(z)) + 1, z); p.vel.set(0, 0, 0);
    ctx.post.flash(0x08060b, 0.9, 0.6);
  }

  private arrive() {
    this.lesson?.stop(); this.lesson = null;
    this.log.close('wake'); this.log.open('lantern');
    this.ctx.ui.banner({ title: 'The Last Lantern', subtitle: 'The only light there is', kind: 'chapter' });
    this.ctx.audio.sfx('bell');
    this.ctx.respawnAt(this.ctx.player.pos.clone());
    this.whisper([['Vey', 'People. Look, one of them has a hammer. I think she knows you.']]);
  }

  private rest(id: string) {
    const p = this.ctx.player.pos;
    if (!this.lit.some((l) => l.id === id)) this.lit.push({ id, x: p.x, y: p.y, z: p.z });
    this.count('shrine', (n) => n + 1); this.count('parcel', (n) => n + 1); this.count('lampoil', () => this.lit.length);
    if (this.log.is('wake', 'open')) return;
    const next = IORI.find((s) => !this.talked.has(s.id) && (s.if?.(this.memory) ?? true));
    if (next) this.queue(`iori:${next.id}`, 1.1); else this.voice.say('shrine');
  }

  /** The name of a court, and a voice on the way in, before anybody draws a sword. */
  private approach() {
    const p = this.ctx.player.pos, m = this.memory;
    if (this.duel || this.lesson) return;
    for (const s of this.ctx.world.gen.structures.major) {
      const id = s.id.slice(6) as SovereignId, key = `approach:${id}`;
      if (s.kind !== 'arena' || Math.hypot(s.x - p.x, s.z - p.z) > s.radius + 60 || this.slain.has(id) || m.has(key)) continue;
      if (id === 'vey' && m.n < 5) continue;
      if (id === 'vey' && !m.has('turned')) { this.queue('turn', 0.5); continue; }
      m.flags.add(key); this.seen.add(s.id);
      if (id !== 'vey') this.log.open(`hunt:${id}`);
      if (!readyFor(this.ctx, id)) {
        this.ui.notice({ kind: 'You are not ready', title: SOVEREIGNS[id].name, text: `A fair fight at ${readyText(id)}. You are level ${this.ctx.rpg.level}, with a +${bestBlade(this.ctx)}. Losing leaves your ash at the gate, a short walk back, so you can try.`, seconds: 8 });
      } else this.ui.notice({ kind: 'A fair fight', title: SOVEREIGNS[id].name, text: `You are ready: level ${this.ctx.rpg.level}, with a +${bestBlade(this.ctx)}. ${TELLS[id][0]}`, color: elementColor(SOVEREIGNS[id].element), seconds: 8 });
      this.ctx.ui.banner({ title: s.name, subtitle: SOVEREIGNS[id].title, kind: 'place' });
      this.whisper(id === 'vey' ? MERIDIAN_APPROACH : COURTS[id].approach);
    }
  }

  private sixthPhase(phase: number) {
    const m = this.memory, c = this.ctx.combat, say: Say[] = [];
    const flat = (s: Script) => { for (const b of s) if ('when' in b) flat(b.when(m) ? b.then : b.otherwise ?? []); else if (!('ask' in b)) say.push(b); };
    flat(VEY_PHASE[phase] ?? []);
    // Kindness comes back: each Sovereign who was shown some helps once.
    const kind = m.mercies.filter((s) => !m.has(`aided:${s}`)).slice(0, phase >= 3 ? 5 : 2) as CourtId[];
    for (const s of kind) { m.flags.add(`aided:${s}`); say.push([SOVEREIGNS[s].name, MERCY_AID[s]]); }
    if (kind.length) { c.heal(c.maxHp * 0.14 * kind.length); c.dread = Math.min(c.maxDread, c.dread + 25 * kind.length); this.ctx.audio.sfx('heal'); this.ctx.post.flash(0xffe3b0, 0.35, 0.5); }
    this.whisper(say);
  }

  // --- Quests -------------------------------------------------------------

  private count(kind: Tally, change: (n: number) => number) {
    for (const id of this.log.tally(kind, change)) {
      const d = this.log.def(id);
      if (d.giver) { this.ui.notice({ kind: d.chapter, title: d.title, text: d.back ?? '' }); this.ctx.audio.sfx('quest'); continue; }
      const who = id.split(':')[1] as CourtId;
      this.ctx.flags.add(`ready:${who}`);
      this.complete(id);
      this.whisper([COURTS[who].trail.done]);
    }
  }

  private open(id: string, quiet = false) {
    if (!this.log.open(id)) return;
    const d = this.log.def(id);
    if (!quiet) { this.ui.notice({ kind: d.chapter, title: d.title, text: d.detail }); this.ctx.audio.sfx('quest'); }
    if (d.tally === 'lampoil') this.count('lampoil', () => this.lit.length);
  }

  private complete(id: string) {
    const d = this.log.def(id), was = this.log.tracked === id, [kind, who] = id.split(':');
    if (!this.log.close(id)) return;
    if (d.reward) this.reward(d.reward);
    if (was && kind === 'trail') this.log.track(`hunt:${who}`);
    if (SELF_EVIDENT.has(id)) return;
    this.ui.notice({ kind: 'Done', title: d.title, text: d.reward?.ash ? `${d.reward.ash} ash, and a little less to carry` : '', color: '#ffcf6b' });
    this.ctx.audio.sfx('quest');
  }

  private reward(r: Reward) {
    const { rpg } = this.ctx;
    if (r.ash) rpg.ash += r.ash;
    for (const [id, n] of r.items ?? []) if (rpg.items.has(id)) rpg.give(id, n);
    if (r.xp) rpg.addXp(r.xp);
  }

  private tendStone() {
    const { ctx, log } = this, g = this.grave, w = ctx.world, h = this.home, far = Math.hypot(h.x - g.x, h.z - g.z) || 1, dx = (h.x - g.x) / far, dz = (h.z - g.z) / far;
    // Beside the grave, on the way out, where it is easy to walk past.
    const x = g.x - dz * 3.6 + dx * 1.6, z = g.z + dx * 3.6 + dz * 1.6;
    if (!this.stone && w.isReady(Math.floor(x), Math.floor(z))) {
      this.stone = new SecondStone();
      const pos = this.stone.root.position.set(x, w.topSolid(Math.floor(x), Math.floor(z)) + 1, z);
      this.stone.root.rotation.y = Math.atan2(g.x - x, g.z - z);
      ctx.scene.add(this.stone.root);
      ctx.interactables.set('second-stone', { id: 'second-stone', pos, radius: 2, prompt: 'Look at the second stone', use: () => {
        const known = log.is('second-stone', 'done') || this.memory.has('turned');
        if (!log.is('second-stone', 'open') || !ctx.rpg.take(LILY)) { this.play([['', known ? 'IORI. Under it, small, in Maren\'s hand: "It was raining."' : 'A second stone, next to yours. Somebody has pressed moss over the name, carefully, a long time ago.']]); return; }
        this.play(SECOND_STONE, () => this.count('lily', (n) => n + 1));
      } });
    }
    if (this.stone) this.stone.flower = log.is('second-stone', 'ready') || log.is('second-stone', 'done');
  }

  // --- Talking ------------------------------------------------------------

  /** Shows a script, then carries out whatever was decided in it. */
  private play(script: Script, then?: () => void, dark = false) {
    this.playing = true;
    perform(this.ui, script, this.memory, (acts) => { this.playing = false; this.hold = Math.max(this.hold, 0.8); then?.(); for (const a of acts) this.act(a); }, { dark });
  }
  private whisper(lines: readonly Say[]) { for (const [who, text] of lines) this.ui.whisper(who, text); }

  private nextTalk(id: NpcId) { return TALKS.find((t) => t.who === id && !this.talked.has(t.id) && (t.if?.(this.memory) ?? true)); }
  private readyFor(id: NpcId) { return SIDES.find((s) => s.giver === id && this.log.is(s.id, 'ready')); }
  private offerOf(id: NpcId) { return this.log.is('lantern', 'done') && !this.memory.has('turned') ? SIDES.find((s) => s.giver === id && !this.log.is(s.id) && this.memory.n >= s.after) : undefined; }
  private news(id: NpcId) { return this.memory.has('dawn-walk') && !this.memory.has('ending:dawn') ? !this.talked.has(`bye:${id}`) : !!(this.readyFor(id) || this.nextTalk(id)); }

  private talkTo(id: NpcId) {
    if (this.lesson) this.arrive();
    const m = this.memory, ready = this.readyFor(id), t = this.nextTalk(id);
    this.ctx.events.emit('npcTalk', { id });
    if (this.endings.goodbye(id, this.talked)) return;
    if (m.n >= 5 && !m.has('turned') && !this.scenes.some((s) => s.startsWith('shard'))) { this.scenes = this.scenes.filter((s) => s !== 'turn'); this.scene('turn'); }
    else if (ready) this.play(ready.finish ?? [], () => { if (ready.tally === 'iron') this.ctx.rpg.take('hollow-iron', ready.goal); this.complete(ready.id); });
    else if (t) this.play(t.script, () => { this.talked.add(t.id); t.do?.forEach((a) => this.act(a)); });
    else if (id !== 'iori') this.small(id);
  }

  /** Nothing new to say, but there is always a reason to stop. */
  private small(id: Exclude<NpcId, 'iori'>) {
    const lines = IDLE[id](this.memory), text = lines[Math.floor(Math.random() * lines.length)], offer = this.offerOf(id);
    const service = { maren: { say: 'Let me use the forge.', do: 'panel:forge' }, 'brother-ash': { say: 'I have come for the altar.', do: 'panel:altar' }, tomo: { say: 'What are you selling?', do: 'shop' } }[id];
    this.play([{ ask: [NAMES[id], text], options: [...(offer ? [{ say: 'Is there anything I can do?', do: `offer:${offer.id}` }] : []), service, { say: 'I should go.' }] }]);
  }

  private unseen() { return this.ctx.sites(this.home.x, this.home.z, 800).find((s) => !this.seen.has(s.id) && s.kind !== 'arena'); }

  private shop(line = 'Everything is stolen. Nothing is stolen. Look, prices.') {
    const { rpg } = this.ctx, wares = WARES.filter(([id]) => rpg.items.has(id));
    this.play([{ ask: ['Tomo', `${line} You have ${rpg.ash} ash.`], options: [
      ...wares.map(([id, price]) => ({ say: `${rpg.items.get(id)!.name}, ${price} ash`, do: `buy:${id}:${price}` })),
      ...(this.unseen() ? [{ say: 'A rumour, 20 ash', do: 'rumour' }] : []), { say: 'Nothing today.' },
    ] }]);
  }
  private pay(price: number) {
    const { rpg, audio } = this.ctx, can = rpg.ash >= price;
    audio.sfx(can ? 'coin' : 'denied');
    if (can) rpg.ash -= price; else this.shop('You cannot afford it. That is the saddest true thing I have ever said.');
    return can;
  }
  private rumour() {
    const h = this.home, s = this.unseen();
    if (!s) return;
    this.seen.add(s.id);
    const dx = s.x - h.x, dz = s.z - h.z, way = COMPASS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
    this.play([['Tomo', `${s.name}. About ${Math.round(Math.hypot(dx, dz) / 10) * 10} paces ${way} of here. There is absolutely nothing in it. I have marked it on your map.`]]);
  }

  /** Outcomes named by the scripts. */
  private act(a: string) {
    const [what, id, price] = a.split(':'), { rpg, ui } = this.ctx;
    switch (what) {
      case 'quest-done': this.complete(id); break;
      case 'hunts':
        for (const s of COURT_IDS) this.open(`hunt:${s}`, true);
        this.log.track('hunt:kagerou');
        ui.banner({ title: 'Five Sovereigns', subtitle: 'The swordsman first. After him, any order you like.', kind: 'chapter' });
        break;
      case 'trail': if (!this.slain.has(id as SovereignId)) { this.open(`trail:${id}`); if (!this.log.is('prepare', 'open')) this.log.track(`trail:${id}`); } break;
      case 'prepare': if (this.log.open('prepare')) { this.prep.begin(); this.log.track('prepare'); ui.toast('Maren gives you iron and ash.'); } break;
      case 'lessons': this.stepBack(); break;
      case 'skip-lessons': this.arrive(); break;
      case 'panel': ui.open(id as 'forge' | 'altar'); break;
      case 'shop': this.shop(); break;
      case 'buy': if (this.pay(+price)) { rpg.give(id); this.shop('A pleasure. That was a lie, but only from habit.'); } break;
      case 'rumour': if (this.pay(20)) this.rumour(); break;
      case 'offer': { const s = SIDES.find((x) => x.id === id)!; this.play([...s.offer, { ask: ['', `${s.detail}.`], options: [{ say: 'I will do it.', do: `take:${id}` }, { say: 'Not now.' }] }]); break; }
      case 'take': this.open(id); this.log.track(id); break;
      case 'gift': this.gift(id); break;
      case 'end': this.endings.start(id as 'dawn' | 'eclipse'); break;
      case 'choose-again': this.endings.ask(); break;
    }
  }

  private gift(id: string) {
    const gifts: Record<string, Reward> = { maren: { xp: 200, items: [['ember-core', 3], ['hollow-iron', 6]] }, tomo: { items: [['ember-flask', 3], ['dread-vial', 3]] }, ash: { xp: 200, ash: 300 } }, c = this.ctx.combat;
    this.ctx.flags.add(`gift:${id}`);
    this.reward(gifts[id] ?? {});
    c.heal(c.maxHp);
  }

  private read(n: Note) {
    this.ctx.audio.sfx('open', { pitch: 1.3 });
    this.play([[n.title, n.text], ['', n.by]], () => {
      this.ctx.events.emit('loreRead', { id: n.id });
      this.ctx.rpg.addXp(15);
      this.ctx.ui.toast(`Kept in your journal. ${this.lore.length} of ${NOTES.length}`);
    });
  }

  // --- Scenes -------------------------------------------------------------

  private queue(name: string, delay: number) { if (this.scenes.includes(name) || this.current === name) return; this.scenes.push(name); this.hold = Math.max(this.hold, delay); }
  private nextScene() { const s = this.scenes.shift(); if (s) this.scene(s); }

  private scene(name: string) {
    const [what, id] = name.split(':'), done = () => { this.current = null; this.ctx.save(); };
    this.current = name;
    if (what === 'grave') this.play(GRAVE, () => { done(); this.rise(); }, true);
    else if (what === 'again') this.play(AGAIN, () => { done(); this.rise(false); this.log.close('wake'); this.open('lantern'); }, true);
    else if (what === 'shard') this.shard(id as CourtId, done);
    else if (what === 'iori') { this.people.summon(); this.play(IORI.find((x) => x.id === id)?.script ?? [], () => { this.talked.add(id); done(); }); }
    else if (what === 'turn') this.turn(done);
    else if (what === 'last') this.endings.last(done);
  }

  /** Out of the ground, with the dead sun overhead. The lessons come only the first time. */
  private rise(teach = true) {
    const { hero, cam, player: p, audio } = this.ctx, f = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), side = new THREE.Vector3(f.z, 0, -f.x);
    const at = (ahead: number, across: number, up: number) => {
      const v = p.pos.clone().addScaledVector(f, ahead).addScaledVector(side, across);
      return v.setY(Math.max(p.pos.y, floorNear(this.ctx.world, v.x, v.z, p.pos.y) ?? 0) + up);
    };
    audio.sfx('heal', { pitch: 0.5 });
    hero.play('rise', { speed: 0.7 });
    cam.cinematic({ from: at(4.4, 1.6, 0.7), to: at(5.6, 0.4, 1.9), look: () => p.pos.clone().setY(p.pos.y + 1.2), seconds: 3.4, fov: 48 });
    this.ui.letterbox();
    this.ctx.ui.banner({ title: 'Ninety-nine days', subtitle: teach ? 'Prologue' : `Walk ${this.ctx.stakes.cycle + 1}`, kind: 'chapter', seconds: 3.6 });
    if (teach) this.lesson = new Tutorial(this.ctx, this.home);
  }

  private shard(id: CourtId, done: () => void) {
    this.play(COURTS[id].shard, () => {
      const n = this.memory.n, c = COUNTED[n], { audio, post, ui } = this.ctx;
      if (n >= 5 && !this.memory.has('turned')) { this.open('turn', true); this.log.track('turn'); }
      done();
      this.skyward();
      audio.sfx('bell', { pitch: 0.8 });
      post.flash(0xffd9a0, 0.7, 1.2);
      ui.banner({ title: c.title, subtitle: c.subtitle, kind: 'chapter' });
      this.ui.notice({ kind: 'Shard returned', title: `${n} of 5`, text: '', icon: SUN, color: elementColor(SOVEREIGNS[id].element) });
      this.whisper(c.say);
    }, true);
  }

  /** Turns the camera to the eclipse for a moment. */
  private skyward() {
    const { sky, player, cam } = this.ctx, sun = sky.light.position.clone().sub(sky.light.target.position).normalize();
    if (sun.y < 0.05) return;
    const eye = player.eye(new THREE.Vector3()), from = eye.clone().addScaledVector(sun.clone().setY(0).normalize(), -3.4);
    // Rise over the treetops so that nothing stands in front of it.
    cam.cinematic({ from, to: from.clone().setY(from.y + 17), look: eye.clone().addScaledVector(sun, 200), seconds: 4.4, fov: 52 });
    this.ui.letterbox();
  }
  private shine() { this.ctx.sky.shards = this.memory.n; }

  private turn(done: () => void) {
    const { ctx } = this, h = this.home, here = Math.hypot(ctx.player.pos.x - h.x, ctx.player.pos.z - h.z) < h.radius + 12;
    if (here) this.people.summon(6);
    this.play(TURN, () => this.play(HILL, () => this.play(PARTING, () => {
      ctx.flags.add('turned');
      this.log.close('turn'); this.open('meridian', true); this.log.track('meridian');
      ctx.post.flash(0xe3122c, 0.9, 1); ctx.cam.shake(0.8, 0.8); ctx.audio.sfx('void');
      ctx.fx.explosion(ctx.player.eye(new THREE.Vector3()), { color: 0xc4002f, radius: 3.5, seconds: 0.8 });
      ctx.ui.banner({ title: 'The Sixth Mouth', subtitle: 'Vey has your face', kind: 'chapter' });
      this.whisper([['', HOLLOW_CHEST]]);
      done();
    }, !here), true), !here);
  }

  newCycle() {
    this.log.restore({ states: [], tracked: null });
    this.slain.clear(); this.talked.clear();
    this.scenes = []; this.current = null; this.deaths = 0;
    this.shine();
  }

  // --- Saving -------------------------------------------------------------

  serialize(): Saved {
    return { quests: this.log.serialize(), slain: [...this.slain], talked: [...this.talked], pages: [...this.pages.read], lit: this.lit.map((l) => ({ ...l })), seen: [...this.seen], walked: [...this.walked], deaths: this.deaths, scenes: [...(this.current ? [this.current] : []), ...this.scenes] };
  }
  restore(data: unknown) {
    const d = data as Partial<Saved>, fill = <T>(set: Set<T>, from: T[] = []) => { set.clear(); for (const x of from) set.add(x); };
    if (d.quests) this.log.restore(d.quests);
    fill(this.slain, d.slain); fill(this.talked, d.talked); fill(this.seen, d.seen); fill(this.walked, d.walked);
    this.pages.read.clear();
    for (const [k, v] of d.pages ?? []) this.pages.read.set(k, v);
    this.lit.splice(0, this.lit.length, ...(d.lit ?? []));
    this.deaths = d.deaths ?? 0;
    this.scenes = [...(d.scenes ?? [])];
    this.shine();
  }
}
