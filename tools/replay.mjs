// Opens the game at the moment of a bug report (its save, position and camera) in headless Chrome and takes a picture.
//   npm run build && node tools/replay.mjs hollowsun-report-2026-12-26-20-14-03.json [picture.png]
// Prints what the report says and writes .shots/replay.png, or the path given.
import { readFileSync } from 'node:fs';
import { open } from './harness.mjs';

const [file, out = '.shots/replay.png'] = process.argv.slice(2);
if (!file) { console.log('Usage: node tools/replay.mjs <report.json> [picture.png]'); process.exit(1); }
const r = JSON.parse(readFileSync(file, 'utf8'));
if (r.format !== 'hollowsun-report' || !r.save) { console.log('That is not a HOLLOWSUN bug report with a save inside.'); process.exit(1); }

const p = r.player, s = r.save.state;
console.log(`Report from ${r.made}, build ${r.build}`);
console.log(`Note: ${r.note || '(none)'}`);
console.log(`Machine: ${r.machine.gpu}, ${r.performance.fps} fps at ${r.performance.renderScale}x, ${r.machine.window.join('x')}`);
console.log(`Screen ${r.game.screen}, ${r.game.mode}, ${r.game.stakes}, ${r.game.night ? 'night' : 'dusk'}, at ${p.pos.join(' ')}${r.game.site ? ` in ${r.game.site}` : ''}`);
console.log(`Player: ${Math.round(p.hp)}/${p.maxHp} hp, holding ${p.held?.id ?? 'nothing'}${p.held?.level ? ` +${p.held.level}` : ''}, ${p.garb}${p.dead ? ', dead' : ''}`);
for (const a of r.actors) console.log(`  ${a.kind}#${a.id} ${a.alive ? `${Math.round(a.hp)}/${a.maxHp}` : 'dead'} at ${a.distance} m${a.mood ? `, ${a.mood}` : ''}${a.boss ? `, boss phase ${a.phase ?? '?'}` : ''}`);
if (r.errors.length) { console.log(`${r.errors.length} console errors, the last:`); console.log(`  ${r.errors.at(-1).detail.split('\n')[0]}`); }
console.log(`${r.events.length} events in the last minute, the last few:`);
for (const e of r.events.slice(-8)) console.log(`  ${e.at.toFixed(1)} s  ${e.event}  ${e.detail}`);

const g = await open({ seed: s.seed, mode: s.mode, auto: false });
try {
  const ready = () => g.page.waitForFunction(() => window.game?.ctx?.ui && !document.getElementById('play').disabled, null, { timeout: 40000 });
  await ready();
  const here = await g.js(() => game.version);
  if (here.split(' ')[0] !== r.build.split(' ')[0]) console.log(`This build is ${here}, not the report's; things may have moved since.`);
  // The game's own Load save, then a reload into that world.
  await Promise.all([g.page.waitForEvent('load', { timeout: 20000 }), g.js(async (text) => { const res = await game.read(new File([text], 'report.json')); if ('why' in res) throw new Error(res.why); await game.replace(); }, JSON.stringify(r))]);
  await ready();
  await g.js(async (o) => {
    const c = game.ctx;
    game.play();
    document.getElementById('capture').hidden = true;
    c.player.yaw = o.yaw; c.player.pitch = o.pitch; c.cam.first = o.first; c.sky.time = o.sky;
    for (let i = 0; i < 60 && c.ui.screen === 'dialogue'; i++) { document.querySelector('[data-choice], #talk')?.click(); await new Promise((res) => setTimeout(res, 60)); }
  }, { yaw: p.yaw, pitch: p.pitch, first: r.game.firstPerson, sky: r.game.sky });
  await g.page.waitForFunction(() => game.ctx.world.progress(Math.floor(game.ctx.player.pos.x), Math.floor(game.ctx.player.pos.z), 4) >= 1, null, { timeout: 30000 });
  await g.wait(1200);
  await g.page.screenshot({ path: out });
  console.log(`Wrote ${out}. The world and the player are as saved; enemies are not, see the list above.`);
} finally { await g.close(); }
