// What dying costs, how Hard differs from Normal, and New Game+. Two browsers, one after the other:
// the first plays with `?auto`, the second saves for real and reloads, including from an old save.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };

/** Helpers put in the page: a quiet world, frame stepping, a way to die. */
const helpers = () => {
  const c = game.ctx;
  window.step = async (s) => { for (let i = 0; i < s * 60; i++) { game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
  const wild = game.extras.find((e) => 'garrison' in e); wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
  c.player.onLand = () => {};
  window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player' && !a.isBoss) c.actors.remove(a); };
  window.die = async () => { for (let i = 0; i < 40 && !c.combat.dead; i++) { c.combat.defence.mercy = 0; c.combat.defence.dodgeFor = 9; c.combat.actor.takeDamage({ amount: 900, element: 'steel', source: null, kind: 'melee', parryable: false }); await step(0.1); } return c.combat.dead; };
  window.carried = () => ({ ash: c.rpg.ash, iron: c.rpg.count('hollow-iron'), bone: c.rpg.count('bone-shard'), flask: c.rpg.count('ember-flask'), blade: c.rpg.count('gravebrand') });
  window.pad = () => { const w = c.world.gen; for (let r = 150; r < 500; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), h = w.column(x, z); if (h.h > 52 && h.h < 75 && !w.structures.near(x, z, 24).length) return [x, z]; } };
  window.flatten = () => {
    const p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 10; j++) cells.push([x + i, y + j, z + k, 0]); }
    // A pool to drown in, east of the middle.
    for (let i = 5; i <= 9; i++) for (let k = -2; k <= 2; k++) cells.push([x + i, y - 1, z + k, 36], [x + i, y - 2, z + k, 36], [x + i, y - 3, z + k, 3]);
    c.world.setMany(cells); calm(); return [x, y, z];
  };
};

