// Builds a home the way a player would and lives in it: craft, place, rest, die, travel, store, show off, save and reload.
// Saving is on, so this uses the real menu path instead of `?auto`.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const g = await open({ seed: 777, auto: false });

/** Starts or continues the game and puts the helpers in the page. */
async function enter() {
  await g.page.waitForFunction(() => window.game?.spawned && game.ctx.ui?.screen === 'title' && game.ctx.world.progress(Math.floor(game.ctx.player.pos.x), Math.floor(game.ctx.player.pos.z), 2) >= 1, null, { timeout: 25000 });
  await g.js(() => {
    const c = game.ctx;
    game.input.lock = async () => {}; // headless pages cannot take the mouse
    game.play(); c.ui.capture(false);
    window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(); game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
    window.hold = (id) => { const { slots } = c.rpg; let i = slots.findIndex((s) => s?.id === id); if (i > 8) { c.rpg.move(i, 8); i = 8; } if (i >= 0) c.rpg.select(i); return i >= 0; };
    /** Looks at the middle of a cell's floor from two blocks south of it. */
    window.face = async (x, y, z) => { const p = c.player; c.cam.first = true; p.pos.set(x + 0.5, y, z + 2.6); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = Math.atan2(0.1 - 1.62, 2.1); await step(0.1); };
    window.use = (key) => c.interactables.get(key)?.use();
    // Only the enemies this test asks for: a wanderer would start a fight, and nobody rests or travels in one.
    const wild = game.extras.find((e) => 'garrison' in e); wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
    c.player.onLand = () => {}; // goto drops the player from the sky
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    /** Everything the player owns, wherever it lies, as one comparable list. */
    window.owned = (id) => { const h = c.rpg.homestead; return c.rpg.count(id) + h.pieces.flatMap((p) => p.slots).reduce((n, s) => n + (s?.id === id ? s.count : 0), 0); };
    window.talk = async () => { for (let i = 0; i < 90 && c.ui.screen === 'dialogue'; i++) { document.querySelector('[data-choice], #talk')?.click(); await new Promise((r) => setTimeout(r, 15)); } };
    window.press = (text) => { const b = [...document.querySelectorAll('#panel button')].find((e) => e.textContent.includes(text)); b?.click(); return !!b; };
  });
  await g.wait(300); await g.closeTalk();
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic && game.ctx.ui.screen === 'play', null, { timeout: 10000 });
}

