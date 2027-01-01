// What people see who open the link on a phone, or in a browser without 3D graphics. Run: npm run build && node tools/visitors.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail)}`); if (!ok) failed++; };
const server = await preview({ preview: { port: 20000 + Math.floor(Math.random() * 20000), strictPort: false } });
async function visit(args, context) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  try {
    const page = await (await browser.newContext(context)).newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => !document.getElementById('play').disabled || document.getElementById('play').hidden, null, { timeout: 30000 }).catch(() => {});
    return await page.evaluate(() => ({ tagline: document.getElementById('tagline').textContent, begin: !document.getElementById('play').disabled, hidden: document.getElementById('play').hidden }));
  } finally { await browser.close(); }
}
const gpu = [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist'];
const [computer, phone, flat] = await Promise.all([
  visit(gpu, { viewport: { width: 1280, height: 720 } }),
  visit(gpu, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }),
  visit(['--disable-gpu', '--disable-3d-apis', '--disable-software-rasterizer'], { viewport: { width: 1280, height: 720 } }),
]);
check('a computer gets the game and its tagline', computer.begin && !/Needs|could not/.test(computer.tagline), computer);
check('a phone is told what the game needs', phone.begin && /keyboard or controller/.test(phone.tagline), phone);
check('without 3D graphics it says so instead of loading forever', flat.hidden && /could not start/.test(flat.tagline), flat);
await server.close();
process.exit(failed ? 1 : 0);
