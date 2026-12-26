import * as THREE from 'three';
import { ELEMENT_COLOR, type Actor } from '../../core/contract';
import { Run, type Kit } from './kit';

/** The arts of the long and heavy weapons: greatswords, the hammer, the scythe and the spears. */

/** Smoke, sparks and a ring where something heavy meets the ground. */
function quake(k: Kit, at: THREE.Vector3, radius: number, color: number, loud: number) {
  const { fx, audio } = k.ctx;
  fx.ring(at, { color, radius, seconds: 0.35, width: 0.3 });
  fx.smoke(at, { color: 0x3a3238, count: 6 + Math.round(8 * loud), size: 0.8, seconds: 0.7, rise: 1 });
  fx.burst(at, { color: 0xffb070, count: 10 + Math.round(18 * loud), speed: 8, size: 0.08, seconds: 0.5, gravity: 18 });
  if (loud > 0.3) audio.sfx('explosion', { at, volume: 0.25 + 0.4 * loud, pitch: 0.75 + 0.2 * (1 - loud) });
}

/** Mournweight: an overhead blow, and a crack that runs along the ground, throwing up all it passes. */
export function earthsplitter(k: Kit, honed: boolean): Run {
  const { ctx } = k, p = ctx.player, steps = honed ? 8 : 6, at = new THREE.Vector3(), ground = new THREE.Vector3(), hit = new Set<Actor>(), hurt: Actor[] = [];
  k.aim(10);
  k.anim('heavyCharge', 0.45);
  ctx.audio.sfx('charge', { pitch: 0.7 });
  ctx.fx.smoke(p.pos, { color: 0x4a4048, count: 5, size: 0.5, seconds: 0.4, rise: 0.2 });
  const crack = (i: number) => {
    at.copy(k.start).addScaledVector(k.dir, 1.8 + i * 1.3);
    at.y = p.pos.y + 1.1;
    const zone = k.zone('slam', at, 0.01, 1.8);
    const fresh = k.gather(zone).filter((a) => !hit.has(a));
    for (const a of fresh) hit.add(a);
    k.strike(fresh, { damage: 2.6, poise: 3, push: 3, lift: 8, weight: 0.75, heavy: true }, zone, hurt, { kind: 'dazed', seconds: 2.4 });
    if (hurt.length) k.word(hurt[0], 'DAZED');
    k.hits.chip(zone, true);
    ground.set(at.x, p.pos.y + 0.06, at.z);
    quake(k, ground, 1.8, ELEMENT_COLOR.cleave, i % 2 ? 0.2 : 0.6);
    ctx.fx.beam(ground, _c.copy(ground).setY(ground.y + 1.4 + (i % 3) * 0.5), { color: 0xffb070, width: 0.16, seconds: 0.25 });
  };
  const burst = () => {
    at.copy(k.start).addScaledVector(k.dir, 1.8 + steps * 1.3);
    at.y = p.pos.y + 1.1;
    const zone = k.zone('slam', at, 0.01, 3);
    k.strike(k.gather(zone), { damage: 1.5, poise: 2, push: 9, lift: 9, weight: 0.8, heavy: true }, zone, hurt);
    ctx.fx.explosion(ground.set(at.x, p.pos.y + 0.5, at.z), { color: ELEMENT_COLOR.cleave, radius: 3, seconds: 0.4 });
    quake(k, ground, 3, ELEMENT_COLOR.cleave, 1);
  };
  const list: [number, () => void][] = [
    [0.42, () => { k.face(); k.start.copy(p.pos); k.anim('heavy', 0.4); ctx.audio.sfx('swingHeavy', { pitch: 0.6 }); k.trail(0.3); }],
    [0.6, () => {
      k.land(0.9); ctx.cam.shake(0.8, 0.5);
      // The crack itself, drawn along the ground all at once, then filled by the bursts.
      ground.copy(k.start).setY(p.pos.y + 0.08).addScaledVector(k.dir, 1);
      ctx.fx.beam(ground, _c.copy(ground).addScaledVector(k.dir, steps * 1.3 + 1), { color: 0xffb070, width: 0.12, seconds: 0.6 });
    }],
  ];
  for (let i = 0; i < steps; i++) list.push([0.6 + i * 0.045, () => crack(i)]);
  if (honed) list.push([0.62 + steps * 0.045, burst]);
  return new Run(1.05, 0.85, list, { move: 0 });
}

