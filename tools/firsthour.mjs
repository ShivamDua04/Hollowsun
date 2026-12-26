// The first half hour of a new Normal world, played the way a beginner would and recorded: every card, tip, subtitle,
// banner, toast and line of talk, with the game time it appeared. Then checks that new ideas arrive one at a time,
// each after the thing it depends on, and that the story and the crafting explain themselves.
// Run after `npm run build`: node tools/firsthour.mjs   (--shots for pictures in .shots/, --log for the whole timeline)
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const pictures = process.argv.includes('--shots'), print = process.argv.includes('--log');
const g = await open({ seed: 777, width: 1280, height: 720, skipTalk: false });
const shots = [];
const shot = async (n) => { if (!pictures) return; shots.push(n); await g.shot(`fh-${String(shots.length).padStart(2, '0')}-${n}`); };
let out = { log: [] };
try {
  await g.js(() => {
    const c = game.ctx, ui = c.ui; window.log = []; window.press = -1;
    const rec = (kind, text) => { if (text) log.push([+c.time.toFixed(1), kind, String(text).replace(/\s+/g, ' ').trim(), c.combat.inCombat]); };
    window.mark = (text) => rec('---', text);
    const dlg = ui.dialogue.bind(ui); ui.dialogue = (lines, done, o) => { for (const l of lines) rec('talk', `${l.who ? l.who + ': ' : ''}${l.text}${l.choices ? ' [' + l.choices.join(' | ') + ']' : ''}`); return dlg(lines, done, o); };
    const cue = ui.cue.bind(ui); ui.cue = (k) => { cue(k); if (k === 'parry') press = 0.25; };
    const seen = { card: '', sub: '', banner: '', lesson: '', prompt: '', quest: '' }, toasts = new Set();
    const q = (s) => document.querySelector(s);
    window.watch = () => {
      const card = q('#notices .card.on'), sub = q('#subtitle.on'), ban = q('#banner.on'), les = q('.lesson.on'), pr = q('.prompt.on'), qu = q('.objective');
      const pairs = [['card', card], ['sub', sub], ['banner', ban], ['lesson', les], ['prompt', pr], ['quest', qu]];
      for (const [k, e] of pairs) { const t = e ? e.textContent : ''; if (t !== seen[k]) { seen[k] = t; if (t) rec(k, t); } }
      for (const e of document.querySelectorAll('#toast .note')) if (!toasts.has(e)) { toasts.add(e); rec('toast', e.textContent); }
      if (!seen.back && c.flags.has('home:back')) { seen.back = true; rec('flag', 'home:back'); }
    };
    window.inp = { forward: 0, strafe: 0 }; const up = c.player.update; c.player.update = function (dt, i) { return up.call(this, dt, { ...i, ...inp }); };
    // Anything that opens on its own, such as a meeting at a lantern, is read through, as a player would.
    window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(1 / 60); game.tick(1 / 60, 1 / 60); if (i % 6 === 0) watch(); if (i % 120 === 119) { await new Promise((r) => setTimeout(r, 0)); if (c.ui.screen === 'dialogue') await talk(); else if (c.ui.screen !== 'play') c.ui.show('play'); } } };
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team === 'hollow') c.actors.remove(a); };
    window.talk = async (pick) => { for (let i = 0; i < 400 && c.ui.screen === 'dialogue'; i++) { const o = [...document.querySelectorAll('[data-choice]')]; if (o.length) { const t = o.map((e) => e.textContent); rec('choose', t.join(' | ')); (o[t.findIndex((x) => pick?.test(x))] ?? o[0]).click(); } else document.querySelector('#talk')?.click(); await new Promise((r) => setTimeout(r, 12)); } watch(); };
    /** Fights whatever is near the way a careful beginner does: cut, step out, parry on the flash. */
    window.fight = (dt) => {
      const e = c.actors.hostiles('player', c.player.pos, 30)[0], d = e ? e.pos.distanceTo(c.player.pos) : 99;
      if (e) c.player.yaw = Math.atan2(-(e.pos.x - c.player.pos.x), -(e.pos.z - c.player.pos.z));
      inp.forward = e && d > 1.9 ? 1 : 0;
      if (press >= 0 && (press -= dt) < 0) { c.combat.guard(true); fight.hold = 0.3; }
      if (fight.hold > 0 && (fight.hold -= dt) <= 0) c.combat.guard(false);
      if (c.interactables.has('execute')) c.interactables.get('execute').use();
      if (c.combat.hp < c.combat.maxHp * 0.4) game.key('KeyZ');
      if ((fight.swing -= dt) > 0 || fight.hold > 0) return;
      if (e && d < 2.8) { fight.swing = 0.42; c.combat.attack(true); c.combat.attack(false); }
    };
    fight.swing = 0; fight.hold = 0;
    /** Walks in a slow circle, for time spent on the road. */
    window.wander = (dt) => { inp.forward = 1; c.player.yaw += dt * 0.25; if (c.actors.hostiles('player', c.player.pos, 12).length) fight(dt); };
    window.spawn = (kind, n, tier = 1) => { const p = c.player.pos; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, x = p.x + Math.cos(a) * 9, z = p.z + Math.sin(a) * 9; c.actors.spawn(kind, new p.constructor(x, c.world.topSolid(Math.floor(x), Math.floor(z)) + 1, z), { tier }); } };
  });
  // The grave scene.
  await g.js(() => mark('opening'));
  await g.js(() => talk());
  await shot('risen');
  // Lessons, played as in tools/lessons.mjs.
  const lessons = await g.js(async () => {
    const c = game.ctx; let hold = 0, swing = 0;
    for (let n = 0; n < 400 && (!c.story.lesson || !c.story.lesson.learned); n++) {
      await step(0.5, (dt) => {
        const id = c.story.lesson?.id; if (!id) return;
        if (c.story.lesson.done >= c.story.lesson.goal) { inp.forward = 0; return; }
        const e = c.actors.hostiles('player', c.player.pos, 30)[0], d = e ? e.pos.distanceTo(c.player.pos) : 99;
        if (e) c.player.yaw = Math.atan2(-(e.pos.x - c.player.pos.x), -(e.pos.z - c.player.pos.z));
        inp.forward = id === 'walk' || (e && d > (id === 'guard' ? 3 : 1.9)) ? 1 : 0;
        if (press >= 0 && (press -= dt) < 0) { if (id === 'dodge') c.combat.dodge(); else if (id === 'guard' || id === 'finish') { c.combat.guard(true); hold = 0.3; } }
        if (hold > 0 && (hold -= dt) <= 0) { c.combat.guard(false); c.combat.attack(false); }
        if ((swing -= dt) > 0 || hold > 0) return;
        if (id === 'cut' && d < 2.8) { swing = 0.4; c.combat.attack(true); c.combat.attack(false); }
        if (id === 'heavy' && d < 3) { swing = 2; hold = 1.1; c.combat.attack(true); }
        if (id === 'finish' && c.interactables.has('execute')) { swing = 1; c.interactables.get('execute').use(); }
        if (id === 'heal') { swing = 1; game.key('KeyZ'); }
        if (id === 'rite') { swing = 1; c.rites.press(0); c.rites.release(0); }
      });
      if (c.ui.screen === 'dialogue') await talk(/Show me/);
    }
    inp.forward = 0; return c.time;
  });
  await shot('lessons-done');
  // Walk to the light.
  await g.js(async () => { mark('walk to the lantern'); const c = game.ctx, h = c.story.home; for (let i = 0; i < 90 && c.story.lesson; i++) { await step(0.5, (dt) => { c.player.yaw = Math.atan2(-(h.x - c.player.pos.x), -(h.z - c.player.pos.z)); inp.forward = 1; if (c.actors.hostiles('player', c.player.pos, 8).length) fight(dt); }); if (c.ui.screen === 'dialogue') await talk(/Show me/); } inp.forward = 0; await step(3); });
  await shot('arrived');
  // Everybody, Maren first.
  for (const who of ['maren', 'tomo', 'brother-ash']) {
    await g.js(async (who) => { const c = game.ctx, s = c.story; mark(`talk to ${who}`); calm(); const at = s.people.where(who); if (at) c.player.pos.set(at.x + 1.5, at.y, at.z + 1.5); await step(1); c.interactables.get(`npc:${who}`)?.use(); await step(0.1); await talk(); await step(12); }, who);
  }
  await shot('after-talks');
  // Forge.
  await g.js(async () => { const c = game.ctx; mark('forge +1'); const at = c.story.people.where('maren'); c.player.pos.set(at.x + 1.5, at.y, at.z + 1.5); await step(1); c.interactables.get('npc:maren').use(); await step(0.1); await talk(/forge/); await step(0.1); });
  await shot('forge');
  await g.js(async () => { const c = game.ctx; c.rpg.upgradeWeapon(c.rpg.slots.findIndex((x) => x?.id === 'gravebrand')); c.ui.closePanel?.(); game.ctx.ui.show('play'); await step(12); });
  // Skill point.
  await g.js(async () => { const c = game.ctx; mark('skills'); c.ui.open('skills'); });
  await shot('skills');
  await g.js(async () => { const c = game.ctx; c.rpg.learnSkill('body-vigor'); c.ui.show('play'); await step(12); });
  // The road to the first lantern: two minutes of walking with a few of the dead.
  const lamp = await g.js(() => { const c = game.ctx, h = c.story.home; const s = c.sites(h.x, h.z, 700).find((v) => v.kind === 'shrine'); return [s.x, s.z]; });
  await g.js(async () => { mark('road'); for (let i = 0; i < 4; i++) { spawn('husk', 2); await step(30, wander); } inp.forward = 0; });
  await g.goto(lamp[0] + 3, lamp[1] + 3);
  await g.js(async () => { const c = game.ctx; mark('first lantern'); calm(); let k; for (let i = 0; i < 8 && !k; i++) { await step(1); k = [...c.interactables.values()].find((x) => /lantern/i.test(x.prompt) && x.pos.distanceTo(c.player.pos) < 12); } log.push([c.time, 'state', k ? k.prompt : 'no lantern']); k?.use(); await step(1); if (c.ui.screen === 'dialogue') await talk(); for (let i = 0; i < 6; i++) { await step(5); if (c.ui.screen === 'dialogue') await talk(); } });
  await shot('lantern-lit');
  await g.js(async () => { const c = game.ctx; mark('try the chain'); for (let i = 0; i < 4; i++) { await step(6); } const ch = c.combat.chain; c.player.pitch = 0.3; ch.press(); await step(0.1); ch.release(); await step(10); });
  await shot('chain');
  // Hunting for iron and levels: a few skirmishes, a wolf pack, a chest.
  await g.js(async () => { const c = game.ctx; mark('gather'); for (let i = 0; i < 8; i++) { spawn(i % 3 === 2 ? 'mournwolf' : 'husk', 2 + (i % 2)); await step(25, (dt) => { if (c.actors.hostiles('player', c.player.pos, 30).length) fight(dt); else wander(dt); }); if (c.ui.screen === 'dialogue') await talk(); } inp.forward = 0; });
  await shot('gathered');
  // Home, to craft and forge.
  await g.js(async () => { const c = game.ctx; mark('level up to 4, out on the road'); log.push([c.time, 'state', `level ${c.rpg.level} xp ${c.rpg.xp}`]); while (c.rpg.level < 4) { c.rpg.addXp(100); await step(20, wander); } await step(10); for (const sk of c.rpg.skills) if (c.rpg.skillPoints && !sk.needs) c.rpg.learnSkill(sk.id); await step(10); if (c.ui.screen === 'dialogue') await talk(); });
  await g.js(async () => { const c = game.ctx, s = c.story; mark('back home'); inp.forward = 0; for (const a of [...c.actors.list]) if (a.team === 'hollow') c.actors.remove(a); const h = s.home; c.player.pos.set(h.x + 3, c.world.topSolid(Math.floor(h.x + 3), Math.floor(h.z + 3)) + 1, h.z + 3); await step(30); });
  await g.js(() => { mark('open the bag'); game.ctx.ui.open('inventory'); });
  await shot('bag');
  out.bag = await g.js(() => { const rows = [...document.querySelectorAll('#panel .recipe')]; return { rows: rows.length, said: rows.filter((r) => r.querySelector('p.for')?.textContent.length > 5).length, shelf: [...document.querySelectorAll('#panel h5.shelf')].map((h) => h.textContent), first: rows[0]?.querySelector('h4')?.textContent, missing: rows.filter((r) => r.classList.contains('off')).every((r) => /Missing/.test(r.querySelector('p.missing')?.textContent ?? '')) }; });
  await g.js(() => { const c = game.ctx; c.ui.open('journal'); [...document.querySelectorAll('#panel button')].find((b) => /Look it up/.test(b.textContent)).click(); });
  await shot('everything');
  await g.js(() => { const i = document.querySelector('#panel input[type=text]'); i.value = 'tonic'; i.dispatchEvent(new Event('input')); });
  await shot('everything-tonic');
  out.index = await g.js(() => { const all = [...document.querySelectorAll('#panel .everything .thing')]; return { rows: all.length, shown: all.filter((r) => !r.hidden).length, names: all.filter((r) => !r.hidden).map((r) => r.querySelector('h4').textContent).join() }; });
  await g.js(async () => { const c = game.ctx; c.ui.show('play'); await step(1); const at = c.story.people.where('maren'); c.player.pos.set(at.x + 1.5, at.y, at.z + 1.5); await step(1); c.interactables.get('npc:maren').use(); await step(0.1); await talk(/forge/); });
  await shot('forge2');
  await g.js(async () => { const c = game.ctx; mark('forge +2'); const s = c.rpg.slots.findIndex((x) => x?.id === 'gravebrand'); log.push([c.time, 'state', `ash ${c.rpg.ash} iron ${c.rpg.count('hollow-iron')} level ${c.rpg.level} cost ${JSON.stringify(c.rpg.upgradeCost(s))}`]); if (!c.rpg.upgradeWeapon(s)) { c.rpg.ash += 400; c.rpg.give('hollow-iron', 6); c.rpg.upgradeWeapon(s); log.push([c.time, 'state', 'given ash/iron to forge +2']); } c.ui.show('play'); await step(8); mark('the walk out'); await step(50, wander); });
  // To Kagerou.
  const ks = await g.js(() => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-kagerou'); return [s.x, s.z, s.y, s.radius]; });
  await g.js(() => { inp.forward = 0; });
  await g.goto(ks[0], ks[1] + ks[3] + 52);
  await g.js(async (ks) => { const c = game.ctx; mark('kagerou approach'); log.push([c.time, 'state', `${Math.round(Math.hypot(c.player.pos.x - ks[0], c.player.pos.z - ks[1]) - ks[3])} past the edge, ${c.story.trackedQuest?.id}`]); for (let i = 0; i < 10; i++) { c.player.pos.z -= 2; c.player.pos.y = c.world.topSolid(Math.floor(c.player.pos.x), Math.floor(c.player.pos.z)) + 1; await step(1); if (c.ui.screen !== 'play') { log.push([c.time, 'state', c.ui.screen]); await talk(); c.ui.show('play'); } } await step(14); log.push([c.time, 'state', `approach ${c.flags.has('approach:kagerou')} at ${Math.round(Math.hypot(c.player.pos.x - ks[0], c.player.pos.z - ks[1]) - ks[3])} duel ${c.story.duel} lesson ${!!c.story.lesson} screen ${c.ui.screen} pos ${c.player.pos.toArray().map(Math.round)}`]); }, ks);
  await shot('kagerou');
  Object.assign(out, await g.js(() => ({ log, home: [...game.ctx.flags].includes('home:back'), level: game.ctx.rpg.level })));
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 900)); }
await g.close();