try {
  await enter();
  const pad = await g.js(() => { const w = game.ctx.world.gen; for (let r = 150; r < 500; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 24).length) return [x, z]; } });
  await g.goto(...pad);
  const [X, Y, Z] = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -8; i <= 8; i++) for (let k = -8; k <= 8; k++) { cells.push([x + i, y - 1, z + k, 77]); for (let j = 0; j < 10; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); calm(); for (let i = 0; i < 60 && c.combat.inCombat; i++) await step(0.25); return [x, y, z];
  });
  const at = { hearth: [X, Y, Z], box: [X - 3, Y, Z], stand: [X + 3, Y, Z], second: [X, Y, Z - 5] };

  const craft = await g.js(() => {
    const { rpg } = game.ctx; for (const [id, n] of [['block:3', 24], ['cinder', 5], ['hollow-iron', 1], ['bone-shard', 3]]) rpg.give(id, n);
    const planks = rpg.count('block:77'), made = ['hearth', 'strongbox', 'trophy-stand'].map((id) => rpg.craft(id));
    rpg.give('block:77', 8); made.push(rpg.craft('hearth'));
    return { made, own: ['hearth', 'strongbox', 'trophy-stand'].map((id) => rpg.count(id)), planks, left: rpg.count('block:77'), icons: ['hearth', 'strongbox', 'trophy-stand'].every((id) => rpg.icon(id).length > 500) };
  });
  check('a starting pack and a little digging make all three', craft.made.every(Boolean) && String(craft.own) === '2,1,1' && craft.icons, craft);

  const placed = await g.js(async (at) => {
    const c = game.ctx, out = {};
    for (const [id, cell] of [['hearth', at.hearth], ['strongbox', at.box], ['trophy-stand', at.stand]]) { hold(id); await face(...cell); game.key('Mouse2', true); out[id] = c.world.get(...cell); }
    await step(0.6); const h = c.rpg.homestead.hearth;
    out.left = ['hearth', 'strongbox', 'trophy-stand'].map((id) => c.rpg.count(id)); out.home = !!h && [h.x, h.y, h.z]; out.lamp = c.world.lightAt(at.hearth[0], at.hearth[1] + 1, at.hearth[2])[1];
    return out;
  }, at);
  check('right click sets them down', placed.hearth === 88 && placed.strongbox === 90 && placed['trophy-stand'] === 91 && String(placed.left) === '1,0,0' && String(placed.home) === String(at.hearth), placed);

  const rest = await g.js(async ([x, y, z]) => {
    const c = game.ctx, heard = []; c.events.on('shrineRest', (e) => heard.push(e.id)); let rested = 0; c.events.on('rested', () => rested++);
    const f = c.rpg.slots.find((s) => s?.id === 'ember-flask'); f.count = 0; c.combat.hp = 20; const lit = c.story.lit.length, scenes = c.story.scenes.length;
    c.player.pos.set(x + 0.5, y, z + 2); await step(0.2); use(`hearth:${x},${y},${z}`); await step(1.2);
    return { hp: c.combat.hp === c.combat.maxHp, flasks: c.rpg.count('ember-flask'), heard, rested, lit: c.story.lit.length - lit, scenes: c.story.scenes.length - scenes, screen: c.ui.screen };
  }, at.hearth);
  check('resting heals and refills', rest.hp && rest.flasks === 3 && rest.rested === 1, rest);
  check('and is not mistaken for a road lantern', !rest.heard.length && !rest.lit && !rest.scenes && rest.screen === 'play', rest);
  const near = await g.js(([x, y, z]) => { const d = game.extras.find((e) => 'garrison' in e); return [d.sheltered(), d.floor(x + 8, z + 8, y)]; }, at.hearth);
  check('nothing rises beside the hearth', near[0] === true && near[1] === null, near);

  const refused = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead, s = c.story.home, i = c.rpg.slots.findIndex((x) => x?.id === 'hearth'); hold('hearth'); c.player.pos.set(x + 0.5, y, z + 3);
    const out = [h.place(x + 200, y, z), h.place(...[s.x, c.world.get(s.x, s.y, s.z) < 0 ? s.y : s.y + 1, s.z]), h.place(x, y + 3, z + 1), h.place(x, y, z + 3), i >= 0];
    c.world.set(x + 2, y + 1, z + 4, 3); out.push(h.place(x + 2, y, z + 4)); c.world.set(x + 2, y + 1, z + 4, 0);
    const e = c.actors.spawn('husk', c.player.pos.clone().add({ x: 3, y: 0, z: 0 })); e.takeDamage({ amount: 1, element: 'steel', source: c.combat.actor }); await step(0.4); out.push(c.combat.inCombat, h.place(x + 1, y, z + 5)); calm(); await step(0.1);
    return out;
  }, at.hearth);
  check('no hearth in the air, in walls, underfoot or in a fight', String(refused) === 'false,false,false,false,true,false,true,false', refused);

  const death = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player.pos; p.set(x + 7.5, y, z + 7.5); await step(0.2);
    for (let i = 0; i < 30 && !c.combat.dead; i++) { c.combat.defence.mercy = 0; c.combat.actor.takeDamage({ amount: 900, element: 'steel', source: null, kind: 'melee', parryable: false }); await step(0.2); }
    const died = c.combat.dead; game.respawn(); await step(0.3);
    const out = { died, away: +Math.hypot(p.x - x - 0.5, p.z - z - 0.5).toFixed(1), y: p.y - y };
    for (const g of [...c.rpg.graves]) { p.copy(g.pos); await step(0.2); } // what was carried waits where you fell
    return out;
  }, at.hearth);
  check('you wake at the hearth', death.died && death.away < 3 && Math.abs(death.y) < 0.6, death);
  const walled = await g.js(async ([x, y, z]) => {
    const c = game.ctx, s = c.rpg.homestead.stand, a = [Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)]; c.player.pos.set(x + 6, y, z + 6);
    c.world.setMany([[a[0], a[1], a[2], 3], [a[0], a[1] + 1, a[2], 3]]); await step(1); const b = c.rpg.homestead.hearth.stand, out = [String(a), Math.hypot(b.x - x, b.z - z) < 6, c.world.isSolid(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)), game.spawnPoint.distanceTo(b)];
    c.world.setMany([[a[0], a[1], a[2], 0], [a[0], a[1] + 1, a[2], 0]]); return out;
  }, at.hearth);
  check('building over the spot moves it aside', walled[1] && !walled[2] && walled[3] < 0.01, walled);

  // --- Strongbox ---
  const boxKey = `strongbox:${at.box}`;
  const store = await g.js(async ([key, [x, y, z]]) => {
    const c = game.ctx, r = c.rpg; r.give('hollow-iron', 40); r.give('spirit-thread', 1200); r.give('bone-shard', 5); c.player.pos.set(x + 0.5, y, z + 1.8); await step(0.2);
    const sum = () => ['hollow-iron', 'spirit-thread', 'bone-shard', 'cinder'].map(owned).join(), before = sum(); use(key); const panel = c.ui.screen === 'panel' && !!document.querySelector('.strongbox');
    press('Store all materials'); const bag = r.slots.filter((s) => s && r.items.get(s.id).kind === 'material').length, stock = r.stock('hollow-iron') === r.homestead.stored('hollow-iron');
    return { panel, bag, stock, same: sum() === before, before, after: sum() };
  }, [boxKey, at.box]);
  check('one click stores all materials', store.panel && store.bag === 0 && store.stock && store.same, store);
  await g.shot('home-strongbox');
  const work = await g.js(() => {
    const c = game.ctx, r = c.rpg, i = r.slots.findIndex((s) => s?.id === 'gravebrand'); r.ash = 5000; const iron = owned('hollow-iron'), thread = owned('spirit-thread');
    const forged = r.upgradeWeapon(i), bound = r.enchant(i, 'echo'), made = r.craft('homeward-candle');
    return { forged, bound, made, iron: iron - owned('hollow-iron'), thread: thread - owned('spirit-thread'), bag: r.count('hollow-iron') };
  });
  check('forge, altar and hands use what is stored at home', work.forged && work.bound && work.made && work.iron > 0 && work.thread > 1, work);
  const single = await g.js(() => {
    const c = game.ctx, r = c.rpg, h = r.homestead, slot = r.slots.findIndex((s) => s?.id === 'gravebrand'), blade = structuredClone(r.slots[slot]);
    document.querySelectorAll('.strongbox .hot .slot')[slot].click(); const i = h.box.slots.findIndex((s) => s?.id === 'gravebrand'), there = structuredClone(h.box.slots[i]);
    document.querySelectorAll('.strongbox .inside .slot')[i].click(); const back = r.slots.find((s) => s?.id === 'gravebrand');
    const flask = r.slots.findIndex((s) => s?.id === 'ember-flask'); return { there: JSON.stringify(there) === JSON.stringify(blade), back: JSON.stringify(back) === JSON.stringify(blade), flask: h.stash(flask), blade };
  });
  check('single stacks move and lose nothing', single.there && single.back && single.flask === false && single.blade.level === 1 && single.blade.enchants?.length === 1, single);
  const digging = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead; c.ui.closePanel(); hold('gravepick'); const iron = owned('hollow-iron');
    const dig = async (s) => { await face(x, y, z); c.player.pitch = -0.55; await step(0.1); const aim = game.hit?.id; game.input.held.add('Mouse0'); for (let i = 0; i < s * 10 && c.world.get(x, y, z); i++) await step(0.1); game.input.held.delete('Mouse0'); return aim; };
    const aim = await dig(3), stood = c.world.get(x, y, z) === 90 && owned('hollow-iron') === iron;
    c.player.pos.set(x + 0.5, y, z + 1.8); await step(0.2); use(`strongbox:${x},${y},${z}`); press('Take all'); const empty = h.box.slots.every((s) => !s) && c.rpg.count('hollow-iron') === iron; c.ui.closePanel();
    const n = c.rpg.count('strongbox'); hold('gravepick'); await dig(3); await step(1.5);
    return { aim, stood, empty, gone: c.world.get(x, y, z), back: c.rpg.count('strongbox') - n, key: c.interactables.has(`strongbox:${x},${y},${z}`) };
  }, at.box);
  check('a full strongbox cannot be broken', digging.aim === 90 && digging.stood, digging);
  check('take all empties it, and then it can be moved', digging.empty && digging.gone === 0 && digging.back === 1 && !digging.key, digging);
  const refill = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead; hold('strongbox'); await face(x, y, z); game.key('Mouse2', true); await step(0.5); c.player.pos.set(x + 0.5, y, z + 1.8); use(`strongbox:${x},${y},${z}`); h.stashMaterials();
    c.ui.closePanel(); const iron = h.stored('hollow-iron'); c.crater(c.player.pos.clone().set(x + 0.5, y + 0.5, z + 0.5), 3); const stood = c.world.get(x, y, z) === 90;
    const floor = []; for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) for (let j = -4; j < 0; j++) floor.push([x + i, y + j, z + k, 77]); c.world.setMany(floor); return { iron, stood };
  }, at.box);
  check('powers do not break furniture', refill.iron > 0 && refill.stood, refill);

  // --- Trophy stand ---
  const trophy = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg, key = `trophy:${x},${y},${z}`; r.give('nullcrown'); const i = r.slots.findIndex((s) => s?.id === 'nullcrown'); Object.assign(r.slots[i], { level: 7, enchants: [{ id: 'keen', level: 2 }, { id: 'echo', level: 1 }] });
    hold('nullcrown'); const before = JSON.stringify(r.held); c.player.pos.set(x + 0.5, y, z + 1.8); await step(0.6); use(key); await step(0.4);
    const p = r.homestead.pieces.find((q) => q.kind === 'trophy-stand'), up = !!p.trophy && !r.count('nullcrown') && !!r.homestead.props.get(p).model, prompt = c.interactables.get(key).prompt, kept = r.homestead.mayBreak(x, y, z);
    use(key); const after = JSON.stringify(r.slots.find((s) => s?.id === 'nullcrown')); hold('nullcrown'); use(key); await step(0.3);
    return { up, prompt, kept, same: before === after, before, after, again: !!p.trophy };
  }, at.stand);
  check('a trophy comes back exactly as it was', trophy.up && trophy.kept === false && trophy.same && trophy.again && /Nullcrown \+7/.test(trophy.prompt), trophy);

  // --- Pictures ---
  await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; calm(); hold('gravebrand'); c.cam.first = false; p.pos.set(x + 0.5, y, z + 4.4); p.yaw = 0; p.pitch = -0.22; await step(0.8); }, at.hearth);
  await g.wait(500); await g.shot('home');

  // --- Travel ---
  const lamp = await g.js(() => { const c = game.ctx, p = c.player.pos, s = c.sites(p.x, p.z, 700).find((v) => v.kind === 'shrine'); return [s.x, s.z, s.y]; });
  await g.goto(lamp[0] + 2, lamp[1] + 2);
  const travel = await g.js(async ([x, , z]) => {
    const c = game.ctx, p = c.player.pos, home = (q) => +Math.hypot(q.x - x - 0.5, q.z - z - 0.5).toFixed(1); calm(); await step(0.8);
    const gone = c.rpg.homestead.props.size, key = [...c.interactables].filter(([k]) => k.startsWith('shrine:')).sort(([, a], [, b]) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0][0], reach = c.interactables.get(key).pos.distanceTo(p); use(key); await step(3); await talk(); const from = home(p), wake = home(game.spawnPoint);
    c.ui.open('map'); const mark = document.querySelector('.site.hearth'); c.ui.panel.view.x = x; c.ui.panel.view.z = z; c.ui.panel.view.dirty = true; c.ui.panel.view.update(); (mark ?? document.querySelector('.site.hearth'))?.click();
    const button = press('Walk through the flame'); return { reach, gone, from, wake, button, to: home(p), lit: c.story.lit.length };
  }, at.hearth);
  check('a road lantern leads home', travel.reach < 6 && travel.from > 30 && travel.button && travel.to < 4 && travel.lit === 1, travel);
  check('and takes over where you wake', travel.wake > 30, travel);
  await g.page.waitForFunction(([x, z]) => game.ctx.world.progress(x, z, 3) >= 1, [X, Z], { timeout: 20000 });
  const back = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player.pos; await step(1); const landed = Math.abs(p.y - y) < 0.6, models = c.rpg.homestead.props.size; use(`hearth:${x},${y},${z}`); await step(1); const wake = Math.hypot(game.spawnPoint.x - x, game.spawnPoint.z - z) < 5, l = c.story.lit[0];
    /* Wanderers may have found the player, and nobody travels mid-fight. */ for (let i = 0; i < 40 && c.combat.inCombat; i++) { calm(); await step(0.25); } c.ui.open('map'); await new Promise((r) => setTimeout(r, 120)); const v = c.ui.panel.view; v.x = l.x; v.z = l.z; v.dirty = true; v.update(); document.querySelector('.site.shrine.lit')?.click(); const ok = press('Walk through the flame'), there = Math.hypot(p.x - l.x, p.z - l.z);
    p.set(x + 0.5, y, z + 2); return { landed, models, wake, ok, there };
  }, at.hearth);
  check('home survives being far away', back.landed && back.models === 3 && back.wake, back);
  check('the hearth leads to the road lantern', back.ok && back.there < 2, back);
  await g.page.waitForFunction(([x, z]) => game.ctx.world.progress(x, z, 3) >= 1, [X, Z], { timeout: 20000 });

  // --- A second hearth, then saving ---
  const second = await g.js(async ([a, b]) => {
    const c = game.ctx, h = c.rpg.homestead; c.ui.closePanel(); await step(0.5); hold('hearth'); await face(...b); game.key('Mouse2', true); await step(0.6);
    return { home: [h.hearth.x, h.hearth.y, h.hearth.z], old: c.world.get(...a), fresh: c.world.get(...b), prompt: c.interactables.get(`hearth:${a}`).prompt, wake: Math.hypot(game.spawnPoint.x - b[0], game.spawnPoint.z - b[2]) };
  }, [at.hearth, at.second]);
  check('a second hearth moves home, and the first goes cold', String(second.home) === String(at.second) && second.old === 89 && second.fresh === 88 && /instead/.test(second.prompt) && second.wake < 5, second);
  // Time near the hearth keeps counting, so it is left out.
  const snap = () => { const h = game.ctx.rpg.homestead.serialize(); h.raids.calm = 0; return JSON.stringify({ ...h, spawn: game.spawnPoint.toArray().map((v) => +v.toFixed(3)) }); };
  const before = await g.js(snap); await g.js(() => game.save());
  await g.page.reload(); await enter();
  const after = await g.js(async ([a, b, box]) => { const c = game.ctx; await step(1); return { models: c.rpg.homestead.props.size, blocks: [c.world.get(...a), c.world.get(...b), c.world.get(...box)], linked: c.rpg.homestead.stored('hollow-iron') }; }, [at.hearth, at.second, at.box]);
  const now = await g.js(snap);
  check('everything is there after a reload', before === now && after.models === 4 && String(after.blocks) === '89,88,90' && after.linked > 0, { after, before: before.slice(0, 300), now: now.slice(0, 300) });
  const out = await g.js(async ([x, y, z]) => {
    const c = game.ctx, h = c.rpg.homestead; const was = h.back.toArray(); hold('gravepick'); await face(x, y, z); c.player.pitch = -0.55; await step(0.1); game.input.held.add('Mouse0'); for (let i = 0; i < 30 && c.world.get(x, y, z); i++) await step(0.1); game.input.held.delete('Mouse0'); await step(1);
    const moved = game.spawnPoint.toArray(), old = structuredClone(c.rpg.serialize()); delete old.homestead; c.rpg.restore(old); await step(0.6);
    return { hearth: h.hearth, was: String(was) === String(moved), pieces: h.pieces.length, level: c.rpg.level };
  }, at.second);
  check('without a hearth you wake where you did before', !out.hearth && out.was, out);
  check('saves from before homes still load', out.pieces === 0 && out.level >= 1, out);

  // --- Protected places ---
  await g.js(() => { game.ctx.rpg.give('hearth', 1); });
  const guarded = [];
  for (const kind of ['sanctuary', 'arena', 'dungeon']) {
    const s = await g.js((kind) => { const p = game.ctx.player.pos, s = game.ctx.world.gen.structures.near(p.x, p.z, 1500).find((v) => v.kind === kind); return s && [s.x, s.z]; }, kind);
    if (!s) { guarded.push([kind, 'none found']); continue; }
    await g.js(() => { game.ctx.combat.defence.mercy = 99; }); // dropped from the sky
    await g.goto(...s);
    guarded.push(await g.js((kind) => {
      const c = game.ctx, p = c.player.pos, said = [], toast = c.ui.toast; c.ui.toast = (t) => said.push(t); hold('hearth');
      const n = c.rpg.count('hearth'), ok = c.rpg.homestead.place(Math.floor(p.x) + 1, Math.floor(p.y), Math.floor(p.z)); c.ui.toast = toast; calm(); return [kind, ok, n - c.rpg.count('hearth'), said.join(), c.combat.dead];
    }, kind));
    // Arriving somewhere can start a conversation, and that stops the clock.
    await g.js(() => talk());
  }
  check('no homes in sanctuaries, arenas or dungeons', guarded.every((r) => r[1] === false && r[2] === 0 && /already belongs/.test(r[3]) && !r[4]), guarded);
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3));
await g.close();
process.exit(failed ? 1 : 0);
