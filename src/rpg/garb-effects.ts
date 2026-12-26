import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Ctx, type Damage, type GameEvents } from '../core/contract';
import type { Procs } from './procs';

const CLAW_REST = 1.5, FEATHER_REST = 2.5, CHOIR_REST = 4, WARD_REST = 30;
const MAX_HEAT = 3, HEAT_LASTS = 12;
const FEATHERS = 4;
const MOLTEN = 0xff7a1f, GHOST = 0xff2e3c, FUR = 0xe9ded0;
const _v = new THREE.Vector3();

/** The one thing each garb does. Harm goes out through `procs`, so it can never set off itself or anything else. */
export class GarbEffects {
  /** Seconds until the worn garb can act again. */
  private rest = 0;
  /** Cuts counted by the drums, or blows kept as heat. */
  private stored = 0;
  private storedFor = 0;
  private worn = '';

  constructor(private ctx: Ctx, private procs: Procs) {
    const { events } = ctx;
    events.on('swung', (e) => {
      if (this.worn === 'furnace-habit' && e.kind === 'heavy') this.erupt(e);
      if (e.landed <= 0) return;
      if (this.worn === 'wolf-pelt' && e.kind === 'sprint') this.claw(e); else if (this.worn === 'storm-train') this.drum(e.victims);
    });
    events.on('blocked', () => this.heat());
    events.on('parry', () => this.heat());
    events.on('perfectDodge', (e) => { if (this.worn === 'crimson-haori') this.shadow(e.attacker); });
    events.on('airJump', () => { if (this.worn === 'crow-mantle') this.feathers(); });
    events.on('cast', () => { if (this.worn === 'pale-tailcoat') this.sing(); });
    events.on('damage', (e) => { if (e.target.team === 'player' && e.dealt > 0) this.struck(); });
  }

  /** What one plain cut with the weapon in hand is worth. */
  private get cut() { const { rpg } = this.ctx; return (rpg.weaponDamage(rpg.selected) || 8) * rpg.stats.attack; }
  private near(range: number): Actor | undefined {
    const { combat, actors, player } = this.ctx, lock = combat.lockOn;
    return lock?.alive && lock.pos.distanceTo(player.pos) < range ? lock : actors.hostiles('player', player.pos, range)[0];
  }
  private chest() { const p = this.ctx.player.pos; return new THREE.Vector3(p.x, p.y + 1.2, p.z); }

  update(dt: number) {
    const id = this.ctx.rpg.garb;
    // A garb just put on has nothing saved up, or swapping would be a way to skip the wait.
    if (id !== this.worn) { this.worn = id; this.stored = 0; this.rest = id === 'empty-robe' ? WARD_REST : 0; }
    if (this.rest > 0 && (this.rest -= dt) <= 0) this.ready();
    if (this.stored > 0 && this.worn === 'furnace-habit' && (this.storedFor -= dt) <= 0) this.stored = 0;
    this.ctx.hero.setGarbGlow(this.lamps());
  }

  /** How full the garb is, for its lights. */
  private lamps() {
    switch (this.worn) {
      case 'storm-train': return this.stored / 3 + 0.08;
      case 'furnace-habit': return 0.12 + (this.stored / MAX_HEAT) * 0.88;
      case 'empty-robe': return this.rest > 0 ? 0 : 0.75;
      case 'pale-tailcoat': case 'crow-mantle': case 'wolf-pelt': return this.rest > 0 ? 0 : 0.5;
      default: return 0.35;
    }
  }
  private ready() {
    if (this.worn !== 'empty-robe') return;
    this.ctx.audio.sfx('whisper', { volume: 0.6 });
    this.ctx.fx.burst(this.chest(), { color: ELEMENT_COLOR.void, count: 14, speed: 2, size: 0.07, seconds: 0.6, gravity: -2 });
  }

  // --- Grave Coat ---

