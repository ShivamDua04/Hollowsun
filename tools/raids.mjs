// Base safety and raids: the hearth is judged by where it is and how it is built, the dead come only while you are home,
// they warn first, dig through weak blocks only, steal one stack when they win and pay when they lose. Then save and reload.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

try {
  await g.js(() => {
    const c = game.ctx;
    window.step = async (s, each) => { for (let i = 0; i < s * 30; i++) { each?.(); game.tick(1 / 30, 1 / 30); if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0)); } };
    window.hold = (id) => { const { slots } = c.rpg; let i = slots.findIndex((s) => s?.id === id); if (i > 8) { c.rpg.move(i, 8); i = 8; } if (i >= 0) c.rpg.select(i); return i >= 0; };
    window.director = game.extras.find((e) => 'garrison' in e);
    window.raids = director.raids;
    // Only the raids: wanderers would start fights that stop the rolls.
    director.hunt = director.beasts = director.nightEvent = director.garrison = () => {};
    c.player.onLand = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.safety = () => c.rpg.homestead.safety;
  });
  // Flat land all around, so the dead can walk up to the walls.
  const pad = await g.js(() => {
    const w = game.ctx.world.gen, flat = (x, z, h) => { for (let r = 6; r <= 36; r += 6) for (let k = 0; k < 12; k++) if (Math.abs(w.column(Math.round(x + Math.cos(k * 0.52) * r), Math.round(z + Math.sin(k * 0.52) * r)).h - h) > 3) return false; return true; };
    for (let r = 150; r < 900; r += 20) for (let k = 0; k < 24; k++) { const x = Math.round(Math.cos(k * 0.26) * r), z = Math.round(Math.sin(k * 0.26) * r), c = w.column(x, z); if (c.h > 49 && c.road > 30 && !w.structures.near(x, z, 60).length && flat(x, z, c.h)) return [x, z]; }
  });
  await g.goto(...pad);
  const [X, Y, Z] = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), z = Math.floor(p.z), y = c.world.gen.column(x, z).h + 1, cells = [];
    // A stone yard, and no trees in the way of the pictures.
    for (let i = -14; i <= 14; i++) for (let k = -14; k <= 14; k++) { const yard = Math.abs(i) <= 6 && Math.abs(k) <= 6; if (yard) cells.push([x + i, y - 1, z + k, 3]); for (let j = yard ? 0 : 1; j < 14; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); calm(); c.rpg.give('hearth', 1); hold('hearth'); p.set(x + 0.5, y, z + 2.5); c.player.yaw = 0; await step(0.2);
    const ok = c.rpg.homestead.place(x, y, z); await step(0.3);
    return ok ? [x, y, z] : null;
  });
  check('a hearth is lit on open ground', X !== undefined && (await g.js(() => !!game.ctx.rpg.homestead.hearth)));

  // --- Safety: building ---
  const judged = await g.js(async ([x, y, z]) => {
    const c = game.ctx, w = c.world, out = [];
    const read = async () => { raids.judgeClock = 0; await step(0.1); const s = safety(); out.push({ score: s.score, word: s.word, fixes: s.fixes.join(' / ') }); };
    await read();
    const wall = [];
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) for (const [a, b] of [[i, -4], [i, 4], [-4, i], [4, i]]) if (!(a === 0 && b === 4 && j < 2)) wall.push([x + a, y + j, z + b, 27]);
    w.setMany(wall); await read();
    const roof = []; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) roof.push([x + i, y + 3, z + k, 27]); w.setMany(roof); await read();
    w.setMany([[x + 3, y, z + 3, 29], [x - 3, y, z + 3, 29], [x + 3, y, z - 3, 29], [x - 3, y, z - 3, 29]]); await read();
    const dirt = wall.map(([a, b, d]) => [a, b, d, 2]); w.setMany(dirt); await read();
    w.setMany(wall); await read();
    const prompt = c.interactables.get(`hearth:${x},${y},${z}`).prompt;
    return { out, prompt };
  }, [X, Y, Z]);
  const [open0, walled, roofed, lit, dirty, stone] = judged.out;
  console.log('      ', judged.out.map((o) => `${o.score} ${o.word}`).join(' | '), '·', judged.prompt);
  check('walls, a roof and light each make it safer', open0.score < walled.score && walled.score < roofed.score && roofed.score < lit.score, judged.out);
  check('dirt walls count for less than stone', dirty.score < stone.score && /stone walls/.test(dirty.fixes), judged.out);
  check('open ground says what to build first', /walls all around/.test(open0.fixes) && open0.word !== 'Hidden', open0);
  check('the hearth says how safe it is', new RegExp(`· ${stone.word}`).test(judged.prompt), judged.prompt);

  // --- Safety: location. A second hearth on a road, then home again ---
  const road = await g.js(() => {
    const gen = game.ctx.world.gen;
    for (const nodes of gen.structures.roads.nodes) for (const n of nodes) if (n.s > 250 && !n.bridge && gen.column(Math.round(n.x), Math.round(n.z)).road < 2 && !gen.structures.near(n.x, n.z, 60).some((v) => v.kind !== 'shrine')) return [Math.round(n.x), Math.round(n.z)];
  });
  await g.goto(...road);
  const onRoad = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z); calm();
    c.rpg.give('hearth', 1); hold('hearth'); p.set(x + 0.5, y, z + 2.5); c.player.yaw = 0; await step(0.2);
    const ok = c.rpg.homestead.place(x, y, z); raids.judgeClock = 0; await step(0.2); const s = safety(); return { ok, score: s.score, word: s.word, fixes: s.fixes };
  });
  check('a hearth on a road is easier to find', onRoad.ok && onRoad.score < open0.score && onRoad.fixes.some((f) => /road/.test(f)), { onRoad, open0 });
  await g.goto(X, Z, Y);
  await g.js(async ([x, y, z]) => { const c = game.ctx; calm(); c.player.pos.set(x + 0.5, y, z + 2); await step(0.3); c.interactables.get(`hearth:${x},${y},${z}`).use(); await step(0.3); }, [X, Y, Z]);
  check('and home again', await g.js(([x, y, z]) => { const h = game.ctx.rpg.homestead.hearth; return !!h && h.x === x && h.y === y && h.z === z; }, [X, Y, Z]));

  // --- No raid while away ---
  const away = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead, rnd = Math.random; Math.random = () => 0;
    c.sky.time = 0.8; h.log.calm = 99999; const calm0 = h.log.calm;
    c.player.pos.set(x + 120.5, y + 30, z + 0.5); c.player.flying = true; await step(30);
    const state = raids.state, grew = h.log.calm - calm0; Math.random = rnd; c.player.flying = false;
    return { state, grew };
  }, [X, Y, Z]);
  check('no raid while you are away, and the clock waits', away.state === 'calm' && away.grew === 0, away);

  // --- Warning, then arrival ---
  const warned = await g.js(async ([x, y, z]) => {
    const c = game.ctx, rnd = Math.random, said = [], sub = c.ui.subtitle.bind(c.ui); c.ui.subtitle = (who, t, s) => { said.push(t); sub(who, t, s); };
    c.player.pos.set(x + 0.5, y, z + 2); c.player.vel.set(0, 0, 0); calm();
    let state = 'calm'; for (let i = 0; i < 40 && raids.state === 'calm'; i++) { Math.random = () => 0; await step(0.25); Math.random = rnd; }
    state = raids.state; const raid = raids.raid, before = raids.raiders.length;
    await step(10); const mid = raids.state;
    window.said = said; window.look = () => { const p = c.player, f = raids.raid.from; c.cam.first = false; p.pos.set(x + 0.5, y + 4, z + 0.5); p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(f.x - x), -(f.z - z)); p.pitch = -0.1; };
    look(); await step(0.3);
    return { state, before, mid, from: raid?.wind, dist: raid && +Math.hypot(raid.from.x - x, raid.from.z - z).toFixed(1) };
  }, [X, Y, Z]);
  await g.wait(300); await g.shot('raid-warning');
  Object.assign(warned, await g.js(async () => { await step(11, () => { look(); for (const r of raids.raiders) r.sight = 0; }); return { after: raids.state, raiders: raids.raiders.length, said: window.said.slice(0, 3) }; }));
  check('a raid warns first', warned.state === 'warning' && warned.before === 0 && warned.mid === 'warning' && warned.said.some((t) => t.includes(`From the ${warned.from}`)), warned);
  check('then they arrive from outside', warned.after === 'raid' && warned.raiders >= 4 && warned.dist > 25, warned);
  // On the roof, looking the way they come, once they are close.
  await g.js(async ([x, z]) => {
    const close = () => raids.raiders.some((m) => m.alive && Math.hypot(m.pos.x - x, m.pos.z - z) < 11);
    for (let i = 0; i < 40 && !close(); i++) await step(0.5, () => { look(); for (const r of raids.raiders) r.sight = 0; });
  }, [X, Z]);
  await g.wait(400); await g.shot('raid');

  // --- Lost raid: they dig through dirt, never stone or furniture, put out the fire and take one stack ---
  const lost = await g.js(async ([x, y, z]) => {
    const c = game.ctx, w = c.world, h = c.rpg.homestead;
    // Inside: a strongbox with three stacks and a sword, and a trophy stand. Outside: dirt on one side, stone on the others.
    c.rpg.give('strongbox', 1); c.rpg.give('trophy-stand', 1); c.player.pos.set(x + 0.5, y, z + 2.6); c.player.yaw = 0;
    hold('strongbox'); h.place(x - 2, y, z - 2); hold('trophy-stand'); h.place(x + 2, y, z - 2);
    const box = h.pieces.find((p) => p.kind === 'strongbox'); box.slots[0] = { id: 'hollow-iron', count: 9 }; box.slots[1] = { id: 'spirit-thread', count: 30 }; box.slots[2] = { id: 'bone-shard', count: 4 }; box.slots[3] = { id: 'widowpike', count: 1, level: 2 };
    const ring = []; for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) for (const [a, b] of [[i, -4], [i, 4], [-4, i], [4, i]]) ring.push([x + a, y + j, z + b]);
    const r = raids.raid, fx = r.from.x - x, fz = r.from.z - z, facing = ([a, , b]) => (Math.abs(fx) > Math.abs(fz) ? Math.sign(a - x) === Math.sign(fx) && Math.abs(a - x) === 4 : Math.sign(b - z) === Math.sign(fz) && Math.abs(b - z) === 4);
    const dirt = ring.filter(facing), stone = ring.filter((q) => !facing(q));
    w.setMany([...dirt.map((q) => [...q, 2]), ...stone.map((q) => [...q, 27])]);
    // The owner stands well away, out of their sight.
    c.player.pos.set(x + 0.5, y + 4, z + 20); c.player.flying = true;
    for (let i = 0; i < 160 && raids.state === 'raid'; i++) await step(0.5, () => { for (const m of raids.raiders) m.sight = 0; c.combat.hp = c.combat.maxHp; });
    c.player.flying = false;
    const broke = dirt.filter((q) => w.get(...q) === 0).length, held = stone.every((q) => w.get(...q) === 27);
    const left = box.slots.filter(Boolean);
    return { state: raids.state, broke, held, block: w.get(x, y, z), doused: h.doused, near: h.nearHearth(x + 0.5, z + 0.5, 5), stacks: left.length, sword: left.some((s) => s.id === 'widowpike' && s.level === 2), furniture: [w.get(x - 2, y, z - 2), w.get(x + 2, y, z - 2)], lost: h.log.lost, said: window.said.slice(-4), where: raids.raiders.filter((m) => m.alive).map((m) => [Math.round(m.pos.x - x), Math.round(m.pos.y - y), Math.round(m.pos.z - z), m.kind]) };
  }, [X, Y, Z]);
  check('they dig through dirt', lost.broke > 0, lost);
  check('but never stone or furniture', lost.held && String(lost.furniture) === '90,91', lost);
  check('a lost raid puts the fire out', lost.state === 'calm' && lost.block === 89 && lost.doused && !lost.near && lost.lost === 1, lost);
  check('and takes exactly one plain stack', lost.stacks === 3 && lost.sword, lost);
  const relit = await g.js(async ([x, y, z]) => { const c = game.ctx; calm(); c.player.pos.set(x + 0.5, y, z + 2); await step(0.3); const prompt = c.interactables.get(`hearth:${x},${y},${z}`).prompt; c.interactables.get(`hearth:${x},${y},${z}`).use(); await step(0.3); return { prompt, block: c.world.get(x, y, z), doused: c.rpg.homestead.doused }; }, [X, Y, Z]);
  check('E lights it again', /again/.test(relit.prompt) && relit.block === 88 && !relit.doused, relit);

  // --- Won raid ---
  const won = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead; let paid = 0; const spoils = h.hooks.spoils; h.hooks.spoils = (...a) => { paid++; spoils(...a); };
    const ash = c.rpg.ash, started = raids.start(); await step(21);
    const killAll = () => { for (const m of raids.raiders) if (m.alive) m.takeDamage({ amount: 99999, element: 'steel', source: c.combat.actor, kind: 'melee' }); };
    for (let i = 0; i < 120 && raids.state !== 'calm'; i++) await step(0.5, () => { killAll(); c.combat.hp = c.combat.maxHp; });
    await step(3);
    return { started, state: raids.state, paid, won: h.log.won, block: c.world.get(x, y, z), ground: c.rpg.pickups.serialize().length, ash: c.rpg.ash - ash };
  }, [X, Y, Z]);
  check('a won raid pays, and the fire still burns', won.started && won.state === 'calm' && won.paid === 1 && won.won === 1 && won.block === 88, won);

  // --- The odds ---
  const odds = await g.js(() => [20, 50, 80, 95].map((s) => Math.round(raids.constructor.mean(s) / 60)));
  check('a good hearth waits hours, a bad one minutes', odds[0] <= 20 && odds[2] >= 120 && odds[3] >= 180, odds);

  // --- Save and reload ---
  const saved = await g.js(async () => {
    const c = game.ctx, h = c.rpg.homestead; h.douse(); const data = JSON.parse(JSON.stringify(c.rpg.serialize()));
    c.rpg.restore(data); await step(0.5); const back = { doused: h.doused, log: { ...h.log }, hearth: !!h.hearth };
    const old = structuredClone(data); delete old.homestead.cold; delete old.homestead.raids; c.rpg.restore(old); await step(0.5);
    return { data: data.homestead.raids, back, old: { doused: h.doused, log: { ...h.log }, hearth: !!h.hearth } };
  });
  check('raids and a cold hearth survive a reload', saved.back.doused && saved.back.log.won === 1 && saved.back.log.lost === 1 && saved.back.hearth, saved);
  check('saves from before raids still load', !saved.old.doused && saved.old.log.won === 0 && saved.old.hearth, saved);

  // --- The prompt, for a picture ---
  await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; calm(); c.interactables.get(`hearth:${x},${y},${z}`).use(); c.world.setMany([[x, y + 3, z, 0], [x + 1, y + 3, z, 0]]); c.cam.first = false; p.pos.set(x + 0.5, y, z + 2.2); p.yaw = 0; p.pitch = -0.3; raids.judgeClock = 0; await step(1.5); }, [X, Y, Z]);
  await g.wait(400); await g.shot('raid-safety');
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();
process.exit(failed ? 1 : 0);