/** Nullcrown: everyone near falls towards the raised crown, held by gravity, and then it comes down. */
export function abdication(k: Kit, honed: boolean): Run {
  const { ctx } = k, p = ctx.player, reach = honed ? 11 : 8, well = new THREE.Vector3(), hurt: Actor[] = [];
  const VOID = ELEMENT_COLOR.void;
  k.aim(6);
  k.anim('castRaise', 0.6);
  ctx.audio.sfx('void', { pitch: 0.7 });
  ctx.fx.ring(p.pos, { color: VOID, radius: reach, seconds: 0.6, width: 0.15 });
  const pull = (strength: number) => {
    well.copy(p.pos).addScaledVector(k.dir, 2.4);
    for (const a of ctx.actors.hostiles('player', p.pos, reach)) {
      a.applyStatus('gravity', 3);
      if (a.isBoss) continue;
      const dx = well.x - a.pos.x, dz = well.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.8) continue;
      const speed = Math.min(14, d * 3) * strength;
      a.vel.x = (dx / d) * speed; a.vel.z = (dz / d) * speed; a.vel.y = Math.max(a.vel.y, 1.5);
      ctx.fx.beam(_c.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z), _d.copy(well).setY(well.y + 1.2), { color: VOID, width: 0.04, seconds: 0.15 });
    }
    ctx.fx.burst(_c.copy(well).setY(well.y + 1.2), { color: VOID, count: 10, speed: -3, size: 0.07, seconds: 0.4 });
  };
  return new Run(1.15, 1.0, [
    [0.15, () => pull(0.7)], [0.3, () => pull(1)], [0.45, () => pull(1)],
    [0.62, () => { k.face(); k.anim('heavy', 0.36); ctx.audio.sfx('swingHeavy', { pitch: 0.55 }); k.trail(0.3, VOID); }],
    [0.8, () => {
      _c.copy(well).setY(p.pos.y + 1.1);
      const zone = k.zone('slam', _c, 0.01, 3.4);
      k.strike(k.gather(zone), { damage: 2.8, poise: 3, push: 6, lift: 5, weight: 1, heavy: true }, zone, hurt);
      ctx.fx.explosion(_d.copy(well).setY(p.pos.y + 0.6), { color: VOID, radius: 2.2, seconds: 0.4 });
      quake(k, _d.setY(p.pos.y + 0.06), 3.4, VOID, 1);
      ctx.audio.sfx('void');
      k.hits.chip(zone, true);
      k.land(1, VOID);
    }],
  ], { move: 0 });
}

/** Furnace Maul: leap and bring it down, and the ground breaks outwards in waves. */
export function saintKeepsWarm(k: Kit, honed: boolean): Run {
  const { ctx } = k, p = ctx.player, waves = honed ? [3, 5.5, 8, 10.5] : [3, 5.5, 8], EMBER = ELEMENT_COLOR.ember, centre = new THREE.Vector3(), hit = new Set<Actor>(), hurt: Actor[] = [];
  let slammed = -1;
  k.aim(6);
  k.anim('heavyCharge', 0.35);
  ctx.audio.sfx('charge', { pitch: 0.55 });
  ctx.fx.burst(ctx.hero.hand('R', centre), { color: EMBER, count: 14, speed: 3, size: 0.07, seconds: 0.4, gravity: -2 });
  if (p.onGround) p.launch(7.5);
  p.soften(1.5);
  const wave = (i: number) => {
    centre.copy(p.pos).setY(p.pos.y + 1.1);
    const zone = k.zone('spin', centre, waves[i], Math.PI);
    const fresh = k.gather(zone).filter((a) => !hit.has(a));
    for (const a of fresh) hit.add(a);
    k.strike(fresh, { damage: i ? 1.5 - i * 0.2 : 2.6, poise: i ? 1.5 : 3, push: 7, lift: i ? 4 : 8, weight: i ? 0.4 : 1, heavy: i === 0 }, zone, hurt, i ? { kind: 'burn', seconds: 4, power: Math.max(1, Math.round(k.blow * 0.06)) } : { kind: 'dazed', seconds: 2.4 });
    if (i === 0 && hurt.length) k.word(hurt[0], 'DAZED');
    quake(k, centre.setY(p.pos.y + 0.06), waves[i], EMBER, 1 - i * 0.25);
  };
  const run: Run = new Run(3, 3, [], {
    move: 0,
    tick: (_dt, t) => {
      if (slammed < 0) {
        if (t > 0.3) p.vel.y = Math.min(p.vel.y, -26);
        if (t > 0.2 && (p.onGround || p.inWater || t > 2.5)) {
          slammed = t;
          k.face();
          k.anim('heavy', 0.3);
          k.land(1, EMBER);
          ctx.cam.shake(1, 0.6);
          ctx.fx.light(_c.copy(p.pos).setY(p.pos.y + 0.6), { color: EMBER, intensity: 4, radius: 9, seconds: 0.5 });
          ctx.fx.burst(_c, { color: EMBER, count: 40, speed: 9, size: 0.1, seconds: 0.6, gravity: 16 });
          k.hits.chip(k.zone('slam', _c.copy(p.pos).setY(p.pos.y + 1.1), 0.01, 2.6), true);
          waves.forEach((_r, i) => run.at(t + i * 0.2, () => wave(i)));
          run.length = run.hold = t + waves.length * 0.2 + 0.3;
        }
      }
    },
  });
  return run;
}

