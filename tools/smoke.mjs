// Plays the built game in headless Chrome and checks the basics. Run: npm run build && npm test
import { open } from './harness.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const g = await open({ seed: 777 });
try {
  const closeTalk = () => g.js(async () => { for (let i = 0; i < 40 && game.ctx.ui.screen === 'dialogue'; i++) { document.querySelector('[data-choice], #talk')?.click(); await new Promise((r) => setTimeout(r, 60)); } });
  await g.wait(800); await closeTalk();
  // A flat pad away from protected places keeps the checks independent of terrain.
  const at = await g.js(() => { const w = game.ctx.world.gen; for (let r = 60; r < 400; r += 12) for (let k = 0; k < 16; k++) { const x = Math.round(Math.cos(k) * r), z = Math.round(Math.sin(k) * r), c = w.column(x, z); if (c.h > 52 && c.h < 75 && !w.structures.near(x, z, 20).length) return [x, z]; } });
  await g.goto(...at);
  await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), cells = [];
    for (let i = -9; i <= 9; i++) for (let k = -9; k <= 9; k++) { cells.push([x + i, y - 1, z + k, 3]); for (let j = 0; j < 8; j++) cells.push([x + i, y + j, z + k, 0]); }
    c.world.setMany(cells); c.player.pos.set(x + 0.5, y, z + 0.5); c.player.yaw = 0; c.player.pitch = 0;
    for (const a of [...c.actors.list]) c.actors.remove(a);
  });
  await g.wait(500);
  const pos = () => g.js(() => game.ctx.player.pos.toArray()), gap = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);
  const a = await pos();
  await g.key('KeyW', 600);
  const b = await pos();
  check('walking', gap(a, b) > 1, gap(a, b).toFixed(2));
  await g.wait(400);
  await g.key('ShiftLeft', 60); await g.wait(600);
  const d = await pos();
  check('dodge moves', gap(b, d) > 1, gap(b, d).toFixed(2));

  const fight = await g.js(async () => {
    const c = game.ctx, V = c.player.pos.constructor, at = c.player.pos.clone().add(new V(-Math.sin(c.player.yaw) * 2, 0, -Math.cos(c.player.yaw) * 2));
    c.rpg.select(c.rpg.slots.findIndex((s) => s && c.rpg.items.get(s.id).kind === 'weapon'));
    const e = c.actors.spawn('husk', at), start = e.hp;
    for (let i = 0; i < 12 && e.alive; i++) { c.combat.attack(true); await new Promise((r) => setTimeout(r, 60)); c.combat.attack(false); await new Promise((r) => setTimeout(r, 420)); }
    return { start, end: e.hp, alive: e.alive };
  });
  check('sword kills an enemy', fight.end < fight.start && !fight.alive, JSON.stringify(fight));

  const cast = await g.js(async () => {
    const c = game.ctx; c.combat.dread = 100;
    // Pressed while the finishing move of the last fight may still be playing: it must wait its turn, not vanish.
    let n = 0; c.events.on('cast', () => n++);
    c.rites.press(0); await new Promise((r) => setTimeout(r, 300)); c.rites.release(0); await new Promise((r) => setTimeout(r, 1500));
    return n;
  });
  check('a rite can be cast', cast >= 1);
  const hole = await g.js(() => {
    const c = game.ctx, p = c.player.pos, x = Math.floor(p.x) + 5, y = Math.floor(p.y) - 1, z = Math.floor(p.z), V = p.constructor;
    const before = c.world.get(x, y, z); c.crater(new V(x + 0.5, y, z + 0.5), 3); return [before, c.world.get(x, y, z)];
  });
  check('craters destroy terrain', hole[0] > 0 && hole[1] === 0, String(hole));
  check('systems save and restore', await g.js(() => {
    const c = game.ctx, all = { rpg: c.rpg, rites: c.rites, combat: c.combat, story: c.story };
    for (const s of Object.values(all)) s.restore(structuredClone(s.serialize()));
    return true;
  }));
  await closeTalk();
  await g.shot('smoke');
  const fps = await g.js(async () => { await new Promise((r) => setTimeout(r, 1200)); return game.frameRate; });
  check('runs smoothly', fps >= 50, `${fps} fps`);
} catch (e) { check('run completed', false, String(e)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 4).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);
