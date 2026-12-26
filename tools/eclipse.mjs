// Eclipse nights: never before the first Sovereign or at the gate of an unwon court, warned first, then a red sky,
// stronger and more numerous dead, red-eyed elites, a marked and guarded cache, better spoils, and dawn ends it all.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

try {
  await g.js(() => {
    const c = game.ctx;
    window.step = async (t, each) => { for (let i = 0; i < t * 30; i++) { each?.(); game.tick(1 / 30, 1 / 30); if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0)); } };
    window.ecl = game.eclipse;
    window.director = game.extras.find((e) => 'garrison' in e);
    director.beasts = director.nightEvent = director.garrison = () => {};
    c.player.onLand = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.said = []; const w = c.ui.whisper.bind(c.ui); c.ui.whisper = (who, t, s) => { said.push(t); w(who, t, s); };
    /** Walks the clock over the warning time, with the dice loaded. */
    window.cross = async () => { const rnd = Math.random; c.sky.time = 0.599; await step(0.1); Math.random = () => 0; c.sky.time = 0.6005; await step(0.04); Math.random = rnd; await step(0.1); };
    c.story.arrive(); c.story.log.close('lantern');
  });
  const pad = await g.js(() => {
    const w = game.ctx.world.gen;
    for (let r = 150; r < 900; r += 20) for (let k = 0; k < 24; k++) { const x = Math.round(Math.cos(k * 0.26) * r), z = Math.round(Math.sin(k * 0.26) * r), c = w.column(x, z); if (c.h > 52 && c.h < 80 && c.road > 30 && !w.structures.near(x, z, 60).length) return [x, z]; }
  });
  await g.goto(...pad);

  // --- When it may come ---
  const early = await g.js(async () => { ecl.nights = 5; await cross(); await cross(); return { phase: ecl.phase, nights: ecl.nights }; });
  check('never before the first Sovereign falls', early.phase === 'calm', early);
  const gate = await g.js(() => {
    const c = game.ctx, a = c.world.gen.structures.major.find((s) => s.id === 'arena-raijuna'), was = c.player.pos.clone();
    c.story.slain.add('kagerou');
    c.player.pos.set(a.x + a.radius + 20, a.y, a.z); const there = ecl.allowed();
    c.player.pos.copy(was); return { there, here: ecl.allowed() };
  });
  check('never at the gate of a court not yet won', !gate.there && gate.here, gate);
  const rhythm = await g.js(async () => {
    const out = []; ecl.nights = 0;
    for (let n = 0; n < 3; n++) { await cross(); out.push(ecl.phase); if (ecl.phase !== 'calm') { ecl.end(); } }
    return out;
  });
  check('not on the first night after the last one, then soon', rhythm[0] === 'calm' && rhythm.slice(1).includes('warning'), rhythm);

  // --- The warning, then the red ---
  const warn = await g.js(async () => {
    const c = game.ctx; ecl.nights = 2; said.length = 0; await cross();
    return { phase: ecl.phase, said: said.join(' '), pin: ecl.pin.length, red: c.sky.red };
  });
  check('Vey warns first, and a red cache is marked', warn.phase === 'warning' && /bleeding/.test(warn.said) && warn.pin === 1, warn);
  const red = await g.js(async () => {
    const c = game.ctx; c.sky.time = 0.67; await step(30, () => { c.combat.hp = c.combat.maxHp; });
    ecl.spawnClock = 0; await step(1);
    const b = c.rpg.buffs.get('eclipse');
    return { phase: ecl.phase, red: c.sky.red, active: c.rpg.stats && !!b, ash: b?.mods.ash, elites: ecl.elites.size, crowned: [...ecl.elites].every((e) => e.elite && e.alive) };
  });
  check('then the night turns red', red.phase === 'red' && red.red > 0.95, red);
  check('a red-eyed elite walks', red.elites >= 1 && red.crowned, red);
  check('and everything pays more until dawn', red.active && red.ash > 0, red);
  const crowd = await g.js(async () => {
    // The same hunts, by night, with and without the red.
    const c = game.ctx, count = async (on) => {
      calm(); director.roamers.clear(); ecl.elites.clear(); ecl.spawnClock = 999;
      const was = ecl.phase; if (!on) ecl.phase = 'calm';
      let most = 0;
      for (let i = 0; i < 30; i++) { director.building = true; director.tide = 1; if (on) ecl.phase = 'red'; await step(0.04); director.hunt(); for (const a of c.actors.list) a.aware = false; most = Math.max(most, c.actors.list.filter((a) => a.team === 'hollow').length); }
      ecl.phase = was; return most;
    };
    const red = await count(true), plain = await count(false); calm();
    return { red, plain };
  });
  check('the dead come out in greater numbers', crowd.red > crowd.plain && crowd.red >= 6, crowd);

  // A picture of the sky, looking at the eclipse.
  await g.js(async () => {
    const c = game.ctx, p = c.player, sky = c.sky, d = sky.light.position.clone().sub(sky.light.target.position).normalize();
    c.cam.first = false; p.yaw = Math.atan2(-d.x, -d.z); p.pitch = 0.18; await step(0.5);
  });
  await g.wait(400); await g.shot('eclipse-sky');
  await g.js(async () => { const c = game.ctx, p = c.player; p.yaw += 2.2; p.pitch = -0.05; await step(0.3); });
  await g.wait(300); await g.shot('eclipse-land');

  // --- The cache: guarded, then opened ---
  const at = await g.js(() => [Math.floor(ecl.spot.x), Math.floor(ecl.spot.z)]);
  await g.goto(at[0] + 14, at[1]);
  const cache = await g.js(async () => {
    const c = game.ctx, s = ecl.spot; await step(1.5, () => { c.combat.hp = c.combat.maxHp; });
    const guarded = c.actors.list.filter((a) => a.team === 'hollow' && a.alive && a.pos.distanceTo(s) < 12).length;
    const p = c.player; c.cam.first = false; p.pos.set(s.x + 7, s.y + 1, s.z + 7); p.yaw = Math.atan2(7, 7); p.pitch = -0.15; await step(0.4);
    return { guarded, made: !!ecl.cache, prompt: c.interactables.get('eclipse-cache')?.prompt };
  });
  await g.wait(300); await g.shot('eclipse-cache');
  Object.assign(cache, await g.js(async () => {
    const c = game.ctx, s = ecl.spot, glass = c.rpg.count('eclipse-glass'); calm();
    c.player.pos.set(s.x + 1.5, s.y, s.z + 1.5); await step(0.3);
    c.interactables.get('eclipse-cache').use(); await step(0.5);
    return { opened: ecl.opened, glass: c.rpg.count('eclipse-glass') - glass, gone: !c.interactables.has('eclipse-cache'), pin: ecl.pin.length };
  }));
  check('the cache is guarded', cache.made && cache.guarded >= 2 && /red seal/.test(cache.prompt), cache);
  check('and opens once, for Eclipse Glass and more', cache.opened && cache.glass >= 3 && cache.gone && cache.pin === 0, cache);

  // --- Raids at home are likelier, and a reload keeps the night ---
  const saved = await g.js(async () => {
    const c = game.ctx, data = JSON.parse(JSON.stringify(ecl.serialize()));
    ecl.restore(data); const back = { phase: ecl.phase, red: c.sky.red };
    ecl.restore(undefined); const old = { phase: ecl.phase };
    ecl.restore(data); return { back, old };
  });
  check('a reload keeps the red night', saved.back.phase === 'red' && saved.back.red === 1, saved);
  check('saves from before eclipse nights still load', saved.old.phase === 'calm', saved);

  // --- Dawn ---
  const dawn = await g.js(async () => {
    const c = game.ctx; ecl.spawnClock = 0; await step(1); const elites = ecl.elites.size;
    c.sky.time = 0.995; await step(16);
    return { phase: ecl.phase, elites, after: [...ecl.elites].length, buff: c.rpg.buffs.has('eclipse'), active: ecl.state, red: +c.sky.red.toFixed(2) };
  });
  check('dawn ends it: the red drains, the elites crumble, the spoils go back to normal', dawn.phase === 'calm' && dawn.after === 0 && !dawn.buff && dawn.red < 0.6, dawn);
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();
process.exit(failed ? 1 : 0);
