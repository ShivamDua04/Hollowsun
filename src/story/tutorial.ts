import * as THREE from 'three';
import type { Actor, Ctx, Site } from '../core/contract';
import type { UI } from '../ui/ui';
import { floorNear } from './ground';
import { LESSONS, type Lesson, type LessonId } from './script/prologue';

const ORDER: LessonId[] = ['walk', 'cut', 'heavy', 'dodge', 'guard', 'finish', 'heal', 'rite', 'lantern'];
/** Someone who strays this far has decided they know how it works. */
const STRAYED = 130;
/** Seconds before the advice becomes plainer, and before anything close to right is accepted. */
const STUCK = 22, KIND = 75;
const FLASK = 'ember-flask';

/** The walk from the grave to the lantern. Every lesson is a real fight, and none of them ends until it has been done. */
export class Tutorial {
  private at = -1; private age = 0; private start: THREE.Vector3; private wait = 0; private alone = 0; private done = 0; private helped = false; private was: string | null = null; private flasks = 0; private tried = 0;
  private offs: (() => void)[]; private sent: Actor[] = [];

  constructor(private ctx: Ctx, private home: Site) {
    this.start = ctx.player.pos.clone();
    this.offs = [
      ctx.events.on('kill', (e) => { if (e.byPlayer) this.saw('cut'); }),
      ctx.events.on('parry', () => this.saw('guard')),
      ctx.events.on('cast', () => this.saw('rite')),
    ];
    // Picks up where the last visit left off.
    this.at = Math.max(-1, ORDER.findIndex((id) => !ctx.flags.has(`lesson:${id}`)) - 1);
    this.next();
  }
  private get ui() { return this.ctx.ui as UI; }
  private get id() { return ORDER[this.at]; }
  private get goal() { return (LESSONS[this.id] as Lesson).goal ?? 1; }
  get strayed() { const p = this.ctx.player.pos; return Math.hypot(p.x - this.start.x, p.z - this.start.z); }
  get gone() { return this.strayed > STRAYED; }
  get learned() { return this.id === 'lantern'; }
  /** For the quest line, such as "Lesson 3 of 8: Heavy cut". */
  get progress() { return this.learned ? 'Walk to the lantern light' : `Lesson ${this.at + 1} of ${ORDER.length - 1}: ${LESSONS[this.id].name}`; }

  /** Whoever was brought here to practise on goes too, or they would follow the player home. */
  stop() { this.offs.forEach((f) => f()); this.ui.teach(null); for (const a of this.sent) if (a.alive) this.ctx.actors.remove(a); }

  private saw(id: LessonId) {
    if (id !== this.id || this.done >= this.goal) return;
    this.done++;
    if (this.done < this.goal) { this.show(); return; }
    this.ctx.flags.add(`lesson:${id}`);
    this.wait = 1.1;
    this.ctx.audio.sfx('ready', { pitch: 1.2 });
    this.ui.teach(['✓'], LESSONS[id].name);
  }

  private show() {
    const l: Lesson = LESSONS[this.id];
    this.ui.teach([...l.keys], `${(this.helped && l.help) || l.text}${this.goal > 1 ? `  ${this.done}/${this.goal}` : ''}`);
  }

  private next() {
    this.at++; this.age = this.done = this.alone = this.tried = 0; this.helped = false;
    const { ctx } = this, c = ctx.combat;
    if (this.at) this.ui.hush(); // what matters now comes first
    for (const s of LESSONS[this.id].say) this.ui.whisper('Vey', s);
    if (this.id === 'heal') {
      if (!ctx.rpg.count(FLASK)) ctx.rpg.give(FLASK, 1, true);
      c.hp = Math.min(c.hp, Math.round(c.maxHp * 0.5));
    }
    if (this.id === 'rite') c.dread = c.maxDread;
    this.flasks = ctx.rpg.count(FLASK);
    this.show();
    if (this.fights) this.send(this.id === 'rite' ? 2 : 1);
  }
  /** Lessons that need somebody to practise on. */
  private get fights() { return !['walk', 'heal', 'lantern'].includes(this.id); }

  /** Brings the dead up the road, between the player and the light. */
  private send(n: number) {
    const { ctx } = this, p = ctx.player.pos, to = new THREE.Vector3(this.home.x - p.x, 0, this.home.z - p.z);
    // Never into the village.
    if (to.length() < this.home.radius + 12) to.negate();
    to.normalize();
    for (let i = ctx.actors.hostiles('player', p, 22).length; i < n; i++) {
      const side = (i - (n - 1) / 2) * 4, x = Math.floor(p.x + to.x * 8 - to.z * side) + 0.5, z = Math.floor(p.z + to.z * 8 + to.x * side) + 0.5, y = floorNear(ctx.world, x, z, p.y);
      const a = y === null ? null : ctx.actors.spawn('husk', new THREE.Vector3(x, y, z), { tier: 1 });
      if (a) this.sent.push(a);
    }
  }

  update(dt: number) {
    const { ctx } = this, c = ctx.combat, now = ctx.hero.current, id = this.id;
    if (this.gone) { this.ui.teach(null); return; }
    this.age += dt;
    if (id === 'lantern') { if (this.age > 12) this.ui.teach(null); return; }
    // Nobody dies while learning.
    if (c.hp < c.maxHp * 0.3 && id !== 'heal') c.heal(c.maxHp * 0.35);
    // Vey finishes the thought before the next lesson starts, or it would be cut off. Not for ever, though.
    if (this.done >= this.goal) { if ((this.wait -= dt) <= 0 && !ctx.cam.inCinematic && (!this.ui.speaking || this.wait < -8)) this.next(); return; }

    const began = now !== this.was ? now : null, foe = this.fights && ctx.actors.hostiles('player', ctx.player.pos, 7).length > 0;
    this.was = now;
    if (id === 'walk' && (this.strayed > 4.5)) this.saw('walk');
    if (began === 'heavy') this.saw('heavy');
    if (began === 'execute') this.saw('finish');
    if ((began === 'dash' || began === 'dashSlash') && foe) this.saw('dodge');
    if (began === 'guard' && foe) this.tried++;
    if (id === 'heal') { const n = ctx.rpg.count(FLASK); if (n < this.flasks) this.saw('heal'); this.flasks = n; }

    if (!this.helped && this.age > STUCK && (LESSONS[id] as Lesson).help) { this.helped = true; this.show(); }
    // Timing takes practice. After honest tries the lesson lets go, and the journal keeps the words.
    if (this.age > KIND && ((id === 'guard' && this.tried > 3) || (id === 'finish' && this.tried > 3))) this.saw(id);
    if (!this.fights) return;
    this.alone = ctx.actors.hostiles('player', ctx.player.pos, 24).length ? 0 : this.alone + dt;
    if (this.alone > 1.4) { this.alone = 0; this.send(id === 'rite' ? 2 : 1); }
  }
}
