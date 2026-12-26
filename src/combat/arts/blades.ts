import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor, type Damage } from '../../core/contract';
import { Run, type Kit } from './kit';

/** The arts of the quick blades: katanas, twin blades and the rapier. */

const WHITE = 0xfff4dc;

/**
 * A sheathed pause, then a cut through a line that leaves only a thin white mark.
 * `late` runs `wait` seconds after the dash ends, with everyone the line passed through.
 */
function drawCut(k: Kit, reach: number, wait: number, late: (line: Actor[], from: THREE.Vector3, to: THREE.Vector3) => void): Run {
  const { ctx, combat } = k, p = ctx.player, from = new THREE.Vector3(), to = new THREE.Vector3();
  k.aim(reach + 2);
  k.anim('heavyCharge', 0.5);
  ctx.audio.sfx('charge', { pitch: 1.5, volume: 0.7 });
  const hand = ctx.hero.hand('R', new THREE.Vector3());
  ctx.fx.burst(hand, { color: WHITE, count: 8, speed: 1.5, size: 0.05, seconds: 0.3 });
  ctx.fx.light(hand, { color: WHITE, intensity: 1.5, radius: 3, seconds: 0.3 });
  ctx.cam.punch(-3);
  return new Run(0.46 + wait + 0.2, 0.5, [
    [0.3, () => {
      k.face();
      k.chest(from);
      p.dash(k.dir, reach / 0.14, 0.14, { careful: true, exit: 2 });
      k.anim('dashSlash', 0.36);
      ctx.audio.sfx('swingHeavy', { pitch: 1.25 });
      combat.ghosts.emit(4, 0.03, k.color, { strength: 0.7 });
      k.trail(0.25, WHITE);
    }],
    [0.46, () => {
      k.chest(to);
      ctx.fx.beam(from, to, { color: WHITE, width: 0.035, seconds: wait + 0.05 });
      ctx.audio.sfx('ready', { pitch: 2.4, volume: 0.3 });
    }],
    [0.46 + wait, () => late(k.gather(k.zone('pass', to, 1.4, 1.1, from)), from, to)],
  ], { move: 0 });
}

/** Gravebrand: the line hangs in the air, then everyone on it comes apart at once. */
export function burialDraw(k: Kit, honed: boolean): Run {
  const { ctx } = k, hurt: Actor[] = [];
  return drawCut(k, honed ? 8.5 : 6.5, 0.32, (line, from, to) => {
    ctx.fx.beam(from, to, { color: k.color, width: 0.14, seconds: 0.25 });
    for (const a of line) ctx.fx.slash(_c.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), k.dir, { color: k.color, size: 2.2, roll: 0.15, seconds: 0.22, thickness: 1.2 });
    k.strike(line, { damage: 3, poise: 2.6, push: 3, lift: 2, weight: 0.9, heavy: true, critBonus: 0.1 }, k.zone('pass', to, 1.4, 1.1, from), hurt, { kind: 'hobbled', seconds: 3 });
    if (honed) for (const a of hurt) if (a.alive) a.applyStatus('bleed', 3, Math.max(1, Math.round(k.blow * 0.08)));
    if (hurt.length) { k.land(0.9); k.word(hurt[0], 'HOBBLED'); }
    ctx.audio.sfx('cleave', { pitch: 0.9 });
  });
}