  drank() {
    if (this.ctx.rpg.garb !== 'grave-coat') return;
    const { fx, audio, player, actors } = this.ctx, at = this.chest();
    fx.ring(player.pos, { color: 0xffb070, radius: 4, seconds: 0.35, width: 0.3 });
    fx.smoke(player.pos, { color: 0x4a4048, count: 10, size: 0.7, seconds: 0.5 });
    audio.sfx('dash', { pitch: 0.7 });
    this.procs.later(0.03, () => {
      for (const a of actors.hostiles('player', at, 4)) {
        const away = new THREE.Vector3(a.pos.x - at.x, 0, a.pos.z - at.z).normalize().multiplyScalar(a.isBoss ? 2 : 11).setY(a.isBoss ? 0 : 3.5);
        a.takeDamage(this.procs.hurt(4, 'steel', { poise: a.isBoss ? 8 : 30, knockback: away }));
      }
    });
  }

  // --- Mourner's Pelt ---

  private claw({ victims, dir }: GameEvents['swung']) {
    const target = victims[0];
    if (this.rest > 0 || !target) return;
    this.rest = CLAW_REST;
    const harm = (this.cut * 0.5) / 3, facing = dir.clone();
    for (let i = 0; i < 3; i++) this.procs.later(0.1 + i * 0.05, () => {
      const at = this.procs.middle(target);
      at.y += 0.28 - i * 0.28;
      this.ctx.fx.slash(at, facing, { color: i === 1 ? FUR : ELEMENT_COLOR.blood, size: 1.5, roll: 0.75, seconds: 0.28, thickness: 0.5 });
      if (!i) this.ctx.audio.sfx('cleave', { at, pitch: 0.75, volume: 0.7 });
      if (target.alive) target.takeDamage(this.procs.hurt(harm, 'blood', { poise: 4, status: i === 2 ? { kind: 'bleed', seconds: 4, power: 2 } : undefined }));
    });
  }

  // --- Crow Mantle ---

  private feathers() {
    const { ctx } = this, from = this.chest(), near = ctx.actors.hostiles('player', from, 16);
    if (this.rest > 0 || !near.length) return;
    this.rest = FEATHER_REST;
    ctx.audio.sfx('swing', { pitch: 1.5 });
    ctx.fx.burst(from, { color: 0x7f93ff, count: 16, speed: 4, size: 0.07, seconds: 0.4 });
    const amount = this.cut * 0.22;
    for (let i = 0; i < FEATHERS; i++) this.procs.later(0.05 + i * 0.05, () => {
      const target = near[i % near.length], a = ctx.player.yaw + (i - (FEATHERS - 1) / 2) * 0.8, mesh = new THREE.Mesh(featherGeometry, featherMaterial);
      ctx.actors.shoot({
        pos: this.chest(), vel: new THREE.Vector3(-Math.sin(a) * 17, 5, -Math.cos(a) * 17), radius: 0.35, life: 1.6, team: 'player', homing: target.alive ? { target, rate: 9 } : undefined, mesh,
        onUpdate: (p) => { mesh.lookAt(_v.copy(p.pos).add(p.vel)); },
        onHit: (p) => { ctx.fx.burst(p.pos, { color: 0x7f93ff, count: 10, speed: 5, size: 0.06, seconds: 0.3 }); ctx.audio.sfx('hit', { at: p.pos, pitch: 1.5, volume: 0.5 }); },
        damage: this.procs.hurt(amount, 'steel', { poise: 5 }),
      });
    });
  }

  // --- Penitent Plate ---

  /** The holding on itself is in Melee; this shows that it happened. */
  private struck() {
    if (this.worn !== 'penitent-plate' || !this.ctx.hero.current?.startsWith('heavy')) return;
    const at = this.chest();
    this.ctx.fx.burst(at, { color: 0xffd08a, count: 26, speed: 8, size: 0.07, seconds: 0.45, gravity: 14 });
    this.ctx.fx.ring(this.ctx.player.pos, { color: 0xffd08a, radius: 1.8, seconds: 0.25 });
    this.ctx.audio.sfx('bell', { pitch: 0.7, volume: 0.7 });
  }

  // --- The Thousandth Haori ---

