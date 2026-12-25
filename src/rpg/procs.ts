import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage, type Element, type GameEvents } from '../core/contract';
import { host, type RpgHost } from './host';

interface Later { at: number; run: () => void }

/**
 * Triggered effects of skills, charms and enchantments. They react to events and act a moment later
 * from `update`, so an effect can never re-enter the hit that caused it.
 * Everything they deal is a 'dot', which keeps them from triggering each other.
 */
export class Procs {
  private queue: Later[] = [];
  private hits = { crescent: 0, storm: 0, frost: 0, well: 0, rites: 0 };
  private wickReady = true;
  private spent = 0;

  constructor(private ctx: Ctx) {
    const { events } = ctx;
    events.on('damage', (e) => { if (e.target.team === 'player') this.wounded(e); else if (e.info.source?.team === 'player' && e.dealt > 0) this.struck(e); });
    events.on('kill', (e) => { if (e.byPlayer) this.killed(e.actor); });
    events.on('parry', () => this.parried());
    events.on('cast', (e) => this.cast(e));
    events.on('shrineRest', () => { this.wickReady = true; });
  }

  private get rpg(): RpgHost { return host(this.ctx); }
  private later(seconds: number, run: () => void) { this.queue.push({ at: this.ctx.time + seconds, run }); }
  private gainDread(n: number) { const c = this.ctx.combat; c.dread = Math.min(c.maxDread, c.dread + n); }
  private middle(a: Actor) { return new THREE.Vector3(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z); }
  private hurt(amount: number, element: Element, extra?: Partial<Damage>): Damage {
    return { amount, element, source: this.ctx.combat.actor, kind: 'dot', parryable: false, ...extra };
  }

  update() {
    if (!this.queue.length) return;
    const due = this.queue.filter((l) => l.at <= this.ctx.time);
    if (!due.length) return;
    this.queue = this.queue.filter((l) => l.at > this.ctx.time);
    for (const l of due) l.run();
  }

  // --- The player hits something ---

  private struck({ target, info, dealt }: GameEvents['damage']) {
    if (info.kind === 'rite' || info.kind === 'projectile') {
      if (this.rpg.rank('rite-brand')) target.applyStatus('marked', 4);
      return;
    }
    if (info.kind !== 'melee') return;
    const { rpg, ctx } = this, alive = target.hp > 0;
    if (rpg.wears('thousandth-petal')) rpg.buff('petal', { attack: 0.03 }, 6, 15);

    if (alive && rpg.rank('blade-opening') && target.hp + dealt >= target.maxHp) {
      this.later(0.09, () => { if (target.alive) { this.cutAgain(target, ELEMENT_COLOR.cleave); target.takeDamage(this.hurt(dealt * 0.6, 'cleave')); } });
    }
    if (alive && rpg.rank('blade-rites') && !target.isBoss && target.hp < target.maxHp * 0.18) {
      this.later(0.06, () => {
        if (!target.alive) return;
        const at = this.middle(target);
        ctx.fx.slash(at, this.facing(), { color: ELEMENT_COLOR.blood, size: 2.2, roll: 1.2 });
        ctx.fx.burst(at, { color: ELEMENT_COLOR.blood, count: 34, speed: 7, size: 0.12, seconds: 0.6 });
        ctx.audio.sfx('crit', { at }); this.gainDread(5);
        target.takeDamage(this.hurt(target.maxHp, 'blood', { crit: true }));
      });
    }
    if (rpg.rank('blade-crescent') && ++this.hits.crescent >= 6) { this.hits.crescent = 0; this.later(0.05, () => this.crescent(dealt)); }

    const echo = rpg.heldEnchant('echo');
    if (alive && echo && Math.random() < echo * 0.18) {
      this.later(0.16, () => { if (target.alive) { this.cutAgain(target, ELEMENT_COLOR.cleave); target.takeDamage(this.hurt(dealt * 0.5, 'cleave')); } });
    }
    const storm = rpg.heldEnchant('stormcall');
    if (storm && ++this.hits.storm >= 3) { this.hits.storm = 0; this.later(0.05, () => this.arc(target, dealt * 0.4, 2 + storm)); }
    const frost = rpg.heldEnchant('rimeheart');
    if (alive && frost && ++this.hits.frost >= 7 - frost) {
      this.hits.frost = 0;
      target.applyStatus('frozen', 1.1 + frost * 0.2);
      ctx.fx.burst(this.middle(target), { color: ELEMENT_COLOR.frost, count: 24, speed: 4, seconds: 0.5 });
      ctx.audio.sfx('ice', { at: target.pos });
    }
    const well = rpg.heldEnchant('gravewell');
    if (well && ++this.hits.well >= 5) { this.hits.well = 0; const at = this.middle(target); this.later(0.05, () => this.pull(at, 5 + well)); }
  }