/** Last Harvest: one great reaping circle that drags them all in, then a cut across all of them. */
export function gleaning(k: Kit, honed: boolean): Run {
  const { ctx, combat } = k, p = ctx.player, reach = honed ? 7.5 : 6, at = new THREE.Vector3(), hurt: Actor[] = [];
  k.aim(reach);
  k.anim('heavyCharge', 0.35);
  ctx.audio.sfx('charge', { pitch: 0.8 });
  ctx.fx.smoke(p.pos, { color: 0x24161c, count: 8, size: 0.7, seconds: 0.6, rise: 0.4 });
  return new Run(1, 0.85, [
    [0.32, () => {
      k.chest(at);
      const zone = k.zone('spin', at, reach, Math.PI);
      k.anim('heavy', 0.45);
      ctx.fx.slash(at, k.dir, { color: ELEMENT_COLOR.blood, size: reach, roll: 0.1, seconds: 0.3, thickness: 1.2 });
      ctx.fx.slash(at, _c.copy(k.dir).negate(), { color: ELEMENT_COLOR.cleave, size: reach, roll: -0.1, seconds: 0.3, thickness: 1.2 });
      ctx.fx.ring(_c.copy(p.pos).setY(p.pos.y + 0.06), { color: ELEMENT_COLOR.blood, radius: reach, seconds: 0.35, width: 0.25 });
      ctx.audio.sfx('swingHeavy', { pitch: 0.65 });
      k.strike(k.gather(zone), { damage: 1.4, poise: 2, push: -14, lift: 1.5, weight: 0.7, heavy: true }, zone, hurt);
      k.trail(0.5);
    }],
    [0.64, () => {
      k.face();
      k.chest(at);
      const zone = k.zone('arc', at, 3.8, 1.5);
      ctx.fx.slash(at, k.dir, { color: ELEMENT_COLOR.cleave, size: 4, roll: 1.35, seconds: 0.25, thickness: 1.4 });
      k.strike(k.gather(zone), { damage: 1.8, poise: 2.4, push: 5, lift: 3, weight: 0.9, heavy: true }, zone, hurt);
      if (!hurt.length) return;
      combat.heal(combat.maxHp * 0.03 * Math.min(5, hurt.length));
      ctx.audio.sfx('blood', { volume: 0.6 });
      k.land(0.8, ELEMENT_COLOR.blood);
    }],
  ], { move: 0 });
}

