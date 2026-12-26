// No Sovereign can be beaten by holding the button down: a full string is answered, cuts past it glance off and
// earn nothing, answers stood through grow, standing in its face is answered too, a rite it has just seen is
// braced for, and a dodge on the blow opens it up.
//   npm run build && node tools/mash.mjs
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777, width: 480, height: 300 });
const BOSSES = ['kagerou', 'raijuna', 'goroth', 'shiora', 'nihil'];

try {
  /** Each Sovereign is fought in its own arena. */
  const visit = async (id) => { const s = await g.js((id) => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-' + id); return [s.x, s.z, s.y]; }, id); await g.goto(s[0], s[1] + 12, s[2] + 1); };
  await g.js(() => {
    game.ctx.story.lesson?.stop?.(); game.ctx.story.lesson = null; game.ctx.story.log.close('wake');
    window.step = async (seconds, each) => { for (let i = 0; i < Math.round(seconds * 60); i++) { game.tick(1 / 60, 1 / 60); each?.(1 / 60); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); } };
    /** Starts a fight and waits for the entrance. */
    window.begin = async (id) => {
      const c = game.ctx, E = game.extras.find((e) => 'challenge' in e);
      c.rpg.level = 8; c.combat.revive(); c.flags.add('met:' + id); c.flags.delete('slain:' + id); c.story.slain.delete(id);
      const D = E.challenge(id), B = D.boss;
      for (let i = 0; i < 60 * 20 && !B.fighting; i++) { game.tick(1 / 60, 1 / 60); if (c.ui.screen === 'dialogue') document.querySelector('[data-choice], #talk')?.click(); if (i % 240 === 239) await new Promise((r) => setTimeout(r, 0)); }
      return D;
    };
    /** Keeps both alive and the player at the boss's knees. */
    window.hold = (B, near = 2.4) => {
      const c = game.ctx, v = c.player.pos, d = Math.hypot(B.pos.x - v.x, B.pos.z - v.z);
      c.combat.lockOn = B; c.combat.hp = c.combat.maxHp; B.hp = Math.max(B.hp, B.maxHp * 0.9);
      if (d > near + B.radius) { v.x += (B.pos.x - v.x) * 0.1; v.z += (B.pos.z - v.z) * 0.1; }
    };
  });

  /** Nine seconds in a Sovereign's face. `rest` is how many cuts come before stepping out with a dodge (0: never). */
  const bout = (id, rest) => g.js(async ([id, rest]) => {
    const c = game.ctx, D = await begin(id), B = D.boss, r = { answers: 0, early: [], late: [], hurt: 0, worst: 0 };
    let ans = B.answerAt, cuts = 0, wait = 0, swing = 0;
    const offD = c.events.on('damage', (e) => {
      if (e.target === c.combat.actor) { r.hurt += e.dealt; if (game.ctx.time - B.answerAt < 1) r.worst = Math.max(r.worst, e.dealt); }
      if (e.target === B && e.info.kind === 'melee' && B.staggered <= 0) (B.run > B.patience.cuts ? r.late : r.early).push(e.dealt);
    });
    await step(9, (dt) => {
      if (!B.alive) return;
      hold(B);
      if (B.answerAt !== ans) { ans = B.answerAt; r.answers++; }
      if ((wait -= dt) > 0) return;
      if ((swing -= dt) <= 0) {
        swing = 0.42; c.combat.attack(true); c.combat.attack(false);
        if (rest && ++cuts % rest === 0) { c.combat.dodge(); wait = 0.7; }
      }
    });
    offD(); D.end(); c.ui.show('play');
    const mean = (a) => a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0;
    return { answers: r.answers, early: Math.round(mean(r.early)), late: Math.round(mean(r.late)), lateCuts: r.late.length, glance: B.patience.glance, hurt: Math.round(r.hurt), worst: Math.round(r.worst) };
  }, [id, rest]);

  for (const id of BOSSES) {
    await visit(id);
    const mash = await bout(id, 0);
    check(`${id} answers a player who never stops cutting`, mash.answers >= 1, JSON.stringify(mash));
    check(`${id}: cuts past a full string glance off`, mash.lateCuts >= 1 && mash.late < mash.early * (mash.glance + 0.15), JSON.stringify(mash));
    const read = await bout(id, 4);
    check(`${id}: a string and a step out is never answered and keeps full damage`, read.answers <= 1 && read.lateCuts === 0, JSON.stringify(read));
  }

  await visit('goroth');
  // Standing at its knees without cutting is answered too, more gently.
  const hug = await g.js(async () => {
    const c = game.ctx, D = await begin('goroth'), B = D.boss, hits = []; let ans = B.answerAt, n = 0;
    const off = c.events.on('damage', (e) => { if (e.target === c.combat.actor && game.ctx.time - B.answerAt < 1) hits.push(Math.round(e.dealt)); });
    await step(14, () => { hold(B, 1.6); if (B.answerAt !== ans) { ans = B.answerAt; n++; } });
    off(); D.end(); c.ui.show('play');
    return { answers: n, hits };
  });
  check('Goroth shoulders anyone who stands at his knees, cutting or not', hug.answers >= 1, JSON.stringify(hug));

  await visit('kagerou');
  // A dodge on the blow opens a Sovereign: the next cuts bite harder and do not count as pressing.
  const read = await g.js(async () => {
    const c = game.ctx, D = await begin('kagerou'), B = D.boss, dealt = [];
    const off = c.events.on('damage', (e) => { if (e.target === B && e.info.kind === 'melee') dealt.push(e.dealt); });
    // It still watches the player, but picks no attacks of its own.
    B.choose = () => null;
    const cut = async () => { dealt.length = 0; hold(B); c.combat.attack(true); c.combat.attack(false); await step(0.5, () => hold(B)); return dealt[0] ?? 0; };
    Math.random = () => 0.5;
    const closed = await cut(); await step(1.5);
    B.glint(false); await step(0.2); c.combat.dodge(); await step(0.6);
    const isOpen = B.open, opened = await cut();
    off(); D.end(); c.ui.show('play');
    return { closed: Math.round(closed), opened: Math.round(opened), isOpen };
  });
  check('a dodge on the blow opens it, and the next cut bites harder', read.isOpen && read.opened > read.closed * 1.3, JSON.stringify(read));

  await visit('shiora');
  // The same rite twice in a row is braced for.
  const seen = await g.js(async () => {
    const c = game.ctx, D = await begin('shiora'), B = D.boss, got = [];
    B.think = () => {}; c.rites.equip('crescent', 0); c.combat.dread = c.combat.maxDread; Math.random = () => 0.5;
    const off = c.events.on('damage', (e) => { if (e.target === B && e.info.kind === 'rite') got[got.length - 1] += e.dealt; });
    for (let i = 0; i < 2; i++) { got.push(0); hold(B, 3); c.rites.cooldowns.clear(); c.rites.press(0); c.rites.release(0); await step(1.6, () => hold(B, 3)); }
    off(); D.end(); c.ui.show('play');
    return { got: got.map(Math.round), k: c.stakes.rules.patience.seen[1] };
  });
  check('a rite it has just seen does less', seen.got[0] > 0 && seen.got[1] < seen.got[0] * (seen.k + 0.15), JSON.stringify(seen));
  check('no errors', !g.errors.length, g.errors.slice(0, 2).join(' | '));
} catch (e) { check('run completed', false, String(e).slice(0, 400)); } finally { await g.close(); }
process.exit(failed ? 1 : 0);
