// Garbs in play: getting them, wearing them, every effect against a real enemy, the bag, the forge looks, and saving.
// Add --shots to also write pictures of the bag and the handbook page to .shots/.
import { open } from './harness.mjs';
let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const shots = process.argv.includes('--shots');
const g = await open({ seed: 777, width: 1280, height: 720 });
try {
  await g.wait(800); await g.closeTalk();
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic, null, { timeout: 10000 });
  // A flat pad away from protected places, as in smoke.mjs.
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 20).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -9; i <= 9; i++) for (let k = -9; k <= 9; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 8; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); p.set(x + 0.5, y, z + 0.5);
  });
  await g.js(async () => {
    const c = game.ctx; window.cards = [];
    window.step = async (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(); game.tick(1 / 60, 1 / 60); if (i % 60 === 59) await new Promise((r) => setTimeout(r, 0)); } };
    const notice = c.ui.notice.bind(c.ui); c.ui.notice = (n) => { cards.push(`${n.kind}: ${n.title}`); notice(n); };
    // The lessons and wandering enemies would get in the way of counting hits.
    const spawn = c.actors.spawn.bind(c.actors); window.clear = () => { for (const a of [...c.actors.list]) if (a.team === 'hollow') c.actors.remove(a); };
    c.actors.spawn = (kind, ...rest) => (window.allow ? spawn(kind, ...rest) : null);
    clear(); await step(1);
    window.home = c.player.pos.clone();
    /** A foe that stands still in front of the player and writes down every blow it takes. */
    window.foe = async (away = 1.8, side = 0) => {
      const at = home.clone(); at.x += side; at.z -= away;
      allow = true; const e = spawn('husk', at); allow = false;
      e.log = []; e.hp = e.maxHp = 1e6; e.update = () => { e.pos.copy(at); };
      const take = e.takeDamage.bind(e); e.takeDamage = (d) => { e.log.push({ kind: d.kind, element: d.element, amount: d.amount }); return take(d); };
      return e;
    };
    window.fresh = async (id) => {
      clear(); c.combat.guard(false); c.player.pos.copy(home); c.player.vel.set(0, 0, 0); c.player.yaw = 0; c.player.pitch = 0; c.combat.hp = c.combat.maxHp; c.combat.dread = c.combat.maxDread; c.combat.stamina = c.combat.maxStamina;
      if (c.rpg.garb !== id && !c.rpg.equipGarb(id)) throw new Error(`cannot wear ${id}`);
      await step(1.2); c.player.pos.copy(home); c.player.yaw = 0;
    };
    window.tap = () => { c.combat.attack(true); c.combat.attack(false); };
    window.extra = (e, element) => e.log.filter((d) => d.kind === 'dot' && (!element || d.element === element)).length;
    window.blow = (source, more) => c.combat.actor.takeDamage({ amount: 12, element: 'steel', source, kind: 'melee', poise: 60, ...more });
    window.heavy = async (during) => { c.combat.attack(true); await step(0.7); during?.(); await step(0.05); c.combat.attack(false); await step(1.2); };
  });
  const kinds = await g.js(() => game.ctx.actors.kinds());
  if (!kinds.includes('husk')) console.log('kinds:', kinds.join());

  const got = await g.js(async () => {
    const { rpg } = game.ctx, out = { start: rpg.garb };
    for (const [id, n] of [['beast-sinew', 20], ['spirit-thread', 80], ['bone-shard', 60], ['blood-amber', 20], ['storm-glass', 20], ['ember-core', 20], ['hollow-iron', 40], ['cinder', 40], ['frost-tear', 20], ['void-silk', 20], ['sun-splinter', 4]]) rpg.give(id, n, true);
    out.pelt = rpg.craft('wolf-pelt'); rpg.give('crow-mantle'); rpg.give('penitent-plate');
    out.locked = !rpg.craft('storm-train');
    for (const id of ['haori-scrap', 'veil-train', 'saints-plate', 'choir-button', 'empty-sleeve']) rpg.give(id);
    out.made = ['crimson-haori', 'storm-train', 'furnace-habit', 'pale-tailcoat', 'empty-robe'].map((id) => rpg.craft(id));
    out.all = rpg.garbs.size; return out;
  });
  check('every garb can be got', got.start === 'grave-coat' && got.pelt && got.locked && got.made.every(Boolean) && got.all === 9, JSON.stringify(got));
  await g.js(() => step(1)); await g.closeTalk();
  check('the game is running', await g.js(() => game.ctx.ui.screen === 'play' && !game.ctx.cam.inCinematic), await g.js(() => game.ctx.ui.screen));

  const fx = {};
  const act = async (name, ok, fn) => { fx[name] = await g.js(fn); check(name, ok(fx[name]), JSON.stringify(fx[name])); };
  await act('grave coat: a flask throws them back', (r) => r.hit >= 1 && r.bare === 0, async () => {
    const c = game.ctx; await fresh('grave-coat'); c.rpg.refillFlasks?.(); c.combat.hp = 30; const e = await foe(); game.key('KeyZ'); await step(1.6);
    const hit = extra(e, 'steel'); await fresh('wolf-pelt'); c.combat.hp = 30; const b = await foe(); game.key('KeyZ'); await step(1.6); return { hit, bare: extra(b, 'steel') };
  });
  await act('mourner’s pelt: three claws out of a dodge', (r) => r.claws === 3 && r.plain === 0, async () => {
    const c = game.ctx; await fresh('wolf-pelt'); const p = await foe(); tap(); await step(0.8); const plain = extra(p, 'blood');
    await fresh('wolf-pelt'); const e = await foe(4.5); c.player.wish.set(0, 1); c.combat.dodge(); await step(0.2); tap(); await step(0.45); return { claws: e.log.filter((d) => d.kind === 'dot' && d.element === 'blood' && d.amount > 2).length, plain };
  });
  await act('crow mantle: four feathers from a second jump', (r) => r.one === 0 && r.hits === 4, async () => {
    const c = game.ctx; await fresh('crow-mantle'); const e = await foe(7); c.player.pressJump(); await step(0.3); const one = e.log.length; c.player.pressJump(); await step(1.8); return { one, hits: e.log.length };
  });
  await act('penitent plate: a heavy cut is not stopped', (r) => r.plate === 1 && r.coat === 0 && r.plateFelt, async () => {
    const out = {}; let heavies = 0; game.ctx.events.on('swung', (w) => { if (w.kind === 'heavy' && w.landed) heavies++; });
    for (const [k, id] of [['coat', 'grave-coat'], ['plate', 'penitent-plate']]) { await fresh(id); heavies = 0; const e = await foe(), hp = game.ctx.combat.hp; await heavy(() => blow(e, { parryable: false, poise: 200 })); out[k] = heavies; out[`${k}Felt`] = hp - game.ctx.combat.hp > 5; } return out;
  });
  await act('thousandth haori: the shadow cuts twice', (r) => r.cuts === 2, async () => {
    const c = game.ctx; await fresh('crimson-haori'); const e = await foe(); c.combat.dodge(); await step(0.05); blow(e); await step(1.5); return { cuts: extra(e, 'cleave') };
  });
  await act('unworn wedding: the third cut calls lightning', (r) => r.after2 === 0 && r.after3 === 1 && r.jump === 1, async () => {
    await fresh('storm-train'); const e = await foe(), o = await foe(5, 3); let landed = 0; const off = game.ctx.events.on('swung', (s) => { if (s.landed) landed++; });
    const cut = async (n) => { for (let i = 0; i < 12 && landed < n; i++) { tap(); await step(0.35); } };
    await cut(2); const after2 = extra(e, 'storm'); await cut(3); await step(0.2); off?.(); return { after2, after3: extra(e, 'storm'), jump: extra(o, 'storm') };
  });
  await act('furnace habit: guarded blows come back out', (r) => r.cold === 0 && r.hot === 1, async () => {
    const c = game.ctx; await fresh('furnace-habit'); let e = await foe(); await heavy(); const cold = extra(e, 'ember');
    await fresh('furnace-habit'); e = await foe(); c.combat.guard(true); await step(0.5); blow(e, { poise: 5 }); await step(0.2); c.combat.guard(false); await step(0.3); await heavy(); return { cold, hot: e.log.filter((d) => d.kind === 'dot' && d.element === 'ember' && d.amount > 4).length };
  });
  await act('conductor’s tails: three notes after a rite', (r) => r.notes === 3, async () => {
    const c = game.ctx; await fresh('pale-tailcoat'); const e = await foe(6); c.rites.press(0); c.rites.release(0); await step(2.5); return { notes: e.log.filter((d) => d.kind === 'dot' && d.element === 'frost' && d.amount > 5).length };
  });
  await act('nobody’s robe: one blow in thirty seconds finds nobody', (r) => r.early < 0 && r.ward === 0 && r.back === 1 && r.again < 0, async () => {
    const c = game.ctx, loss = async (e) => { const hp = c.combat.hp; blow(e, { parryable: false, poise: 1 }); const n = c.combat.hp - hp; await step(1); return n; };
    await fresh('empty-robe'); const e = await foe(); const early = await loss(e); await step(30); c.combat.hp = c.combat.maxHp; const ward = await loss(e), back = extra(e, 'void'), again = await loss(e); return { early, ward, back, again };
  });

  const cards = await g.js(async () => { await fresh('grave-coat'); clear(); await step(70); return cards; });
  check('garbs get their moment, after the fighting', cards.filter((c) => /garb/i.test(c)).length === 8, cards.join(' | '));
  const waits = await g.js(async () => {
    const { rpg } = game.ctx; cards.length = 0; rpg.duelling = true; rpg.give('crow-feather'); await step(3); const during = cards.length; rpg.duelling = false; await step(2); return { during, after: cards.length };
  });
  check('a duel is never interrupted by a moment', waits.during === 0 && waits.after === 1, JSON.stringify(waits));
  const heavy = await g.js(async () => {
    // Counts what an afterimage copies: the solid parts of the hero with the largest weapon. The limit is MAX_VERTICES in afterimage.ts.
    const { rpg, hero } = game.ctx; let most = 0, bones = 0; rpg.slots[0] = { id: 'mournweight', count: 1, level: 10 }; rpg.selected = 0; hero.setView(false);
    for (const id of rpg.garbs) {
      rpg.equipGarb(id); await step(0.05); let n = 0;
      hero.root.traverseVisible((o) => {
        if (o.isSkinnedMesh) bones = Math.max(bones, o.skeleton.rig.size);
        if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && o.material.side !== 1) n += o.geometry.index?.count ?? o.geometry.getAttribute('position').count;
      });
      most = Math.max(most, n);
    }
    return { most, bones };
  });
  check('no garb is too heavy for afterimages', heavy.most > 1000 && heavy.most <= 90000 && heavy.bones > 0 && heavy.bones <= 256, JSON.stringify(heavy));
  const forged = await g.js(async () => {
    const { rpg } = game.ctx, slot = 0; rpg.slots[slot] = { id: 'gravebrand', count: 1 }; rpg.selected = slot; window.cards.length = 0; rpg.slots[slot].level = 0;
    rpg.ash = 1e6; for (const m of ['hollow-iron', 'cinder', 'bone-shard', 'blood-amber', 'ember-core', 'storm-glass', 'frost-tear', 'void-silk', 'sun-splinter', 'sun-shard', 'spirit-thread', 'beast-sinew']) rpg.give(m, 600, true);
    let made = 0; for (let i = 0; i < 10; i++) if (rpg.upgradeWeapon(slot)) made++; await step(25); return { made, cards: window.cards.filter((c) => /Forged/.test(c)) };
  });
  check('+3, +6 and +10 are celebrated', forged.made === 10 && forged.cards.length === 3, JSON.stringify(forged));

  // The bag: wear one with the mouse and see the comparison.
  await g.js(() => game.ctx.ui.open('inventory')); await g.wait(500);
  const cell = g.page.locator('.garbs .slot').nth(5); await cell.click(); await g.wait(400);
  const bag = await g.js(() => ({ rites: [...document.querySelectorAll('.stats div')].find((d) => /Rites/.test(d.textContent)).textContent === `Rites${Math.round(game.ctx.rpg.stats.rite * 100)}%`, worn: game.ctx.rpg.garb, cells: document.querySelectorAll('.garbs .slot').length, info: document.querySelector('.info')?.textContent, on: document.querySelectorAll('.garbs .slot.on').length, drawn: (() => { const m = document.querySelector('.mirror'), d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n / (d.length / 4); })() }));
  check('the bag puts a garb on and shows you in it', bag.worn === 'storm-train' && bag.cells === 9 && bag.on === 1 && bag.rites && bag.drawn > 0.08 && /third cut/.test(bag.info), JSON.stringify(bag));
  if (shots) { await g.shot('bag'); await g.page.locator('.garbs .slot').nth(6).hover(); await g.wait(400); await g.shot('bag-compare'); await g.js(() => game.ctx.ui.open('journal')); await g.wait(200); await g.page.getByText('How to survive').click(); await g.page.getByText('What to wear').first().click(); await g.wait(400); await g.shot('handbook'); }
  await g.js(() => game.ctx.ui.closePanel());

  const saved = await g.js(async () => {
    const { rpg } = game.ctx, data = JSON.parse(JSON.stringify(rpg.serialize())), old = structuredClone(data);
    rpg.equipGarb('grave-coat'); rpg.restore(data); await step(0.2); const back = [rpg.garb, rpg.garbs.size];
    delete old.garb; delete old.garbs; rpg.restore(old); await step(0.2); const first = [rpg.garb, rpg.garbs.size]; rpg.restore(data); return { back, first };
  });
  check('garbs are saved, and old saves wear the burial coat', saved.back.join() === 'storm-train,9' && saved.first.join() === 'grave-coat,1', JSON.stringify(saved));
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 700)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