const log = out.log, at = (k, re) => log.find((e) => e[1] === k && re.test(e[2]))?.[0] ?? -1, said = (re) => log.some((e) => (e[1] === 'sub' || e[1] === 'talk') && re.test(e[2]));
if (print) for (const [t, k, x, f] of log) console.log(`${String(Math.floor(t / 60)).padStart(2)}:${String(Math.round(t % 60)).padStart(2, '0')} ${f ? 'x' : ' '} ${k.padEnd(7)} ${x.slice(0, 180)}`);
const road = at('---', /walk to the lantern/), lessons = log.filter((e) => e[0] < road && e[1] !== '---');
check('the lessons are left alone: no cards while they run', road > 0 && !lessons.some((e) => e[1] === 'card'), lessons.filter((e) => e[1] === 'card').map((e) => e[2]).join(' / '));
check('every lesson line is heard, none cut off', [/black thing up there was the sun/, /dead do not stay down/, /cannot dodge until it lands/, /Four cuts, then step out/, /white spark/, /low bell/, /lend you something of mine/].every(said));
check('the story is told: who you are, Vey, the Sovereigns, why Kagerou first', [/your name on it/, /Vey\./, /piece of the sun/, /Cut one open/, /start with the swordsman, Kagerou/, /only one of them who fights fair/].every(said));
// After the lessons: what counts as a new idea, apart from the moment-to-moment fight calls.
const urgent = /Finish them now|^ZDrink|That is not a sword/;
const ideas = log.filter((e) => e[0] >= road && (e[1] === 'card' || (e[1] === 'lesson' && !e[2].startsWith('✓') && !urgent.test(e[2]))));
const close = [];
for (let i = 1; i < ideas.length; i++) { const a = ideas[i - 1], b = ideas[i]; if (b[1] === 'lesson' && b[0] - a[0] < (a[1] === 'card' ? 6 : 15)) close.push(`${a[0]} ${a[2].slice(0, 30)} -> ${b[0]} ${b[2].slice(0, 30)}`); }
// Cards come one by one by themselves. A level-up card may still land just after a tip: the world does not wait.
check('one thing at a time: a tip waits 6 s after a card and 15 s after another tip', !close.length, close.slice(0, 4).join(' | '));
// Cards about what was just done ("Done") are a reply, not a new idea.
const fresh = ideas.filter((e) => !/^Done/.test(e[2])), inMinute = (e) => fresh.filter((x) => x[0] >= e[0] && x[0] < e[0] + 60).length;
const minute = Math.max(0, ...fresh.map(inMinute));
check('at most four new ideas in any minute', minute <= 4, `${minute} from ${fresh.find((e) => inMinute(e) === minute)?.[0]}`);
const tip = (re) => at('lesson', re), card = (re) => at('card', re);
check('the chain is handed over before it is taught', card(/Grave Chain/) > 0 && [/Throw the chain/, /Hook a small one/, /While swinging/].every((re) => tip(re) < 0 || tip(re) > card(/Grave Chain/)), `${card(/Grave Chain/)} ${tip(/Throw the chain/)} ${tip(/Hook a small one/)}`);
check('a weapon art is announced before it is suggested', card(/Weapon art learned/) > 0 && (tip(/Hold guard and click/) < 0 || tip(/Hold guard and click/) > card(/Weapon art learned/)), `${card(/Weapon art learned/)} ${tip(/Hold guard and click/)}`);
check('no reaction hints with only one rite ever cast', !ideas.some((e) => /Try (fire|lightning|frost)|Fire, then lightning/.test(e[2])));
check('homes come up after the first trip back', out.home && at('flag', /home:back/) > card(/Light a road lantern/) && tip(/hearth/i) > at('flag', /home:back/), `${at('flag', /home:back/)} ${tip(/hearth/i)}`);
const mats = log.filter((e) => e[1] === 'card' && /^New material/.test(e[2]));
check('new materials are explained one at a time, never in a fight', mats.length >= 3 && !mats.some((e) => e[3]) && mats.every((e, i) => !i || e[0] - mats[i - 1][0] >= 15), mats.map((e) => e[0]).join(' '));
check('every recipe says what it is for, and what is missing', out.bag && out.bag.rows > 10 && out.bag.said === out.bag.rows && out.bag.missing, JSON.stringify(out.bag));
check('the hearth is on the Needed now shelf once home matters', out.bag?.shelf[0] === 'Needed now' && /Hearth/.test(out.bag.first), JSON.stringify(out.bag?.shelf));
check('the handbook has everything, and finds it', out.index && out.index.rows > 150 && out.index.shown >= 1 && out.index.shown < 6 && /Crimson Tonic/.test(out.index.names), JSON.stringify(out.index));
check('Kagerou says what a fair fight is', card(/A fair fight|not ready/) > 0 && /level 4/.test(log.find((e) => e[1] === 'card' && /Kagerou/.test(e[2]) && /level/.test(e[2]))?.[2] ?? ''));
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
process.exit(failed ? 1 : 0);
