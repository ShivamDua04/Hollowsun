// Survivors: someone turns up when a dungeon is cleared, will not come home until the hearth has what they need,
// then lives there: works, sleeps, fights or hides in a raid, runs when it is lost, helps, and survives a reload.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

try {
  await g.js(() => {
    const c = game.ctx, s = c.story;
    window.step = async (t, each) => { for (let i = 0; i < t * 30; i++) { each?.(); game.tick(1 / 30, 1 / 30); if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0)); } };
    window.hold = (id) => { const { slots } = c.rpg; let i = slots.findIndex((x) => x?.id === id); if (i > 8) { c.rpg.move(i, 8); i = 8; } if (i >= 0) c.rpg.select(i); return i >= 0; };
    window.director = game.extras.find((e) => 'garrison' in e);
    window.raids = director.raids; window.folk = game.folk;
    director.hunt = director.beasts = director.nightEvent = director.garrison = () => {};
    c.player.onLand = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.soul = (id) => folk.souls.find((x) => x.def.id === id);
    /** Answers a dialogue with the given choices in turn, then clicks through the rest. */
    window.answer = async (...picks) => { for (let i = 0; i < 80 && c.ui.screen === 'dialogue'; i++) { const b = [...document.querySelectorAll('[data-choice]')]; if (b.length) b[picks.shift() ?? 0]?.click(); else document.querySelector('#talk')?.click(); await new Promise((r) => setTimeout(r, 30)); } };
    // Past the lessons and Maren: people only turn up once the village has been reached.
    s.arrive(); s.log.close('lantern');
  });
  const pad = await g.js(() => {
    const w = game.ctx.world.gen;
    for (let r = 150; r < 900; r += 20) for (let k = 0; k < 24; k++) { const x = Math.round(Math.cos(k * 0.26) * r), z = Math.round(Math.sin(k * 0.26) * r), c = w.column(x, z); if (c.h > 52 && c.h < 80 && c.road > 30 && !w.structures.near(x, z, 60).length) return [x, z]; }
  });
  await g.goto(...pad);
  // A stone room, 13 by 13, with a door, a roof, lamps and a hearth in the middle.
  const [X, Y, Z] = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), z = Math.floor(p.z), y = c.world.gen.column(x, z).h + 1, cells = [];
    for (let i = -16; i <= 16; i++) for (let k = -16; k <= 16; k++) { const yard = Math.abs(i) <= 9 && Math.abs(k) <= 9; if (yard) cells.push([x + i, y - 1, z + k, 3]); for (let j = yard ? 0 : 1; j < 14; j++) cells.push([x + i, y + j, z + k, 0]); }
    for (let i = -6; i <= 6; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[i, -6], [i, 6], [-6, i], [6, i]]) if (!(a === 0 && b === 6 && j < 2)) cells.push([x + a, y + j, z + b, 27]);
    for (let i = -6; i <= 6; i++) for (let k = -6; k <= 6; k++) cells.push([x + i, y + 4, z + k, 27]);
    for (const [a, b] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) cells.push([x + a, y, z + b, 70]);
    c.world.setMany(cells); calm();
    c.rpg.give('hearth', 1); hold('hearth'); p.set(x + 0.5, y, z + 2.5); c.player.yaw = 0; await step(0.2);
    c.rpg.homestead.place(x, y, z); await step(0.3);
    return [x, y, z];
  });
  check('a hearth is lit in a stone room', await g.js(() => !!game.ctx.rpg.homestead.hearth));

  // --- Found in a dungeon ---
  const met = await g.js(async ([x, y, z]) => {
    const c = game.ctx;
    c.player.pos.set(x + 0.5, y, z + 3.5);
    c.events.emit('dungeonCleared', { site: { id: 'test-dungeon', kind: 'dungeon', name: 'Test', x, y, z, radius: 10, tier: 1 } });
    await step(1);
    const s = soul('hesk');
    return { state: s.state, prompt: c.interactables.get('folk:hesk')?.prompt, pin: folk.pinList.some((p) => /Hesk/.test(p.name)), visible: !!s.body?.body.root.visible };
  }, [X, Y, Z]);
  check('clearing a dungeon turns up Hesk, waiting and on the map', met.state === 'waiting' && /Talk to Hesk/.test(met.prompt) && met.pin && met.visible, met);

  const refused = await g.js(async () => {
    const c = game.ctx; c.interactables.get('folk:hesk').use(); await answer(0); await step(0.2);
    return { state: soul('hesk').state, met: soul('hesk').met };
  });
  check('without a bedroll and a workbench he will not come', refused.state === 'waiting' && refused.met, refused);

  const moved = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead;
    c.rpg.give('bedroll', 3); c.rpg.give('workbench', 1); c.rpg.give('strongbox', 1);
    c.player.pos.set(x + 0.5, y, z + 3.5); c.player.yaw = 0;
    hold('bedroll'); h.place(x - 4, y, z - 1); h.place(x - 4, y, z + 1); h.place(x + 4, y, z + 1);
    hold('workbench'); h.place(x + 3, y, z - 4); hold('strongbox'); h.place(x - 2, y, z - 5);
    await step(3.5);
    c.interactables.get('folk:hesk').use(); await answer(0); await step(4);
    const s = soul('hesk'), b = s.body.pos;
    return { state: s.state, near: +Math.hypot(b.x - x - 0.5, b.z - z - 0.5).toFixed(1), rate: c.rpg.forgeRate, beds: folk.base.beds, bench: folk.base.workbench };
  }, [X, Y, Z]);
  check('with them he comes home and stays near the fire', moved.state === 'home' && moved.near < 7 && moved.beds === 3 && moved.bench, moved);
  check('and the forge costs less', moved.rate === 0.85, moved);

  // Sabi, met on the road, wants a roof. Daro wants a strongbox. Both are here.
  const more = await g.js(async ([x, y, z]) => {
    const c = game.ctx, V = c.player.pos.constructor;
    for (const id of ['sabi', 'daro']) folk.found(soul(id), new V(x + 1.5, y, z + 3.5));
    await step(1);
    for (const id of ['sabi', 'daro']) { c.player.pos.copy(soul(id).body.pos); c.interactables.get(`folk:${id}`).use(); await answer(0); await step(0.3); }
    c.player.pos.set(x + 0.5, y, z + 4.5);
    await step(6);
    return ['sabi', 'daro'].map((id) => soul(id).state);
  }, [X, Y, Z]).catch((e) => String(e));
  check('a cook and a carpenter move in too', Array.isArray(more) && more.every((s) => s === 'home'), more);

  // --- Pictures: home life, and a talk ---
  await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; c.cam.first = true; p.pos.set(x + 0.5, y, z + 5.2); p.yaw = 0; p.pitch = -0.28; for (const s of folk.residents) s.body.left = 0; await step(8); }, [X, Y, Z]);
  await g.wait(300); await g.shot('survivors-home');
  const meal = await g.js(async () => {
    const c = game.ctx, s = soul('sabi'); c.player.pos.copy(s.body.pos); c.player.pos.z += 1.6;
    c.interactables.get('folk:sabi').use(); await new Promise((r) => setTimeout(r, 900));
    return { screen: c.ui.screen };
  });
  await g.shot('survivors-talk');
  Object.assign(meal, await g.js(async () => { await answer(0, 0); await step(0.2); const b = game.ctx.rpg.buffs.get('meal'); return { buff: !!b, left: b?.left, fed: folk.fed }; }));
  check('Sabi cooks a meal that lasts ten minutes', meal.screen === 'dialogue' && meal.buff && meal.left > 590 && meal.fed, meal);

  // --- Night: to bed ---
  const night = await g.js(async () => { const c = game.ctx; c.sky.time = 0.75; for (const s of folk.residents) s.body.left = 0; await step(12); return folk.residents.map((s) => s.body.pose); });
  check('at night they go to bed', night.filter((p) => p === 'sleep').length === 3, night);
  await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; p.pos.set(x + 2.5, y, z + 2.5); p.yaw = Math.atan2(1, 0.4); p.pitch = -0.6; await step(0.5); }, [X, Y, Z]);
  await g.wait(300); await g.shot('survivors-sleep');

  // --- A raid: the brave fight, the rest hide. Lost on Normal: nobody dies, the cook runs and comes back ---
  const raid = await g.js(async ([x, y, z]) => {
    const c = game.ctx, w = c.world; c.sky.time = 0.2;
    // A plank in the wall, for the dead to dig through and Daro to mend.
    w.set(x - 6, y + 1, z, 18);
    raids.start(); await step(0.6);
    const hiding = soul('sabi').body.pose;
    await step(22);
    let fought = false;
    for (let i = 0; i < 30; i++) { await step(0.5, () => { c.combat.hp = c.combat.maxHp; }); if (['hesk', 'daro'].some((id) => soul(id).body.pose === 'fight')) fought = true; }
    w.set(x - 6, y + 1, z, 0);
    raids.lose(); await step(1);
    const after = { hesk: soul('hesk').hurt > 0 && soul('hesk').state, sabi: soul('sabi').state, away: soul('sabi').away };
    await step(7);
    const mended = w.get(x - 6, y + 1, z) === 18;
    soul('sabi').away = 0.1; await step(1);
    calm(); c.interactables.get(`hearth:${x},${y},${z}`)?.use(); await step(0.3);
    return { hiding, fought, after, mended, back: soul('sabi').state };
  }, [X, Y, Z]);
  check('the cook hides and the brave fight', raid.hiding === 'kneel' && raid.fought, raid);
  check('a lost raid hurts the brave and the cook runs, alive', raid.after.hesk === 'home' && raid.after.sabi === 'fled' && raid.after.away > 0, raid);
  check('on Normal she comes back by herself', raid.back === 'home', raid);
  check('Daro mends what they dug through', raid.mended, raid);

  // --- Errand ---
  const errand = await g.js(async () => {
    const c = game.ctx, s = soul('hesk'); s.hurt = 0; await step(0.6);
    c.player.pos.copy(s.body.pos); c.player.pos.z += 1.5;
    c.interactables.get('folk:hesk').use(); await answer(1, 0); await step(0.2);
    const open = s.errand;
    c.rpg.give('eclipse-glass', 3);
    c.interactables.get('folk:hesk').use(); await answer(1); await step(0.6);
    return { open, done: s.errand, rate: c.rpg.forgeRate, glass: c.rpg.count('eclipse-glass') };
  });
  check('Hesk asks for Eclipse Glass and works better for it', errand.open === 'open' && errand.done === 'done' && errand.rate === 0.75 && errand.glass === 0, errand);

  // --- Save and reload ---
  const saved = await g.js(async () => {
    const data = JSON.parse(JSON.stringify(folk.serialize())), before = folk.souls.map((s) => s.state).join();
    folk.restore(data); await step(1); const back = folk.souls.map((s) => s.state).join();
    folk.restore(undefined); await step(0.5); const empty = folk.souls.every((s) => s.state === 'unknown');
    folk.restore(data); await step(0.5);
    return { before, back, empty, errand: soul('hesk').errand };
  });
  check('everyone is where they were after a reload', saved.before === saved.back && saved.errand === 'done', saved);
  check('saves from before survivors still load', saved.empty, saved);
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();
process.exit(failed ? 1 : 0);