/** A Thousand Cuts: six cuts from nowhere on everyone the draw passed, then a seventh that waits. */
export function seventhBlade(k: Kit, honed: boolean): Run {
  const { ctx } = k, cuts = honed ? 8 : 6, hurt: Actor[] = [], at = new THREE.Vector3(), side = new THREE.Vector3();
  let line: Actor[] = [];
  // The six are not blows of the hand, so enchantments do not answer them. Only the seventh is.
  const cut = (n: number) => {
    let any = false;
    for (const a of line) {
      if (!a.alive) continue;
      at.set(a.pos.x, a.pos.y + a.height * (0.35 + 0.4 * ((n * 0.37) % 1)), a.pos.z);
      side.set(Math.cos(n * 2.4), 0, Math.sin(n * 2.4));
      ctx.fx.slash(at, side, { color: n % 2 ? WHITE : k.color, size: 1.5 + 0.3 * a.radius, roll: (n * 1.7) % 3 - 1.5, seconds: 0.14, thickness: 0.7 });
      if (k.extra(a, k.blow * 0.42, 'cleave', at, 'dot', false) > 0) any = true;
    }
    if (any) k.hits.feel(0.15, false, at);
    else ctx.audio.sfx('swing', { pitch: 1.5 + n * 0.06, volume: 0.6 });
  };
  const last = () => {
    for (const a of line) if (a.alive) ctx.fx.slash(at.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), k.dir, { color: ELEMENT_COLOR.cleave, size: 3, roll: 1.4, seconds: 0.3, thickness: 1.4 });
    k.strike(line, { damage: 1.3, poise: 2.5, push: 4, lift: 2, weight: 1, heavy: true, crit: true }, k.zone('spin', at, 1.5, 1), hurt);
    if (hurt.length) { k.land(1, ELEMENT_COLOR.cleave); ctx.slowmo(0.4, 0.3); }
    ctx.audio.sfx('cleave');
  };
  const run = drawCut(k, 6.5, 0.12, (passed) => {
    line = passed;
    for (let n = 0; n < cuts; n++) run.at(run.t + n * 0.07, () => cut(n));
    run.at(run.t + cuts * 0.07 + 0.28, last);
    run.length = run.t + cuts * 0.07 + 0.4;
  });
  return run;
}

/** Sixth Mouth: a lunge that bites, tears open every bleeding wound, and drinks. */
export function sayYourName(k: Kit, honed: boolean): Run {
  const { ctx, combat } = k, hurt: Actor[] = [], at = new THREE.Vector3();
  k.aim(8);
  k.anim('heavyCharge', 0.3);
  ctx.audio.sfx('whisper', { pitch: 0.7 });
  ctx.fx.smoke(ctx.player.pos, { color: 0x3a0010, count: 6, size: 0.6, seconds: 0.5, rise: 0.6 });
  return new Run(0.8, 0.58, [
    [0.22, () => {
      k.face();
      const far = k.target?.alive ? THREE.MathUtils.clamp(k.gap(3) - 1, 0, 6) : 3;
      if (far > 0.1) ctx.player.dash(k.dir, far / 0.16, 0.16, { careful: true });
      k.anim('dashSlash', 0.36);
      combat.ghosts.emit(3, 0.04, ELEMENT_COLOR.blood, { strength: 0.6 });
      ctx.audio.sfx('swingHeavy', { pitch: 0.8 });
    }],
    [0.4, () => {
      k.face();
      k.chest(at);
      const zone = k.zone('arc', at, 3.3, 0.95), mouth = _c.copy(at).addScaledVector(k.dir, 1.5);
      ctx.fx.slash(mouth, k.dir, { color: ELEMENT_COLOR.blood, size: 3.2, roll: 1.3, seconds: 0.3, thickness: 1.6 });
      ctx.fx.slash(mouth, k.dir, { color: 0x2a0008, size: 3.2, roll: -1.3, seconds: 0.3, thickness: 1.6 });
      ctx.fx.ring(_c.copy(ctx.player.pos).addScaledVector(k.dir, 1.5), { color: ELEMENT_COLOR.blood, radius: 2.6, seconds: 0.3, width: 0.2 });
      k.strike(k.gather(zone), { damage: 2.2, poise: 2.2, push: 1, lift: 1, weight: 0.8, heavy: true }, zone, hurt);
      let drunk = 0;
      for (const a of hurt) {
        const owed = k.drainBleed(a), point = _c.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
        drunk += k.blow * 2.2 + k.extra(a, owed * 1.5 + k.blow * 0.6, 'blood', point);
        ctx.fx.burst(point, { color: ELEMENT_COLOR.blood, count: owed ? 34 : 16, speed: 6, size: 0.1, seconds: 0.5, gravity: 14 });
      }
      if (!hurt.length) return;
      combat.heal(drunk * (honed ? 0.45 : 0.3));
      if (honed) combat.gainDread(10);
      ctx.audio.sfx('blood'); ctx.audio.sfx('heal', { volume: 0.5, pitch: 0.7 });
      k.land(0.8, ELEMENT_COLOR.blood);
    }],
  ], { move: 0 });
}

