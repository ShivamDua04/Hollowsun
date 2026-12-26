// Weapon arts: mastery grows and unlocks them, each of the eleven fires and does its job, the cooldown holds,
// bosses get less of them, and mastery survives a save. Run after `npm run build`: node tools/arts.mjs
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

/** A flat pad, manual time, enemies that stand still, and a player who cannot be hurt unless a test says so. */
const setup = () => {
  const c = game.ctx, V = c.player.pos.constructor;
  game.renderer.setAnimationLoop(null);
  // The opening lessons would spawn their own enemies and talk over everything.
  c.story.lesson?.stop?.(); c.story.lesson = null; c.story.log.close('wake');
  const wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
  window.arts = c.combat.arts;
  window.step = async (s) => { for (let i = 0; i < Math.round(s * 60); i++) { game.tick(1 / 60, 1 / 60); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); } };
  window.clear = () => { for (const a of [...c.actors.list]) c.actors.remove(a); };
  window.foe = (dx = 0, dz = -3, o = {}) => {
    const p = window.pad, a = c.actors.spawn(o.kind ?? 'husk', new V(p[0] + dx, p[1], p[2] + dz));
    a.hp = a.maxHp = o.hp ?? 5000; a.age = 5; a.think = () => a.halt(1 / 60);
    if (o.boss) a.isBoss = true;
    return a;
  };
  window.hold = (id, points = 120) => {
    if (!c.rpg.count(id)) c.rpg.give(id, 1, true);
    const s = c.rpg.slots.findIndex((x) => x?.id === id); if (s > 8) c.rpg.move(s, 8); c.rpg.select(Math.min(s, 8));
    arts.mastery.points.set(id, points); arts.cool = 0; arts.run = null;
  };
  window.fresh = async () => { arts.run = null; c.player.stopDash(); clear(); c.player.pos.set(...pad); c.player.vel.set(0, 0, 0); c.player.yaw = 0; c.player.pitch = 0; c.combat.lockOn = null; c.combat.hp = c.combat.maxHp; c.combat.stamina = c.combat.maxStamina; await step(0.4); };
  /** Steady dice: no critical hits and no spread, so damage can be compared. */
  window.steady = () => { Math.random = () => 0.5; };
  // First person aims exactly where the player looks; the third-person crosshair depends on where the camera has got to.
  c.cam.first = true;
  c.combat.actor.takeDamage = (d) => (c.combat.arts.intercept(d) ? 0 : 0);
};

