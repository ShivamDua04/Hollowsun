// Elemental reactions: each one fires and does its job, none of them loops, a crowd does not multiply them, and finds are kept.
//   node tools/reactions.mjs            the checks
//   node tools/reactions.mjs ttk        also times fights against two Sovereigns with and without reactions (about two minutes)
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777 });

/** The same bot, rites and dice against a Sovereign, with reactions on and off. It cannot be hurt and never dodges, so only damage dealt is compared. */
async function ttk() {
  const FIGHTS = [
    ['kagerou', 5, ['crescent', 'forkfang', 'cinderarrow', 'needles']],
    ['goroth', 12, ['redharvest', 'forkfang', 'cinderarrow', 'needles']],
    // The longest fight with the first sword, where a share of the boss's health counts for most.
    ['vey', 20, ['redharvest', 'forkfang', 'cinderarrow', 'needles']],
  ];
  for (const [id, level, rites] of FIGHTS) {
    const s = await g.js((id) => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === `arena-${id}`); return [s.x, s.z, s.y]; }, id);
    // The terrain only loads while the game ticks, and an unfinished duel would hold the player in its arena.
    await g.js(() => { game.extras.find((e) => 'challenge' in e).duel?.end(); window.pump = setInterval(() => game.tick(1 / 60, 1 / 60), 16); });
    await g.goto(s[0], s[1] + 12, s[2] + 1);
    await g.js(() => clearInterval(pump));
    const r = await g.js(async ({ id, level, rites, s }) => {
      const c = game.ctx, E = game.extras.find((e) => 'challenge' in e), R = c.combat.reactions, dice = Math.random;
      while (c.rpg.level < level) c.rpg.addXp(200);
      await step(1); rites.forEach((r, i) => c.rites.equip(r, i));
      c.rpg.select(c.rpg.slots.findIndex((x) => x && c.rpg.items.get(x.id).kind === 'weapon'));
      const inp = { forward: 0 }, up = c.player.update; c.player.update = function (dt, i) { return up.call(this, dt, { ...i, ...inp }); };
      const fight = async (on, seed) => {
        Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        if (on) delete R.meet; else R.meet = () => {};
        clear(); seen.length = 0; c.player.pos.set(s[0] + 0.5, s[2] + 1, s[1] + 12.5); c.player.vel.set(0, 0, 0); c.combat.dread = 30; c.combat.hp = c.combat.maxHp; for (const r of rites) c.rites.cooldowns.set(r, 0);
        const duel = E.challenge(id), b = duel.boss; let t = 0, wait = 0, hold = 0, held = -1, swings = 0, done = false;
        while (!done && t < 400) await step(1, (dt) => {
          if (done || (done = !b.alive || b.hp < b.maxHp * 0.02)) return;
          if (c.cam.inCinematic) return;
          t += dt; const d = Math.hypot(b.pos.x - c.player.pos.x, b.pos.z - c.player.pos.z);
          c.player.yaw = Math.atan2(-(b.pos.x - c.player.pos.x), -(b.pos.z - c.player.pos.z)); c.player.pitch = 0; inp.forward = d > 1.9 + b.radius ? 1 : 0;
          if (hold > 0 && (hold -= dt) <= 0) { c.combat.attack(false); if (held >= 0) c.rites.release(held); held = -1; }
          if ((wait -= dt) > 0 || hold > 0) return;
          if (c.interactables.has('execute')) { wait = 1; c.interactables.get('execute').use(); return; }
          // A player with a plan: marks with fire or frost, keeps the Dread for the answer, breaks ice with a held cut.
          const can = (i, spare = 0) => c.rites.cooldown(rites[i]) <= 0 && c.combat.dread >= c.rites.defs.find((x) => x.id === rites[i]).cost + spare, marked = b.hasStatus('burn') || b.hasStatus('chill') || b.hasStatus('bleed');
          if (b.ice > 0 && d < 2.8 + b.radius) { c.combat.attack(true); hold = 1.1; wait = 1.4; return; }
          const slot = marked && can(1) ? 1 : can(2, 15) ? 2 : can(3, 15) ? 3 : can(0, 30) ? 0 : undefined;
          if (slot !== undefined && d < 14) { c.rites.press(slot); held = slot; hold = 0.45; wait = 0.8; return; }
          if (d < 2.8 + b.radius) { c.combat.attack(true); if (++swings % 6) { c.combat.attack(false); wait = 0.38; } else { hold = 1.1; wait = 1.4; } }
        });
        inp.forward = 0; c.combat.attack(false); duel.end(); Math.random = dice; await step(1);
        return { t: Math.round(t), n: seen.length, left: b.alive ? b.hp / b.maxHp : 0 };
      };
      const out = { off: [], on: [] };
      for (let i = 1; i <= 6; i++) { out.off.push(await fight(false, i * 991)); out.on.push(await fight(true, i * 991)); }
      delete R.meet; c.player.update = up; return out;
    }, { id, level, rites, s });
    const mean = (l) => l.reduce((n, x) => n + x.t, 0) / l.length, off = mean(r.off), on = mean(r.on);
    console.log(`      ${id}, level ${level}: ${off.toFixed(0)}s without, ${on.toFixed(0)}s with, ${((1 - on / off) * 100).toFixed(0)}% shorter`, JSON.stringify({ off: r.off.map((x) => x.t), on: r.on.map((x) => x.t), reactions: r.on.map((x) => x.n) }));
    check(`${id} falls sooner, not at once`, [...r.off, ...r.on].every((x) => x.left < 0.03) && on < off * 0.97 && on > off * 0.7);
  }
}