/** Twin Fangs: a spin that cuts all round, deepening every wound, then tears them all open. */
export function redWhirl(k: Kit, honed: boolean): Run {
  const { ctx } = k, p = ctx.player, length = honed ? 1.5 : 1.1, every = 0.11, at = new THREE.Vector3(), turn = new THREE.Vector3();
  const wounds = new Map<Actor, number>(), hurt: Actor[] = [];
  let clock = 0, n = 0;
  k.aim(4);
  ctx.audio.sfx('swingHeavy', { pitch: 1.4 });
  const spin = () => {
    k.chest(at);
    const zone = k.zone('spin', at, 2.9, Math.PI);
    k.strike(k.gather(zone), { damage: 0.4, poise: 0.5, push: 0.6, lift: 0.4, weight: 0.05 }, zone, hurt);
    // It carries itself into them, unless the player steers.
    k.face();
    if (k.target?.alive && k.gap(0) > 1 && !p.wish.x && !p.wish.y) p.dash(k.dir, 4.5, every, { careful: true });
    for (const a of hurt) {
      if (!a.alive) continue;
      const w = Math.min(6, (wounds.get(a) ?? 0) + 1);
      wounds.set(a, w);
      a.applyStatus('bleed', 3, Math.max(1, Math.round(k.blow * 0.03 * w)));
    }
    turn.set(Math.cos(n * 2.1), 0, Math.sin(n * 2.1));
    ctx.fx.slash(at, turn, { color: n % 2 ? WHITE : ELEMENT_COLOR.blood, size: 2.8, roll: n % 2 ? 0.25 : -0.25, seconds: 0.16, thickness: 0.8 });
    if (n % 2 === 0) { k.anim(n % 4 ? 'slash2' : 'slash1', 0.2); ctx.audio.sfx('swing', { pitch: 1.4 + (n % 3) * 0.1, volume: 0.7 }); }
    if (n % 3 === 0) k.combat.ghosts.emit(1, 0.02, ELEMENT_COLOR.blood, { strength: 0.35, seconds: 0.25 });
    n++;
  };
  const tear = () => {
    let any = false;
    for (const [a, w] of wounds) {
      if (!a.alive) continue;
      const owed = k.drainBleed(a), point = _c.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
      k.extra(a, owed * 1.6 + k.blow * 0.22 * w, 'blood', point);
      ctx.fx.burst(point, { color: ELEMENT_COLOR.blood, count: 26, speed: 7, size: 0.1, seconds: 0.5, gravity: 14 });
      ctx.fx.slash(point, k.dir, { color: ELEMENT_COLOR.blood, size: 2, roll: 1.2, seconds: 0.2 });
      any = true;
    }
    if (any) { ctx.audio.sfx('blood'); k.land(0.6, ELEMENT_COLOR.blood); }
  };
  return new Run(length + 0.15, length, [[length + 0.05, tear]], {
    lock: false, move: honed ? 0.95 : 0.75,
    tick: (dt, t) => {
      if (t > length) return;
      clock -= dt;
      if (clock <= 0) { clock += every; spin(); }
      if (p.onGround) p.vel.y = Math.min(p.vel.y, 0);
    },
  });
}

