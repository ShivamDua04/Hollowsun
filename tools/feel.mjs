// How the sword feels: light cuts bleed and cancel, heavy cuts commit and leave a daze or a limp, and mashing does not pay.
//   npm run build && node tools/feel.mjs
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

/** A flat pad, manual time, a player who cannot be hurt and targets that stand still. */
const setup = () => {
  const c = game.ctx, V = c.player.pos.constructor;
  game.renderer.setAnimationLoop(null);
  window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(1 / 60); game.tick(1 / 60, 1 / 60); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); } };
  window.clear = () => { for (const a of [...c.actors.list]) c.actors.remove(a); };
  window.foe = (dz = -2.4, hp = 50000, kind = 'husk') => {
    const p = window.pad, a = c.actors.spawn(kind, new V(p[0], p[1], p[2] + dz));
    a.hp = a.maxHp = hp; a.think = () => a.halt(1 / 60); a.age = 5;
    c.combat.lockOn = a;
    return a;
  };
  window.hold = (on) => c.combat.attack(on);
  window.tap = () => { c.combat.attack(true); c.combat.attack(false); };
  window.wield = (id) => { if (!c.rpg.slots.some((s) => s?.id === id)) c.rpg.give(id, 1, true); const i = c.rpg.slots.findIndex((s) => s?.id === id); if (i > 8) c.rpg.move(i, 8); c.rpg.select(Math.min(i, 8)); };
  window.fresh = async (id = 'gravebrand') => {
    clear(); c.combat.attack(false); c.combat.melee.interrupt(); wield(id);
    c.player.pos.set(...pad); c.player.vel.set(0, 0, 0); c.player.yaw = 0; c.player.pitch = 0; c.combat.stamina = c.combat.maxStamina; await step(1.2);
  };
  c.combat.actor.takeDamage = () => 0;
};