  private facing() { const y = this.ctx.player.yaw; return new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)); }

  private cutAgain(target: Actor, color: number) {
    this.ctx.fx.slash(this.middle(target), this.facing(), { color, size: 1.5, roll: (Math.random() - 0.5) * 2.6, seconds: 0.18 });
    this.ctx.audio.sfx('cleave', { at: target.pos, volume: 0.5, pitch: 1.3 });
  }

  private crescent(dealt: number) {
    const { ctx } = this, from = new THREE.Vector3(), dir = new THREE.Vector3();
    ctx.combat.aim(from, dir);
    const mesh = new THREE.Mesh(crescentGeometry, crescentMaterial);
    ctx.fx.slash(from.clone().addScaledVector(dir, 1), dir, { color: ELEMENT_COLOR.cleave, size: 3, roll: 0 });
    ctx.audio.sfx('cleave', { pitch: 0.8 });
    ctx.actors.shoot({
      pos: from.addScaledVector(dir, 1.2), vel: dir.clone().multiplyScalar(26), radius: 1.1, life: 0.6, team: 'player', pierce: true, mesh,
      damage: this.hurt(Math.max(8, dealt * 0.9), 'cleave', { poise: 15, knockback: dir.clone().multiplyScalar(4).setY(2) }),
    });
  }

  private arc(first: Actor, amount: number, jumps: number) {
    const { ctx } = this, seen = new Set([first.id]);
    let from = this.middle(first);
    for (let i = 0; i < jumps; i++) {
      const next = ctx.actors.hostiles('player', from, 7).find((a) => !seen.has(a.id));
      if (!next) break;
      seen.add(next.id);
      const to = this.middle(next);
      ctx.fx.lightning(from, to, { color: ELEMENT_COLOR.storm, width: 0.1, seconds: 0.22, branches: 2 });
      next.takeDamage(this.hurt(amount, 'storm', { status: { kind: 'shock', seconds: 2, power: 2 } }));
      from = to;
    }
    if (seen.size > 1) ctx.audio.sfx('zap', { at: first.pos });
  }

  private pull(at: THREE.Vector3, radius: number) {
    const { ctx } = this, v = new THREE.Vector3();
    ctx.fx.ring(at.clone().setY(at.y - 0.9), { color: ELEMENT_COLOR.void, radius: radius * 0.8, seconds: 0.45 });
    ctx.fx.burst(at, { color: ELEMENT_COLOR.void, count: 30, speed: 5, seconds: 0.5 });
    ctx.audio.sfx('void', { at, volume: 0.6 });
    for (const a of ctx.actors.hostiles('player', at, radius)) {
      if (a.isBoss) continue;
      v.set(at.x - a.pos.x, 0, at.z - a.pos.z);
      const d = v.length();
      a.vel.addScaledVector(v.normalize(), Math.min(14, d * 3.6)).setY(Math.max(a.vel.y, 3));
      a.applyStatus('stagger', 0.35);
    }
  }

  // --- Kills, parries, rites, wounds ---

  private killed(actor: Actor) {
    const { rpg, ctx } = this;
    const reaper = rpg.rank('blade-reaper');
    if (reaper) rpg.buff('reaper', { attack: 0.04 * reaper, speed: 0.04 * reaper }, 7, 4);
    if (rpg.rank('rite-tithe')) this.gainDread(8);
    if (rpg.wears('hollow-tongue')) this.gainDread(10);
    const requiem = rpg.heldEnchant('requiem');
    if (requiem) rpg.buff('requiem', { attack: 0.06 * requiem }, 6, 3);
    const ember = rpg.heldEnchant('emberbite');
    if (ember && actor.hasStatus('burn')) this.burst(actor, 'ember', 2.6 + ember * 0.4, 8 + ember * 8, { kind: 'burn', seconds: 4, power: 2 + ember });
    if (rpg.wears('choir-mask')) this.burst(actor, 'frost', 4, 14 * ctx.rpg.stats.rite, { kind: 'chill', seconds: 4 });
  }

  private burst(actor: Actor, element: Element, radius: number, amount: number, status: Damage['status']) {
    const at = this.middle(actor), color = ELEMENT_COLOR[element];
    this.later(0.12, () => {
      this.ctx.fx.ring(at, { color, radius, seconds: 0.35 });
      this.ctx.fx.burst(at, { color, count: 32, speed: 7, seconds: 0.5 });
      this.ctx.audio.sfx(element === 'frost' ? 'shatter' : 'fire', { at });
      this.ctx.actors.damageArea('player', at, radius, this.hurt(amount, element, { status }));
    });
  }

  private parried() {
    const { rpg, ctx } = this;
    if (rpg.rank('blade-riposte')) rpg.buff('riposte', { attack: 0.6 }, 3);
    if (!rpg.wears('mirror-shard')) return;
    ctx.combat.heal(Math.round(ctx.combat.maxHp * 0.08));
    ctx.fx.ring(ctx.player.pos, { color: ELEMENT_COLOR.frost, radius: 5, seconds: 0.4 });
    ctx.audio.sfx('ice');
    this.later(0.05, () => ctx.actors.damageArea('player', ctx.player.pos, 5, this.hurt(8 * rpg.stats.rite, 'frost', { status: { kind: 'frozen', seconds: 1.4 } })));
  }

  private cast({ rite }: GameEvents['cast']) {
    const { rpg, ctx } = this, c = ctx.combat;
    // Dread may be spent before or after the event, so look at the higher of the two.
    const before = Math.max(c.dread, this.spent);
    const blade = rpg.rank('rite-blade'), mercy = rpg.rank('rite-mercy');
    if (blade) rpg.buff('spellblade', { attack: 0.12 * blade }, 5);
    if (mercy) c.heal(Math.round(c.maxHp * 0.025 * mercy));
    if (rpg.rank('rite-voice') && ++this.hits.rites >= 4) { this.hits.rites = 0; this.later(0.02, () => { this.gainDread(rite.cost); ctx.ui.subtitle('Vey', 'On the house.', 1.6); }); }
    if (rpg.rank('rite-overflow') && before >= c.maxDread * 0.9) this.later(0.15, () => {
      const at = ctx.player.pos;
      ctx.fx.explosion(at.clone().setY(at.y + 1), { color: ELEMENT_COLOR.void, radius: 6, seconds: 0.5 });
      ctx.fx.ring(at, { color: ELEMENT_COLOR.void, radius: 8, seconds: 0.5 });
      ctx.audio.sfx('void');
      ctx.actors.damageArea('player', at, 7, this.hurt(38 * rpg.stats.rite, 'void', { poise: 50 }), true);
    });
    if (rpg.wears('storm-vow')) this.later(0.1, () => {
      const t = ctx.actors.hostiles('player', ctx.player.pos, 18)[0];
      if (!t) return;
      const at = this.middle(t);
      ctx.fx.lightning(at.clone().setY(at.y + 16), at, { color: ELEMENT_COLOR.storm, width: 0.28, seconds: 0.3, branches: 5 });
      ctx.fx.light(at, { color: ELEMENT_COLOR.storm, intensity: 5, radius: 10, seconds: 0.3 });
      ctx.audio.sfx('thunder', { at });
      t.takeDamage(this.hurt(26 * rpg.stats.rite, 'storm', { poise: 30, status: { kind: 'shock', seconds: 3, power: 3 } }));
    });
  }

  private wounded({ info, dealt }: GameEvents['damage']) {
    if (dealt <= 0 || info.kind === 'fall') return;
    const { rpg, ctx } = this, c = ctx.combat, source = info.source;
    rpg.dropBuff('petal');
    if (rpg.wears('nail-of-spite')) rpg.buff('spite', { attack: 0.45 }, 5);
    if (source && source.team !== 'player' && info.kind === 'melee' && rpg.wears('saints-cinder')) {
      this.later(0.05, () => { if (source.alive) { source.applyStatus('burn', 5, 6 * rpg.stats.rite); ctx.fx.burst(this.middle(source), { color: ELEMENT_COLOR.ember, count: 18, speed: 4, seconds: 0.5 }); } });
    }
    if (rpg.rank('body-wick') && this.wickReady && c.hp > 0 && c.hp < c.maxHp * 0.25) {
      this.wickReady = false;
      this.later(0.05, () => {
        if (c.dead) return;
        const at = ctx.player.pos;
        c.heal(Math.round(c.maxHp * 0.4));
        ctx.post.flash(0xffb060, 0.7, 0.5); ctx.slowmo(0.35, 0.5);
        ctx.fx.ring(at, { color: 0xffb060, radius: 7, seconds: 0.5 });
        ctx.audio.sfx('shrine');
        ctx.ui.subtitle('Vey', 'Not yet. I have not finished with you.', 3);
        ctx.actors.damageArea('player', at, 6, this.hurt(10, 'ember', { poise: 60 }));
      });
    }
  }

  /** Remembers Dread from the previous frame, before a cast could spend it. */
  observe() { this.spent = this.ctx.combat.dread; }

  serialize() { return { wickReady: this.wickReady }; }
  restore(d: { wickReady?: boolean } | undefined) { this.wickReady = d?.wickReady ?? true; }
}

const crescentGeometry = (() => {
  const outer = new THREE.Shape();
  outer.absarc(0, 0, 1.5, Math.PI * 0.12, Math.PI * 0.88, false);
  outer.quadraticCurveTo(0, 0.95, 1.5 * Math.cos(Math.PI * 0.12), 1.5 * Math.sin(Math.PI * 0.12));
  return new THREE.ShapeGeometry(outer, 20).translate(0, -1, 0).rotateX(Math.PI / 2);
})();
const crescentMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.35, 0.5), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