try {
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 40).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -16; i <= 16; i++) for (let k = -20; k <= 14; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 10; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); window.pad = [x + 0.5, y, z + 0.5]; c.player.pos.set(...pad);
  });
  for (let i = 0; i < 20 && await g.js(() => game.ctx.ui.screen !== 'play' || game.ctx.time < 1.5); i++) { await g.closeTalk(); await g.wait(200); }
  await g.js(setup);
  await g.js(() => step(1));
  await g.closeTalk();
  if (await g.js(() => game.ctx.ui.screen) !== 'play') throw new Error('A screen is open, so nothing below would run');

  // --- Mastery and learning ---
  const learn = await g.js(async () => {
    const c = game.ctx; await fresh(); hold('gravebrand', 0);
    const a = foe(0, -2.2), before = arts.mastery.of('gravebrand');
    arts.press(); await step(0.5); const lockedOut = !arts.run && arts.cooldown === 0;
    for (let i = 0; i < 6; i++) { c.combat.attack(true); c.combat.attack(false); await step(0.45); }
    const hits = arts.mastery.of('gravebrand') - before;
    c.events.emit('parry', { attacker: a }); const parry = arts.mastery.of('gravebrand') - before - hits;
    const notes = []; const note = c.ui.notice; c.ui.notice = (n) => { notes.push(n); note.call(c.ui, n); };
    arts.mastery.add('gravebrand', 100); const tier = arts.mastery.tier('gravebrand');
    clear(); c.combat.calm = 0; await step(0.5);
    c.ui.notice = note;
    return { lockedOut, hits, parry, tier, notes: notes.map((n) => `${n.kind}: ${n.title}`), current: arts.current };
  });
  check('an art is locked until the weapon is known', learn.lockedOut);
  check('hits with the weapon in hand grow its mastery', learn.hits >= 3, `+${learn.hits}`);
  check('a parry is worth more than a hit', learn.parry === 4, `+${learn.parry}`);
  check('reaching it learns the art, with its moment once the fight is over', learn.tier === 1 && learn.current === 'gravebrand' && learn.notes.includes('Weapon art learned: Burial Draw'), JSON.stringify(learn.notes));

  const cost = await g.js(async () => {
    const c = game.ctx; await fresh(); hold('gravebrand'); foe(0, -3);
    const stamina = c.combat.stamina; c.combat.guard(true); await step(0.1); c.combat.attack(true); c.combat.attack(false); await step(0.05);
    const started = !!arts.run, cool = arts.cooldown, spent = stamina - c.combat.stamina;
    c.combat.guard(false); await step(1.6); arts.press(); await step(0.1); const again = !!arts.run;
    hold('gravebrand', 500); arts.press(); await step(0.05); const honed = arts.cooldown;
    return { started, cool: +cool.toFixed(1), spent: Math.round(spent), again, honed: +honed.toFixed(1) };
  });
  check('guard and click uses the art, for its cooldown and some stamina', cost.started && cost.cool >= 11.9 && cost.spent >= 15, JSON.stringify(cost));
  check('it cannot be used again while it cools', !cost.again);
  check('a honed art comes back sooner', cost.honed > 8.5 && cost.honed < 9.5, `${cost.honed}s`);

  // --- Each art does its own thing ---
  const each = await g.js(async () => {
    const c = game.ctx, out = {};
    const go = async (id, place, seconds = 2.4, during) => {
      await fresh(); hold(id); const foes = place(); const hp = foes.map((a) => a.hp), was = foes.map((a) => a.pos.clone()), log = [];
      const off = c.events.on('damage', (e) => { const i = foes.indexOf(e.target); if (i >= 0 && e.dealt > 0) log.push(i); });
      let top = c.player.pos.y; const y0 = top;
      arts.press();
      for (let t = 0; t < seconds; t += 1 / 30) { await step(1 / 30); top = Math.max(top, c.player.pos.y); during?.(t, foes); }
      off();
      return { hurt: foes.map((a, i) => Math.round(hp[i] - a.hp)), hits: foes.map((_a, i) => log.filter((x) => x === i).length), moved: foes.map((a, i) => +a.pos.distanceTo(was[i]).toFixed(1)), foes, rose: +(top - y0).toFixed(1) };
    };
    const line = () => [foe(0, -3), foe(0.4, -5), foe(-0.4, -6.5)];
    let r = await go('gravebrand', line); out.gravebrand = { ok: r.hurt.filter((n) => n > 0).length >= 2 && r.foes[0].hasStatus('hobbled'), d: r.hurt };
    r = await go('thousandcuts', line); out.thousandcuts = { ok: r.hurt.filter((n) => n > 0).length >= 2 && r.hits[0] >= 7, d: r.hits };
    r = await go('sixthmouth', () => { const a = foe(0, -3.5); a.applyStatus('bleed', 6, 8); c.combat.hp = c.combat.maxHp * 0.5; return [a]; });
    out.sixthmouth = { ok: r.hurt[0] > 0 && !r.foes[0].hasStatus('bleed') && c.combat.hp > c.combat.maxHp * 0.5, d: [r.hurt[0], Math.round(c.combat.hp)] };
    let bled = false;
    r = await go('twinfangs', () => [foe(0, -2), foe(1.5, -1.5)], 1.6, (_t, f) => { if (f[0].hasStatus('bleed')) bled = true; });
    out.twinfangs = { ok: bled && r.hits[0] >= 6 && r.hits[1] >= 3 && !r.foes[0].hasStatus('bleed'), d: r.hits };
    r = await go('mournweight', () => [foe(0, -3), foe(0.5, -5.5), foe(-0.3, -7.5)]);
    out.mournweight = { ok: r.foes.every((a) => a.hasStatus('dazed')), d: r.hurt };
    r = await go('nullcrown', () => [foe(0, -3), foe(5, -1), foe(-6, -2)], 0.7);
    out.nullcrown = { ok: r.moved[1] > 1.5 && r.moved[2] > 1.5 && r.foes[2].hasStatus('gravity'), d: r.moved };
    await step(1);
    r = await go('furnacemaul', () => [foe(0, -2), foe(0, -6.5)]);
    out.furnacemaul = { ok: r.foes[0].hasStatus('dazed') && r.foes[1].hasStatus('burn') && r.hurt[1] > 0, d: r.hurt };
    r = await go('lastharvest', () => { c.combat.hp = c.combat.maxHp * 0.5; return [foe(0, -2.5), foe(4.5, -2)]; });
    out.lastharvest = { ok: r.hurt.every((n) => n > 0) && r.moved[1] > 1 && c.combat.hp > c.combat.maxHp * 0.5, d: [...r.hurt, ...r.moved] };
    r = await go('widowpike', () => [foe(0, -3.5)]);
    out.widowpike = { ok: r.rose >= 2 && r.foes[0].hasStatus('hobbled') && c.player.onGround, d: [r.rose, r.hurt[0]] };
    r = await go('stormpiercer', () => [foe(0, -4), foe(0, -12)]);
    out.stormpiercer = { ok: r.hurt.every((n) => n > 0) && r.foes[1].hasStatus('shock') && r.hits[1] >= 2, d: r.hits };
    // The note: a blow that can be parried is taken and answered; a quiet note gives half the wait back.
    let answered = null;
    r = await go('choirglass', () => [foe(0, -2.5)], 1.6, (t, f) => { if (answered === null && t > 0.4) answered = c.combat.arts.intercept({ amount: 30, element: 'steel', source: f[0], kind: 'melee' }); });
    const unblockable = await (async () => { await fresh(); hold('choirglass'); arts.press(); await step(0.3); return arts.intercept({ amount: 30, element: 'steel', source: null, kind: 'melee', parryable: false }); })();
    await fresh(); hold('choirglass'); arts.press(); await step(1.8); const quiet = arts.cooldown;
    out.choirglass = { ok: answered === true && r.hits[0] >= 6 && !unblockable && quiet < 7, d: [answered, r.hits[0], unblockable, +quiet.toFixed(1)] };
    return out;
  });
  for (const [id, r] of Object.entries(each)) check(`${id}: its art does its job`, r.ok, JSON.stringify(r.d));

  // --- Bosses ---
  const boss = await g.js(async () => {
    const c = game.ctx, dice = Math.random; steady();
    const once = async (id, o, place) => { await fresh(); hold(id); const a = place(o); const hp = a.hp; arts.press(); let longest = 0; for (let t = 0; t < 2.4; t += 1 / 30) { await step(1 / 30); longest = Math.max(longest, a.statuses.get('hobbled')?.left ?? 0); } return { dealt: hp - a.hp, hobble: longest, a }; };
    const plain = await once('gravebrand', {}, (o) => foe(0, -3, o)), big = await once('gravebrand', { boss: true }, (o) => foe(0, -3, o));
    const opened = await once('gravebrand', { boss: true }, (o) => { const a = foe(0, -3, o); a.applyStatus('dazed', 5); return a; });
    const start = (o) => { const a = foe(4.5, -2, o); a.from = a.pos.clone(); return a; };
    const dragged = await once('lastharvest', {}, start), held = await once('lastharvest', { boss: true }, start);
    Math.random = dice;
    return { share: +(big.dealt / plain.dealt).toFixed(2), open: +(opened.dealt / big.dealt).toFixed(2), hobble: [+plain.hobble.toFixed(1), +big.hobble.toFixed(1)], pulled: [+dragged.a.pos.distanceTo(dragged.a.from).toFixed(1), +held.a.pos.distanceTo(held.a.from).toFixed(1)] };
  });
  check('a boss takes a smaller share of an art', boss.share > 0.25 && boss.share < 0.45, `${boss.share}`);
  check('an art hits a boss far harder in an opening', boss.open > 1.6, `${boss.open}x`);
  check('a boss shakes off its control sooner', boss.hobble[1] > 0 && boss.hobble[1] < boss.hobble[0] * 0.7, JSON.stringify(boss.hobble));
  check('a boss is not dragged in', boss.pulled[1] < 0.5 && boss.pulled[0] > 1, JSON.stringify(boss.pulled));

  // --- Interruptions, the HUD and saving ---
  const rest = await g.js(async () => {
    const c = game.ctx; await fresh(); hold('twinfangs'); foe(0, -2);
    arts.press(); await step(0.3); const spinning = arts.active; c.combat.dodge(); await step(0.05); const dodged = !arts.active;
    hold('mournweight'); arts.press(); await step(0.2); c.combat.dodge(); await step(0.05); const kept = arts.active;
    await step(1.5); hold('gravebrand', 233); await step(0.1);
    const gem = document.querySelector('.rite.art.on') !== null && !document.querySelector('.rite.art').classList.contains('unlearned');
    c.ui.open('inventory'); await new Promise((r) => setTimeout(r, 100)); c.ui.closePanel();
    const saved = JSON.parse(JSON.stringify(c.combat.serialize()));
    arts.mastery.points.clear(); const wiped = arts.mastery.of('gravebrand');
    c.combat.restore(saved); const back = arts.mastery.of('gravebrand');
    c.combat.restore({ hp: 50 }); const old = arts.mastery.of('gravebrand');
    return { spinning, dodged, kept, gem, wiped, back, old };
  });
  check('Red Whirl can be dodged out of', rest.spinning && rest.dodged);
  check('a heavy art has the body: no dodge', rest.kept);
  check('the gem by the rites shows the learned art', rest.gem);
  check('mastery is saved and loaded, and old saves keep it', rest.wiped === 0 && rest.back === 233 && rest.old === 233, JSON.stringify(rest));
  check('no errors in the page', g.errors.length === 0, g.errors.slice(0, 3).join(' | '));
} catch (e) {
  check('the test ran to the end', false, String(e).slice(0, 400));
} finally {
  await g.close();
}
console.log(failed ? `${failed} FAILED` : 'All passed');
process.exit(failed ? 1 : 0);
