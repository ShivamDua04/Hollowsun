// Sovereigns cannot be beaten by holding the button down: a full string is answered, and cuts past it glance off.
//   npm run build && node tools/mash.mjs
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777, width: 480, height: 300 });

try {
  const s = await g.js(() => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-kagerou'); return [s.x, s.z, s.y]; });
  await g.js(() => { game.ctx.story.lesson?.stop?.(); game.ctx.story.lesson = null; game.ctx.story.log.close('wake'); });
  await g.goto(s[0], s[1] + 12, s[2] + 1);

  /** Ten seconds in Kagerou's face. `rest` is how many cuts come before stepping out with a dodge (0: never). */
  const bout = (rest) => g.js(async (rest) => {
    const c = game.ctx, E = game.extras.find((e) => 'challenge' in e);
    c.rpg.level = 6; c.combat.revive(); c.flags.add('met:kagerou'); c.flags.delete('slain:kagerou'); c.story.slain.delete('kagerou');
    const D = E.challenge('kagerou'), B = D.boss, r = { answers: 0, early: [], late: [], hurt: 0 };
    let ans = B.answerAt, cuts = 0, wait = 0, swing = 0;
    const offD = c.events.on('damage', (e) => {
      if (e.target === c.combat.actor) r.hurt += e.dealt;
      if (e.target === B && e.info.kind === 'melee' && B.staggered <= 0) (B.run > 4 ? r.late : r.early).push(e.dealt);
    });
    for (let i = 0; i < 60 * 14 && B.alive; i++) {
      const dt = 1 / 60; game.tick(dt, dt); if (i % 240 === 0) await new Promise((q) => setTimeout(q, 0));
      if (c.ui.screen === 'dialogue') document.querySelector('[data-choice], #talk')?.click();
      if (!B.fighting) continue;
      c.combat.lockOn = B; c.combat.hp = c.combat.maxHp; B.hp = Math.max(B.hp, B.maxHp * 0.9);
      const v = c.player.pos, d = Math.hypot(B.pos.x - v.x, B.pos.z - v.z);
      if (d > 2.4 + B.radius) { v.x += (B.pos.x - v.x) * 0.1; v.z += (B.pos.z - v.z) * 0.1; }
      if (B.answerAt !== ans) { ans = B.answerAt; r.answers++; }
      if ((wait -= dt) > 0) continue;
      if ((swing -= dt) <= 0) {
        swing = 0.42; c.combat.attack(true); c.combat.attack(false);
        if (rest && ++cuts % rest === 0) { c.combat.dodge(); wait = 0.7; }
      }
    }
    offD(); D.end(); c.ui.show('play');
    const mean = (a) => a.length ? a.reduce((t, x) => t + x, 0) / a.length : 0;
    return { answers: r.answers, early: Math.round(mean(r.early)), late: Math.round(mean(r.late)), lateCuts: r.late.length, hurt: Math.round(r.hurt) };
  }, rest);

  const mash = await bout(0);
  check('a Sovereign answers a player who never stops cutting', mash.answers >= 3, JSON.stringify(mash));
  check('cuts past a full string glance off', mash.lateCuts > 3 && mash.late < mash.early * 0.5, JSON.stringify(mash));
  const read = await bout(4);
  check('a string and a step out is never answered, and keeps full damage', read.answers <= 1 && read.lateCuts === 0, JSON.stringify(read));
  check('no errors', !g.errors.length, g.errors.slice(0, 2).join(' | '));
} catch (e) { check('run completed', false, String(e).slice(0, 400)); } finally { await g.close(); }
process.exit(failed ? 1 : 0);
