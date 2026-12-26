import * as THREE from 'three';
import { SOVEREIGNS, type Ctx, type Site, type SovereignId } from '../core/contract';
import { Duel } from '../actors/bosses/duel';
import { Runner, type Script } from '../actors/bosses/kit/script';
import { HERALDS } from '../actors/heralds/roster';
import type { Creature } from '../actors/mobs/creature';
import { el } from '../ui/dom';
import { type NightPlan, clock, keepRecord, recordKey } from './trial';

const ORDER: readonly SovereignId[] = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil', 'vey'];
const FLASK = 'ember-flask';
/** Flasks to start the night with, if the build carries that many. One more after each Sovereign. */
const START_FLASKS = 3;

/**
 * Runs a Long Night: walks the player from arena to arena and starts each fight in turn. The clock only runs
 * while something is trying to kill you, so the farewells and the walk between courts cost nothing.
 */
export class Rush {
  private flow = new Runner();
  private duel: Duel | null = null;
  private fighting = false; private over = false;
  private time = 0;
  private stage = '';
  private hud = el('div', 'night-clock', el('small', {}, ''), el('b', {}, '0:00.0'));
  private shown = '';

  /** `flaskMax` is how many flasks the build can carry. */
  constructor(private ctx: Ctx, private plan: NightPlan, private flaskMax: () => number) {
    document.getElementById('hud')?.append(this.hud);
    ctx.events.on('playerDeath', () => { if (!this.over) this.fall(); });
    ctx.events.on('sovereignEngaged', () => { this.fighting = true; });
    this.flow.run(this.night());
  }

  /** Seconds on the clock so far. Read by tests. */
  get seconds() { return this.time; }
  /** The fight running now, if any. Read by tests. */
  get current() { return this.duel; }

  update(dt: number) {
    if (dt <= 0) return;
    if (this.fighting && !this.over) this.time += dt;
    this.duel?.update(dt);
    if (this.duel?.state === 'over') this.duel = null;
    this.flow.tick(dt);
    const shown = clock(this.time);
    if (shown !== this.shown) { this.shown = shown; this.hud.lastElementChild!.textContent = shown; }
  }

  private *night(): Script {
    const { ctx } = this, arenas = ctx.world.gen.structures.major.filter((s) => s.kind === 'arena');
    ctx.combat.heal(ctx.combat.maxHp);
    this.flasks(START_FLASKS);
    for (const [i, id] of ORDER.entries()) {
      const site = arenas.find((s) => s.sovereign === id || s.id === `arena-${id}`);
      if (!site) continue;
      yield* this.travel(site);
      ctx.ui.banner({ title: 'The Long Night', subtitle: `${i + 1} of ${ORDER.length}. ${SOVEREIGNS[id].name}`, kind: 'chapter', seconds: 2.4 });
      yield 2.4;
      const h = this.plan.heralds ? HERALDS.find((x) => x.serves === id) : undefined;
      if (h) {
        this.label(h.name);
        const at = this.ahead(9), foe = ctx.actors.spawn(h.kind, at, { tier: site.tier }) as Creature | null;
        if (foe) {
          foe.yaw = Math.atan2(-(ctx.player.pos.x - at.x), -(ctx.player.pos.z - at.z));
          this.fighting = true;
          while (foe.alive) yield;
          this.fighting = false;
          yield 2.6;
          ctx.actors.remove(foe);
        }
        ctx.combat.heal(ctx.combat.maxHp);
      }
      this.label(SOVEREIGNS[id].name);
      const duel = new Duel(ctx, site);
      this.duel = duel;
      duel.start(1, true);
      while (duel.boss.alive) yield;
      this.fighting = false;
      while (this.duel) yield;
      ctx.combat.heal(ctx.combat.maxHp);
      this.flasks(this.flasksLeft + 1);
    }
    yield* this.dawn();
  }

  /** The night is over. Writes the time and goes home. */
  private *dawn(): Script {
    const { ctx } = this, mark = keepRecord(recordKey(ctx.stakes.difficulty, this.plan.heralds), this.time);
    this.over = true;
    ctx.audio.music('victory');
    ctx.ui.banner({ title: 'Morning', subtitle: `${clock(this.time)}${mark.best ? '. Your best night.' : ''}${mark.first ? ' You are now Who Outlasted the Night.' : ''}`, kind: 'victory', seconds: 7 });
    yield 7.5;
    this.leave();
  }

  /** Death ends the night. The game stops on the death screen, so the way home runs on the wall clock. */
  private fall() {
    this.over = true; this.fighting = false;
    this.flow.stop();
    this.ctx.ui.banner({ title: 'The night wins', subtitle: `${this.stage}. ${clock(this.time)}`, kind: 'death', seconds: 4 });
    setTimeout(() => this.leave(), 4000);
  }
  private leave() { this.hud.remove(); location.reload(); }

  /** Out of one court and into the next, through a flash of white. */
  private *travel(site: Site): Script {
    const { ctx } = this, p = ctx.player, r = Math.min(site.radius, 30);
    ctx.post.flash(0xffffff, 0.8, 0.6);
    ctx.combat.freeze(9);
    const from = new THREE.Vector3(site.x + 0.5, 0, site.z + r * 0.45 + 0.5);
    p.pos.set(from.x, 120, from.z); p.vel.set(0, 0, 0);
    for (let wait = 0; wait < 30 && ctx.world.progress(site.x, site.z, 1) < 1; wait += 0.25) yield 0.25;
    p.pos.y = ctx.world.topSolid(Math.floor(from.x), Math.floor(from.z)) + 1;
    p.vel.set(0, 0, 0);
    p.yaw = 0; p.pitch = 0;
    ctx.combat.freeze(0.4);
    yield 0.5;
  }

  private ahead(by: number) {
    const p = this.ctx.player, x = p.pos.x - Math.sin(p.yaw) * by, z = p.pos.z - Math.cos(p.yaw) * by;
    return new THREE.Vector3(x, this.ctx.world.topSolid(Math.floor(x), Math.floor(z)) + 1, z);
  }

  private label(what: string) { this.stage = what; this.hud.firstElementChild!.textContent = what; }

  /** Sets the flasks, never past what the build can carry. */
  private flasks(n: number) {
    const { rpg } = this.ctx, s = rpg.slots.find((x) => x?.id === FLASK), want = Math.min(this.flaskMax(), n);
    if (s) s.count = want; else rpg.give(FLASK, want, true);
  }
  private get flasksLeft() { return this.ctx.rpg.slots.find((x) => x?.id === FLASK)?.count ?? 0; }
}
