// Plays the opening the way a beginner would: does only what the screen says, a quarter of a second late.
// Checks that every lesson can be finished, that none can be skipped by accident, and that Maren's preparation and losing to a Sovereign work.
// Losing to a Sovereign costs a short walk: the grave is left at the gate, and you wake a little farther back.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777, width: 1280, height: 720 });
try {
  await g.js(() => {
    const c = game.ctx, cue = c.ui.cue.bind(c.ui); window.seen = []; window.press = -1; window.taught = [];
    c.ui.cue = (k) => { cue(k); if (k === 'parry') press = 0.25; };
    const teach = c.ui.teach.bind(c.ui); c.ui.teach = (k, t) => { if (k) taught.push(t); teach(k, t); };
    window.inp = { forward: 0, strafe: 0 }; const up = c.player.update; c.player.update = function (dt, i) { return up.call(this, dt, { ...i, ...inp }); };
    window.lesson = () => c.story.trackedQuest?.detail ?? '';
    window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(1 / 60); game.tick(1 / 60, 1 / 60); if (i % 120 === 119) await new Promise((r) => setTimeout(r, 0)); } };
    window.click = async (want) => { for (let i = 0; i < 400 && c.ui.screen === 'dialogue'; i++) { const o = [...document.querySelectorAll('[data-choice]')]; if (o.length) { const t = o.map((e) => e.textContent); seen.push(t); (o[t.findIndex((x) => want?.test(x))] ?? o[0]).click(); } else document.querySelector('#talk')?.click(); await new Promise((r) => setTimeout(r, 12)); } };
  });
  await g.js(() => step(4)); 
  const first = await g.js(() => lesson());
  check('lessons start with walking', /Lesson 1 of 8/.test(first), first);
  // Straight for the light, as the user did.
  await g.goto(0, 40, 69);
  const gate = await g.js(async () => { await step(0.5); const asked = game.ctx.ui.screen === 'dialogue'; await click(/Show me/); await step(0.3); const p = game.ctx.player.pos, h = game.ctx.story.home; return [asked, Math.hypot(p.x - h.x, p.z - h.z) > h.radius + 10, lesson()]; });
  check('the light does not end the lessons by accident', gate[0] && gate[1] && /Lesson/.test(gate[2]), JSON.stringify(gate));
  const run = await g.js(async () => {
    const c = game.ctx, out = {}, t0 = c.time; let hold = 0, down = false, t = 0, swing = 0, name = '';
    for (let n = 0; n < 400 && c.story.lesson && !c.story.lesson.learned; n++) await step(0.5, (dt) => {
      t += dt; const id = c.story.lesson?.id; if (id !== name) { out[name = id] = 0; } out[id] += dt;
      // A tick on the screen means that one is done: wait for the next, as a person would.
      if (c.story.lesson.done >= c.story.lesson.goal) { inp.forward = 0; return; }
      const e = c.actors.hostiles('player', c.player.pos, 30)[0], d = e ? e.pos.distanceTo(c.player.pos) : 99;
      if (e) c.player.yaw = Math.atan2(-(e.pos.x - c.player.pos.x), -(e.pos.z - c.player.pos.z));
      inp.forward = id === 'walk' || (e && d > (id === 'guard' ? 3 : 1.9)) ? 1 : 0;
      if (press >= 0 && (press -= dt) < 0) { if (id === 'dodge') c.combat.dodge(); else if (id === 'guard' || id === 'finish') { c.combat.guard(true); hold = 0.3; } }
      if (hold > 0 && (hold -= dt) <= 0) { c.combat.guard(false); c.combat.attack(false); }
      if ((swing -= dt) > 0 || hold > 0) return;
      if (id === 'cut' && d < 2.8) { swing = 0.4; c.combat.attack(true); c.combat.attack(false); }
      if (id === 'heavy' && d < 3) { swing = 2; hold = 1.1; c.combat.attack(true); }
      if (id === 'finish' && c.interactables.has('execute')) { swing = 1; c.interactables.get('execute').use(); }
      if (id === 'heal') { swing = 1; game.key('KeyZ'); }
      if (id === 'rite') { swing = 1; c.rites.press(0); c.rites.release(0); }
    });
    inp.forward = 0; for (const k in out) out[k] = +out[k].toFixed(1); return { out, total: Math.round(t), learned: !!c.story.lesson?.learned, now: lesson(), hp: c.combat.hp, dead: c.combat.dead };
  });
  check('a beginner gets through every lesson', run.learned && !run.dead, JSON.stringify(run));
  await g.js(() => step(3)); await g.shot('lesson');
  await g.goto(0, 25, 69); await g.js(async () => { for (const a of [...game.ctx.actors.list]) if (a.team === 'hollow') game.ctx.actors.remove(a); await step(2); });
  const prep = await g.js(async () => {
    const c = game.ctx, s = c.story, out = []; c.player.pos.set(s.home.x, c.player.pos.y, s.home.z + 6); await step(1);
    c.interactables.get('npc:maren').use(); await click(); await step(0.5); out.push(s.trackedQuest?.id, s.trackedQuest?.detail, !!s.trackedQuest?.target);
    const slot = c.rpg.slots.findIndex((x) => x?.id === 'gravebrand'); out.push('forge', c.rpg.upgradeWeapon(slot)); await step(1); out.push(s.trackedQuest?.detail);
    out.push('skill', c.rpg.learnSkill('body-vigor')); await step(1); out.push(s.trackedQuest?.detail, !!s.trackedQuest?.target); return out;
  });
  check('Maren hands over iron, ash and a plan', prep[0] === 'prepare' && prep[2] && prep[4] === true && prep[7] === true && /lantern/.test(prep[8]) && prep[9], JSON.stringify(prep));
  const strong = await g.js(async () => { const c = game.ctx, s = c.story; c.events.emit('shrineRest', { id: 'test' }); await step(2.5); await click(); await step(1); const a = s.trackedQuest?.detail; c.rpg.addXp(500); c.rpg.ash = 900; c.rpg.give('hollow-iron', 9); const slot = c.rpg.slots.findIndex((x) => x?.id === 'gravebrand'); c.rpg.upgradeWeapon(slot); await step(1.5); return [a, s.trackedQuest?.id, s.trackedQuest?.detail]; });
  check('it ends at Kagerou', /level \d\/4/.test(strong[0]) && strong[1] === 'hunt:kagerou', JSON.stringify(strong));
  const ks = await g.js(() => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-kagerou'); return [s.x, s.z, s.y]; });
  await g.goto(ks[0], ks[1] + 46, ks[2] + 1);
  const lost = await g.js(async ([x, z, y]) => {
    const c = game.ctx, E = game.extras.find((e) => 'challenge' in e); await step(1.5);
    for (let d = 44; d >= 29; d -= 3) { c.player.pos.set(x + 0.5, c.world.topSolid(Math.floor(x), Math.floor(z + d)) + 1, z + d + 0.5); await step(0.2); }
    const from = c.player.pos.clone();
    c.player.pos.set(x + 0.5, y + 0.3, z + 14); await step(9); if (!E.duel?.boss.fighting) return ['no fight', E.duel?.state];
    c.combat.hp = 40; const f0 = c.rpg.count('ember-flask'); c.combat.attack(true); c.combat.attack(false); game.key('KeyZ'); await step(1.5); const drank = c.rpg.count('ember-flask') < f0;
    const ash = c.rpg.ash; c.combat.defence.mercy = 0; c.combat.defence.dodgeFor = 9; for (let i = 0; i < 40 && !c.combat.dead; i++) { c.combat.actor.takeDamage({ amount: 400, element: 'steel', source: E.duel.boss, kind: 'melee', parryable: false }); await step(0.2); }
    c.ui.show('dead'); const tip = document.querySelector('#deadtip').textContent, note = document.querySelector('#deadgrave').textContent; game.respawn(); await step(0.5);
    const grave = c.rpg.graves.at(-1), left = grave?.ash, carried = c.rpg.ash, wake = c.player.pos.clone();
    for (let i = 0; i < 40 && c.rpg.graves.length; i++) { const t = c.rpg.graves.at(-1).pos, p = c.player.pos; p.x += Math.sign(t.x - p.x) * Math.min(1, Math.abs(t.x - p.x)); p.z += Math.sign(t.z - p.z) * Math.min(1, Math.abs(t.z - p.z)); p.y = c.world.topSolid(Math.floor(p.x), Math.floor(p.z)) + 1; await step(0.1); }
    return { drank, tip, note, had: ash, left, carried, walk: grave ? Math.round(wake.distanceTo(grave.pos)) : -1, sameAsh: c.rpg.ash === ash, flasks: c.rpg.count('ember-flask'), away: +wake.distanceTo(from).toFixed(1), fromArena: Math.round(Math.hypot(wake.x - x, wake.z - z)) };
  }, ks);
  check('Z heals in the middle of a swing', lost.drank === true);
  check('losing to a Sovereign leaves your ash at the gate, a short walk from where you wake', lost.had > 0 && lost.left === lost.had && lost.carried === 0 && lost.walk >= 8 && lost.walk < 30 && lost.fromArena < 60 && /red flame/.test(lost.note), JSON.stringify(lost));
  check('walking back in takes it all back, with full flasks', lost.sameAsh && lost.flasks === 3 && lost.tip.length > 20, JSON.stringify(lost));
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 600)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
