// Plays the grave chain on a built course and in every Sovereign's arena: reel, swing, yank, pull, skills and saving.
// Run after `npm run build`: node tools/chain.mjs   (add --shots for pictures in .shots/)
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const shots = process.argv.includes('--shots');
const g = await open({ seed: 777 });
try {
  await g.js(() => {
    const c = game.ctx;
    window.chain = c.combat.chain;
    window.inp = {}; const up = c.player.update; c.player.update = function (dt, i) { return up.call(this, dt, { ...i, ...inp }); };
    window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(1 / 60); game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
    const wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    /** Faces a point from the eye, in first person so the aim is exact. */
    window.look = (x, y, z) => { const p = c.player, e = p.eye(p.pos.clone()); p.yaw = Math.atan2(-(x - e.x), -(z - e.z)); p.pitch = Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)); };
    /** What a throw would catch now, copied, since the aim is reused every frame. */
    window.sees = (range = chain.reach) => { const a = chain.aim.find(range, c.rpg.rank('chain-drag')); return { kind: a.kind, heavy: a.heavy, foe: a.foe }; };
    window.tap = async (hold = 0) => { chain.press(); if (hold) await step(hold); chain.release(); };
    window.fresh = () => { const p = c.player; p.vel.set(0, 0, 0); p.tether = null; chain.drop(); chain.cool = 0; chain.state = 'idle'; c.combat.hp = c.combat.maxHp; };
    c.cam.first = true;
  });
  // The opening scene owns the camera for a moment.
  await g.js(async () => { for (let i = 0; i < 40 && game.ctx.cam.inCinematic; i++) await step(0.25); game.ctx.cam.cinematic(null); await step(0.5); });

  // A flat pad away from everything, with a wall to climb and a high beam to swing from.
  const pad = await g.js(() => { const w = game.ctx.world.gen; for (let r = 160; r < 520; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), col = w.column(x, z); if (col.h > 52 && col.h < 72 && !w.structures.near(x, z, 40).length) return [x, z]; } });
  await g.goto(...pad);
  const [X, Y, Z] = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -14; i <= 14; i++) for (let k = -30; k <= 14; k++) { cells.push([x + i, y - 1, z + k, 77]); for (let j = 0; j < 16; j++) cells.push([x + i, y + j, z + k, 0]); }
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) cells.push([x + i, y + j, z - 12 - k, 77]); // a wall, four high
    for (let i = -14; i <= 14; i++) cells.push([x + i, y + 13, z - 22, 77]); // a beam to swing from
    for (let k = -29; k <= -16; k++) for (let j = 0; j < 6; j++) cells.push([x - 9, y + j, z + k, 77]); // a wall to run along
    c.world.setMany(cells); calm(); p.set(x + 0.5, y, z + 0.5); await step(1); return [x, y, z];
  });

  const locked = await g.js(async () => { fresh(); look(0, 0, 0); await tap(); await step(0.1); return chain.state; });
  check('no chain before Maren gives it', locked === 'idle' && !(await g.js(() => chain.unlocked)));
  await g.js(() => game.ctx.flags.add('chain'));

  const reel = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player; fresh(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.3);
    look(x + 0.5, y + 3.4, z - 11.9); const aim = sees().kind;
    chain.press(); await step(0.05); chain.release(); let top = 0, hurt = c.combat.hp;
    await step(2.2, () => { top = Math.max(top, p.pos.y); });
    return { aim, onTop: p.onGround && p.pos.y >= y + 3.9, top: +(top - y).toFixed(1), at: +(p.pos.z - z).toFixed(1), hurt: hurt - c.combat.hp, state: chain.state };
  }, [X, Y, Z]);
  check('tap reels in and throws you over the ledge', reel.aim === 'ground' && reel.onTop && reel.hurt === 0, JSON.stringify(reel));
  if (shots) await g.shot('chain-ledge');

  const swing = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player; fresh(); p.pos.set(x + 8.5, y, z - 8.5); await step(0.3);
    look(x + 8.5, y + 13, z - 21.9); chain.press(); let fast = 0, low = 99, path = [];
    await step(0.25); const hooked = chain.state === 'hooked' && chain.mode === 'swing';
    await step(1.6, () => { fast = Math.max(fast, p.vel.length()); low = Math.min(low, p.pos.y); path.push(p.pos.z); });
    const swungPast = Math.min(...path) < z - 22;
    chain.release(); const out = p.vel.length(), air = !p.onGround; const hp = c.combat.hp;
    await step(3); return { hooked, fast: +fast.toFixed(1), swungPast, out: +out.toFixed(1), air, hurt: hp - c.combat.hp, landed: p.onGround };
  }, [X, Y, Z]);
  check('hold swings with real momentum and lets go with a fling', swing.hooked && swing.fast > 9 && swing.swungPast && swing.out > 8 && swing.air && swing.hurt === 0, JSON.stringify(swing));

  const jumpOff = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player; fresh(); p.pos.set(x + 8.5, y, z - 10); await step(0.3);
    look(x + 8.5, y + 13, z - 21.9); chain.press(); await step(0.9); const on = !!p.tether; p.pressJump(); await step(0.05); const off = !p.tether, up = p.vel.y; chain.release(); await step(2); return { on, off, up: +up.toFixed(1) };
  }, [X, Y, Z]);
  check('jump lets go of a swing upwards', jumpOff.on && jumpOff.off && jumpOff.up > 5, JSON.stringify(jumpOff));
  if (shots) {
    await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; fresh(); c.cam.first = false; p.pos.set(x + 8.5, y, z - 8.5); await step(0.3); look(x + 8.5, y + 13, z - 21.9); chain.press(); await step(0.5); }, [X, Y, Z]);
    for (let i = 0; i < 3; i++) { await g.shot(`chain-swing-${i}`); await g.js(() => step(0.22)); }
    await g.js(async () => { chain.release(); await step(2); game.ctx.cam.first = true; });
  }

  const yank = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player; fresh(); calm(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.3);
    const h = c.actors.spawn('husk', p.pos.clone().add({ x: 0, y: 0, z: -11 }));
    await step(0.6); look(h.pos.x, h.pos.y + 1, h.pos.z); const aim = sees(); const before = h.pos.distanceTo(p.pos);
    await tap(); await step(0.5); const stunned = h.hasStatus('stagger'), after = h.pos.distanceTo(p.pos); await step(1); calm();
    return { kind: aim.kind, heavy: aim.heavy, before: +before.toFixed(1), after: +after.toFixed(1), stunned, me: +p.pos.distanceTo({ x: x + 0.5, y, z: z + 0.5 }).toFixed(1) };
  }, [X, Y, Z]);
  check('a small enemy is dragged to you, stunned', yank.kind === 'foe' && !yank.heavy && yank.after < 3.6 && yank.stunned && yank.me < 1, JSON.stringify(yank));

  const pull = await g.js(async ([x, y, z]) => {
    const c = game.ctx, p = c.player; fresh(); calm(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.3);
    const w = c.actors.spawn('gravewarden', p.pos.clone().add({ x: 0, y: 0, z: -12 })); w.think = () => {};
    await step(0.6); look(w.pos.x, w.pos.y + 1.3, w.pos.z); const aim = sees(); const hp = w.hp;
    await tap(); await step(1.2); const near = Math.hypot(w.pos.x - p.pos.x, w.pos.z - p.pos.z), hurt = hp - w.hp;
    fresh(); c.rpg.bonusPoints = 60; c.rpg.learnSkill('chain-reach'); c.rpg.learnSkill('chain-strike'); p.pos.set(x + 0.5, y, z + 0.5); await step(0.3); look(w.pos.x, w.pos.y + 1.3, w.pos.z);
    const hp2 = w.hp; await tap(); await step(1.2); const struck = hp2 - w.hp; calm();
    return { kind: aim.kind, heavy: aim.heavy, near: +near.toFixed(1), hurt, struck };
  }, [X, Y, Z]);
  check('a heavy enemy drags you to it, unhurt', pull.kind === 'foe' && pull.heavy && pull.near < 3.2 && pull.hurt === 0, JSON.stringify(pull));
  check('Reel Strike turns the arrival into a cut', pull.struck > 0, JSON.stringify(pull));
  if (shots) {
    await g.js(async ([x, y, z]) => { const c = game.ctx, p = c.player; fresh(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.2); const h = c.actors.spawn('husk', p.pos.clone().add({ x: 3, y: 0, z: -9 })); await step(1.5); h.think = () => {}; look(h.pos.x, h.pos.y + 1, h.pos.z); await step(0.1); }, [X, Y, Z]);
    await g.shot('chain-sight-foe');
    await g.js(async () => { chain.press(); await step(0.12); chain.release(); }); await g.shot('chain-throw-first');
    await g.js(async () => { await step(1); calm(); });
  }

  // --- Skills ---
  const skills = await g.js(async ([x, y, z]) => {
    const c = game.ctx, r = c.rpg, p = c.player, out = {};
    r.ranks.clear(); r.bonusPoints = 60;
    fresh(); p.pos.set(x + 0.5, y, z + 4.5); await step(0.3); look(x + 0.5, y + 13, z - 21.9);
    out.reachBefore = sees().kind; const reach0 = chain.reach;
    for (let i = 0; i < 3; i++) r.learnSkill('chain-reach'); out.reach = chain.reach - reach0;
    out.reachAfter = sees().kind;
    fresh(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.2); look(x + 0.5, y + 3.4, z - 11.9); await tap(); await step(2.5); const cool0 = chain.coolTotal;
    r.learnSkill('chain-quick'); r.learnSkill('chain-quick'); fresh(); p.pos.set(x + 0.5, y, z + 0.5); await step(0.2); look(x + 0.5, y + 3.4, z - 11.9); await tap(); await step(2.5); out.cooldown = [+cool0.toFixed(2), +chain.coolTotal.toFixed(2)];
    // Wall Walker: sprint and jump along the wall.
    const wallRun = async () => { fresh(); p.pos.set(x - 7.62, y, z - 29.4); p.yaw = Math.PI; p.pitch = 0; p.vel.set(0, 0, 9); inp.forward = 1; inp.sprint = true; await step(0.4); p.pressJump(); inp.jump = true; let ran = 0, top = 0; await step(1.2, (dt) => { if (p.wallRunning) ran += dt; top = Math.max(top, p.pos.y - y); }); inp.forward = 0; inp.sprint = false; inp.jump = false; await step(1); return [+ran.toFixed(2), +top.toFixed(1)]; };
    out.wallBefore = await wallRun(); r.learnSkill('chain-wall'); await step(0.1); out.wallAfter = await wallRun();
    // Headstone Drop: a plunge from ten blocks up.
    r.learnSkill('chain-drop');
    fresh(); calm(); p.pos.set(x + 0.5, y + 11, z + 0.5); p.vel.set(0, 0, 0);
    const h = c.actors.spawn('husk', p.pos.clone().setY(y).add({ x: 4.5, y: 0, z: 0 })); h.think = () => {}; const hp = h.hp;
    await step(0.4); p.pitch = -1.2; c.combat.attack(true); await step(0.6); c.combat.attack(false); await step(1.2);
    out.slam = hp - h.hp; out.slamHurt = c.combat.maxHp - c.combat.hp; calm();
    return out;
  }, [X, Y, Z]);
  check('Long Burial reaches further', skills.reach === 12 && skills.reachBefore !== 'ground' && skills.reachAfter === 'ground', JSON.stringify(skills));
  check('Quick Hands shortens the wait', skills.cooldown[1] < skills.cooldown[0] * 0.6, JSON.stringify(skills.cooldown));
  check('Wall Walker runs along walls', skills.wallBefore[0] === 0 && skills.wallAfter[0] > 0.4, JSON.stringify([skills.wallBefore, skills.wallAfter]));
  check('Headstone Drop lands as a shockwave', skills.slam > 0 && skills.slamHurt === 0, JSON.stringify({ slam: skills.slam, hurt: skills.slamHurt }));

  const saved = await g.js(() => {
    const r = game.ctx.rpg, data = JSON.parse(JSON.stringify(r.serialize())), was = [...r.ranks];
    r.restore(data); const same = JSON.stringify([...r.ranks]) === JSON.stringify(was);
    const old = JSON.parse(JSON.stringify(data)); for (const k of Object.keys(old.ranks)) if (k.startsWith('chain')) delete old.ranks[k]; old.ranks['chain-from-the-future'] = 2;
    r.restore(old); const fine = r.rank('chain-reach') === 0 && r.skillPoints >= 0;
    r.restore(data); return { same, fine, points: r.skillPoints };
  });
  check('chain skills survive saving, and older saves load', saved.same && saved.fine, JSON.stringify(saved));

  // --- Arenas ---
  const ids = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil', 'vey'];
  for (const id of ids) {
    const site = await g.js((id) => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === `arena-${id}`); return s && [s.x, s.z, s.y]; }, id);
    if (!site) { check(`${id}: arena exists`, false); continue; }
    // Straight to the middle: the world there loads before the player is let go.
    // The last duel is ended only once the player has left, or its wall would pull them back in.
    await g.js(([x, z, y]) => { const p = game.ctx.player; p.pos.set(x + 0.5, y + 1, z + 0.5); p.vel.set(0, 0, 0); game.extras.find((e) => 'challenge' in e).duel?.end(); }, site);
    await g.page.waitForFunction(([x, z]) => game.ctx.world.progress(x, z, 3) >= 1, site, { timeout: 40000 });
    const r = await g.js(async (id) => {
      const c = game.ctx, p = c.player, E = game.extras.find((e) => 'challenge' in e); fresh();
      const duel = E.challenge(id, 1, true); for (let i = 0; i < 40 && !duel.boss.fighting; i++) await step(0.25);
      if (!duel.boss.fighting) return { error: 'no fight' };
      const boss = duel.boss, arena = boss.arena; boss.think = () => {}; boss.vel.set(0, 0, 0);
      let worst = 0, high = -99, blocked = 0, caught = 0, tries = 0;
      // From near the edge, throw at everything around and above, tapping and swinging.
      for (let k = 0; k < 8; k++) for (const [pitch, hold] of [[0.25, 0], [0.9, 0.9], [1.35, 0]]) {
        fresh(); const a = (k / 8) * Math.PI * 2, at = arena.at(a, arena.radius - 3); p.pos.copy(at).y += 0.05; await step(0.1);
        p.yaw = Math.atan2(-Math.sin(a), -Math.cos(a)); p.pitch = pitch;
        const kind = sees().kind; if (kind === 'blocked') blocked++; if (kind === 'ground') caught++; tries++;
        chain.press(); await step(hold || 0.05); chain.release();
        await step(1.4, () => { worst = Math.max(worst, arena.distance(p.pos) - arena.radius); high = Math.max(high, p.pos.y - arena.centre.y); });
      }
      // From halfway in, at the floor and whatever stands in the ring: these catch, and must still keep you in it.
      for (let k = 0; k < 8; k++) for (const [pitch, hold] of [[-0.35, 0], [0.12, 1.1], [0.45, 0]]) {
        fresh(); const a = (k / 8) * Math.PI * 2 + 0.2, at = arena.at(a, arena.radius * 0.5); p.pos.copy(at).y += 0.05; await step(0.1);
        p.yaw = Math.atan2(-Math.sin(a), -Math.cos(a)); p.pitch = pitch;
        const kind = sees().kind; if (kind === 'blocked') blocked++; if (kind === 'ground') caught++; tries++;
        chain.press(); await step(hold || 0.05); chain.release();
        await step(1.4, () => { worst = Math.max(worst, arena.distance(p.pos) - arena.radius); high = Math.max(high, p.pos.y - arena.centre.y); });
      }
      // Pulling to the Sovereign itself.
      fresh(); const at = arena.at(0.3, Math.min(arena.radius - 2, 14)); p.pos.copy(at).y += 0.05; await step(0.2);
      look(boss.pos.x, boss.pos.y + boss.height * 0.55, boss.pos.z); const aim = sees(); const from = Math.hypot(boss.pos.x - p.pos.x, boss.pos.z - p.pos.z);
      await tap(); await step(1.3); const to = Math.hypot(boss.pos.x - p.pos.x, boss.pos.z - p.pos.z);
      // A Sovereign high in the air cannot be caught.
      boss.pos.y = arena.centre.y + 6; boss.flying = true; boss.hover = 6; fresh(); await step(0.1); look(boss.pos.x, boss.pos.y + 1, boss.pos.z);
      const aloft = sees(chain.reach + 20).foe === boss;
      fresh();
      return { worst: +worst.toFixed(2), high: +high.toFixed(1), blocked, caught, tries, foe: aim.foe === boss && aim.heavy, from: +from.toFixed(1), to: +to.toFixed(1), aloft };
    }, id);
    check(`${id}: the chain catches in the ring, never leaves it, never climbs above it`, !r.error && r.caught > 0 && r.worst < 0.5 && r.high < 7, JSON.stringify(r));
    check(`${id}: pulls you to the Sovereign, but not to one in the air`, r.foe && r.to < Math.max(4, r.from * 0.4) && !r.aloft, JSON.stringify(r));
    if (shots && id === 'kagerou') await g.shot('chain-arena');
  }
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 800)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