  private shadow(attacker: Actor | null) {
    const target = attacker?.alive ? attacker : this.near(6), from = this.chest();
    if (!target) return;
    const harm = this.cut * 0.6;
    for (let i = 0; i < 2; i++) this.procs.later(0.32 + i * 0.13, () => {
      if (!target.alive) return;
      const at = this.procs.middle(target), dir = at.clone().sub(from).setY(0).normalize();
      if (!i) this.ctx.fx.beam(from, at, { color: GHOST, width: 0.07, seconds: 0.2 });
      this.ctx.fx.slash(at, dir, { color: GHOST, size: 2.3, roll: i ? -0.8 : 0.8, seconds: 0.3, thickness: 0.7 });
      this.ctx.audio.sfx('cleave', { at, pitch: 1.1 + i * 0.15 });
      target.takeDamage(this.procs.hurt(harm, 'cleave', { poise: 10 }));
    });
  }

  // --- Unworn Wedding ---

  private drum(victims: readonly Actor[]) {
    const { fx, audio } = this.ctx;
    this.stored++;
    if (this.stored < 3) { audio.sfx('bell', { pitch: 1.6 + this.stored * 0.3, volume: 0.25 }); return; }
    const first = victims[0], amount = this.cut * 0.6;
    this.procs.later(0.06, () => {
      this.stored = 0;
      const hit = this.procs.middle(first);
      fx.lightning(hit.clone().setY(hit.y + 13), hit, { color: ELEMENT_COLOR.storm, width: 0.2, seconds: 0.28, branches: 4 });
      fx.light(hit, { color: ELEMENT_COLOR.storm, intensity: 4, radius: 8, seconds: 0.25 });
      audio.sfx('thunder', { at: hit, volume: 0.6, pitch: 1.2 });
      if (first.alive) first.takeDamage(this.procs.hurt(amount, 'storm', { poise: 8, status: { kind: 'shock', seconds: 2, power: 2 } }));
      let from = hit;
      for (const next of this.ctx.actors.hostiles('player', hit, 7).filter((a) => a !== first).slice(0, 2)) {
        const to = this.procs.middle(next);
        fx.lightning(from, to, { color: ELEMENT_COLOR.storm, width: 0.1, seconds: 0.25, branches: 2 });
        next.takeDamage(this.procs.hurt(amount * 0.65, 'storm', { poise: 5 }));
        from = to;
      }
    });
  }

  // --- Furnace Habit ---

  private heat() {
    if (this.worn !== 'furnace-habit') return;
    this.storedFor = HEAT_LASTS;
    if (this.stored >= MAX_HEAT) return;
    this.stored++;
    this.ctx.audio.sfx(this.stored === MAX_HEAT ? 'ready' : 'fire', { pitch: 0.7 + this.stored * 0.15, volume: 0.6 });
    this.ctx.fx.burst(this.chest(), { color: MOLTEN, count: 10 + this.stored * 6, speed: 3, size: 0.08, seconds: 0.6, gravity: -3 });
  }
  private erupt({ from, dir, range }: GameEvents['swung']) {
    if (!this.stored) return;
    const heat = this.stored, amount = this.cut * 0.5 * heat, reach = Math.max(4, range + 1.2), at = from.clone(), way = dir.clone();
    this.stored = 0;
    this.procs.later(0.04, () => {
      const { fx, audio, cam, actors } = this.ctx;
      for (let i = 1; i <= 2 + heat; i++) {
        const p = at.clone().addScaledVector(way, (i / (2 + heat)) * reach);
        fx.burst(p.setY(at.y - 0.5), { color: i % 2 ? MOLTEN : 0xffc46a, count: 9, speed: 7, size: 0.075, seconds: 0.45, gravity: 6, dir: _v.copy(way).setY(0.9), spread: 0.7 });
      }
      fx.light(at.clone().addScaledVector(way, 2), { color: MOLTEN, intensity: 0.8 + heat * 0.4, radius: 4.5, seconds: 0.3 });
      fx.slash(at, way, { color: MOLTEN, size: reach * 0.8, seconds: 0.3, thickness: 0.35 + heat * 0.1 });
      audio.sfx('explosion', { at, volume: 0.35 + heat * 0.15, pitch: 1.1 });
      cam.shake(0.1 + heat * 0.1);
      actors.damageCone('player', at, way, reach, 0.9, this.procs.hurt(amount, 'ember', { poise: 8 * heat, status: { kind: 'burn', seconds: 2 + heat, power: 3 } }));
    });
  }

