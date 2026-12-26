// Opens the built game in headless Chrome for tests and screenshots.
//   const g = await open({ seed: 777 });       // starts in story mode, no menu, no saving
//   await g.js(() => game.ctx.combat.hp);       // run code in the page
//   await g.shot('name');                       // writes .shots/name.png
//   const g = await open({ skipTalk: false }); // keeps the opening scene on screen
//   await g.close();                            // always close, browsers are heavy
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';

export async function open({ seed = 777, mode = 'story', query = '', width = 1280, height = 720, scale = 1, auto = true, skipTalk = true } = {}) {
  mkdirSync('.shots', { recursive: true });
  const server = await preview({ preview: { port: 20000 + Math.floor(Math.random() * 20000), strictPort: false } });
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  const errors = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 900)); });
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 900)));
  const url = server.resolvedUrls.local[0];
  await page.goto(`${url}?${auto ? 'auto&' : ''}seed=${seed}&mode=${mode}${query ? '&' + query : ''}`);
  const g = {
    page, errors, url,
    js: (fn, arg) => page.evaluate(fn, arg),
    wait: (ms) => page.waitForTimeout(ms),
    shot: (n) => page.screenshot({ path: `.shots/${n}.png` }),
    key: async (k, ms = 60) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); },
    /** Moves the player and waits for the terrain there. */
    goto: async (x, z, y) => {
      await page.evaluate(([x, z, y]) => { const p = game.ctx.player; p.pos.set(x + 0.5, y ?? 120, z + 0.5); p.vel.set(0, 0, 0); }, [x, z, y]);
      await page.waitForFunction(([x, z]) => game.ctx.world.progress(x, z, 4) >= 1, [x, z], { timeout: 25000 });
      if (y === undefined) await page.evaluate(() => { const p = game.ctx.player.pos; p.y = game.ctx.world.topSolid(Math.floor(p.x), Math.floor(p.z)) + 1; });
      await page.waitForTimeout(400);
    },
    /** Clicks through any open dialogue, which pauses the game. */
    closeTalk: () => page.evaluate(async () => { for (let i = 0; i < 60 && game.ctx.ui.screen === 'dialogue'; i++) { document.querySelector('[data-choice], #talk')?.click(); await new Promise((r) => setTimeout(r, 60)); } }),
    close: async () => { await browser.close(); await server.close(); },
  };
  if (auto) {
    try { await page.waitForFunction(() => window.game?.ctx?.ui && window.game.ctx.ui.screen !== 'title', null, { timeout: 25000 }); } catch (e) { console.log('Did not start:', errors.join('\n')); await g.close(); throw e; }
    await g.wait(500);
    if (skipTalk) { await g.wait(300); await g.closeTalk(); }
  }
  return g;
}
