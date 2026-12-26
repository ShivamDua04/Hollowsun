// Controls and comfort: keys can be changed and stay changed, a taken key is swapped or refused with a reason,
// every prompt names the new key, a (simulated) gamepad moves, attacks, pauses and works the menus,
// graphics presets change what the renderer does, and the first sounds are ready within seconds.
// Run after `npm run build`: node tools/controls.mjs
import { open } from './harness.mjs';

let failed = 0;
const t0 = Date.now(), check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(detail).slice(0, 700)}  (${Math.round((Date.now() - t0) / 1000)} s)`); if (!ok) failed++; };

// A stand-in gamepad: tests set its buttons and sticks, the game reads it through navigator.getGamepads.
const PAD = () => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  window.fakePad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
  window.press = (b, on = true) => { buttons[b].pressed = on; buttons[b].value = on ? 1 : 0; };
  navigator.getGamepads = () => [window.fakePad, null, null, null];
};

const g = await open({ seed: 777 });
try {
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic, null, { timeout: 15000 });
  await g.js(() => {
    const c = game.ctx, wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
    for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a);
    c.combat.defence.mercy = 9999;
  });

  // --- Sound: the first set is ready long before all of it ---
  const sound = await g.js(async () => { const r = game.ctx.audio.readiness; for (let i = 0; i < 120 && !r.all; i++) await new Promise((k) => setTimeout(k, 250)); return { ...r }; });
  check('UI, steps and hits are ready within a few seconds, ahead of the rest (the shared Mac makes this slower than a player sees)', sound.first > 0 && sound.first < 5000 && sound.title > 0 && sound.all >= sound.first, sound);
  console.log(`      sound ready (ms after load): first ${sound.first}, title music ${sound.title}, explore music ${sound.explore}, everything ${sound.all}`);

  // --- Rebinding on the controls page ---
  const page = async (fn, arg) => g.js(fn, arg);
  await page(() => { game.ctx.ui.show('pause'); document.querySelector('[data-open=controls]').click(); });
  await g.wait(400);
  await g.shot('controls-keys');
  const slot = (action, n) => `[data-name=controls] [data-action=${action}] [data-slot="${n}"]`;
  await g.page.click(slot('flask', 0)); await g.wait(80);
  const waiting = await page(() => document.querySelector('.bind.waiting')?.textContent);
  await g.page.keyboard.press('KeyY'); await g.wait(80);
  const rebound = await page(() => ({ flask: game.binds.keys.flask, action: game.binds.action('KeyY'), saved: JSON.parse(localStorage.getItem('hollowsun-settings')).keys, cap: document.querySelector('.flask kbd')?.textContent, status: document.querySelector('.bind-status').textContent, screen: game.ctx.ui.screen }));
  check('clicking a key waits, the next key press is taken, saved, and the HUD follows', waiting === 'Press…' && rebound.flask[0] === 'KeyY' && rebound.action === 'flask' && rebound.saved.flask?.[0] === 'KeyY' && rebound.cap === 'Y' && rebound.screen === 'pause', { waiting, ...rebound });

  // Taken keys: swapped when there is something to give back, refused when the other action would be left with none.
  await g.page.click(slot('flask', 0)); await g.page.keyboard.press('KeyQ'); await g.wait(80);
  const swapped = await page(() => ({ flask: game.binds.keys.flask, rite1: game.binds.keys.rite1, status: document.querySelector('.bind-status').textContent, moved: !!document.querySelector('.bind-row.moved[data-action=rite1]') }));
  check('a key taken from another action swaps, and says so', swapped.flask[0] === 'KeyQ' && swapped.rite1[0] === 'KeyY' && /First rite now uses Y/.test(swapped.status), swapped);
  await g.page.click(slot('flask', 1)); await g.page.keyboard.press('KeyE'); await g.wait(80);
  const refused = await page(() => ({ flask: game.binds.keys.flask, use: game.binds.keys.use, status: document.querySelector('.bind-status').textContent, cls: document.querySelector('.bind-status').className }));
  check('taking the only key of another action is refused, with the reason', refused.flask.join() === 'KeyQ' && refused.use.join() === 'KeyE' && /only key for Talk/.test(refused.status) && /refused/.test(refused.cls), refused);
  await g.page.click(slot('art', 0)); await g.page.keyboard.press('Escape'); await g.wait(80);
  const kept = await page(() => ({ art: game.binds.keys.art, screen: game.ctx.ui.screen, page: document.getElementById('menu').dataset.page }));
  check('Esc cancels the wait without leaving the page, and cannot be bound', kept.art.join() === 'KeyH' && kept.page === 'controls' && kept.screen === 'pause', kept);
  // A mouse button.
  await g.page.click(slot('lock', 0)); await g.wait(200); await g.page.mouse.click(40, 40, { button: 'right' }); await g.wait(80);
  const mouse = await page(() => ({ lock: game.binds.keys.lock, guard: game.binds.keys.guard, status: document.querySelector('.bind-status').textContent }));
  check('a mouse button can be bound, and the key it pushed out moves over', mouse.lock[0] === 'Mouse2' && mouse.guard[0] === 'KeyT', mouse);
  await g.shot('controls-swapped');

  // --- Prompts read the binding ---
  const prompts = await page(() => {
    const c = game.ctx, out = {};
    c.ui.show('play');
    c.ui.hud.teach(['Z', 'Hold Shift'], 'Press Z to drink. Tap Shift to dodge.');
    const l = document.querySelector('.lesson'); out.lesson = [...l.querySelectorAll('kbd')].map((k) => k.textContent).join('|') + ' / ' + l.querySelector('span').textContent;
    out.token = game.binds.say('Press {flask}, then {rites}.');
    out.hotbar = game.binds.say('Hold it with 1 to 9, then press Z.');
    c.ui.open('journal'); out.tabs = [...document.querySelectorAll('#panel header kbd')].map((k) => k.textContent).join(' ');
    c.ui.show('pause');
    return out;
  });
  check('lessons, tips and handbook text name the current key', prompts.lesson === 'Q|Hold Shift / Press Q to drink. Tap Shift to dodge.' && prompts.token === 'Press Q, then K.' && prompts.hotbar === 'Hold it with 1 to 9, then press Q.' && /Tab/.test(prompts.tabs), prompts);

  // It all survives a reload, and Reset puts it back.
  await g.page.reload();
  await g.page.waitForFunction(() => window.game?.ctx?.ui && game.ctx.ui.screen !== 'title', null, { timeout: 25000 });
  await g.closeTalk();
  const after = await page(() => ({ flask: game.binds.keys.flask, rite1: game.binds.keys.rite1, lock: game.binds.keys.lock, cap: document.querySelector('.flask kbd')?.textContent, quality: game.ctx.settings.quality }));
  check('bindings are kept after a reload', after.flask[0] === 'KeyQ' && after.rite1[0] === 'KeyY' && after.lock[0] === 'Mouse2' && after.cap === 'Q', after);
  await page(() => { game.ctx.ui.show('pause'); document.querySelector('[data-open=controls]').click(); });
  await g.wait(300);
  await page(() => [...document.querySelectorAll('[data-name=controls] .act')].find((b) => /Reset/.test(b.textContent)).click());
  const reset = await page(() => ({ flask: game.binds.keys.flask, rite1: game.binds.keys.rite1, saved: JSON.parse(localStorage.getItem('hollowsun-settings')).keys }));
  check('Reset to defaults puts every key back and saves that', reset.flask.join() === 'KeyZ' && reset.rite1.join() === 'KeyQ' && Object.keys(reset.saved).length === 0, reset);
  // Old settings, from before keys could change, load with the defaults.
  const old = await page(() => { localStorage.setItem('hollowsun-settings', JSON.stringify({ fov: 80, fancy: false, keys: { flask: ['Escape', 'KeyZ'], nonsense: ['KeyP'] } })); return null; });
  await g.page.reload();
  await g.page.waitForFunction(() => window.game?.ctx?.ui && game.ctx.ui.screen !== 'title', null, { timeout: 25000 });
  const legacy = await page(() => ({ fov: game.ctx.settings.fov, quality: game.ctx.settings.quality, flask: game.binds.keys.flask, jump: game.binds.keys.jump, invertY: game.ctx.settings.invertY }));
  check('old settings load: unknown or reserved keys dropped, the rest defaults, the old quality switch kept', legacy.fov === 80 && legacy.quality === 'medium' && legacy.flask.join() === 'KeyZ' && legacy.jump.join() === 'Space' && legacy.invertY === false, { old, ...legacy });
  await g.closeTalk();

  // --- Controller ---
  await g.page.addInitScript(PAD);
  await g.page.reload();
  await g.page.waitForFunction(() => window.game?.ctx?.ui && game.ctx.ui.screen !== 'title', null, { timeout: 25000 });
  await g.closeTalk();
  await g.page.waitForFunction(() => !game.ctx.cam.inCinematic, null, { timeout: 15000 });
  const pad = await page(async () => {
    const c = game.ctx, wait = (ms) => new Promise((k) => setTimeout(k, ms)), out = {};
    const wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
    for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a);
    c.combat.defence.mercy = 9999;
    if (c.rpg.heldDef?.kind !== 'weapon') c.rpg.select(c.rpg.slots.findIndex((s) => s && c.rpg.items.get(s.id)?.kind === 'weapon'));
    const calls = []; const attack = c.combat.attack.bind(c.combat); c.combat.attack = (d) => { calls.push(d); attack(d); };
    c.ui.show('play'); await wait(200);
    const a = c.player.pos.clone(), yaw = c.player.yaw;
    fakePad.axes[1] = -1; fakePad.axes[2] = 0.8; await wait(700); fakePad.axes[1] = 0; fakePad.axes[2] = 0; await wait(100);
    out.moved = +Math.hypot(c.player.pos.x - a.x, c.player.pos.z - a.z).toFixed(2); out.turned = +(yaw - c.player.yaw).toFixed(2);
    out.device = game.binds.device; out.cap = document.querySelector('.flask kbd')?.textContent; out.prompt = game.binds.say('Press Z to drink');
    press(7); await wait(120); press(7, false); await wait(120);
    out.attack = calls.join();
    press(9); await wait(120); press(9, false); await wait(400);
    out.paused = c.ui.screen;
    // In the menu: the d-pad moves focus and A presses what is focused.
    const first = document.activeElement?.textContent;
    press(13); await wait(120); press(13, false); await wait(120);
    out.focus = [first, document.activeElement?.textContent];
    press(1); await wait(120); press(1, false); await wait(200);
    out.back = c.ui.screen;
    c.ui.open('inventory'); await wait(100); press(1); await wait(120); press(1, false); await wait(200);
    out.panel = c.ui.screen;
    return out;
  });
  check('a gamepad moves, looks and attacks', pad.moved > 1.5 && pad.turned > 0.3 && pad.attack === 'true,false', pad);
  check('prompts switch to controller buttons while it is in use', pad.device === 'pad' && pad.cap === 'D-pad ↑' && pad.prompt === 'Press D-pad ↑ to drink', pad);
  check('Menu pauses, the d-pad moves through the menu, B backs out and closes panels', pad.paused === 'pause' && pad.focus[0] !== pad.focus[1] && pad.back !== 'pause' && pad.panel !== 'panel', pad);

  // Remapping the pad: on the Controller tab, click a button, press the new one.
  const remap = await page(async () => {
    const c = game.ctx, wait = (ms) => new Promise((k) => setTimeout(k, ms));
    c.ui.show('pause'); await wait(50); document.querySelector('[data-open=controls]').click(); await wait(100);
    [...document.querySelectorAll('.mode-tab')].find((b) => /Controller/.test(b.textContent)).click(); await wait(50);
    document.querySelector('[data-name=controls] [data-action=flask] [data-slot="0"]').click(); await wait(80);
    press(3); await wait(120); press(3, false); await wait(120);
    const one = { flask: game.binds.pad.flask, chain: game.binds.pad.chain, status: document.querySelector('.bind-status').textContent };
    document.querySelector('[data-name=controls] [data-action=camera] [data-slot="0"]').click(); await wait(80);
    press(6); await wait(80); press(0); await wait(120); press(0, false); press(6, false); await wait(120);
    return { ...one, camera: game.binds.pad.camera, saved: JSON.parse(localStorage.getItem('hollowsun-settings')).pad };
  });
  await g.shot('controls-pad');
  check('controller buttons can be remapped, swapping, and pairs with LT made', remap.flask === 'Pad3' && remap.chain === 'Pad12' && remap.camera === 'Pad6+Pad0' && remap.saved.flask === 'Pad3', remap);

  // --- Graphics presets ---
  const presets = await page(async () => {
    const c = game.ctx, r = game.renderer, out = {};
    c.ui.show('pause'); document.querySelector('[data-open=settings]').click();
    for (const q of ['low', 'medium', 'high']) {
      document.querySelector(`[data-quality=${q}]`).click();
      await new Promise((k) => setTimeout(k, 50));
      out[q] = { ratio: +r.getPixelRatio().toFixed(2), shadows: c.sky.light.castShadow, map: c.sky.light.shadow.mapSize.x, particles: c.fx.density, distance: c.world.radius, post: c.post.level, saved: JSON.parse(localStorage.getItem('hollowsun-settings')).quality };
    }
    document.querySelector('[data-quality=low]').click();
    return out;
  });
  const { low, medium, high } = presets;
  check('Low drops shadows, resolution, particles and view distance; High raises them', !low.shadows && medium.shadows && high.map === 4096 && low.ratio < medium.ratio && medium.ratio <= high.ratio && low.particles < medium.particles && medium.particles < high.particles && low.distance < medium.distance && medium.distance <= high.distance && low.post === 'low' && high.post === 'high' && high.saved === 'high', presets);
  await g.wait(300);
  await g.shot('controls-graphics');
  const fps = await page(async () => { const s = [...document.querySelectorAll('.switch')].find((b) => /Frame rate/.test(b.textContent)); s.click(); game.ctx.ui.show('play'); await new Promise((k) => setTimeout(k, 1200)); const e = document.getElementById('fps'); return { hidden: e.hidden, text: e.textContent }; });
  check('the frame rate can be shown', !fps.hidden && /^\d+ fps$/.test(fps.text), fps);

  const errors = g.errors.filter((e) => !/WebGL|GPU stall|Autoplay|AudioContext/.test(e));
  check('no errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await g.close();
}
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