/** Things the page needs: a flat arena, manual time, and enemies that stand still. */
const setup = () => {
  const c = game.ctx, V = c.player.pos.constructor;
  game.renderer.setAnimationLoop(null);
  window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(1 / 60); game.tick(1 / 60, 1 / 60); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); } };
  window.seen = [];
  c.events.on('reaction', ({ id, target }) => seen.push({ id, at: c.time, on: target.id }));
  window.clear = () => { for (const a of [...c.actors.list]) c.actors.remove(a); };
  window.foe = (dx = 0, dz = -3, hp = 5000, kind = 'husk') => {
    const p = window.pad, a = c.actors.spawn(kind, new V(p[0] + dx, p[1], p[2] + dz));
    a.hp = a.maxHp = hp; a.think = () => a.halt(1 / 60); a.age = 5;
    return a;
  };
  window.hit = (a, element, o = {}) => a.takeDamage({ amount: 20, element, source: c.combat.actor, kind: 'rite', poise: 0, ...o });
  window.fresh = async () => { clear(); seen.length = 0; c.player.pos.set(...pad); c.player.vel.set(0, 0, 0); c.combat.hp = c.combat.maxHp; await step(5); };
  c.combat.actor.takeDamage = () => 0;
};

try {
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 40).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -14; i <= 14; i++) for (let k = -14; k <= 14; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 9; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); window.pad = [x + 0.5, y, z + 0.5]; c.player.pos.set(...pad); c.player.yaw = 0; c.player.pitch = 0;
  });
  // The opening talk can appear later than the harness looks for it, and time stands still while it is open.
  for (let i = 0; i < 20 && await g.js(() => game.ctx.ui.screen !== 'play' || game.ctx.time < 1.5); i++) { await g.closeTalk(); await g.wait(200); }
  await g.js(setup);
  await g.js(() => step(1));
  if (await g.js(() => game.ctx.ui.screen) !== 'play') throw new Error('A screen is open, so nothing below would run');

  // --- Every reaction, by the mark that is carried and the blow that answers it ---
  const each = await g.js(async () => {
    const c = game.ctx, out = {};
    const run = async (name, prepare, blow, judge) => {
      await fresh();
      const a = foe(), near = foe(2.5, -3.5), far = foe(-5, -6); prepare(a, near, far); await step(0.1);
      const was = { hp: a.hp, near: near.hp, far: far.hp, dread: (c.combat.dread = 20), gap: near.pos.distanceTo(a.pos) };
      blow(a); let top = 0; await step(1.1, () => { top = Math.max(top, a.pos.y - pad[1]); });
      out[name] = { ids: seen.map((s) => s.id), good: judge(a, near, far, was, top) };
    };
    const heavy = (a) => hit(a, 'steel', { kind: 'melee', heavy: true });
    await run('shatter', (a) => a.applyStatus('frozen', 4), heavy, (a, n, f, w) => a.ice <= 0 && n.hp < w.near && n.hasStatus('chill'));
    await run('grave', (a, n, f) => { for (const x of [a, n, f]) x.applyStatus('gravity', 4); }, heavy, (a, n, f, w) => n.hp < w.near && f.hp < w.far && !f.hasStatus('gravity'));
    await run('coldwire', (a, n, f) => { a.applyStatus('chill', 4); f.applyStatus('chill', 4); }, (a) => hit(a, 'storm', { status: { kind: 'shock', seconds: 3, power: 1 } }), (a, n, f, w) => f.hp < w.far && n.hp === w.near && f.hasStatus('stagger'));
    await run('backdraft', (a) => a.applyStatus('burn', 4), (a) => hit(a, 'storm', { status: { kind: 'shock', seconds: 3, power: 1 } }), (a, n, f, w, top) => top > 1.2 && !a.hasStatus('burn') && !a.hasStatus('shock'));
    await run('whiteout', (a) => a.applyStatus('chill', 4), (a) => hit(a, 'ember', { status: { kind: 'burn', seconds: 3, power: 1 } }), (a, n) => a.hasStatus('blind') && n.hasStatus('blind') && !a.hasStatus('burn'));
    await run('eatensun', (a) => a.applyStatus('gravity', 4), (a) => hit(a, 'ember'), (a, n, f, w) => f.pos.distanceTo(a.pos) < 5 && n.hp < w.near);
    await run('cauterise', (a) => { a.applyStatus('bleed', 4); c.combat.hp = 40; }, (a) => hit(a, 'ember'), () => c.combat.hp >= 40 + c.combat.maxHp * 0.08 - 1);
    await run('redcircuit', (a) => a.applyStatus('bleed', 4), (a) => hit(a, 'storm'), (a, n, f, w) => c.combat.dread >= w.dread + 14);
    return out;
  });
  for (const [id, r] of Object.entries(each)) check(`${id} happens and does its job`, r.ids[0] === id && r.good === true, JSON.stringify(r));

  check('the order of elements does not matter', await g.js(async () => { await fresh(); const a = foe(); a.applyStatus('shock', 4); await step(0.1); hit(a, 'ember'); await step(0.3); return seen[0]?.id === 'backdraft'; }));
  check('ordinary cuts, burning and bleeding set nothing off', await g.js(async () => { await fresh(); const a = foe(), b = foe(3); a.applyStatus('bleed', 6); a.applyStatus('chill', 6); b.applyStatus('frozen', 4); hit(a, 'steel', { kind: 'melee' }); hit(b, 'steel', { kind: 'melee' }); a.takeDamage({ amount: 3, element: 'ember', source: game.ctx.combat.actor, kind: 'dot' }); await step(2); return seen.length === 0; }));
  const world = await g.js(async () => {
    const c = game.ctx, [x, y, z] = pad.map(Math.floor), out = [];
    await fresh(); c.world.setMany([[x, y, z - 3, 36]]); let a = foe(); await step(0.05); hit(a, 'storm'); await step(0.3); out.push(seen[0]?.id); c.world.setMany([[x, y, z - 3, 0]]);
    await fresh(); c.world.setMany([[x, y - 1, z - 3, 10]]); a = foe(); await step(0.1); hit(a, 'ember'); await step(0.3); out.push(seen[0]?.id); c.world.setMany([[x, y - 1, z - 3, 3]]);
    return out;
  });
  check('water carries lightning, ice under fire steams', world[0] === 'coldwire' && world[1] === 'whiteout', String(world));

  // --- No loops: every element, thirty times a second, on the same enemy ---
  const spam = await g.js(async () => {
    await fresh(); const a = foe(0, -3, 1e6); let t = 0; const all = [['ember', 'burn'], ['storm', 'shock'], ['frost', 'chill'], ['blood', 'bleed'], ['void', 'gravity'], ['frost', 'frozen']];
    await step(10, () => { const [element, kind] = all[t++ % all.length]; if (t % 2) hit(a, element, { amount: 1, heavy: true, status: { kind, seconds: 4, power: 1 } }); });
    const by = {}; for (const s of seen) by[s.id] = (by[s.id] ?? 0) + 1; const n = seen.length; await step(6); return { by, n, after: seen.length - n };
  });
  check('hitting one enemy with everything does not loop', spam.n <= 16 && Object.values(spam.by).every((n) => n <= 3) && spam.after === 0, JSON.stringify(spam));

  const boss = await g.js(async () => {
    await fresh(); const a = foe(0, -3, 1e5); Object.defineProperty(a, 'isBoss', { value: true }); let t = 0, plain = 0; const all = [['ember', 'burn'], ['storm', 'shock'], ['frost', 'frozen'], ['blood', 'bleed'], ['void', 'gravity']];
    await step(20, () => { const [element, kind] = all[t++ % all.length]; plain += hit(a, element, { amount: 1, heavy: true, status: { kind, seconds: 4, power: 0 } }); });
    return { n: seen.length, share: +((1e5 - a.hp - plain) / 1e5).toFixed(3) };
  });
  check('a boss hit with everything for 20 seconds loses under a fifth to reactions', boss.n >= 2 && boss.n <= 6 && boss.share > 0.03 && boss.share < 0.2, JSON.stringify(boss));

  // --- A crowd of twenty: the same blows with reactions and without ---
  const crowd = await g.js(async () => {
    const c = game.ctx, run = async (on) => {
      const meet = c.combat.reactions.meet; if (!on) c.combat.reactions.meet = () => {};
      await fresh(); const all = []; for (let i = 0; i < 20; i++) all.push(foe((i % 5) * 1.6 - 3.2, -2.5 - Math.floor(i / 5) * 1.6, 1e5));
      const blows = [['frost', 'chill'], ['storm', 'shock'], ['ember', 'burn'], ['blood', 'bleed'], ['storm', 'shock'], ['frost', 'frozen'], ['steel', null], ['void', 'gravity'], ['steel', null]];
      let worst = 0;
      for (const [element, kind] of blows) { for (const a of all) hit(a, element, { amount: 25, heavy: element === 'steel', kind: element === 'steel' ? 'melee' : 'rite', status: kind ? { kind, seconds: 4, power: 3 } : undefined }); const t0 = performance.now(); await step(0.9); worst = Math.max(worst, (performance.now() - t0) / 54); }
      c.combat.reactions.meet = meet; delete c.combat.reactions.meet;
      return { dealt: Math.round(all.reduce((n, a) => n + 1e5 - a.hp, 0)), n: seen.length, ms: +worst.toFixed(1) };
    };
    return { without: await run(false), with: await run(true) };
  });
  crowd.ratio = +(crowd.with.dealt / crowd.without.dealt).toFixed(2);
  check('twenty enemies stay within reason', crowd.with.n >= 3 && crowd.with.n <= 24 && crowd.ratio < 2, JSON.stringify(crowd));

  // --- Reachable early, with real keys: Cinder Arrow and Forked Tongue at level 3 ---
  const early = await g.js(async () => {
    const c = game.ctx; await fresh(); c.rpg.addXp(0); while (c.rpg.level < 3) c.rpg.addXp(40);
    await step(0.5); const slot = (id) => c.rites.equipped.indexOf(id), a = foe(0, -6); c.combat.dread = 100; c.player.yaw = 0; c.player.pitch = -0.08;
    c.rites.press(slot('cinderarrow')); await step(0.5); c.rites.release(slot('cinderarrow')); await step(0.8); const burning = a.hasStatus('burn');
    c.rites.press(slot('forkfang')); c.rites.release(slot('forkfang')); await step(0.8);
    return { level: c.rpg.level, known: [...c.rites.known], burning, ids: seen.map((s) => s.id) };
  });
  check('a level 3 player finds one with two keys', early.ids[0] === 'backdraft', JSON.stringify(early));

  // --- Finds are kept, shown and saved ---
  const book = await g.js(async () => {
    const c = game.ctx; for (const f of [...c.flags]) if (f.startsWith('reaction:')) c.flags.delete(f);
    await step(20); await fresh(); const a = foe(); a.applyStatus('burn', 4); hit(a, 'storm'); await step(1.5); const card = document.querySelector('#notices .card').textContent;
    c.ui.open('journal'); const press = (t) => [...document.querySelectorAll('#panel button')].find((b) => b.textContent.trim() === t).click(); press('How to survive'); press('Reactions');
    const page = document.querySelector('.guide'), out = { card, hints: [...page.querySelectorAll('.unknown p')].filter((p) => p.textContent.length > 20).length, flags: [...c.flags].filter((f) => f.startsWith('reaction:')) };
    c.ui.closePanel(); return out;
  });
  check('a find gets a card, a page and a flag', /Backdraft/.test(book.card) && book.hints === 7 && book.flags.join() === 'reaction:backdraft', JSON.stringify(book));
  const saved = await g.js(async () => {
    let state = null; const was = game.store; game.store = { write: async (s) => { state = structuredClone(s); }, load: async () => null }; await game.save(); game.store = was; return state?.flags.includes('reaction:backdraft');
  });
  check('finds are part of the save', saved === true);

  const coach = await g.js(async () => {
    const c = game.ctx, out = [], cue = c.ui.teach; await fresh(); for (const f of [...c.flags]) if (f.startsWith('reaction:')) c.flags.delete(f);
    const C = c.story.coach;
    c.ui.teach = (k, t) => { if (t) out.push(t); }; const tip = C.tip; C.tip = (id, most, keys, text) => { out.push(`${id}: [${keys}] ${text}`); return true; };
    while (c.rpg.level < 4) c.rpg.addXp(40); await step(0.5); c.combat.dread = 100; const a = foe(); a.applyStatus('burn', 5); C.react(); C.tip = tip; c.ui.teach = cue; return out;
  });
  check('the coach points at a reaction within reach', /react: \[R\] It is burning\. Try lightning/.test(coach.join('|')), JSON.stringify(coach));
  if (process.argv[2] === 'ttk') await ttk();
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
