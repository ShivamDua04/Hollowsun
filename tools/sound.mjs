// Checks the sound: every effect renders and plays, music follows the game (exploring, a fight rising and falling,
// each Sovereign's theme and its second phase), voice limits hold under a burst, sliders move their buses, nothing
// clips, and a pause is heard. Then renders key cues offline into .shots/sound-*.wav and measures them.
// Run after `npm run build`: node tools/sound.mjs
import { writeFileSync } from 'node:fs';
import { open } from './harness.mjs';

let failed = 0;
const t0 = Date.now(), check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}  (${Math.round((Date.now() - t0) / 1000)} s)`); if (!ok) failed++; };
const g = await open({ seed: 777 });
const until = async (fn, arg, seconds) => { for (let i = 0; i < seconds * 4; i++) { if (await g.js(fn, arg)) return true; await g.wait(250); } return false; };

try {
  await g.js(() => {
    const c = game.ctx, A = c.audio;
    const wild = game.extras.find((e) => 'garrison' in e); if (wild) wild.hunt = wild.beasts = wild.nightEvent = wild.garrison = () => {};
    window.calm = () => { for (const a of [...c.actors.list]) if (a.team !== 'player') c.actors.remove(a); };
    window.state = () => A.probe.music;
    // Peak meters after the ceiling and just before it.
    const m = A.probe.mixer, ctx = A.probe.context, meter = (node) => { const a = ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return a; };
    const out = meter(m.out), pre = meter(m.beforeCeiling), buf = new Float32Array(2048);
    window.peaks = { out: 0, pre: 0 };
    const read = (a) => { a.getFloatTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v)); return p; };
    setInterval(() => { peaks.out = Math.max(peaks.out, read(out)); peaks.pre = Math.max(peaks.pre, read(pre)); }, 20);
    c.combat.defence.mercy = 9999;
  });
  await g.js(() => calm());

  // --- Music follows the world ---
  const explored = await until(() => ['explore', 'night'].includes(state().mood), null, 25);
  check('music plays while exploring', explored, JSON.stringify(await g.js(() => state())));

  // A small fight raises the fight layer inside the same piece, then lets it go.
  const rise = await g.js(async () => {
    const c = game.ctx, p = c.player.pos, mood = state().mood, decks = state().decks;
    for (let i = 0; i < 2; i++) c.actors.spawn('husk', p.clone().add({ x: 7 + i * 2, y: 0, z: 5 }));
    const levels = [];
    for (let i = 0; i < 16; i++) { c.combat.engage(); await new Promise((r) => setTimeout(r, 250)); levels.push(+state().fight.toFixed(2)); }
    return { mood, after: state().mood, decks, decksAfter: state().decks, levels };
  });
  const smooth = rise.levels.every((v, i) => i === 0 || v >= rise.levels[i - 1] - 0.05);
  check('fighting raises the fight layer smoothly, in the same piece', rise.levels.at(-1) > 0.5 && rise.levels[0] < 0.5 && smooth && rise.after === rise.mood, JSON.stringify(rise));
  const fall = await g.js(async () => {
    calm(); const levels = [];
    for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 250)); levels.push(+state().fight.toFixed(2)); }
    return { levels: levels.filter((_, i) => i % 4 === 3), mood: state().mood };
  });
  check('the fight layer falls away after the fight, with no cut', fall.levels.at(-1) < 0.12 && fall.levels.some((v) => v > 0.12 && v < 0.6), JSON.stringify(fall));

  // A pause muffles the music instead of stopping it.
  const paused = await g.js(async () => {
    const c = game.ctx, m = c.audio.probe.mixer; c.ui.show('pause'); await new Promise((r) => setTimeout(r, 1500));
    const held = { music: +m.holds.music.gain.value.toFixed(2), cut: Math.round(m.holds.muffle.frequency.value), mood: state().mood };
    c.ui.show('play'); await new Promise((r) => setTimeout(r, 1500));
    return { held, back: +m.holds.music.gain.value.toFixed(2) };
  });
  check('a pause muffles the music and lets it back', paused.held.music < 0.5 && paused.held.cut < 1500 && paused.back > 0.9 && !!paused.held.mood, JSON.stringify(paused));

  // --- Sovereigns ---
  // One real duel, to prove the wiring; the others through the same call the duel makes.
  const home = await g.js(() => { const p = game.ctx.player.pos; return [p.x, p.z, p.y]; });
  const site = await g.js(() => { const s = game.ctx.world.gen.structures.major.find((s) => s.id === 'arena-kagerou'); return [s.x, s.z, s.y]; });
  await g.js(([x, z, y]) => { const p = game.ctx.player; p.pos.set(x + 0.5, y + 1, z + 0.5); p.vel.set(0, 0, 0); }, site);
  await g.page.waitForFunction(([x, z]) => game.ctx.world.progress(x, z, 3) >= 1, site, { timeout: 40000 });
  await g.js(() => { game.extras.find((e) => 'challenge' in e).challenge('kagerou', 1, true); });
  const duel = await until(() => state().mood === 'kagerou', null, 12);
  check("kagerou's theme starts in her duel", duel, JSON.stringify(await g.js(() => state())));
  await g.js(async () => { game.ctx.events.emit('sovereignPhase', { id: 'kagerou', phase: 2 }); });
  const turned = await until(() => state().phase === 2, null, 8);
  check('a second phase is heard in the music', turned, JSON.stringify(await g.js(() => state())));
  // Out of the arena again, or standing in it would call her back.
  await g.js(([x, z, y]) => { game.extras.find((e) => 'challenge' in e).duel?.end(); const p = game.ctx.player; p.pos.set(x, y + 0.5, z); p.vel.set(0, 0, 0); }, home);
  await g.page.waitForFunction(([x, z]) => game.ctx.world.progress(Math.floor(x), Math.floor(z), 2) >= 1, home, { timeout: 30000 });
  const baked = await until(() => game.ctx.audio.bakery.queue.length + game.ctx.audio.bakery.busy === 0, null, 60);
  for (const id of ['raijuna', 'goroth', 'shiora', 'nihil', 'vey']) {
    await g.js((id) => game.ctx.audio.music(id), id);
    const ok = await until((id) => state().mood === id, id, 10);
    const held = ok && (await g.wait(1200), await g.js((id) => state().mood === id, id));
    check(`${id}'s theme plays and is held`, held, JSON.stringify(await g.js(() => state())));
  }
  await g.js(() => game.ctx.audio.music('explore'));
  check('the world takes the music back after a duel', await until(() => ['explore', 'night', 'sanctuary', 'dungeon'].includes(state().mood), null, 10), JSON.stringify(await g.js(() => state())));
  for (const id of ['dawn', 'eclipse']) {
    await g.js((id) => game.ctx.audio.music(id), id);
    check(`the ${id} ending has its own cue`, await until((id) => state().mood === id, id, 10), JSON.stringify(await g.js(() => state())));
  }
  await g.js(() => game.ctx.audio.music('explore'));

  // --- Sliders ---
  const sliders = await g.js(async () => {
    const c = game.ctx, m = c.audio.probe.mixer, s = c.settings, was = { ...s };
    Object.assign(s, { volume: 50, music: 40, effects: 30, ambience: 20 }); game.applySettings();
    await new Promise((r) => setTimeout(r, 300));
    const got = { master: m.out.gain.value, music: m.music.gain.value, effects: m.sfx.gain.value, ui: m.ui.gain.value, ambience: m.ambience.gain.value };
    Object.assign(s, was); game.applySettings();
    return Object.fromEntries(Object.entries(got).map(([k, v]) => [k, +v.toFixed(3)]));
  });
  const near = (a, b) => Math.abs(a - b) < 0.01;
  check('sliders set master, music, effects and ambience', near(sliders.master, 0.25) && near(sliders.music, 0.16) && near(sliders.effects, 0.09) && near(sliders.ui, 0.09) && near(sliders.ambience, 0.04), JSON.stringify(sliders));

  // --- Every sound, then a burst ---
  const every = await g.js(async () => {
    const A = game.ctx.audio, p = game.ctx.player.pos, w = A.probe.voices, sum = () => Object.values(A.probe.voices).reduce((n, v) => n + v.started + v.refused, 0);
    const missing = A.ids.filter((id) => !A.bank.takes.has(id)), silent = [];
    for (const id of A.ids) {
      const before = sum();
      A.sfx(id, { at: p.clone().add({ x: 2, y: 1, z: 0 }), volume: 0.4 });
      if (sum() === before) silent.push(id);
      await new Promise((r) => setTimeout(r, 15));
    }
    await new Promise((r) => setTimeout(r, 1500));
    return { count: A.ids.length, missing, silent, voices: Object.keys(w) };
  });
  check('every sound id is rendered and plays', baked && every.missing.length === 0 && every.silent.length === 0 && every.count > 80, JSON.stringify({ baked, ...every }));

  const burst = await g.js(async () => {
    const A = game.ctx.audio, p = game.ctx.player.pos, w = A.probe.voices.world;
    await new Promise((r) => setTimeout(r, 2500));
    peaks.out = peaks.pre = 0;
    const before = { ...w };
    // Twelve raiders hitting at once, a chain of reactions, and the player's own blows on top.
    for (let i = 0; i < 12; i++) A.sfx('hitHeavy', { at: p.clone().add({ x: Math.cos(i) * 3, y: 1, z: Math.sin(i) * 3 }) });
    for (const id of ['rxShatter', 'rxGrave', 'rxColdwire', 'rxBackdraft', 'rxWhiteout', 'rxEatensun', 'rxCauterise', 'rxRedcircuit']) A.sfx(id, { at: p.clone().add({ x: 1, y: 1, z: 1 }) });
    for (let i = 0; i < 30; i++) A.sfx('hit', { at: p.clone().add({ x: 1, y: 1, z: -1 }) });
    A.sfx('parry'); A.sfx('execute'); A.sfx('heavyImpact', { at: p });
    const busy = A.probe.voices.world.busy;
    await new Promise((r) => setTimeout(r, 1800));
    const after = A.probe.voices.world;
    return { busy, started: after.started - before.started, softened: after.softened - before.softened, refused: after.refused - before.refused, out: +peaks.out.toFixed(3), pre: +peaks.pre.toFixed(3) };
  });
  check('voice limits hold under a burst', burst.busy <= 24 && burst.softened > 0 && burst.refused > 0, JSON.stringify(burst));
  check('nothing clips', burst.out < 1 && burst.pre < 1.5, `after the ceiling ${burst.out}, before it ${burst.pre}`);

  // --- Offline renders, measured ---
  const cues = await g.js(async () => {
    const A = game.ctx.audio, out = {};
    // Effects are stored hot and turned down by their bus, so they are written out at the default effects level.
    const pack = (b, gain = 1) => {
      const n = b.length, ch = b.numberOfChannels, i16 = new Int16Array(n * ch);
      for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) i16[i * ch + c] = Math.max(-32767, Math.min(32767, Math.round(d[i] * gain * 32767))); }
      let s = ''; const u8 = new Uint8Array(i16.buffer); for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return { channels: ch, rate: b.sampleRate, data: btoa(s) };
    };
    for (const id of ['parry', 'chainThrow', 'chainBiteStone', 'heavyImpact', 'execute', 'rxEatensun', 'raidBell', 'forge10']) out[id] = pack(A.bank.takes.get(id)[0], 0.8 ** 2 * 0.9 ** 2);
    // Music: a few seconds of a mood rendered by its own little mixer, as the game would play it.
    const Mixer = A.probe.mixer.constructor, Music = A.conductor.constructor;
    const render = async (mood, seconds, o) => {
      const off = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), mx = new Mixer(off);
      for (const k of ['master', 'music', 'effects', 'ambience']) mx.set(k, 1);
      const mu = new Music(mx, A.orchestra); mu.play(mood); mu.intensity(o.heat ?? 0.35); mu.fight(o.fight ?? 0, !!o.fight); if (o.phase) mu.phase(o.phase); mu.setLand(o.land ?? 'plain');
      mu.update(); mu.decks.at(-1).write(seconds - 0.5, o.heat ?? 0.35, o.land ?? 'plain', !!o.fight);
      return pack(await off.startRendering());
    };
    out['explore-calm'] = await render('explore', 6, {});
    out['explore-fight'] = await render('explore', 6, { fight: 1, heat: 0.8 });
    out['explore-snow'] = await render('explore', 6, { land: 'snow' });
    out['kagerou'] = await render('kagerou', 6, { heat: 0.4 });
    out['kagerou-phase2'] = await render('kagerou', 6, { heat: 1, phase: 2 });
    out['dawn'] = await render('dawn', 6, {});
    return out;
  });
  console.log('\nOffline renders (.shots/sound-*.wav):');
  for (const [id, c] of Object.entries(cues)) {
    const bytes = Buffer.from(c.data, 'base64'), i16 = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    writeFileSync(`.shots/sound-${id}.wav`, wav(bytes, c.channels, c.rate));
    const m = measure(i16, c.channels, c.rate);
    console.log(`  ${id.padEnd(15)} ${m.seconds.toFixed(2)} s heard, peak ${m.peak.toFixed(1)} dBFS, rms ${m.rms.toFixed(1)} dBFS, centroid ${Math.round(m.centroid)} Hz, spread ${Math.round(m.spread)} Hz, low/mid/high ${m.bands.map((b) => Math.round(b * 100)).join('/')}%`);
    if (!(m.peak < 0 && m.seconds > 0.1)) check(`${id} renders something that does not clip`, false, JSON.stringify(m));
  }
} catch (e) { check('run completed', false, String(e.stack ?? e).slice(0, 800)); }
check('no console errors', g.errors.length === 0, [...new Set(g.errors)].slice(0, 3).join('\n'));
await g.close();
process.exit(failed ? 1 : 0);