  // --- Conductor's Tails ---

  private sing() {
    if (this.rest > 0 || !this.near(18)) return;
    this.rest = CHOIR_REST;
    const { fx, audio } = this.ctx;
    for (const [when, power, pitch] of [[0.35, 9, 1.5], [0.7, 9, 1.5], [1.4, 20, 1.1]]) this.procs.later(when, () => {
      const target = this.near(20);
      if (!target) return;
      const side = this.ctx.player.yaw, left = power > 9 ? 0 : when < 0.5 ? 0.45 : -0.45, from = this.chest().add(_v.set(Math.cos(side) * left, 0.75, -Math.sin(side) * left)), to = this.procs.middle(target);
      fx.beam(from, to, { color: ELEMENT_COLOR.frost, width: power > 9 ? 0.16 : 0.07, seconds: power > 9 ? 0.35 : 0.18 });
      fx.burst(to, { color: ELEMENT_COLOR.frost, count: power * 2, speed: 5, size: 0.08, seconds: 0.4 });
      fx.light(from, { color: ELEMENT_COLOR.frost, intensity: 2, radius: 3, seconds: 0.25 });
      audio.sfx('ice', { at: to, pitch, volume: 0.7 });
      target.takeDamage(this.procs.hurt(power * this.ctx.rpg.stats.rite, 'frost', { poise: power * 0.7, status: { kind: 'chill', seconds: power > 9 ? 3 : 1.5 } }));
    });
  }

  // --- Nobody's Robe ---

  /** True if the blow found nobody. Slow poisons and falls always find somebody. */
  wardOff(d: Damage): boolean {
    if (this.worn !== 'empty-robe' || this.rest > 0 || d.kind === 'dot' || d.kind === 'fall') return false;
    this.rest = WARD_REST;
    const { fx, audio, post, ui } = this.ctx, at = this.chest(), who = d.source;
    audio.sfx('void', { pitch: 1.2 });
    post.flash(0x1a0a30, 0.3, 0.25);
    fx.smoke(this.ctx.player.pos, { color: 0x140a20, count: 8, size: 0.6, seconds: 0.4 });
    fx.ring(this.ctx.player.pos, { color: ELEMENT_COLOR.void, radius: 2.6, seconds: 0.4 });
    ui.damage(at.clone().setY(at.y + 0.9), 0, { text: 'NOBODY', element: 'void' });
    if (who?.alive) this.procs.later(0.25, () => {
      if (!who.alive) return;
      const to = this.procs.middle(who);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; fx.beam(new THREE.Vector3(to.x + Math.cos(a) * 1.5, who.pos.y, to.z + Math.sin(a) * 1.5), to, { color: ELEMENT_COLOR.void, width: 0.12, seconds: 0.4 }); }
      fx.burst(to, { color: ELEMENT_COLOR.void, count: 26, speed: 4, size: 0.1, seconds: 0.5 });
      audio.sfx('blood', { at: to, pitch: 0.7 });
      who.takeDamage(this.procs.hurt(this.cut * 0.5, 'void', { poise: 14, status: { kind: 'gravity', seconds: 2 } }));
    });
    return true;
  }
}

const featherGeometry = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42); s.quadraticCurveTo(0.12, -0.05, 0.05, 0.32); s.lineTo(0, 0.5); s.lineTo(-0.05, 0.32); s.quadraticCurveTo(-0.12, -0.05, 0, -0.42);
  return new THREE.ShapeGeometry(s, 5).rotateX(Math.PI / 2);
})();
const featherMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.7, 2.4), side: THREE.DoubleSide });