/** Widowpike: plant the spear, vault over, and come down point first. */
export function widowsVault(k: Kit, honed: boolean): Run {
  const { ctx, combat } = k, p = ctx.player, radius = honed ? 3.4 : 2.6, at = new THREE.Vector3(), hurt: Actor[] = [];
  let landed = -1;
  k.aim(9);
  k.anim('heavyCharge', 0.2);
  ctx.audio.sfx('swing', { pitch: 0.8 });
  const run: Run = new Run(3, 3, [
    [0.15, () => {
      k.face();
      const far = k.target?.alive ? THREE.MathUtils.clamp(k.gap(4) + k.target.radius, 2, 6) : 4.5;
      p.launch(13);
      p.dash(k.dir, far / 0.42, 0.42, { exit: 1 });
      p.soften(2);
      combat.protect(0.5);
      k.anim('airSlash', 0.4);
      combat.ghosts.emit(4, 0.06, k.color, { strength: 0.5 });
      ctx.fx.smoke(p.pos, { color: 0x4a4048, count: 6, size: 0.5, seconds: 0.4, rise: 0.4 });
      ctx.audio.sfx('dash');
    }],
  ], {
    move: 0,
    tick: (_dt, t) => {
      if (landed >= 0 || t < 0.5) return;
      k.face();
      p.vel.y = Math.min(p.vel.y, -30);
      if (!p.onGround && !p.inWater && t < 2.5) return;
      landed = t;
      k.anim('heavy', 0.25);
      k.chest(at);
      const zone = k.zone('slam', at, 0.01, radius);
      k.strike(k.gather(zone), { damage: honed ? 3.4 : 2.8, poise: 2.6, push: 6, lift: 7, weight: 0.9, heavy: true }, zone, hurt, { kind: 'hobbled', seconds: 3 });
      if (hurt.length) k.word(hurt[0], 'HOBBLED');
      ctx.fx.beam(_c.copy(at).setY(at.y + 2.5), _d.copy(at).setY(p.pos.y), { color: k.color, width: 0.12, seconds: 0.2 });
      quake(k, _d.setY(p.pos.y + 0.06), radius, k.color, 0.8);
      k.hits.chip(zone, true);
      k.land(0.8);
      run.length = run.hold = t + 0.25;
    },
  });
  return run;
}

/** Stormpiercer: hurl a bolt down a long line, and the sky answers each one it shocked. */
export function thrownNotGiven(k: Kit, honed: boolean): Run {
  const { ctx } = k, STORM = ELEMENT_COLOR.storm, at = new THREE.Vector3(), end = new THREE.Vector3(), hurt: Actor[] = [];
  let struck: Actor[] = [];
  k.aim(16);
  k.anim('heavyCharge', 0.35);
  ctx.audio.sfx('charge', { pitch: 1.3 });
  ctx.fx.burst(ctx.hero.hand('R', at), { color: STORM, count: 10, speed: 2, size: 0.05, seconds: 0.3 });
  const answer = (a: Actor) => {
    if (!a.alive) return;
    const top = _c.set(a.pos.x + (Math.random() - 0.5) * 2, a.pos.y + 16, a.pos.z + (Math.random() - 0.5) * 2), hit = _d.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
    ctx.fx.lightning(top, hit, { color: STORM, width: 0.3, seconds: 0.25, branches: 3 });
    ctx.fx.light(hit, { color: STORM, intensity: 3, radius: 6, seconds: 0.2 });
    k.extra(a, k.blow * 1.2, 'storm', hit, 'projectile');
  };
  return new Run(1, 0.55, [
    [0.3, () => {
      k.face();
      k.chest(at);
      k.anim('dashSlash', 0.3);
      const zone = k.zone('thrust', at, 16, 0.9);
      end.copy(at).addScaledVector(k.dir, 16);
      ctx.fx.lightning(_c.copy(at).addScaledVector(k.dir, 0.6), end, { color: STORM, width: 0.22, seconds: 0.3, branches: 4 });
      ctx.fx.beam(at, end, { color: 0xdff0ff, width: 0.06, seconds: 0.18 });
      ctx.audio.sfx('thunder', { volume: 0.7 }); ctx.audio.sfx('zap');
      struck = k.strike(k.gather(zone), { damage: 1.8, poise: 1.8, push: 5, lift: 1, weight: 0.8 }, zone, hurt, { kind: 'shock', seconds: 3, power: Math.max(1, Math.round(k.blow * 0.05)) }).slice();
      k.land(0.6, STORM);
    }],
    [0.7, () => {
      const more: Actor[] = [];
      if (honed) for (const a of struck) {
        const near = ctx.actors.hostiles('player', a.pos, 6).find((o) => !struck.includes(o) && !more.includes(o));
        if (near) more.push(near);
      }
      for (const a of struck) answer(a);
      for (const a of more) answer(a);
      if (struck.length) { ctx.audio.sfx('thunder', { pitch: 0.8 }); ctx.cam.shake(0.4, 0.3); }
    }],
  ], { move: 0 });
}

const _c = new THREE.Vector3(), _d = new THREE.Vector3();
