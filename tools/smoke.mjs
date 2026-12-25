// Plays the built game in headless Chrome and checks the basics. Run: npm run build && npm test
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';

mkdirSync('.shots', { recursive: true });
const server = await preview({ preview: { port: 4199, strictPort: false } });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 600)); });
page.on('pageerror', (e) => errors.push(String(e)));

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };
const shot = (n) => page.screenshot({ path: `.shots/${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const pos = () => page.evaluate(() => game.player.pos.toArray());
const ready = () => page.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 30000 });

try {
  await page.goto(url);
  const t0 = Date.now();
  // A fixed seed keeps runs comparable.
  await page.waitForFunction(() => window.game?.world);
  await page.click('[data-open=new]');
  await page.fill('#seed', '12345');
  await page.click('#create');
  await ready();
  check('world builds', true, `${Date.now() - t0} ms`);
  await wait(2500);
  await shot('1-title');

  await page.click('#play');
  await wait(1200);
  check('mouse captured', await page.evaluate(() => game.input.locked));
  await shot('2-spawn');

  // Clear a flat test pad so the remaining checks do not depend on terrain.
  await page.evaluate(() => {
    const p = game.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z);
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      game.world.set(x + dx, y - 1, z + dz, 3);
      for (let dy = 0; dy < 6; dy++) game.world.set(x + dx, y + dy, z + dz, 0);
    }
    p.set(x + 0.5, y, z + 0.5); game.player.vel.set(0, 0, 0); game.player.yaw = 0; game.player.pitch = -0.9;
  });
  await wait(500);
  const a = await pos();
  await page.keyboard.down('KeyW'); await wait(600);
  await page.keyboard.up('KeyW');
  const b = await pos();
  check('walking moves the player', Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.8, `${Math.hypot(b[0] - a[0], b[2] - a[2]).toFixed(2)} blocks`);

  const ground = (await pos())[1];
  await page.keyboard.down('Space');
  let peak = 0;
  for (let i = 0; i < 25; i++) { await wait(16); peak = Math.max(peak, (await pos())[1] - ground); }
  await page.keyboard.up('Space');
  await wait(700);
  check('jump clears one block', peak > 1.05 && peak < 1.45, peak.toFixed(2));
  check('lands back on the ground', Math.abs((await pos())[1] - ground) < 0.01);

  const target = await page.evaluate(() => { const h = game.hit; return h && [h.x, h.y, h.z, h.id]; });
  check('aims at a block', !!target, String(target));
  await page.mouse.down(); await wait(750); await page.mouse.up();
  check('breaks a block', (await page.evaluate(([x, y, z]) => game.world.get(x, y, z), target)) === 0);
  await wait(200);
  const before = await page.evaluate(() => game.world.edits.size && [...game.world.edits.values()].reduce((s, e) => s + [...e.values()].filter((v) => v === 27).length, 0));
  await page.mouse.click(640, 360, { button: 'right' });
  await wait(200);
  const after = await page.evaluate(() => [...game.world.edits.values()].reduce((s, e) => s + [...e.values()].filter((v) => v === 27).length, 0));
  check('places a block', after === before + 1);
  await shot('3-build');

  // Sand should fall, and water should spread but stay within seven blocks.
  const sim = await page.evaluate(async () => {
    const p = game.player.pos, x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z), w = game.world;
    w.set(x + 3, y + 4, z + 3, 5);
    w.set(x - 3, y, z - 3, 36);
    await new Promise((r) => setTimeout(r, 1500));
    return { sand: w.get(x + 3, y, z + 3), left: w.get(x + 3, y + 4, z + 3), flow: w.get(x - 1, y, z - 3) };
  });
  check('sand falls', sim.sand === 5 && sim.left === 0, JSON.stringify(sim));
  check('water flows', sim.flow >= 37 && sim.flow <= 43);

  await page.keyboard.press('KeyE'); await wait(300);
  await shot('4-inventory');
  check('inventory opens', (await page.evaluate(() => game.screen)) === 'inventory');
  await page.keyboard.press('KeyE'); await wait(400);

  await page.evaluate(() => game.save());
  await page.evaluate(() => { game.player.pitch = 0; });
  const saved = await pos();
  await page.reload();
  await page.waitForFunction(() => window.game?.world);
  await ready();
  const back = await pos();
  check('save survives a reload', Math.hypot(...saved.map((v, i) => v - back[i])) < 0.5
    && (await page.evaluate(([x, y, z]) => game.world.get(x, y, z) !== undefined && game.world.edits.size > 0, target)));
} catch (e) {
  check('run completed', false, String(e));
  await shot('error').catch(() => {});
}
check('no console errors', errors.length === 0, [...new Set(errors)].slice(0, 4).join('\n'));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