// --- First browser: rules, graves, duels, New Game+ in place ---------------
let g = await open({ seed: 777, query: 'difficulty=hard' });
try {
  await g.js(helpers);
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic, null, { timeout: 10000 });
  const rules = await g.js(async () => {
    const c = game.ctx, s = c.stakes, at = c.player.pos.clone().add({ x: 4, y: 0, z: 0 }), out = { start: s.difficulty, flasks: c.rpg.count('ember-flask') };
    const read = () => { const e = c.actors.spawn('husk', at); const r = { hp: e.maxHp, power: +e.power.toFixed(2), room: e.packRoom, flaskMax: c.rpg.flaskMax, keep: s.rules.graves }; c.combat.guard(true); r.parry = c.combat.defence.window; c.combat.guard(false); c.actors.remove(e); return r; };
    await step(0.5); out.hard = read(); s.difficulty = 'normal'; await step(0.5); out.normal = read(); s.difficulty = 'hard';
    out.boss = [s.hp(true), s.damage(true), s.rules.ultimateEvery, s.rules.chain, s.rules.broken];
    return out;
  });
  check('a world made on Hard is Hard, with two flasks', rules.start === 'hard' && rules.flasks === 2, rules);
  check('Hard foes are tougher, hit harder and crowd in', rules.hard.hp > rules.normal.hp && rules.hard.power > rules.normal.power && rules.hard.room === rules.normal.room + 1, rules);
  check('Hard has a tighter parry, fewer flasks and one grave', rules.hard.parry < rules.normal.parry && rules.hard.flaskMax === rules.normal.flaskMax - 1 && rules.hard.keep === 1 && rules.normal.keep === 2, rules);
  check('Hard Sovereigns chain attacks and ult more often', rules.boss[0] > 1 && rules.boss[1] > 1 && rules.boss[2] < 55 && rules.boss[3] > 0 && rules.boss[4] < 1, rules.boss);

  await g.goto(...(await g.js(() => pad())));
  const P = await g.js(() => flatten());
  const first = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; c.player.pos.set(x + 0.5, y, z + 0.5); await step(0.3);
    r.ash = 340; r.give('hollow-iron', 6); r.give('bone-shard', 3); const before = carried();
    const died = await die(); const after = carried(), g0 = r.graves[0];
    c.ui.show('dead'); const note = document.querySelector('#deadgrave').textContent;
    return { died, before, after, graves: r.graves.length, at: g0 && [g0.pos.x - x, g0.pos.z - z], ash: g0?.ash, items: g0?.items.map((s) => `${s.id}:${s.count}`).sort(), note };
  }, P);
  check('death leaves all ash and materials in a grave where you fell', first.died && first.after.ash === 0 && first.after.iron === 0 && first.after.bone === 0 && first.graves === 1 && first.ash === 340 && String(first.items) === 'bone-shard:3,hollow-iron:6' && Math.hypot(...first.at) < 1.5, first);
  check('weapons and the flask stay with you', first.after.blade === 1 && first.after.flask > 0, first.after);
  check('the death screen says where it is and warns about the next death', /red flame/.test(first.note) && /lost for good/.test(first.note), first.note);
  await g.wait(1800); await g.shot('stakes-death');

  const marker = await g.js(async ([x, y, z]) => {
    const c = game.ctx; game.respawn(); c.player.pos.set(x + 0.5 - 14, y, z + 0.5); c.player.yaw = -Math.PI / 2; c.player.pitch = -0.1; c.cam.first = false; await step(1);
    const pip = document.querySelector('.pip.grave.on')?.textContent;
    c.ui.open('map'); await new Promise((r) => setTimeout(r, 300)); const map = !!document.querySelector('.site.grave'); return { pip, map };
  }, P);
  check('the grave is on the compass and the map', /\d+ m/.test(marker.pip ?? '') && marker.map, marker);
  await g.shot('stakes-map');
  await g.js(async () => { game.ctx.ui.closePanel(); game.play(); await step(0.5); });
  await g.shot('stakes-grave');

  const twice = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; c.player.pos.set(x + 0.5, y, z - 6.5); await step(0.3);
    r.ash = 55; r.give('hollow-iron', 2); await die(); const note = r.graveNote(); c.ui.show('dead'); const shown = document.querySelector('#deadgrave').textContent; game.respawn(); await step(0.2);
    return { graves: r.graves.length, ash: r.graves[0]?.ash, at: r.graves[0] && [r.graves[0].pos.x - x, r.graves[0].pos.z - z], note, shown };
  }, P);
  check('on Hard a second death loses the first grave for good, and says so', twice.graves === 1 && twice.ash === 55 && Math.abs(twice.at[1] + 6) < 1.5 && /never reached is gone for good: 340 ash and 9 materials/.test(twice.note) && twice.shown === twice.note, twice);

  const back = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; c.player.pos.set(x + 0.5, y, z - 6.5); await step(0.5);
    return { ...carried(), graves: r.graves.length };
  }, P);
  check('walking into it gives back exactly what was left', back.ash === 55 && back.iron === 2 && back.graves === 0, back);

  const normal = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; c.stakes.difficulty = 'normal'; const out = [];
    for (const [k, ash] of [[-6, 10], [-3, 20], [3, 30]]) { c.player.pos.set(x + 0.5 + k, y, z + 0.5); await step(0.3); r.ash = ash; await die(); out.push(r.graves.map((g) => g.ash).join('+')); out.push(r.graveNote()); game.respawn(); c.player.pos.set(x + 0.5, y, z + 9.5); await step(0.2); }
    return out;
  }, P);
  check('on Normal two graves wait, and a third death loses the oldest', normal[0] === '10' && normal[2] === '10+20' && normal[4] === '20+30' && /twice more/.test(normal[1]) && /older grave is lost/.test(normal[3]) && /gone for good: 10 ash/.test(normal[5]), normal);

  const wet = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; for (const gr of [...r.graves]) { c.player.pos.copy(gr.pos); await step(0.2); }
    c.player.pos.set(x + 4.5, y, z + 0.5); await step(0.4); c.player.pos.set(x + 7.5, y - 1.5, z + 0.5); await step(0.4); const swimming = c.player.inWater; r.ash = 77; await die(); const gr = r.graves[0];
    game.respawn(); c.player.pos.set(x + 0.5, y, z - 9.5); await step(0.2); return { swimming, at: gr && [gr.pos.x - x, gr.pos.y - y, gr.pos.z - z] };
  }, P);
  check('a grave in water waits at the last dry ground', wet.swimming && wet.at && wet.at[0] < 5.5 && Math.abs(wet.at[1]) < 0.6, wet);

  const box = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg, h = r.homestead; for (const gr of [...r.graves]) { c.player.pos.copy(gr.pos); await step(0.2); }
    for (const [id, n] of [['block:77', 24], ['block:3', 24], ['cinder', 5], ['hollow-iron', 12], ['bone-shard', 3]]) r.give(id, n);
    r.craft('hearth'); r.craft('strongbox');
    const hold = (id) => { const i = r.slots.findIndex((s) => s?.id === id); r.move(i, 8); r.select(8); };
    c.player.pos.set(x + 0.5, y, z - 3.5); await step(0.2); hold('hearth'); h.place(x, y, z - 6); hold('strongbox'); h.place(x - 3, y, z - 6); await step(0.5);
    c.player.pos.set(x - 2.5, y, z - 4.2); await step(0.2); c.interactables.get(`strongbox:${x - 3},${y},${z - 6}`)?.use(); h.stashMaterials(); c.ui.closePanel(); game.play();
    const stored = h.stored('hollow-iron'); r.give('hollow-iron', 4); c.player.pos.set(x + 6.5, y, z - 8.5); await step(0.3); await die(); game.respawn(); await step(0.3);
    return { stored, after: h.stored('hollow-iron'), grave: r.graves[0]?.items.find((s) => s.id === 'hollow-iron')?.count };
  }, P);
  check('what is in a strongbox is never left in a grave', box.stored > 0 && box.after === box.stored && box.grave === 4, box);
  await g.js(async () => { const c = game.ctx; for (const gr of [...c.rpg.graves]) { c.player.pos.copy(gr.pos); await step(0.2); } });

  // A real duel: walk up to Kagerou's arena, step in, lose.
  const ks = await g.js(() => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-kagerou'); return [s.x, s.z, s.y, s.radius]; });
  await g.goto(ks[0], ks[1] + 50, ks[2] + 1);
  const duel = await g.js(async ([x, z, y]) => {
    const c = game.ctx, E = game.extras.find((e) => 'challenge' in e); await step(1);
    for (let d = 46; d >= 20; d -= 2) { c.player.pos.x = x + 0.5; c.player.pos.z = z + d; c.player.pos.y = c.world.topSolid(Math.floor(x), Math.floor(z + d)) + 1; await step(0.15); }
    c.player.pos.set(x + 0.5, y + 0.3, z + 12); await step(9); if (!E.duel?.boss.fighting) return { fight: false };
    const boss = E.duel.boss, hp = boss.maxHp;
    c.rpg.ash = 123; c.rpg.give('blood-amber', 2); await die(); const gr = c.rpg.graves.at(-1); c.ui.show('dead'); const tip = document.querySelector('#deadtip').textContent;
    game.respawn(); await step(0.3); const p = c.player.pos;
    const out = { fight: true, hp, gate: gr && Math.round(Math.hypot(gr.pos.x - x, gr.pos.z - z)), ash: gr?.ash, wake: Math.round(Math.hypot(p.x - x, p.z - z)), walk: gr && Math.round(Math.hypot(p.x - gr.pos.x, p.z - gr.pos.z)), held: c.rpg.graves.length, tip };
    for (let i = 0; i < 30 && c.rpg.graves.length; i++) { const t = c.rpg.graves.at(-1).pos; p.x += Math.sign(t.x - p.x) * Math.min(1, Math.abs(t.x - p.x)); p.z += Math.sign(t.z - p.z) * Math.min(1, Math.abs(t.z - p.z)); p.y = c.world.topSolid(Math.floor(p.x), Math.floor(p.z)) + 1; await step(0.1); }
    out.back = c.rpg.ash; out.amber = c.rpg.count('blood-amber');
    return out;
  }, ks);
  check('losing to a Sovereign leaves the grave at the gate and wakes you a short walk back', duel.fight && duel.gate > ks[3] * 0.6 && duel.gate < ks[3] + 30 && duel.ash === 123 && duel.walk >= 8 && duel.walk < 30 && duel.wake < 80, duel);
  check('walking back in picks it up', duel.back === 123 && duel.amber === 2 && duel.tip.length > 20, duel);

  const plus = await g.js(async () => {
    const c = game.ctx, r = c.rpg, f = c.flags;
    r.addXp(20000); r.ash = 900; r.give('stormpiercer');
    for (const k of ['ending:dawn', 'dawn-walk', 'mercy:kagerou', 'slain:kagerou', 'met:kagerou', 'begun', 'turned', 'tip:heal:0', 'lesson:cut', 'test/chest-1', 'test/shrine-0', 'rpg:cleared:x', 'cleared:x']) f.add(k);
    c.story.slain.add('kagerou'); c.events.emit('sovereignSlain', { id: 'kagerou' }); await step(0.2);
    r.ash = 900; c.player.pos.y += 30; await step(0.1); await die(); game.respawn(); await step(0.2);
    const before = { level: r.level, points: r.skillPoints, garbs: r.garbs.size, weapons: r.slots.filter((s) => s && r.items.get(s.id).kind === 'weapon').length, quests: c.story.quests.length, grave: r.graves.length };
    const husk = () => { const e = c.actors.spawn('husk', c.player.pos.clone().add({ x: 5, y: 0, z: 0 })); const v = [e.maxHp, e.power]; c.actors.remove(e); return v; };
    const h0 = husk(), cap0 = r.forgeCap; c.stakes.difficulty = 'normal';
    const n0 = husk(); await game.again(); const n1 = husk();
    const after = { level: r.level, points: r.skillPoints, garbs: r.garbs.size, weapons: r.slots.filter((s) => s && r.items.get(s.id).kind === 'weapon').length, quests: c.story.quests.length, slain: c.story.slain.size, grave: r.graves.length, ash: r.ash };
    const flags = [...f].sort();
    c.events.emit('sovereignSlain', { id: 'kagerou' }); await step(0.2);
    return { before, after, flags, cycle: c.stakes.cycle, cap: [cap0, r.forgeCap], hp: [n0[0], n1[0]], dmg: [n0[1], n1[1]], hard: h0, again: r.count('sun-shard'), label: c.stakes.label };
  });
  const kept = ['past:ending:dawn', 'past:last:dawn', 'past:mercy:kagerou', 'tip:heal:0', 'lesson:cut', 'test/shrine-0'], gone = ['ending:dawn', 'dawn-walk', 'mercy:kagerou', 'slain:kagerou', 'met:kagerou', 'begun', 'turned', 'test/chest-1', 'rpg:cleared:x', 'cleared:x'];
  check('New Game+ keeps level, skills, weapons and garbs', plus.cycle === 1 && plus.after.level === plus.before.level && plus.after.points === plus.before.points && plus.after.garbs === plus.before.garbs && plus.after.weapons === plus.before.weapons, plus);
  check('and resets the story, Sovereigns, quests and chests', plus.after.quests === 0 && plus.after.slain === 0 && gone.every((f) => !plus.flags.includes(f)), plus.flags);
  check('it remembers kindness and the ending, and keeps what was learned', kept.every((f) => plus.flags.includes(f)), plus.flags);
  check('graves out in the world come home first', plus.before.grave === 1 && plus.after.grave === 0 && plus.after.ash >= 900, plus);
  check('the next walk is stronger, pays again, and forges to +11', plus.hp[1] > plus.hp[0] * 1.5 && plus.dmg[1] > plus.dmg[0] * 1.3 && plus.cap[0] === 10 && plus.cap[1] === 11 && plus.again === 2 && /walk 2/.test(plus.label), plus);
} catch (e) { check('first run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors (first)', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();

// --- Second browser: the real menu, saving and reloading --------------------
g = await open({ seed: 777, auto: false });
/** Waits for the title, starts or continues the game, and clicks through any scene. */
async function enter() {
  await g.page.waitForFunction(() => window.game?.spawned && game.ctx.ui?.screen === 'title' && game.ctx.world.progress(Math.floor(game.ctx.player.pos.x), Math.floor(game.ctx.player.pos.z), 2) >= 1, null, { timeout: 25000 });
  await g.js(() => { game.input.lock = async () => {}; game.play(); game.ctx.ui.capture(false); });
  await g.js(helpers);
  for (let i = 0; i < 4; i++) { await g.wait(400); await g.closeTalk(); }
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic && game.ctx.ui.screen === 'play', null, { timeout: 15000 });
}
const reload = async () => { await g.js(() => game.save()); await g.page.reload(); await enter(); };
try {
  await enter();
  await g.js(() => { game.ctx.ui.show('pause'); document.querySelector('[data-open=new]').click(); });
  await g.wait(400); await g.shot('stakes-new-world');
  const made = await g.js(() => { const b = [...document.querySelectorAll('[data-difficulty]')]; b.find((x) => x.dataset.difficulty === 'hard').click(); return b.map((x) => x.textContent); });
  check('the new-world page offers Normal and Hard', made.length === 2 && /Normal/.test(made[0]) && /Hard/.test(made[1]), made);
  await g.js(() => [...document.querySelectorAll('[data-name=new] button')].find((b) => /Bury this world/.test(b.textContent)).click());
  await g.page.waitForNavigation({ timeout: 20000 }).catch(() => {});
  await enter();
  await g.goto(...(await g.js(() => pad())));
  const P = await g.js(() => flatten());
  const saved = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg; c.player.pos.set(x + 0.5, y, z + 0.5); await step(0.3); r.ash = 210; r.give('spirit-thread', 5); await die(); game.respawn(); c.player.pos.set(x + 0.5, y, z + 9.5); await step(0.3);
    return { d: c.stakes.difficulty, graves: JSON.stringify(r.graves.map((g) => [g.ash, g.items])), flasks: r.count('ember-flask') };
  }, P);
  await reload();
  const loaded = await g.js(() => { const c = game.ctx; c.ui.show('pause'); const text = document.querySelector('#standing').textContent; game.play(); return { d: c.stakes.difficulty, graves: JSON.stringify(c.rpg.graves.map((g) => [g.ash, g.items])), text }; });
  check('difficulty and graves survive a reload', saved.d === 'hard' && saved.flasks === 2 && loaded.d === 'hard' && loaded.graves === saved.graves && /Hard/.test(loaded.text), { saved, loaded });

  const eased = await g.js(async () => { const c = game.ctx; c.ui.show('pause'); await new Promise((r) => setTimeout(r, 400)); const b = document.querySelector('#standing .ease'); b.click(); b.click(); await new Promise((r) => setTimeout(r, 100)); const text = document.querySelector('#standing').textContent; return { d: c.stakes.difficulty, text, again: !!document.querySelector('#standing .ease') }; });
  await g.shot('stakes-pause');
  await reload();
  const after = await g.js(() => ({ d: game.ctx.stakes.difficulty, eased: game.ctx.stakes.eased, flaskMax: game.ctx.rpg.flaskMax }));
  check('Hard can be eased to Normal once, and it is recorded', eased.d === 'normal' && /eased from Hard/.test(eased.text) && !eased.again && after.d === 'normal' && after.eased && after.flaskMax === 3, { eased, after });

  const plus = await g.js(async () => { const c = game.ctx; c.flags.add('ending:eclipse'); c.flags.add('mercy:goroth'); c.ui.show('pause'); await new Promise((r) => setTimeout(r, 400)); const btn = [...document.querySelectorAll('[data-name=main] button')].find((b) => b.textContent === 'Walk it again'); const shown = !!btn && !btn.hidden; btn?.click(); await new Promise((r) => setTimeout(r, 300)); return { shown, level: c.rpg.level }; });
  await g.shot('stakes-again');
  await g.js(() => [...document.querySelectorAll('[data-name=again] button')].find((b) => /Walk it again/.test(b.textContent)).click());
  await g.page.waitForNavigation({ timeout: 20000 }).catch(() => {});
  await enter();
  const walk = await g.js(() => { const c = game.ctx; return { cycle: c.stakes.cycle, tracked: c.story.trackedQuest?.id, past: c.flags.has('past:mercy:goroth') && c.flags.has('past:last:eclipse'), ending: c.flags.has('ending:eclipse'), graves: c.rpg.graves.length, ash: c.rpg.ash, begun: c.flags.has('begun') }; });
  check('Walk it again is offered after an ending, and starts the next walk after a reload', plus.shown && walk.cycle === 1 && walk.tracked === 'lantern' && walk.past && !walk.ending && walk.graves === 0 && walk.ash >= 210 && walk.begun, { plus, walk });

  // A save from before any of this: no difficulty, and one pile of ash instead of graves.
  const wrote = await g.js(() => new Promise((res) => {
    game.spawned = false; // the page saves itself on the way out, which would undo this
    const q = indexedDB.open('hollowsun', 1);
    q.onerror = () => res(`open: ${q.error}`);
    q.onsuccess = () => {
      const t = q.result.transaction('world', 'readwrite'), s = t.objectStore('world'), get = s.get('state');
      get.onsuccess = () => { const v = get.result; delete v.stakes; delete v.systems.rpg.graves; v.systems.rpg.remains = { at: [v.player.x, v.player.y, v.player.z + 9], ash: 66 }; s.put(v, 'state'); };
      t.oncomplete = () => { q.result.close(); res('ok'); };
      t.onerror = t.onabort = () => res(`write: ${t.error}`);
    };
    setTimeout(() => res('timed out'), 5000);
  }));
  check('an old save can be written', wrote === 'ok', wrote);
  await g.page.reload(); await enter();
  const old = await g.js(() => ({ d: game.ctx.stakes.difficulty, cycle: game.ctx.stakes.cycle, graves: game.ctx.rpg.graves.map((g) => g.ash) }));
  check('old saves load as Normal, with their ash pile as a grave', old.d === 'normal' && old.cycle === 0 && String(old.graves) === '66', old);
} catch (e) { check('second run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors (second)', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
