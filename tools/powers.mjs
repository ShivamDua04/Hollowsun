// The rites that ask for timing: Bellows Stance swallows one blow and lays the sender bare, Second Thunder only
// falls after a perfect dodge, Mourner's Knot makes heavy cuts counters, and every one of them does nothing for
// a player who uses it at the wrong moment. A perfect dodge into the attacker steps through it.
//   npm run build && node tools/powers.mjs
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

/** A flat pad, manual time and enemies that stand still. */
const setup = () => {
  const c = game.ctx, V = c.player.pos.constructor;
  game.renderer.setAnimationLoop(null);
  c.story.lesson?.stop?.(); c.story.lesson = null; c.story.log.close('wake');
  const wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
  window.step = async (s) => { for (let i = 0; i < Math.round(s * 60); i++) { game.tick(1 / 60, 1 / 60); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); } };
  window.foe = (dz = -3) => {
    for (const a of [...c.actors.list]) c.actors.remove(a);
    const p = window.pad, a = c.actors.spawn('husk', new V(p[0], p[1], p[2] + dz));
    a.hp = a.maxHp = 5000; a.age = 5; a.think = () => a.halt(1 / 60);
    c.combat.lockOn = a;
    return a;
  };
  window.fresh = async () => {
    c.player.stopDash(); c.player.pos.set(...pad); c.player.vel.set(0, 0, 0); c.player.yaw = 0; c.player.pitch = 0;
    c.combat.hp = c.combat.maxHp; c.combat.stamina = c.combat.maxStamina; c.combat.dread = c.combat.maxDread; c.rites.cooldowns.clear();
    c.cam.cinematic(null); await step(0.8);
  };
  /** Casts the rite from slot 0. */
  window.cast = (id) => { c.rites.learn(id); c.rites.equip(id, 0); c.rites.press(0); c.rites.release(0); };
  window.blow = (a, amount = 30) => c.combat.actor.takeDamage({ amount, element: 'steel', source: a, kind: 'melee' });
  Math.random = () => 0.5;
  c.cam.first = true;
};