try {
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 40).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -12; i <= 12; i++) for (let k = -12; k <= 12; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 9; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); window.pad = [x + 0.5, y, z + 0.5];
  });
  for (let i = 0; i < 20 && await g.js(() => game.ctx.ui.screen !== 'play' || game.ctx.time < 1.5); i++) { await g.closeTalk(); await g.wait(200); }
  await g.js(setup);
  await g.js(() => step(1));
  if (await g.js(() => game.ctx.ui.screen) !== 'play') throw new Error('A screen is open, so nothing below would run');

  // --- Commitment ---
  const commit = await g.js(async () => {
    const c = game.ctx, d = c.combat.defence, m = c.combat.melee, out = {};
    await fresh(); foe();
    hold(true); await step(0.45);
    out.charging = m.charge > 0; out.locked = c.combat.locked; c.combat.dodge(); await step(0.05); out.dodgedCharge = d.dodging;
    c.combat.guard(true); await step(0.05); out.guardedCharge = d.guarding; c.combat.guard(false);
    out.slow = c.player.actionScale;
    hold(false); await step(0.1); out.lockedSwing = c.combat.locked; c.combat.dodge(); await step(0.02); out.dodgedSwing = d.dodging;
    await step(1); out.freeAfter = !c.combat.locked; c.combat.dodge(); await step(0.05); out.dodgedAfter = d.dodging;
    await fresh(); foe(); tap(); await step(0.05); out.lightEarly = m.active; c.combat.dodge(); await step(0.03); out.dodgedLight = d.dodging;
    await fresh('twinfangs'); foe(); hold(true); await step(0.35); out.twinCharge = m.charge > 0; c.combat.dodge(); await step(0.05); out.twinDodged = d.dodging; hold(false);
    return out;
  });
  check('a heavy charge cannot dodge or guard, and walks slowly', commit.charging && commit.locked && !commit.dodgedCharge && !commit.guardedCharge && commit.slow < 0.5, JSON.stringify(commit));
  check('the heavy swing holds the body until it lands, then lets go', commit.lockedSwing && !commit.dodgedSwing && commit.freeAfter && commit.dodgedAfter);
  check('a light cut dodges out at any point', commit.lightEarly && commit.dodgedLight);
  check('twin blades may still drop a charge with a dodge', commit.twinCharge && commit.twinDodged);

  // --- What a heavy leaves behind ---
  const marks = await g.js(async () => {
    const c = game.ctx, out = {};
    const full = async (id) => { await fresh(id); const a = foe(); hold(true); await step(1.4); hold(false); await step(0.9); return a; };
    let a = await full('gravebrand');
    out.katana = [a.hasStatus('hobbled'), a.hasStatus('dazed'), +(a.statuses.get('hobbled')?.left ?? 0).toFixed(2), a.limp];
    await step(4.2); out.katanaGone = !a.hasStatus('hobbled') && a.limp === 1;
    a = await full('mournweight');
    out.greatsword = [a.hasStatus('dazed'), a.hasStatus('hobbled'), +(a.statuses.get('dazed')?.left ?? 0).toFixed(2)];
    a.ready = 0; out.dazedAttack = a.attack(() => a.wait(1), 1);
    await step(3.2); out.greatswordGone = !a.hasStatus('dazed');
    // Partial charge on a still target: nothing. The same on a target that winds up: a counter.
    await fresh(); a = foe(); hold(true); await step(0.5); out.partialKind = c.combat.melee.swing?.kind; hold(false); await step(0.9); out.partial = a.hasStatus('dazed') || a.hasStatus('hobbled');
    await fresh(); a = foe(); a.run(a.wait(9)); a.charge = 0.5; out.winding = a.winding;
    let text = ''; const ui = c.ui.damage; c.ui.damage = (p, n, o) => { if (o?.text) text = o.text; return ui.call(c.ui, p, n, o); };
    hold(true); await step(0.5); hold(false); await step(0.9); c.ui.damage = ui;
    out.counter = [a.hasStatus('dazed'), a.acting, text];
    // A Sovereign: about half as long, and not again straight away.
    clear();
    const V = c.player.pos.constructor, b = c.actors.spawn('kagerou', new V(pad[0], pad[1], pad[2] - 6));
    b.applyStatus('dazed', 2.4); out.boss = +(b.statuses.get('dazed')?.left ?? 0).toFixed(2);
    b.applyStatus('hobbled', 4); out.bossAgain = b.hasStatus('hobbled');
    await step(7.5); b.applyStatus('hobbled', 4); out.bossLater = +(b.statuses.get('hobbled')?.left ?? 0).toFixed(2); out.bossLimp = b.limp;
    c.actors.remove(b);
    return out;
  });
  check('a full katana heavy hobbles, and it wears off', marks.katana[0] && !marks.katana[1] && marks.katana[2] > 3 && marks.katana[3] < 0.6 && marks.katanaGone, JSON.stringify(marks));
  check('a full greatsword heavy dazes, and a dazed enemy cannot attack', marks.greatsword[0] && !marks.greatsword[1] && !marks.dazedAttack && marks.greatswordGone);
  check('a half charge leaves nothing on a still target', marks.partialKind === 'charge' && !marks.partial);
  check('a heavy into a wind-up is a counter: dazed, its attack knocked out of it', marks.winding && marks.counter[0] && !marks.counter[1] && marks.counter[2] === 'COUNTER');
  check('a Sovereign gets the short version, then shrugs', marks.boss > 0.8 && marks.boss < 1.3 && !marks.bossAgain && marks.bossLater > 1.5 && marks.bossLater < 2.6 && marks.bossLimp > 0.6);

  // --- Light cuts open wounds; the fourth tears them ---
  const bleed = await g.js(async () => {
    const c = game.ctx, m = c.combat.melee, out = { power: [] }, dice = Math.random;
    Math.random = () => 0.5;
    await fresh(); const a = foe();
    for (let i = 0; i < 3; i++) { tap(); for (let t = 0; t < 60 && !(m.swing?.since >= 0); t++) await step(1 / 60); await step(0.05); out.power.push(a.statuses.get('bleed')?.power ?? 0); for (let t = 0; t < 60 && m.swing; t++) await step(1 / 60); }
    let torn = 0; const off = c.events.on('damage', (e) => { if (e.target === a && e.info.element === 'blood' && e.info.kind === 'dot' && e.info.crit) torn = Math.max(torn, e.dealt); });
    tap(); await step(0.9); off();
    out.torn = torn; out.after = a.hasStatus('bleed'); out.weapon = Math.round(m.hits.weapon.damage);
    Math.random = dice;
    return out;
  });
  check('each light cut deepens the bleed', bleed.power[0] >= 1 && bleed.power[2] > bleed.power[0], JSON.stringify(bleed));
  check('the fourth cut tears the wounds open at once', bleed.torn > bleed.weapon * 0.6 && !bleed.after);

  // --- Rhythm against mashing ---
  const rhythm = await g.js(async () => {
    const c = game.ctx, m = c.combat.melee, dice = Math.random, out = {};
    Math.random = () => 0.5;
    const run = async (mash) => {
      await fresh(); const a = foe(); let down = false, lastSwing = null;
      const t0 = c.time; m.fumbles = 0;
      await step(6, () => {
        if (mash) { if (down) hold(false); else hold(true); down = !down; return; }
        // In rhythm: once per cut, as soon as it has landed, or when nothing is swinging.
        const s = m.swing;
        if (!s) { if (lastSwing !== 'idle') { tap(); lastSwing = 'idle'; } return; }
        if (s.since >= 0 && lastSwing !== s) { tap(); lastSwing = s; }
      });
      hold(false); await step(4);
      return { damage: Math.round(a.maxHp - a.hp), lost: m.fumbles, seconds: +(c.time - t0).toFixed(1) };
    };
    out.rhythm = await run(false); out.mash = await run(true);
    Math.random = dice;
    return out;
  });
  check('mashing loses to clicking in rhythm', rhythm.mash.damage < rhythm.rhythm.damage * 0.95 && rhythm.mash.lost > 20 && rhythm.rhythm.lost === 0, JSON.stringify(rhythm));

  // --- Grit: just up from a stagger, it swings back ---
  const grit = await g.js(async () => {
    await fresh(); const a = foe(-2.4, 50000);
    const c = game.ctx, poise = (n) => a.takeDamage({ amount: 1, element: 'steel', source: c.combat.actor, kind: 'melee', poise: n });
    poise(999); const first = a.staggered > 0; await step(a.staggered + 0.2);
    poise(999); const again = a.staggered > 0; await step(1.6); poise(999);
    return { first, again, later: a.staggered > 0 };
  });
  check('an enemy just up from a stagger cannot be broken again at once', grit.first && !grit.again && grit.later, JSON.stringify(grit));

  // Pictures, from behind the shoulder: the charge that has the body, and what it leaves.
  await g.js(async () => {
    const c = game.ctx; c.cam.first = false; c.hero.setView(false);
    window.draw = () => c.post.render(c.scene, c.camera, () => c.hero.renderView(game.renderer, c.camera));
    await fresh('mournweight'); foe(-3.2); c.player.pitch = -0.25; hold(true); await step(1.2); draw();
  });
  await g.shot('feel-charge');
  await g.js(async () => { hold(false); await step(0.8); draw(); });
  await g.shot('feel-dazed');
  check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
} catch (e) { console.log('FAIL ', String(e.stack ?? e).slice(0, 800)); failed++; } finally { await g.close(); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
