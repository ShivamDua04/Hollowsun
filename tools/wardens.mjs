// The Heralds: where they wait, what each one teaches, and what each leaves the first time.
// Every Herald is fought on a flat pad with the player held still, so their moves come out and can be watched.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };

const g = await open({ seed: 777 });
try {
  await g.js(() => {
    const c = game.ctx;
    window.step = async (s) => { for (let i = 0; i < s * 60; i++) { game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
    const wild = game.extras.find((e) => 'garrison' in e); wild.hunt = wild.beasts = wild.nightEvent = () => {};
    window.still = () => { wild.garrison = () => {}; };
    c.player.onLand = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.bars = []; const boss = c.ui.boss.bind(c.ui); c.ui.boss = (b) => { if (b) bars.push(`${b.name}|${b.title}`); boss(b); };
    window.pad = () => { const w = c.world.gen; for (let r = 150; r < 500; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), h = w.column(x, z); if (h.h > 52 && h.h < 75 && !w.structures.near(x, z, 30).length) return [x, z]; } };
    window.flatten = () => {
      const p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
      for (let i = -16; i <= 16; i++) for (let k = -16; k <= 16; k++) { for (let j = 1; j <= 4; j++) cells.push([x + i, y - j, z + k, 11]); for (let j = 0; j < 12; j++) cells.push([x + i, y + j, z + k, 0]); }
      c.world.setMany(cells); calm(); return [x, y, z];
    };
    /** A Herald 7 blocks north, looking at the player. */
    window.herald = (id, tier = 2) => { calm(); const p = c.player.pos, h = c.actors.spawn(`herald-${id}`, p.clone().add({ x: 0, y: 0, z: -7 }), { tier }); h.yaw = 0; c.player.yaw = 0; return h; };
    window.hold = () => { const p = c.player; c.combat.hp = c.combat.maxHp; p.vel.x = p.vel.z = 0; };
  });

  // --- Where they wait --------------------------------------------------------
  const where = await g.js(() => {
    const s = game.ctx.world.gen.structures, arenas = s.major.filter((m) => m.kind === 'arena');
    return s.heralds.map((h) => { const near = arenas.reduce((b, a) => (Math.hypot(a.x - h.x, a.z - h.z) < Math.hypot(b.x - h.x, b.z - h.z) ? a : b)); return { id: h.id, name: h.name, near: near.id, d: Math.round(Math.hypot(near.x - h.x, near.z - h.z)), markers: s.markersIn(Math.floor(h.x) >> 4, Math.floor(h.z) >> 4).length }; });
  });
  console.log('      ' + where.map((w) => `${w.id} ${w.d}m from ${w.near}`).join(', '));
  check('five courts, one on each road', where.length === 5 && new Set(where.map((w) => w.id)).size === 5, where);
  const serves = { 'herald-ukon': 'raijuna', 'herald-tetsubin': 'goroth', 'herald-suzu': 'shiora', 'herald-enso': 'nihil', 'herald-borrowed': 'vey' };
  check('each court is nearer its own Sovereign than any other', where.every((w) => w.near === `arena-${serves[w.id]}`), where);

  // Walk up to Ukon's court: Ukon is posted there and the map learns of it once Kagerou falls.
  const ukon = where.find((w) => w.id === 'herald-ukon'), site = await g.js((id) => { const s = game.ctx.world.gen.structures.heralds.find((h) => h.id === id); return [s.x, s.z, s.y]; }, ukon.id);
  const seenBefore = await g.js(() => game.ctx.story.seen.has('herald-ukon'));
  await g.js(() => { game.ctx.story.slain.add('kagerou'); });
  await g.goto(site[0], site[1] + 11);
  const there = await g.js(async () => { await step(2); const a = game.ctx.actors.list.find((x) => x.kind === 'herald-ukon'); return { posted: !!a, seen: game.ctx.story.seen.has('herald-ukon'), whisper: game.ctx.flags.has('herald:near:ukon') }; });
  check('the map shows a court once its road is the one ahead', !seenBefore && there.seen, { seenBefore, ...there });
  check('Ukon waits in his court, and Vey has something to say', there.posted && there.whisper, there);
  await g.wait(300); await g.shot('herald-court-ukon');

  await g.js(() => still());
  await g.goto(...(await g.js(() => pad())));
  await g.js(() => flatten());

  // --- What each teaches ------------------------------------------------------
  const ukonFight = await g.js(async () => {
    const c = game.ctx, h = herald('ukon');
    for (let i = 0; i < 40; i++) { await step(0.25); hold(); }
    // The third beat lights slowly. Parried, it leaves him reeling.
    h.run(h.beats()); let slow = 0, quick = 0, reel = 0;
    for (let i = 0; i < 300 && h.acting; i++) { await step(1 / 30); hold(); if (h.beat === 1 && h.lit[0] < 1) quick++; if (h.beat === 3 && h.lit[2] < 1) slow++; if (h.beat === 3 && h.lit[2] > 0.95 && !reel) { h.parried(); reel = h.staggered; } }
    // The thunder: stand by the spear and nothing happens.
    h.hp = h.maxHp * 0.4; h.staggered = 0; await step(0.3);
    h.run(h.thunder()); const hp0 = c.combat.hp;
    for (let i = 0; i < 40 && !h.planted; i++) await step(0.1);
    const rod = h.planted?.clone();
    for (let i = 0; i < 80 && h.acting; i++) { if (rod) { c.player.pos.x = rod.x + 0.8; c.player.pos.z = rod.z; } await step(0.1); }
    return { warnings: h.warnings, quick, slow, reel, rod: !!rod, safe: c.combat.hp >= hp0 - 1, bar: bars.some((b) => b.startsWith('Ukon|Who Keeps')) };
  });
  check('Ukon’s third drum lights slowly, and a parry on it leaves him reeling', ukonFight.slow > ukonFight.quick * 2 && ukonFight.reel >= 2.4, ukonFight);
  check('Ukon shows his name and title on the bar, and warns before each blow', ukonFight.bar && ukonFight.warnings >= 3, ukonFight);
  check('Ukon’s thunder spares whoever stands by his spear', ukonFight.rod && ukonFight.safe, ukonFight);
  await g.shot('herald-ukon');

  const tetsu = await g.js(async () => {
    const c = game.ctx, h = herald('tetsubin', 3); await step(1.5);
    const hit = (heavy) => { const hp = h.hp; h.takeDamage({ amount: 40, element: 'steel', source: c.combat.actor, kind: 'melee', poise: heavy ? 40 : 8, heavy, point: h.centre() }); return hp - h.hp; };
    const light = hit(false), heavy = hit(true); let plates = h.plates, swings = 0;
    while (h.plates > 0 && swings < 30) { hit(true); swings++; await step(0.05); }
    const bare = hit(false);
    h.run(h.pour()); for (let i = 0; i < 40 && h.acting; i++) await step(0.1);
    return { light, heavy, before: plates, swings, after: h.plates, bare, staggered: h.staggered > 0, warnings: h.warnings };
  });
  check('Tetsubin’s plates shrug off light cuts and crack under heavy ones', tetsu.light < tetsu.heavy * 0.5 && tetsu.after === 0 && tetsu.swings <= 12, tetsu);
  check('with the plates gone he is soft', tetsu.bare > tetsu.light * 3, tetsu);
  await g.shot('herald-tetsubin');

  const suzu = await g.js(async () => {
    const c = game.ctx, h = herald('suzu', 4); await step(1.5);
    h.run(h.silence()); await step(0.6);
    const copies = c.actors.list.filter((a) => a.kind === 'herald-suzu-copy');
    const fake = copies[0], hp0 = c.combat.hp;
    if (fake) fake.takeDamage({ amount: 10, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 8 });
    await step(0.3);
    const left = c.actors.list.filter((a) => a.kind === 'herald-suzu-copy' && a.alive).length;
    const real = h.hp; h.takeDamage({ amount: 10, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 8, point: h.centre() });
    await step(0.5);
    return { copies: copies.length, left, burst: c.combat.hp < hp0 || copies.length === 0, found: real > h.hp, gone: c.actors.list.filter((a) => a.kind === 'herald-suzu-copy' && a.alive).length, warnings: h.warnings };
  });
  check('Suzu’s silence brings copies, and a struck copy bursts', suzu.copies >= 2 && suzu.left === suzu.copies - 1, suzu);
  check('striking the one who hums ends the silence', suzu.found && suzu.gone === 0, suzu);
  await g.shot('herald-suzu');

  const enso = await g.js(async () => {
    const c = game.ctx, h = herald('enso', 5); await step(1.5);
    const y0 = c.player.pos.y; let top = y0;
    c.combat.hp = c.combat.maxHp; h.run(h.fall());
    for (let i = 0; i < 70 && h.acting; i++) { await step(0.1); top = Math.max(top, c.player.pos.y); if (h.isles?.length) { const z = h.isles[0]; c.player.pos.x = z.at.x; c.player.pos.z = z.at.z; } }
    return { rose: top - y0, hp: c.combat.hp / c.combat.maxHp, warnings: h.warnings };
  });
  check('Ensō’s circle takes down away, and a pale island is a safe landing', enso.rose > 2 && enso.hp > 0.97, enso);
  await g.shot('herald-enso');

  const borrowed = await g.js(async () => {
    const c = game.ctx, h = herald('borrowed', 6); await step(1.5);
    h.run(h.guard()); await step(0.3);
    const hp = h.hp; h.takeDamage({ amount: 40, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 10, point: h.centre() });
    const guarded = hp - h.hp; let answered = 0;
    for (let i = 0; i < 20 && h.acting; i++) { await step(0.1); answered = h.warnings; }
    h.run(h.guard()); for (let i = 0; i < 40 && !h.open; i++) await step(0.1);
    const opened = h.open > 0, hp1 = h.hp; h.takeDamage({ amount: 40, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 10, point: h.centre() });
    return { guarded, answered, opened, open: hp1 - h.hp };
  });
  check('The Borrowed answers a cut into its guard, and opens up if left alone', borrowed.guarded < 10 && borrowed.answered > 0 && borrowed.opened && borrowed.open > 40, borrowed);
  await g.shot('herald-borrowed');

  // --- What they leave ----------------------------------------------------------
  const gifts = await g.js(async () => {
    const c = game.ctx, out = {};
    for (const [id, charm] of [['ukon', 'drummers-knot'], ['enso', 'falling-circle']]) {
      for (let k = 0; k < 2; k++) {
        const h = herald(id), ash = c.rpg.ash; await step(1.2);
        h.takeDamage({ amount: 1e6, element: 'steel', source: c.combat.actor, kind: 'melee', poise: 10 }); await step(1);
        out[`${id}${k}`] = { charm: c.rpg.count(charm), ash: c.rpg.ash - ash, known: c.flags.has(`known:herald-${id}`) };
      }
    }
    const recipe = c.rpg.recipes.find((r) => r.out.id === 'drummers-knot');
    out.recipe = !!recipe && c.rpg.recipeUnlocked?.(recipe) !== false;
    return out;
  });
  check('the first fall leaves its charm, the next only ash', gifts.ukon0.charm === 1 && gifts.ukon1.charm === 1 && gifts.ukon1.ash > 0 && gifts.enso0.charm === 1 && gifts.ukon0.known, gifts);

  // --- No flurries ---------------------------------------------------------------
  // A player who never dodges and clicks every 0.42 s, at the level each Herald is met. It should lose.
  await g.js(() => calm());
  const mash = await g.js(async () => {
    const c = game.ctx, home = c.player.pos.clone(), out = {};
    const cells = []; for (let i = -16; i <= 16; i++) for (let k = -16; k <= 16; k++) if (Math.max(Math.abs(i), Math.abs(k)) === 16) for (let j = 0; j < 10; j++) cells.push([Math.floor(home.x) + i, Math.floor(home.y) + j, Math.floor(home.z) + k, 11]);
    c.world.setMany(cells);
    let geared = false;
    for (const [id, level, blade, tier] of [['ukon', 6, 2, 2], ['tetsubin', 9, 3, 3], ['suzu', 12, 4, 4], ['enso', 15, 5, 5], ['borrowed', 18, 6, 6]]) {
      c.rpg.level = level;
      if (!geared && level >= 7) { geared = true; c.rpg.give('thousandcuts', 1, true); const t = c.rpg.slots.findIndex((x) => x?.id === 'thousandcuts'); c.rpg.slots[t].enchants = [{ id: 'echo', level: 1 }, { id: 'burden', level: 2 }]; if (t > 8) c.rpg.move(t, 8); for (const k of ['body-vigor', 'body-vigor', 'body-vigor', 'body-scars', 'body-scars', 'body-flask', 'blade-edge', 'blade-edge', 'blade-edge', 'blade-line']) c.rpg.learnSkill(k); }
      const w = c.rpg.slots.findIndex((x) => x?.id === (level >= 7 ? 'thousandcuts' : 'gravebrand')); c.rpg.select(Math.min(w, 8)); c.rpg.slots[c.rpg.selected].level = blade; c.rpg.refresh?.();
      let won = 0;
      for (let f = 0; f < 2; f++) {
        calm(); c.combat.revive(); c.rpg.fillFlasks(); c.player.pos.copy(home); c.player.vel.set(0, 0, 0); c.player.yaw = 0;
        const B = c.actors.spawn(`herald-${id}`, home.clone().add({ x: 0, y: 0, z: -8 }), { tier }); B.notice();
        let swing = 0, sip = 0, t = 0;
        const inp = { forward: 0, strafe: 0, jump: false, sneak: false, sprint: false }, up = c.player.update; c.player.update = function (dt, i) { return up.call(this, dt, { ...i, ...inp }); };
        for (let s = 0; s < 60 * 150 && B.alive && !c.combat.dead; s++) {
          game.tick(1 / 60, 1 / 60); t += 1 / 60; if (s % 240 === 0) await new Promise((q) => setTimeout(q, 0));
          c.combat.lockOn = B; const d = Math.hypot(B.pos.x - c.player.pos.x, B.pos.z - c.player.pos.z); inp.forward = d > 2.6 + B.radius ? 1 : 0;
          if ((sip -= 1 / 60) <= 0 && c.combat.hp < c.combat.maxHp * 0.42) { sip = 0.5; c.rpg.quickFlask(); }
          if ((swing -= 1 / 60) <= 0 && d < 3 + B.radius) { swing = 0.42; c.combat.attack(true); c.combat.attack(false); }
        }
        c.player.update = up; won += +!B.alive; c.actors.remove(B);
      }
      out[id] = won;
    }
    c.combat.revive();
    return out;
  });
  const mashed = Object.values(mash).reduce((a, b) => a + b, 0);
  console.log('      button masher wins: ' + Object.entries(mash).map(([k, v]) => `${k} ${v}/2`).join(', '));
  check('a button masher loses to the Heralds most of the time', mashed <= 3, mash);
  const bad = g.errors.filter((e) => !/frame|fps|GPU|WebGL|AudioContext/i.test(e));
  check('no errors', bad.length === 0, bad.slice(0, 3));
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 600)); } finally { await g.close(); }
process.exit(failed ? 1 : 0);