try {
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 40).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -14; i <= 14; i++) for (let k = -20; k <= 10; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 10; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); window.pad = [x + 0.5, y, z + 0.5]; c.player.pos.set(...pad);
  });
  for (let i = 0; i < 20 && await g.js(() => game.ctx.ui.screen !== 'play' || game.ctx.time < 1.5); i++) { await g.closeTalk(); await g.wait(200); }
  await g.js(setup);
  await g.js(() => step(1));
  await g.closeTalk();

  const defs = await g.js(() => Object.fromEntries(game.ctx.rites.defs.filter((d) => ['bellows', 'afterclap', 'mournersknot'].includes(d.id)).map((d) => [d.id, [d.school, d.unlock.level, d.cost, d.cooldown, d.description.length]])));
  check('three new rites, each with a school, a level and words', Object.keys(defs).length === 3 && Object.values(defs).every((d) => d[1] > 0 && d[4] > 40), JSON.stringify(defs));
  check('Ember has a fourth rite before its Sovereign', defs.bellows?.[0] === 'ember' && defs.bellows[1] < 8, JSON.stringify(defs.bellows));

  // --- Bellows Stance ---
  const bellows = await g.js(async () => {
    const c = game.ctx; await fresh(); const a = foe(-2.5), hp = c.combat.hp;
    cast('bellows'); await step(0.2); const dread = c.combat.dread;
    blow(a, 40); await step(0.8);
    const r = { hurt: Math.round(hp - c.combat.hp), foe: Math.round(a.maxHp - a.hp), bared: a.hasStatus('bared'), dread: Math.round(c.combat.dread - dread) };
    // Breathing in at nothing: rooted, paid for, nothing comes of it.
    await fresh(); const b = foe(-2.5); cast('bellows'); await step(0.3); const rooted = !c.combat.canAct; await step(0.8);
    r.whiff = Math.round(b.maxHp - b.hp); r.rooted = rooted;
    // Only one blow is swallowed.
    await fresh(); const d = foe(-2.5); const hp2 = c.combat.hp; cast('bellows'); await step(0.2); blow(d, 30); await step(0.5); c.combat.protect(0); await step(0.5); blow(d, 30);
    r.second = Math.round(hp2 - c.combat.hp);
    return r;
  });
  check('Bellows swallows a blow inside the breath', bellows.hurt === 0, JSON.stringify(bellows));
  check('and sends fire back at the sender, laying it bare', bellows.foe > 40 && bellows.bared, JSON.stringify(bellows));
  check('and gives back what it cost', bellows.dread >= 15, JSON.stringify(bellows));
  check('Bellows at nothing roots you and does nothing', bellows.whiff === 0 && bellows.rooted, JSON.stringify(bellows));
  check('Bellows takes one blow, not a string of them', bellows.second > 0, JSON.stringify(bellows));

  // --- Bared and the counter ---
  const counter = await g.js(async () => {
    const c = game.ctx, heavy = async () => { c.combat.attack(true); await step(1); c.combat.attack(false); await step(0.8); };
    await fresh(); const a = foe(-2.2); await heavy(); const plain = { dealt: Math.round(a.maxHp - a.hp), dazed: a.hasStatus('dazed') };
    await fresh(); const b = foe(-2.2); b.applyStatus('bared', 4); await heavy(); const bared = { dealt: Math.round(b.maxHp - b.hp), dazed: b.hasStatus('dazed') };
    return { plain, bared };
  });
  check('a heavy cut on a bared foe is a counter', counter.bared.dazed && counter.bared.dealt > counter.plain.dealt * 1.2, JSON.stringify(counter));

  // --- Second Thunder ---
  const thunder = await g.js(async () => {
    const c = game.ctx, dodge = async (a) => { c.combat.dodge(); await step(0.08); blow(a); await step(0.9); };
    await fresh(); const a = foe(-3); cast('afterclap'); await step(0.3); const dread = c.combat.dread; await dodge(a);
    const primed = { foe: Math.round(a.maxHp - a.hp), dread: Math.round(c.combat.dread - dread) };
    await fresh(); const b = foe(-3); await dodge(b); const bare = Math.round(b.maxHp - b.hp);
    await fresh(); const d = foe(-3); cast('afterclap'); await step(3); await dodge(d); const late = Math.round(d.maxHp - d.hp);
    return { primed, bare, late };
  });
  check('Second Thunder falls on whoever you dodged at the last instant, and pays for itself', thunder.primed.foe > 40 && thunder.primed.dread >= 10, JSON.stringify(thunder));
  check('a perfect dodge without it, or after it faded, calls nothing', thunder.bare === 0 && thunder.late === 0, JSON.stringify(thunder));

  // --- Stepping through ---
  const through = await g.js(async () => {
    const c = game.ctx, dodge = async (a, forward) => { c.player.wish.x = 0; c.player.wish.y = forward ? 1 : 0; c.combat.dodge(); await step(0.08); blow(a); await step(0.3); return a.hasStatus('bared'); };
    await fresh(); const into = await dodge(foe(-3), true);
    await fresh(); const away = await dodge(foe(-3), false);
    return { into, away };
  });
  check('a perfect dodge into the attacker steps through and leaves it bare; one away does not', through.into && !through.away, JSON.stringify(through));

  // --- Mourner's Knot ---
  const knot = await g.js(async () => {
    const c = game.ctx; await fresh(); const a = foe(-9); cast('mournersknot'); await step(0.6);
    const tied = a.hasStatus('bared'); await step(4.2); const later = a.hasStatus('bared');
    await fresh(); for (const x of [...c.actors.list]) c.actors.remove(x); c.combat.lockOn = null; const before = c.combat.dread; cast('mournersknot'); await step(0.5);
    return { tied, later, refund: Math.round(c.combat.dread - before) };
  });
  check("Mourner's Knot ties a foe nine blocks off and lets go after four seconds", knot.tied && !knot.later, JSON.stringify(knot));
  check('with no one to tie it costs nothing', knot.refund === 0, JSON.stringify(knot));

  // --- On a Sovereign ---
  const sovereign = await g.js(async () => {
    const c = game.ctx, E = game.extras.find((e) => 'challenge' in e);
    c.flags.add('met:kagerou'); c.flags.delete('slain:kagerou'); c.story.slain.delete('kagerou');
    const D = E.challenge('kagerou'), B = D.boss;
    for (let i = 0; i < 60 * 20 && !B.fighting; i++) { game.tick(1 / 60, 1 / 60); if (c.ui.screen === 'dialogue') document.querySelector('[data-choice], #talk')?.click(); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); }
    B.choose = () => null; B.applyStatus('bared', 2); const open = B.open;
    D.end(); c.ui.show('play');
    return { open };
  });
  check('a Sovereign laid bare stands open', sovereign.open, JSON.stringify(sovereign));
  check('no errors', !g.errors.length, g.errors.slice(0, 3).join(' | '));
} catch (e) { check('run completed', false, String(e).slice(0, 400)); } finally { await g.close(); }
process.exit(failed ? 1 : 0);