/** Choirglass: hold the note. The next blow that could be parried is turned aside and answered. */
export function heldNote(k: Kit, honed: boolean, refund: (share: number) => void): Run {
  const { ctx, combat } = k, hold = honed ? 1.7 : 1.3, thrusts = honed ? 8 : 6, at = new THREE.Vector3(), tip = new THREE.Vector3(), hurt: Actor[] = [];
  let caught = false, foe: Actor | null = null, shimmer = 0;
  k.aim(6);
  k.anim('guard', 0.2);
  ctx.audio.sfx('ice', { pitch: 1.6, volume: 0.6 });
  ctx.audio.sfx('bell', { pitch: 1.8, volume: 0.35 });
  ctx.fx.ring(ctx.player.pos, { color: ELEMENT_COLOR.frost, radius: 2, seconds: 0.5, width: 0.12 });
  const thrust = (i: number, last: boolean) => {
    if (foe?.alive) { k.target = foe; k.face(); }
    k.chest(at);
    const zone = k.zone('thrust', at, last ? 4.6 : 4, 0.6);
    tip.copy(at).addScaledVector(k.dir, zone.range).y += ((i * 0.37) % 1 - 0.5) * 0.6;
    ctx.fx.beam(_c.copy(at).addScaledVector(k.dir, 0.6), tip, { color: i % 2 ? WHITE : ELEMENT_COLOR.frost, width: last ? 0.12 : 0.05, seconds: 0.12 });
    ctx.fx.burst(tip, { color: ELEMENT_COLOR.frost, count: 5, speed: 4, size: 0.05, seconds: 0.2, dir: k.dir, spread: 0.6 });
    k.strike(k.gather(zone), { damage: last ? 1 : 0.42, poise: last ? 2 : 0.5, push: last ? 5 : 0.5, lift: 0.4, weight: last ? 0.8 : 0.08, critBonus: 0.2 }, zone, hurt);
    if (i % 2 === 0) k.anim(i % 4 ? 'slash2' : 'slash1', 0.12);
    ctx.audio.sfx('swing', { pitch: 1.7 + i * 0.05, volume: 0.6 });
  };
  const run: Run = new Run(hold + 0.25, hold + 0.25, [
    // Nothing came: one plain thrust, and the note is back sooner.
    [hold, () => { if (caught) return; thrust(0, true); refund(0.5); }],
  ], {
    move: 0,
    tick: (dt) => {
      if (caught || run.t > hold || (shimmer -= dt) > 0) return;
      shimmer = 0.18;
      ctx.fx.burst(ctx.hero.hand('R', at), { color: ELEMENT_COLOR.frost, count: 3, speed: 0.8, size: 0.05, seconds: 0.4, gravity: -1 });
      if (ctx.hero.current !== 'guard') ctx.hero.play('guard');
    },
    catch: (d: Damage) => {
      const parryable = d.parryable ?? (d.kind === undefined || d.kind === 'melee' || d.kind === 'projectile');
      if (caught || run.t > hold || !parryable) return false;
      caught = true; foe = d.source;
      const end = run.t + 0.12 + thrusts * 0.06 + 0.3;
      run.length = run.hold = end;
      combat.protect(0.45);
      ctx.slowmo(0.3, 0.35);
      ctx.post.flash(ELEMENT_COLOR.frost, 0.25, 0.25);
      ctx.audio.sfx('parry', { pitch: 1.5 }); ctx.audio.sfx('shatter', { pitch: 1.4, volume: 0.6 });
      ctx.fx.ring(ctx.player.pos, { color: ELEMENT_COLOR.frost, radius: 3.4, seconds: 0.35, width: 0.2 });
      if (foe?.alive) {
        foe.applyStatus('frozen', 1.6);
        k.word(foe, 'ANSWERED', true);
        k.target = foe; k.face();
        const far = k.gap(0) - 1.2;
        if (far > 0.3) ctx.player.dash(k.dir, Math.min(6, far) / 0.12, 0.12, { careful: true });
      }
      for (let i = 0; i < thrusts; i++) run.at(run.t + 0.12 + i * 0.06, () => thrust(i, i === thrusts - 1));
      return true;
    },
  });
  return run;
}

const _c = new THREE.Vector3();
