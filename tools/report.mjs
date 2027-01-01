// Playtest tools and loose ends: the F8 bug report, save files, raids that outlive a reload or a wall of rock,
// garbs that change without a hitch, and map names that keep out of each other's way. Two browsers, one after the other.
import { readFileSync } from 'node:fs';
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail).slice(0, 900)}`); if (!ok) failed++; };
/** Presses F8, types a note, sends it with Enter or Esc, and returns the file that was downloaded. */
async function report(g, note, send = 'Enter') {
  await g.page.keyboard.press('F8'); await g.wait(150);
  if (note) await g.page.keyboard.type(note, { delay: 15 });
  const file = g.page.waitForEvent('download', { timeout: 8000 });
  await g.page.keyboard.press(send);
  return JSON.parse(readFileSync(await (await file).path(), 'utf8'));
}

// --- First browser: F8, raids, garbs, the map ------------------------------
let g = await open({ seed: 777 });
let sample = null;
try {
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic, null, { timeout: 10000 });
  await g.js(() => {
    const c = game.ctx;
    window.step = async (s, each) => { for (let i = 0; i < s * 30; i++) { each?.(); game.tick(1 / 30, 1 / 30); if (i % 30 === 29) await new Promise((r) => setTimeout(r, 0)); } };
    window.director = game.extras.find((e) => 'garrison' in e); window.raids = director.raids;
    director.hunt = director.beasts = director.nightEvent = director.garrison = () => {};
    c.player.onLand = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.toasts = []; const toast = c.ui.toast.bind(c.ui); c.ui.toast = (t) => { toasts.push(t); toast(t); };
  });

  // --- F8 while playing: the note box takes every key ---
  const before = await g.js(async () => {
    const c = game.ctx; calm(); const at = c.player.pos.clone(); at.z -= 6; c.actors.spawn('husk', at);
    const doomed = c.actors.spawn('husk', at.clone().setX(at.x + 3)); doomed.takeDamage({ amount: 1e6, element: 'steel', source: c.combat.actor, kind: 'melee' });
    console.error('test-boom: a deliberate error for the report');
    await step(0.5); return { pos: c.player.pos.toArray() };
  });
  await g.page.keyboard.down('KeyW');
  await g.wait(250);
  const pressed = await g.js(() => game.ctx.player.pos.toArray());
  await g.page.keyboard.press('F8'); await g.wait(150);
  const during = await g.js(() => ({ screen: game.ctx.ui.screen, box: !document.getElementById('report').hidden, focus: document.activeElement?.closest('#report') !== null }));
  await g.page.keyboard.type('wasd moves me? space jumps, tab opens the bag', { delay: 10 });
  const typed = await g.js(async () => { const c = game.ctx; c.player.vel.set(0, 0, 0); c.ui.show('play'); await step(0.4); const a = c.player.pos.toArray(); await step(0.6); c.ui.show('pause'); return { a, b: c.player.pos.toArray(), screen: c.ui.screen, bag: document.getElementById('panel').childElementCount }; });
  await g.page.keyboard.up('KeyW');
  const file = g.page.waitForEvent('download', { timeout: 8000 });
  await g.page.keyboard.press('Enter');
  const r = JSON.parse(readFileSync(await (await file).path(), 'utf8'));
  sample = r;
  const moved = Math.hypot(typed.b[0] - typed.a[0], typed.b[2] - typed.a[2]);
  check('F8 pauses and opens a note box with the keys', during.screen === 'pause' && during.box && during.focus, during);
  check('typing the note does not move, jump or open anything', moved < 0.01 && typed.bag === 0 && Math.abs(typed.b[1] - typed.a[1]) < 0.05, { moved, typed, walked: Math.hypot(pressed[0] - before.pos[0], pressed[2] - before.pos[2]) });
  check('the report holds the note, the build and the machine', r.format === 'hollowsun-report' && r.note === 'wasd moves me? space jumps, tab opens the bag' && /\S/.test(r.build) && typeof r.machine.gpu === 'string' && r.machine.browser.length > 10, { note: r.note, build: r.build, gpu: r.machine?.gpu });
  check('a screenshot is inside it', typeof r.screenshot === 'string' && r.screenshot.startsWith('data:image/jpeg') && r.screenshot.length > 20000, String(r.screenshot).slice(0, 60));
  check('the whole save, settings and frame rate', r.save?.format === 'hollowsun-save' && r.save.state.seed === 777 && Math.abs(r.save.state.player.x - r.player.pos[0]) < 0.5 && Array.isArray(r.save.edits) && typeof r.settings.fov === 'number' && typeof r.performance.fps === 'number', { save: r.save && Object.keys(r.save), perf: r.performance });
  check('the player and what is around them', r.player.hp > 0 && r.player.garb === 'grave-coat' && r.actors.some((a) => a.kind === 'husk' && a.alive && 'mood' in a) && r.game.screen === 'play', { player: r.player, actors: r.actors?.slice(0, 3) });
  check('the last minute of events and errors', r.events.some((e) => e.event === 'kill' && /husk/.test(e.detail)) && r.events.every((e) => e.at >= -60 && e.at <= 0) && r.errors.some((e) => /test-boom/.test(e.detail)), { events: r.events?.slice(-4), errors: r.errors?.slice(-2) });
  const box = await g.js(() => ({ hidden: document.getElementById('report').hidden, toast: toasts.at(-1) ?? '' }));
  check('then it closes and says where the file went', box.hidden && /Report saved as hollowsun-report-/.test(box.toast), box);

  // Send feedback opens a GitHub issue that starts from the note. The page is stubbed: nothing leaves this computer.
  const url = await g.js(() => { let to = ''; const real = window.open; window.open = (u) => { to = String(u); return null; }; document.getElementById('feedback').click(); window.open = real; return to; });
  const issue = new URL(url || 'about:blank');
  check('Send feedback starts an issue from the note', /^\/[^/]+\/[^/]+\/issues\/new$/.test(issue.pathname) && issue.hostname === 'github.com' && issue.searchParams.get('title') === r.note && issue.searchParams.get('body').includes(r.build) && /hollowsun-report-.*\.json/.test(issue.searchParams.get('body')), url);

  // Esc skips the note; the death screen reports too.
  const skipped = await report(g, '', 'Escape');
  await g.js(async () => { const c = game.ctx; c.ui.show('play'); for (let i = 0; i < 40 && !c.combat.dead; i++) { c.combat.defence.mercy = 0; c.combat.defence.dodgeFor = 9; c.combat.actor.takeDamage({ amount: 900, element: 'steel', source: null, kind: 'melee', parryable: false }); await step(0.1); } });
  await g.page.waitForFunction(() => game.ctx.ui.screen === 'dead', null, { timeout: 6000 });
  const dead = await report(g, 'died');
  check('Esc sends it with no note, and F8 works on the death screen', skipped.note === '' && dead.game.screen === 'dead' && dead.player.dead && dead.note === 'died', { skip: skipped.note, dead: dead.game?.screen });
  await g.js(async () => { document.getElementById('respawn').click(); await step(1); calm(); });

  // --- Garbs: built ahead while paused, then worn in well under 4 ms ---
  const garb = await g.js(async () => {
    const c = game.ctx, ids = ['wolf-pelt', 'crow-mantle', 'penitent-plate', 'crimson-haori', 'storm-train', 'furnace-habit', 'pale-tailcoat', 'empty-robe'];
    for (const id of ids) c.rpg.give(id, 1, true);
    c.ui.show('pause'); for (let i = 0; i < 40; i++) game.tick(1 / 60, 1 / 60); c.ui.show('play');
    const times = [];
    for (const id of [...ids, 'grave-coat']) { const t = performance.now(); c.hero.setGarb(id); times.push(performance.now() - t); game.tick(1 / 60, 1 / 60); }
    return { most: +Math.max(...times).toFixed(2), times: times.map((t) => +t.toFixed(2)) };
  });
  check('changing garb costs under 4 ms', garb.most < 4, garb);

  // --- Raids: a pad of open ground with a hearth on it ---
  const pad = await g.js(() => {
    const w = game.ctx.world.gen;
    for (let r = 150; r < 900; r += 20) for (let k = 0; k < 24; k++) { const x = Math.round(Math.cos(k * 0.26) * r), z = Math.round(Math.sin(k * 0.26) * r), c = w.column(x, z); if (c.h > 49 && c.road > 30 && !w.structures.near(x, z, 60).length) return [x, z]; }
  });
  await g.goto(...pad);
  const lit = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), z = Math.floor(p.z), y = c.world.gen.column(x, z).h + 1, cells = [];
    for (let i = -40; i <= 40; i++) for (let k = -40; k <= 40; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 12; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); calm(); c.rpg.give('hearth', 1);
    const { slots } = c.rpg; let i = slots.findIndex((s) => s?.id === 'hearth'); if (i > 8) { c.rpg.move(i, 8); i = 8; } c.rpg.select(i);
    p.set(x + 0.5, y, z + 2.5); c.player.yaw = 0; for (let k = 0; k < 20 && (k < 1 || c.combat.inCombat); k++) { calm(); await step(0.5); }
    const ok = c.rpg.homestead.place(x, y, z); await step(0.3); return ok ? [x, y, z] : toasts.slice(-3).concat(String(c.rpg.held?.id), c.ui.screen, String(c.combat.dead));
  });
  check('a hearth is lit for the raid', typeof lit?.[0] === 'number', lit);
  const resumed = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead;
    c.sky.time = 0.75; c.player.pos.set(x + 0.5, y, z + 2); const started = raids.start(); raids.raid.left = 0.2; await step(1);
    const brand = raids.raiders.map((m) => m.glowBase);
    // Two fall, then the game is left mid-raid.
    let n = 0; for (const m of raids.raiders) if (m.alive && n++ < 2) m.takeDamage({ amount: 1e6, element: 'steel', source: c.combat.actor, kind: 'melee' });
    await step(0.6, () => { c.combat.hp = c.combat.maxHp; });
    const total = raids.raid.total, alive = raids.raiders.filter((m) => m.alive).length, waiting = raids.raid.waves.slice(raids.raid.wave).reduce((a, b) => a + b, 0);
    const data = JSON.parse(JSON.stringify(c.rpg.serialize()));
    // A reload starts from nothing: no raid in memory, no raiders in the world.
    calm(); raids.raid = null; c.rpg.restore(data); await step(0.5);
    const back = { state: raids.state, owed: h.log.owed && { ...h.log.owed } };
    raids.raid.left = 0.2; await step(1, () => { c.combat.hp = c.combat.maxHp; });
    const again = { state: raids.state, raiders: raids.raiders.length + raids.raid.waves.slice(raids.raid.wave).reduce((a, b) => a + b, 0) };
    for (let i = 0; i < 120 && raids.state !== 'calm'; i++) await step(0.5, () => { for (const m of raids.raiders) if (m.alive) m.takeDamage({ amount: 1e6, element: 'steel', source: c.combat.actor, kind: 'melee' }); c.combat.hp = c.combat.maxHp; });
    return { started, brand, total, alive, waiting, saved: data.homestead.raids.owed, back, again, end: raids.state, owedAfter: h.log.owed ?? null, won: h.log.won };
  }, lit);
  check('raiders carry grave-fire, so they read at night', resumed.brand.length > 0 && resumed.brand.every((b) => b > 2), resumed.brand);
  check('a raid under way is saved with who is still coming', resumed.started && resumed.saved && resumed.saved.count === resumed.alive + resumed.waiting && resumed.saved.count < resumed.total, resumed);
  check('after a reload it comes back from the same side, warning first', resumed.back.state === 'warning' && resumed.again.state === 'raid' && resumed.again.raiders === resumed.saved.count, resumed);
  check('and once held off, nothing is owed', resumed.end === 'calm' && resumed.owedAfter === null && resumed.won >= 1, resumed);

  // --- Raids: a raider boxed in by rock far from the yard comes up nearer instead of waiting it out ---
  const dig = await g.js(async ([x, y, z]) => {
    const c = game.ctx; calm(); c.player.pos.set(x + 0.5, y, z + 2); raids.start(); raids.raid.left = 0.2; await step(1, () => { c.combat.hp = c.combat.maxHp; });
    const m = raids.raiders.find((r) => r.alive && !r.flying); for (const o of raids.raiders) if (o !== m && o.alive) o.crumble();
    raids.raid.waves = raids.raid.waves.map(() => 0);
    const bx = x + 26, bz = z, cells = [];
    for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) for (let j = 0; j < 4; j++) if (Math.abs(i) === 2 || Math.abs(k) === 2 || j === 3) cells.push([bx + i, y + j, bz + k, 27]);
    c.world.setMany(cells); m.pos.set(bx + 0.5, y, bz + 0.5); m.vel.set(0, 0, 0); for (const r of raids.raid.members) { r.best = Infinity; r.stuck = 0; r.blocked = 0; }
    const d0 = Math.hypot(m.pos.x - x, m.pos.z - z);
    c.player.pos.set(x + 0.5, y + 30, z - 20); c.player.flying = true;
    let out = false; for (let i = 0; i < 24 && !out; i++) { await step(0.5, () => { m.sight = 0; m.aware = false; c.combat.hp = c.combat.maxHp; }); out = Math.abs(m.pos.x - bx - 0.5) > 2.5 || Math.abs(m.pos.z - bz - 0.5) > 2.5; }
    const d1 = Math.hypot(m.pos.x - x, m.pos.z - z), wall = cells.every(([a, b, d]) => c.world.get(a, b, d) === 27);
    m.crumble(); c.player.flying = false; c.player.pos.set(x + 0.5, y, z + 2); await step(2);
    return { out, d0: +d0.toFixed(1), d1: +d1.toFixed(1), wall, state: raids.state };
  }, lit);
  check('a raider walled in by rock out on the land comes up nearer', dig.out && dig.d1 < dig.d0 - 4 && dig.wall, dig);

  // --- Map: a hearth beside a shrine keeps both names readable ---
  const map = await g.js(async () => {
    const c = game.ctx, s = c.story, sites = c.world.gen.structures;
    const shrine = sites.near(0, 0, 1500).find((v) => v.kind === 'shrine' && sites.near(v.x, v.z, 90).every((o) => o.kind === 'shrine' || o.kind === 'landmark')); if (!shrine) return null;
    for (const v of sites.near(shrine.x, shrine.z, 160)) s.seen.add(v.id);
    return [shrine.x + 9, shrine.z];
  });
  if (map) {
    await g.goto(map[0], map[1]);
    const labels = await g.js(async () => {
      const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z); calm();
      c.world.setMany([[x, y - 1, z, 3], [x, y, z, 0], [x, y + 1, z, 0]]);
      c.rpg.give('hearth', 1); const { slots } = c.rpg; let i = slots.findIndex((q) => q?.id === 'hearth'); if (i > 8) { c.rpg.move(i, 8); i = 8; } c.rpg.select(i);
      p.set(x + 0.5, y, z + 2.5); for (let k = 0; k < 20 && (k < 1 || c.combat.inCombat); k++) { calm(); await step(0.5); } const placed = c.rpg.homestead.place(x, y, z); await step(0.3);
      for (let k = 0; k < 20 && (k < 1 || c.combat.inCombat); k++) { calm(); await step(0.5); } c.interactables.get(`hearth:${x},${y},${z}`)?.use(); await step(0.3); c.ui.show('play');
      c.ui.open('map'); await new Promise((r) => setTimeout(r, 300)); for (let k = 0; k < 6; k++) { c.ui.update(1 / 60); await new Promise((r) => setTimeout(r, 30)); }
      const shown = [...document.querySelectorAll('.map-panel .site span')].filter((e) => getComputedStyle(e).opacity !== '0').map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, b: [b.left, b.top, b.right, b.bottom] }; }).filter((l) => l.b[2] > l.b[0]);
      const hit = []; for (let a = 0; a < shown.length; a++) for (let b = a + 1; b < shown.length; b++) { const [p1, q1] = [shown[a].b, shown[b].b]; if (p1[0] < q1[2] && q1[0] < p1[2] && p1[1] < q1[3] && q1[1] < p1[3]) hit.push([shown[a].t, shown[b].t]); }
      return { placed, names: shown.map((l) => l.t), hit, hearth: shown.some((l) => l.t === 'Your hearth') };
    });
    await g.shot('report-map');
    await g.js(() => game.ctx.ui.closePanel());
    check('map names near each other do not overlap', labels.placed && labels.hearth && labels.hit.length === 0, labels);
  } else check('a shrine to test the map against', false);
} catch (e) { check('first run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors in the first run', g.errors.filter((e) => !/test-boom/.test(e)).length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();

// --- Second browser: real saving. Download, load back, refuse junk, load an old one ---
g = await open({ seed: 777, auto: false });
try {
  const ready = () => g.page.waitForFunction(() => window.game?.ctx?.ui && !document.getElementById('play').disabled, null, { timeout: 30000 });
  await ready();
  const down = g.page.waitForEvent('download', { timeout: 8000 });
  await g.page.click('#download');
  const d = await down, save = JSON.parse(readFileSync(await d.path(), 'utf8'));
  check('Download save writes one versioned file for this world', /^hollowsun-save-777-\d{4}-.*\.json$/.test(d.suggestedFilename()) && save.format === 'hollowsun-save' && save.version === 1 && save.state.seed === 777 && save.state.systems.rpg, { name: d.suggestedFilename(), format: save.format, version: save.version });
  const give = (name, data) => g.page.setInputFiles('#menu input[type=file]', { name, mimeType: 'application/json', buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)) });
  const toast = async () => { await g.wait(250); return g.js(() => document.getElementById('toast').lastElementChild?.textContent ?? ''); };

  // Junk is refused with a reason, and nothing is replaced.
  await give('junk.json', 'this is not a save at all'); const t1 = await toast();
  await give('newer.json', { ...save, version: 99 }); const t2 = await toast();
  await give('broken.json', { ...save, state: { ...save.state, player: null } }); const t3 = await toast();
  await give('blocks.json', { ...save, edits: 'gone' }); const t4 = await toast();
  const page = await g.js(() => document.getElementById('menu').dataset.page);
  check('junk is refused with a clear reason', /not a HOLLOWSUN save/.test(t1) && /newer version/.test(t2) && /damaged: the player/.test(t3) && /damaged: the blocks/.test(t4) && page === 'main', { t1, t2, t3, t4, page });

  // A changed copy loads after asking, and the game comes back as it was in the file.
  const edited = structuredClone(save);
  edited.state.flags.push('from-a-file'); edited.state.player.x += 7; edited.state.spawn[0] += 7;
  edited.edits.push([123456, [[42, 3]]]);
  await give('mine.json', edited); await g.wait(300);
  const asked = await g.js(() => ({ page: document.getElementById('menu').dataset.page, text: document.querySelector('[data-name=restore] .warning')?.textContent }));
  check('Load save asks before it replaces anything', asked.page === 'restore' && /seed 777/.test(asked.text), asked);
  await Promise.all([g.page.waitForEvent('load', { timeout: 15000 }), g.page.click('text=Replace my world')]); await ready();
  const back = await g.js(() => ({ flag: game.ctx.flags.has('from-a-file'), x: game.ctx.player.pos.x, edit: game.ctx.world.edits.get(123456)?.get(42) }));
  check('and the world comes back from the file', back.flag && Math.abs(back.x - edited.state.player.x) < 0.01 && back.edit === 3, { back, want: edited.state.player.x });

  // An older save without difficulty or raid records still loads and plays.
  const old = structuredClone(save);
  delete old.state.stakes; delete old.state.systems.rpg?.homestead?.raids; delete old.state.systems.rpg?.homestead?.cold; old.state.flags.push('an-old-one');
  await give('old.json', old); await g.wait(300);
  await Promise.all([g.page.waitForEvent('load', { timeout: 15000 }), g.page.click('text=Replace my world')]); await ready();
  const played = await g.js(async () => { game.play(); await new Promise((r) => setTimeout(r, 800)); return { flag: game.ctx.flags.has('an-old-one'), stakes: game.ctx.stakes.difficulty, screen: game.ctx.ui.screen }; });
  check('an older save still loads and plays', played.flag && played.stakes === 'normal' && ['play', 'dialogue'].includes(played.screen), played);
} catch (e) { check('second run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors in the second run', g.errors.filter((e) => !/pointer ?lock|requestPointerLock/i.test(e)).length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();
if (sample) console.log(`       a report is ${Math.round(JSON.stringify(sample).length / 1024)} kB, ${sample.events.length} events`);
process.exit(failed ? 1 : 0);
