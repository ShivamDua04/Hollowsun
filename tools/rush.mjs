// The Long Night: the menu offers it only after an ending, it runs all six Sovereigns with a clock that
// stops between fights, keeps the best time, and dying ends it without touching anything else.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const helpers = () => {
  window.step = async (s) => { for (let i = 0; i < s * 60; i++) { game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
  window.rush = () => game.extras.find((e) => 'seconds' in e);
  // Terrain loads in real time, so wait for it before running frames by hand.
  window.advance = async () => { const p = game.ctx.player.pos; if (game.ctx.world.progress(p.x, p.z, 1) < 1) await new Promise((r) => setTimeout(r, 100)); else await step(0.25); };
};
/** Reloads into a night, as the menu does, and waits for the new page. */
const night = async (g, heralds) => {
  await Promise.all([g.page.waitForEvent('load'), g.js((h) => { sessionStorage.setItem('hollowsun-night', JSON.stringify({ heralds: h })); location.reload(); }, heralds)]);
  await ready(g); await g.js(helpers);
};
const ready = (g) => g.page.waitForFunction(() => window.game?.ctx?.ui && game.ctx.ui.screen !== 'title' && game.extras?.length, null, { timeout: 30000 });

const g = await open({ seed: 777 });
try {
  await g.js(helpers);
  const menu = await g.js(() => {
    const c = game.ctx, b = () => [...document.querySelectorAll('#menu button')].find((x) => x.textContent === 'The Long Night');
    c.ui.show('pause'); const before = !b() || b().hidden;
    c.flags.add('ending:dawn'); c.ui.show('pause'); const after = b() && !b().hidden;
    localStorage.setItem('hollowsun-records', JSON.stringify({ best: { normal: 754.25 }, title: null }));
    b().click();
    const page = document.querySelector('[data-name=night]');
    return { before, after, open: document.querySelector('#menu').dataset.page, text: page.textContent };
  });
  check('the menu offers the night only after an ending', menu.before && menu.after && menu.open === 'night', menu);
  check('the night page shows the best time for each difficulty', menu.text.includes('12:34.3') && menu.text.includes('Hard') && menu.text.includes('Not yet'), menu.text);
  await g.wait(400); await g.shot('rush-menu');

  // Into the night. The page reloads into it, as it would from the menu.
  await g.js(() => localStorage.removeItem('hollowsun-records'));
  await night(g, false);
  const start = await g.js(async () => { const c = game.ctx; await step(1); return { trial: c.flags.has('trial'), rush: !!rush(), director: game.extras.some((e) => 'garrison' in e), hud: !!document.querySelector('.night-clock') }; });
  check('a night runs on its own, without the story or the wild', start.trial && start.rush && !start.director && start.hud, start);

  const run = await g.js(async () => {
    const c = game.ctx, R = rush(), log = [];
    let between = 0;
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 300 && !(R.current?.boss.fighting); i++) await advance();
      const D = R.current; if (!D) { log.push(`no duel at ${c.player.pos.toArray().map(Math.round)}`); break; }
      const id = D.boss.sovereign, at = R.seconds;
      for (let i = 0; i < 400 && D.boss.alive && !c.combat.dead; i++) { await step(0.25); c.combat.hp = c.combat.maxHp; if (!c.cam.inCinematic && !D.boss.immune && D.boss.fighting) D.boss.takeDamage({ amount: D.boss.maxHp * 0.12, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 5 }); }
      const fought = R.seconds - at;
      const t0 = R.seconds; for (let i = 0; i < 80 && R.current === D; i++) await step(0.25); between += R.seconds - t0;
      log.push(`${id} ${D.boss.alive ? 'ALIVE' : 'down'} ${fought.toFixed(1)}s`);
    }
    for (let i = 0; i < 40 && !localStorage.getItem('hollowsun-records'); i++) await step(0.25);
    return { log, between, seconds: R.seconds, records: JSON.parse(localStorage.getItem('hollowsun-records') ?? 'null'), slain: c.story.slain.size, flasks: c.rpg.count('ember-flask') };
  });
  console.log('      ' + run.log.join(', '));
  check('all six fall in order', run.log.length === 6 && run.log.every((l) => l.includes('down')) && run.log[5].startsWith('vey'), run.log);
  check('the clock stops between fights', run.between < 0.6 && run.seconds > 10, run);
  check('the time is kept with the title', run.records?.best?.normal > 0 && Math.abs(run.records.best.normal - run.seconds) < 1 && run.records.title === 'Who Outlasted the Night', run.records);

  // A second night, lost at once: it goes home and the trial is gone.
  await g.page.waitForEvent('load', { timeout: 30000 }); await ready(g);
  await night(g, true);
  const lost = await g.js(async () => {
    const c = game.ctx, R = rush();
    for (let i = 0; i < 300 && !game.ctx.actors.list.some((a) => a.kind === 'herald-ukon' || a.kind === 'kagerou'); i++) await advance();
    const first = c.actors.list.find((a) => a.kind === 'kagerou' || a.kind.startsWith('herald-'))?.kind;
    for (let i = 0; i < 40 && !c.combat.dead; i++) { c.combat.defence.mercy = 0; c.combat.defence.dodgeFor = 9; c.combat.actor.takeDamage({ amount: 900, element: 'steel', source: null, kind: 'melee', parryable: false }); await step(0.1); }
    return { first, dead: c.combat.dead, records: localStorage.getItem('hollowsun-records') && JSON.parse(localStorage.getItem('hollowsun-records')).best, rush: !!R };
  });
  await g.page.waitForEvent('load', { timeout: 30000 }); await ready(g);
  const after = await g.js(() => ({ trial: game.ctx.flags.has('trial'), rush: game.extras.some((e) => 'seconds' in e) }));
  check('with the Heralds, Kagerou still comes first', lost.first === 'kagerou', lost);
  check('dying ends the night and keeps no time for it', lost.dead && !lost.records?.['normal+heralds'] && !after.trial && !after.rush, { lost, after });
  const bad = g.errors.filter((e) => !/frame|fps|GPU|WebGL|AudioContext/i.test(e));
  check('no errors', bad.length === 0, bad.slice(0, 3));
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 600)); } finally { await g.close(); }
process.exit(failed ? 1 : 0);