function wav(pcm, channels, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Level, how long it is heard above -60 dBFS, and where its energy sits in the spectrum. */
function measure(i16, channels, rate) {
  const n = i16.length / channels, mono = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < channels; c++) s += i16[i * channels + c] / 32767; mono[i] = s / channels; }
  let peak = 0, sum = 0, last = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(mono[i]); peak = Math.max(peak, a); sum += a * a; if (a > 0.001) last = i; }
  const size = 2048, re = new Float64Array(size), im = new Float64Array(size), power = new Float64Array(size / 2);
  for (let at = 0; at + size <= n; at += size) {
    for (let i = 0; i < size; i++) { re[i] = mono[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)); im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < size / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
  }
  let total = 0, mean = 0;
  for (let k = 1; k < size / 2; k++) { total += power[k]; mean += power[k] * (k * rate) / size; }
  mean /= total || 1;
  let varSum = 0; const bands = [0, 0, 0];
  for (let k = 1; k < size / 2; k++) { const f = (k * rate) / size; varSum += power[k] * (f - mean) ** 2; bands[f < 250 ? 0 : f < 4000 ? 1 : 2] += power[k] / (total || 1); }
  return { peak: 20 * Math.log10(peak || 1e-9), rms: 10 * Math.log10(sum / n || 1e-12), seconds: last / rate, centroid: mean, spread: Math.sqrt(varSum / (total || 1)), bands };
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
        re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
