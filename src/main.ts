import * as THREE from 'three';
import * as B from './blocks';
import { BIOMES, SEA } from './worldgen';
import { World, type Edits } from './world';
import { Sky } from './sky';
import { Player } from './player';
import { Debris } from './debris';
import { Simulation, canStandOn } from './sim';
import { Input } from './input';
import { binds } from './controls/keys';
import { Pad, type MenuKey } from './controls/pad';
import { stickLook } from './controls/assist';
import type { ActionId } from './controls/actions';
import { FpsMeter, PRESETS, QualityProbe, choose, gpuName, guessQuality } from './controls/quality';
import type { Quality } from './settings';
import { moveFocus } from './ui/nav';
import { SaveStore, type SaveState } from './save';
import { loadSettings, saveSettings } from './settings';
import { raycast, type Hit } from './raycast';
import { itemGeometry, itemTint } from './rpg/icons';
import { edgeElement, temper } from './rpg/tempering';
import { itemMaterial, shared } from './materials';
import { createTileTexture } from './textures';
import { clamp } from './noise';
import { createEvents } from './core/events';
import { Stakes, type Difficulty, type SavedStakes } from './core/stakes';
import { carryOver } from './story/again';
import type { Ctx, GameMode, RiteSlot, Site } from './core/contract';
import { Post } from './post';
import { Ambience } from './ambience';
import { Fx } from './fx/fx';
import { Sound } from './audio/audio';
import { UI } from './ui/ui';
import { Hero } from './hero/hero';
import { Actors } from './actors/system';
import { Director } from './actors/director';
import { Encounters } from './actors/bosses';
import './actors/mobs';
import './actors/heralds';
import { HeraldWatch } from './actors/heralds/watch';
import { Rush } from './modes/rush';
import { TRIAL, askNight, takeNight, type NightPlan } from './modes/trial';
import { Combat } from './combat/combat';
import { CameraRig } from './combat/camera';
import { Rites } from './rites/rites';
import { Rpg } from './rpg/rpg';
import { Story } from './story/story';
import { decode, encode, fileName, type Read, type World as SavedWorld } from './report/backup';
import { Journal } from './report/journal';
import { Reporter } from './report/report';
import { Folk } from './rpg/home/people/folk';
import { Eclipse } from './world/eclipse';

const REACH = 5.5;
const RITES: Partial<Record<ActionId, RiteSlot>> = { rite1: 0, rite2: 1, rite3: 2, rite4: 3, domain: 'domain' };
const PANELS: Partial<Record<ActionId, 'inventory' | 'journal' | 'map' | 'rites' | 'skills'>> = { bag: 'inventory', journal: 'journal', map: 'map', rites: 'rites', skills: 'skills' };
const NEW_WORLD = 'hollowsun-new';
type Saved = { state: SaveState; edits: Map<number, Edits> };

/**
 * Wires the systems together and runs the frame. Starting a new world reloads the page,
 * so no system ever has to tear itself down.
 *
 * URL switches for testing: ?auto (skip the menu, no saving), &seed=123, &mode=builder, &difficulty=hard, &cycle=1
 */
class Game {
  readonly renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance' });
  readonly input = new Input(this.renderer.domElement);
  readonly pad = new Pad();
  /** The key bindings, for tools. */
  readonly binds = binds;
  private probe!: QualityProbe;
  private meter = new FpsMeter();
  readonly ctx = {} as Ctx & { ui: UI; cam: CameraRig };
  /** Commit and date it was built from, for tools that compare it with a bug report. */
  readonly version = __BUILD__;
  /** `?auto` runs without pointer lock or saving. */
  readonly auto = new URLSearchParams(location.search).has('auto');
  private actors!: Actors;
  private sim!: Simulation;
  private debris!: Debris;
  private extras: { update(dt: number): void }[] = [];
  private folk!: Folk;
  private eclipse!: Eclipse;
  private store: SaveStore | null = null;
  private hasSave = false;
  private spawned = false;
  private spawnPoint = new THREE.Vector3();
  private changed = new Set<number>();
  private saveClock = 0;

  private hit: Hit | null = null;
  private outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x0a0c08, transparent: true, opacity: 0.7 }));
  private crackMat = itemMaterial({ overlay: true });
  private crack = new THREE.Mesh(itemGeometry(B.STONE), this.crackMat);
  private mining = { x: 0, y: 0, z: 0, progress: 0, sound: 0, active: false };
  private minePause = 0;
  private placePause = 0;

  private last = performance.now();
  private realTime = 0;
  private stop = 0;
  private slow = { scale: 1, left: 0 };
  private shiftAt = -1;
  private spaceAt = -1;
  private site: Site | null = null;
  private pixelRatio = 1;
  /** Limits and memory of the automatic resolution. */
  private sharp = { min: 0.75, max: 1, good: 0, bad: 0, since: 0, wait: 10, raised: false };
  private debugOn = false;
  private fps = { frames: 0, clock: 0, value: 0 };
  /** Started first, so it hears the console from the beginning. */
  private journal = new Journal(() => this.ctx.time ?? 0);
  private reporter!: Reporter;
  /** A save file that was read and waits for the player to say yes. */
  private loaded: Read | null = null;

  async start() {
    const r = this.renderer, c = this.ctx, query = new URLSearchParams(location.search);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.autoClear = false;
    r.info.autoReset = false;
    shared.uTiles.value = createTileTexture(Math.min(8, r.capabilities.getMaxAnisotropy()));
    // Before the interface, so F8 and the note box hear keys ahead of everything else.
    this.reporter = new Reporter({
      ctx: c, renderer: r, world: () => (this.spawned ? this.world() : null), frameRate: () => this.fps.value, pixelRatio: () => this.pixelRatio,
      hold: () => { this.input.reset(); this.input.unlock(); if (c.ui.screen === 'play') c.ui.show('pause'); },
    }, this.journal);

    let saved: Saved | null = null;
    if (!this.auto) {
      try {
        this.store = await SaveStore.open();
        saved = await this.store.load();
      } catch (e) { console.warn('Saving is unavailable:', e); }
    }
    const fresh = JSON.parse(sessionStorage.getItem(NEW_WORLD) ?? 'null') as { seed: number; mode: GameMode; difficulty?: Difficulty } | null;
    sessionStorage.removeItem(NEW_WORLD);
    const seed = saved?.state.seed ?? fresh?.seed ?? (query.has('seed') ? seedFrom(query.get('seed')!) : randomSeed());
    const mode = saved?.state.mode ?? fresh?.mode ?? (query.get('mode') === 'builder' ? 'builder' : 'story');
    this.hasSave = !!saved;

    const stakes = saved?.state.stakes ?? { difficulty: fresh?.difficulty ?? (query.get('difficulty') as Difficulty | null) ?? 'normal', cycle: Number(query.get('cycle')) || 0 };
    this.assemble(seed, mode, saved, stakes);
    this.bind();
    this.pickQuality();
    this.applySettings();
    c.ui.show(this.night && !this.auto ? 'pause' : 'title');
    if (!saved && !fresh && !this.auto && !this.store) c.ui.toast('This browser blocked saving, so progress will not be kept.');
    r.setAnimationLoop((t) => this.frame(t));
  }

  /** Creates every system. Order matters only for what constructors read from `ctx`. */
  private assemble(seed: number, mode: GameMode, saved: Saved | null, stakes: Partial<SavedStakes>) {
    const c = this.ctx as { -readonly [K in keyof typeof this.ctx]: (typeof this.ctx)[K] };
    c.mode = mode;
    c.scene = new THREE.Scene();
    c.camera = new THREE.PerspectiveCamera(75, 1, 0.08, 1400);
    c.scene.add(c.camera);
    c.settings = loadSettings();
    binds.load(c.settings.keys, c.settings.pad);
    c.stakes = new Stakes(stakes);
    c.events = createEvents((name, e) => this.journal.note(name, e));
    c.time = 0;
    c.interactables = new Map();
    c.flags = new Set(saved?.state.flags);
    // A Long Night runs on this copy of the world and is never written back.
    this.night = (saved || this.auto) && c.mode === 'story' ? takeNight() : null;
    if (this.night) c.flags.add(TRIAL);
    c.hitstop = (s) => { this.stop = Math.max(this.stop, s); };
    c.slowmo = (scale, seconds) => { this.slow = { scale, left: seconds }; };
    c.lightAt = (p, out) => this.lightAt(p, out);
    c.debris = (x, y, z, id) => this.debris.burst(x, y, z, id, this.tintAt(x, z, id));
    c.crater = (at, radius, o) => this.crater(at, radius, o);
    c.sites = (x, z, radius) => c.world.gen.structures.near(x, z, radius);
    c.save = () => void this.save();
    c.respawnAt = (p) => { const before = this.spawnPoint.clone(); this.spawnPoint.copy(p); return before; };

    c.world = new World(seed, saved?.edits ?? new Map());
    c.player = new Player(c.world);
    c.player.canFly = mode === 'builder';
    c.sky = new Sky(c.scene, seed);
    c.post = new Post(this.renderer);
    c.audio = new Sound(c);
    c.fx = new Fx(c);
    const rpg = new Rpg(c);
    c.rpg = rpg;
    c.combat = new Combat(c);
    c.hero = new Hero(c);
    c.cam = new CameraRig(c);
    this.actors = new Actors(c);
    c.actors = this.actors;
    c.rites = new Rites(c);
    c.ui = new UI(c, {
      play: () => this.play(), quit: () => { if (this.night) location.reload(); else { void this.save(); c.ui.show('title'); } },
      newWorld: (o) => void this.newWorld(o), settingsChanged: () => { saveSettings(c.settings); this.applySettings(); }, respawn: () => this.respawn(), again: () => void this.again(), night: (o) => void this.startNight(o),
      download: () => this.download(), read: (file) => this.read(file), replace: () => void this.replace(),
    });
    const story = new Story(c);
    c.story = story;
    this.folk = new Folk(c);
    this.eclipse = new Eclipse(c);
    this.extras = this.night ? [new Ambience(c), new Rush(c, this.night, () => rpg.flaskMax)] : [new Encounters(c), new Director(c), new Ambience(c), new HeraldWatch(c, story), this.folk, this.eclipse];

    this.sim = new Simulation(c.world);
    this.debris = new Debris(c.world);
    c.scene.add(c.world.group, this.debris.mesh, this.outline, this.crack);
    this.outline.visible = this.crack.visible = false;
    this.crack.scale.setScalar(1.002);
    this.crack.renderOrder = 3;
    c.world.onEdit = (k) => this.changed.add(k);
    c.world.onChange = (x, y, z) => this.sim.notify(x, y, z);
    this.sim.onPop = (x, y, z, id) => c.debris(x, y, z, id);

    const p = c.player;
    p.onStep = () => c.audio.step(this.groundSound());
    p.onLand = (v) => { c.audio.land(this.groundSound(), v); this.fallDamage(v); };
    p.onJump = () => c.audio.sfx('jump');
    p.onAirJump = () => c.events.emit('airJump', {});
    p.onSplash = (v) => c.audio.splash(v);

    const home = c.world.gen.structures.spawn;
    p.pos.set(home.x + 0.5, 100, home.z + 0.5);
    if (saved) {
      const s = saved.state;
      p.pos.set(s.player.x, s.player.y, s.player.z);
      p.yaw = s.player.yaw; p.pitch = s.player.pitch; p.flying = s.player.flying;
      c.sky.time = s.time;
      this.spawnPoint.fromArray(s.spawn);
      this.spawned = true;
      for (const [name, sys] of Object.entries(this.persistent())) {
        const data = s.systems[name];
        if (data !== undefined) { try { sys.restore(data); } catch (e) { console.error(`Could not restore ${name}:`, e); } }
      }
    }
  }

  private persistent() { const c = this.ctx; return { rpg: c.rpg, rites: c.rites, combat: c.combat, story: c.story, folk: this.folk, eclipse: this.eclipse }; }

  // --- Saving and lifecycle -----------------------------------------------

  private state(): SaveState {
    const c = this.ctx, p = c.player;
    return {
      seed: c.world.seed, time: c.sky.time, mode: c.mode, spawn: this.spawnPoint.toArray(), flags: [...c.flags], stakes: c.stakes.serialize(),
      player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying },
      systems: structuredClone(Object.fromEntries(Object.entries(this.persistent()).map(([k, s]) => [k, s.serialize()]))),
    };
  }

  /** Everything a save file holds: the state and every changed block, not only the ones changed since the last save. */
  private world(): SavedWorld { return { state: this.state(), edits: this.ctx.world.edits }; }

  save(): Promise<void> {
    if (!this.store || !this.spawned || this.night) return Promise.resolve();
    const c = this.ctx, state = this.state();
    const batch = [...this.changed].map((k) => [k, c.world.edits.get(k)!] as [number, Edits]);
    this.changed.clear();
    this.saveClock = 0;
    this.hasSave = true;
    return this.store.write(state, batch).catch((e) => {
      batch.forEach(([k]) => this.changed.add(k));
      console.error('Save failed:', e);
      c.ui.toast('Could not save. Check that your disk is not full.');
    });
  }

  // --- Save files -----------------------------------------------------------

  private download() {
    const c = this.ctx;
    if (!this.spawned) { c.ui.toast('The world is still waking. Try again in a moment.'); return; }
    const name = fileName('save', c.world.seed), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(encode(this.world()))], { type: 'application/json' }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    c.ui.toast(`Saved as ${name}. Keep it somewhere safe.`);
  }

  private async read(file: File): Promise<{ about: string } | { why: string }> {
    if (file.size > 64 * 1024 * 1024) return { why: 'That file is far too big to be a save.' };
    const r = decode(await file.text());
    if (typeof r === 'string') return { why: r };
    this.loaded = r;
    const s = r.state, when = r.saved ? new Date(r.saved).toLocaleString() : 'at an unknown time';
    return { about: `${s.mode === 'builder' ? 'Builder' : 'Story'}, ${s.stakes?.difficulty === 'hard' ? 'Hard' : 'Normal'}, seed ${s.seed}, saved ${when}.` };
  }

  private async replace() {
    const c = this.ctx, r = this.loaded;
    if (!r) return;
    if (!this.store) { c.ui.toast('This browser does not allow saving, so a save cannot be loaded here.'); return; }
    this.spawned = false; // stops the page-hide save from writing this world over the new one
    try { await this.store.replace(r.state, r.edits); } catch (e) { console.error('Loading a save failed:', e); this.spawned = true; c.ui.toast('Could not load it. Check that your disk is not full.'); return; }
    location.reload();
  }

  private async newWorld(o: { seed: string; mode: GameMode; difficulty: Difficulty }) {
    this.spawned = false; // stops the page-hide save from writing the old world back
    await this.store?.clear();
    sessionStorage.setItem(NEW_WORLD, JSON.stringify({ seed: o.seed ? seedFrom(o.seed) : randomSeed(), mode: o.mode, difficulty: o.difficulty }));
    location.reload();
  }

  /**
   * New Game+ in the same world: the house you built is still standing. The page reloads afterwards, so that
   * every scene, duel and villager starts from the new state as if loaded from a save.
   */
  private async again() {
    const c = this.ctx;
    if (c.mode !== 'story' || c.story.chapter < 7) return;
    c.stakes.cycle++;
    c.rpg.newCycle();
    c.story.newCycle();
    carryOver(c.flags);
    await this.save();
    if (this.auto) return;
    this.spawned = false;
    location.reload();
  }

  /** Saves, then reloads into a Long Night on the same world. */
  private async startNight(o: NightPlan) {
    const c = this.ctx;
    if (c.mode !== 'story' || c.story.chapter < 7 || this.night) return;
    await this.save();
    askNight(o);
    if (this.auto) return;
    this.spawned = false;
    location.reload();
  }
  private night: NightPlan | null = null;

  private place0() {
    const c = this.ctx, p = c.player;
    p.pos.y = c.world.topSolid(Math.floor(p.pos.x), Math.floor(p.pos.z)) + 1;
    p.yaw = 0; p.pitch = 0; // out of the grave, towards the lantern tree
    this.spawnPoint.copy(p.pos);
    this.spawned = true;
  }

  private play() {
    const c = this.ctx, first = !c.flags.has('begun') || !this.begun;
    c.audio.start();
    c.ui.show('play');
    c.ui.capture(false);
    if (!this.auto) void this.input.lock();
    if (first && c.mode === 'story' && !this.night) { const fresh = !c.flags.has('begun'); c.flags.add('begun'); this.begun = true; c.story.begin(fresh); }
  }
  private begun = false;

  private respawn() {
    const c = this.ctx;
    c.player.pos.copy(this.spawnPoint);
    c.player.vel.set(0, 0, 0);
    c.combat.revive();
    c.events.emit('respawn', {});
    this.play();
  }

  private bind() {
    const { input } = this, c = this.ctx;
    addEventListener('resize', () => this.resize());
    input.onLockChange = (locked) => {
      if (locked) c.ui.capture(false);
      else if (c.ui.screen === 'play') { c.ui.show('pause'); void this.save(); }
    };
    // Browsers refuse to re-capture the mouse for about a second after Esc.
    input.onLockFailed = () => { if (c.ui.screen === 'play') c.ui.capture(true); };
    input.onWheel = (d) => c.rpg.select(c.rpg.selected + d);
    input.onPress = (code, e) => this.key(code, e instanceof MouseEvent);
    input.onRelease = (code) => { const a = binds.action(code); if (a) this.end(a); };
    this.pad.onPress = (a) => this.act(a);
    this.pad.onRelease = (a) => this.end(a);
    this.pad.onMenu = (k) => this.menuKey(k);
    c.events.on('playerDeath', () => { setTimeout(() => { if (!c.combat.dead) return; c.ui.show('dead'); input.unlock(); }, 1800); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.save(); });
    addEventListener('pagehide', () => void this.save());
  }

  private get chain() { return (this.ctx.combat as Combat).chain; }

  /** Weapons put the mouse in combat mode; anything else mines and builds. */
  private get fighting() { return this.ctx.rpg.heldDef?.kind === 'weapon'; }

  /** A key or mouse button. Mouse buttons arrive only while the mouse is captured. */
  private key(code: string, mouse = false) {
    const c = this.ctx, a = binds.action(code);
    if (c.ui.screen === 'panel') {
      if (a === 'bag' || a === 'use') c.ui.closePanel();
      else if (code === 'Escape') { c.ui.show('pause'); void this.save(); }
      return;
    }
    if (!mouse && (code === 'Backquote' || code === 'F3') && c.ui.screen === 'play') { this.debugOn = !this.debugOn; if (!this.debugOn) c.ui.debug(null); return; }
    if (a) this.act(a);
  }

  /** An action begins, from any device. */
  private act(a: ActionId) {
    const c = this.ctx;
    if (c.ui.screen !== 'play' || c.cam.inCinematic || c.combat.dead) return;
    const rite = RITES[a], panel = PANELS[a];
    if (rite !== undefined) return c.rites.press(rite);
    if (panel) { c.ui.open(panel); this.input.unlock(); this.pad.flush(); return; }
    if (a.startsWith('slot')) return c.rpg.select(+a.slice(4) - 1);
    switch (a) {
      case 'attack': if (this.fighting) c.combat.attack(true); break;
      case 'guard': if (this.fighting) c.combat.guard(true); else this.useHeld(); break;
      case 'lock': c.combat.toggleLock(); break;
      case 'chain': this.chain.press(); break;
      case 'art': if (this.fighting) (c.combat as Combat).arts.press(); break;
      case 'flask':
        // Something else to drink or throw comes first; otherwise the flask key always means the flask.
        if (c.rpg.heldDef?.kind === 'consumable') this.useHeld(); else if (this.fighting || c.combat.hp < c.combat.maxHp) c.rpg.quickFlask(); else this.useHeld();
        break;
      case 'use': this.nearest()?.use(); break;
      case 'camera': c.cam.first = !c.cam.first; break;
      case 'prev': c.rpg.select(c.rpg.selected - 1); break;
      case 'next': c.rpg.select(c.rpg.selected + 1); break;
      case 'sprint': this.shiftAt = this.realTime; break;
      case 'jump':
        if (c.player.canFly && this.realTime - this.spaceAt < 0.3) {
          c.player.flying = !c.player.flying; c.player.vel.y = 0; this.spaceAt = -1;
        } else { this.spaceAt = this.realTime; c.player.pressJump(); }
    }
  }

  /** An action ends. Releases always count, so nothing stays held through a menu. */
  private end(a: ActionId) {
    const c = this.ctx, rite = RITES[a];
    if (rite !== undefined) c.rites.release(rite);
    else if (a === 'attack') c.combat.attack(false);
    else if (a === 'guard') c.combat.guard(false);
    else if (a === 'chain') this.chain.release();
    // A quick tap dodges; holding sprints.
    else if (a === 'sprint' && c.ui.screen === 'play' && this.realTime - this.shiftAt < 0.2) c.combat.dodge();
  }

  /** Whether any key, button or pad button of an action is held. */
  private held(a: ActionId) {
    const codes = binds.keys[a];
    for (let i = 0; i < codes.length; i++) if (this.input.down(codes[i])) return true;
    return this.pad.held(a);
  }

  /** The pad in a menu, a panel, a dialogue or the death screen. */
  private menuKey(k: MenuKey) {
    const c = this.ctx, s = c.ui.screen, focus = document.activeElement as HTMLElement | null;
    const key = (code: string) => (focus ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    if (k === 'pause') { if (s === 'play') { c.ui.show('pause'); this.input.unlock(); void this.save(); } else if (s === 'pause' || s === 'panel') this.play(); return; }
    if (s === 'play') return;
    if (k === 'accept') { if (s === 'dialogue') key('Space'); else if (focus?.matches('button, input[type=file]')) focus.click(); else moveFocus(document.body, 'ArrowDown'); return; }
    if (k === 'back') { if (s === 'panel') c.ui.closePanel(); else if (s === 'dialogue' || s === 'pause' || s === 'title') key('Escape'); return; }
    key(k);
  }

  private nearest() {
    const p = this.ctx.player.pos;
    let best = null, near = Infinity;
    for (const i of this.ctx.interactables.values()) {
      const d = i.pos.distanceTo(p);
      if (d < i.radius && d < near) { near = d; best = i; }
    }
    return best;
  }

  /**
   * The first run guesses a preset from the graphics chip, then watches the first seconds of play and steps down if
   * frames are slow. The choice is saved; after that only the player changes it.
   */
  private pickQuality() {
    const c = this.ctx, s = c.settings, first = !s.quality;
    if (first) this.setQuality(guessQuality(gpuName(this.renderer)));
    this.probe = new QualityProbe(first && !this.auto, (q) => { this.setQuality(q); this.applySettings(); c.ui.toast(`Graphics set to ${PRESETS[q].name} to keep it smooth. Change it in Settings.`); }, s.quality!);
  }

  private setQuality(q: Quality) { choose(this.ctx.settings, q); saveSettings(this.ctx.settings); }

  private applySettings() {
    const c = this.ctx, s = c.settings, q = PRESETS[s.quality ?? 'medium'];
    c.world.radius = s.distance;
    shared.uFogFar.value = (s.distance - 0.6) * 16;
    shared.uFogNear.value = shared.uFogFar.value * 0.62;
    c.sky.setShadowQuality(q.shadows);
    c.post.setQuality(s.quality ?? 'medium');
    (c.fx as Fx).density = q.particles;
    this.meter.show(s.showFps);
    c.audio.setVolume(s.volume / 100);
    c.audio.setMusicVolume(s.music / 100);
    c.audio.setEffectsVolume(s.effects / 100);
    c.audio.setAmbienceVolume(s.ambience / 100);
    c.player.autoJump = s.autoJump;
    // With 4x smoothing, 1.5 looks as clean as full Retina and costs little more than half.
    this.sharp.max = Math.min(devicePixelRatio, q.sharpMax); this.sharp.min = Math.min(q.sharpMin, this.sharp.max);
    this.pixelRatio = this.sharp.max;
    this.resize();
  }

  private resize() {
    this.ctx.post.setSize(innerWidth, innerHeight, this.pixelRatio);
    this.ctx.camera.aspect = innerWidth / innerHeight;
    this.ctx.camera.updateProjectionMatrix();
  }

  // --- World helpers ------------------------------------------------------

  private lightAt(p: THREE.Vector3, out: THREE.Color) {
    const c = this.ctx, [skyL, lamp] = c.world.lightAt(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z));
    const open = Math.pow(skyL, 2.4), glow = Math.pow(lamp, 1.7);
    out.copy(c.sky.light.color).multiplyScalar((c.sky.light.intensity / Math.PI) * 0.6 * open);
    out.r += shared.uSkyLight.value.r * open * 0.9 + 1.4 * glow + 0.03;
    out.g += shared.uSkyLight.value.g * open * 0.9 + 0.95 * glow + 0.03;
    out.b += shared.uSkyLight.value.b * open * 0.9 + 0.58 * glow + 0.035;
    return out;
  }

  private tintAt(x: number, z: number, id: number): number[] {
    const t = B.BLOCKS[id].tint;
    if (t === 'none' || (t === 'grass' && B.BLOCKS[id].shape === 'cube')) return [1, 1, 1];
    if (t !== 'grass') return itemTint(id).map((v) => v / 255);
    const out = [0, 0, 0];
    this.ctx.world.gen.grassTint(x, z, out);
    return out.map((v) => v / 255);
  }

  private crater(at: THREE.Vector3, radius: number, o: { scorch?: number; debris?: boolean } = {}) {
    const w = this.ctx.world, places = w.gen.structures, R = Math.ceil(radius) + 1, cells: [number, number, number, number][] = [];
    const cx = Math.floor(at.x), cy = Math.floor(at.y), cz = Math.floor(at.z);
    let chips = 0;
    for (let y = cy - R; y <= cy + R; y++) for (let z = cz - R; z <= cz + R; z++) for (let x = cx - R; x <= cx + R; x++) {
      const id = w.get(x, y, z);
      if (id <= 0 || id === B.BEDROCK || B.isFurniture(id) || B.waterLevel(id) || places.isProtected(x, y, z)) continue;
      const d = Math.hypot(x + 0.5 - at.x, y + 0.5 - at.y, z + 0.5 - at.z) + (Math.random() - 0.5) * Math.min(1.6, radius * 0.25);
      if (d < radius) {
        cells.push([x, y, z, B.AIR]);
        if (o.debris !== false && chips < 14 && Math.random() < 0.08) { chips++; this.ctx.debris(x, y, z, id); }
      } else if (o.scorch && d < radius + 1.1 && B.OPAQUE[id]) cells.push([x, y, z, o.scorch]);
    }
    w.setMany(cells);
  }

  private fallDamage(v: number) {
    const c = this.ctx;
    if (c.mode === 'story' && v > 19) c.combat.actor.takeDamage({ amount: (v - 18) * 4, element: 'steel', source: null, kind: 'fall', parryable: false });
  }

  private groundSound(): B.SoundKind {
    const p = this.ctx.player.pos;
    for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const id = this.ctx.world.get(Math.floor(p.x + dx), Math.floor(p.y - 0.1), Math.floor(p.z + dz));
      if (id > 0 && B.SOLID[id]) return B.BLOCKS[id].sound;
    }
    return 'grass';
  }

  // --- Building and mining ------------------------------------------------

  private canChange(x: number, y: number, z: number) { return this.ctx.mode === 'builder' || !this.ctx.world.gen.structures.isProtected(x, y, z); }

  private useHeld(): boolean {
    const c = this.ctx, def = c.rpg.heldDef;
    if (def?.kind === 'consumable') return c.rpg.use(c.rpg.selected);
    if (def?.kind === 'block') { this.placePause = 0.24; return this.placeBlock(+def.id.slice(6)); }
    if (def?.kind === 'furniture') { const at = this.target(); return !!at && c.rpg.homestead.place(...at); }
    return false;
  }

  /** The cell that something set down now would go into. */
  private target(): [number, number, number] | null {
    const h = this.hit;
    if (!h) return null;
    return B.REPLACEABLE[h.id] ? [h.x, h.y, h.z] : [h.x + h.normal.x, h.y + h.normal.y, h.z + h.normal.z];
  }

  private placeBlock(id: number): boolean {
    const at = this.target(), c = this.ctx, w = c.world;
    if (!at) return false;
    const [x, y, z] = at;
    const old = w.get(x, y, z);
    if (old < 0 || !B.REPLACEABLE[old] || old === id || !this.canChange(x, y, z)) return false;
    if (B.SOLID[id] && c.player.overlapsCell(x, y, z)) return false;
    if (!canStandOn(id, w.get(x, y - 1, z))) return false;
    if (c.mode === 'story' && !c.rpg.take(`block:${id}`)) return false;
    if (!w.set(x, y, z, id)) return false;
    if (id === B.WATER) c.audio.splash(6); else c.audio.place(B.BLOCKS[id].sound);
    c.hero.play('interact', { speed: 1.6 });
    c.events.emit('blockPlaced', { id, x, y, z });
    return true;
  }

  private build(dt: number) {
    const c = this.ctx, eye = c.player.eye(_eye), k = this.mining;
    const active = !this.fighting && c.ui.screen === 'play' && !c.cam.inCinematic && !c.combat.dead;
    // In third person the crosshair belongs to the camera, so aim from there but keep the reach of the player.
    const from = c.cam.first ? eye : c.camera.position, dir = c.camera.getWorldDirection(_dir);
    let h = active ? raycast(c.world, from, dir, REACH + from.distanceTo(eye)) : null;
    if (h && h.point.distanceTo(eye) > REACH + 0.5) h = null;
    this.hit = h;
    this.outline.visible = !!h;
    if (h) {
      const b = B.hitBox(h.id);
      this.outline.position.set(h.x + (b[0] + b[3]) / 2, h.y + (b[1] + b[4]) / 2, h.z + (b[2] + b[5]) / 2);
      this.outline.scale.set(b[3] - b[0] + 0.004, b[4] - b[1] + 0.004, b[5] - b[2] + 0.004);
    }
    this.placePause -= dt; this.minePause -= dt;
    if (active && this.held('guard') && this.placePause <= 0 && c.rpg.heldDef?.kind === 'block') { this.useHeld(); this.placePause = 0.2; }
    if (!active || !this.held('attack') || !h) { k.active = false; this.crack.visible = false; return; }
    if (!c.hero.current) c.hero.play('interact', { speed: 1.6 });
    if (!k.active || k.x !== h.x || k.y !== h.y || k.z !== h.z) Object.assign(k, { x: h.x, y: h.y, z: h.z, progress: 0, sound: 0, active: true });
    const block = B.BLOCKS[h.id];
    if (this.minePause > 0 || block.hardness === Infinity || !this.canChange(h.x, h.y, h.z) || (B.isFurniture(h.id) && !c.rpg.homestead.mayBreak(h.x, h.y, h.z))) { this.crack.visible = false; return; }
    k.progress += (dt / block.hardness) * (c.mode === 'builder' ? 1 : c.rpg.heldDef?.kind === 'tool' ? 0.8 : 0.35);
    k.sound -= dt;
    if (k.sound <= 0 && k.progress < 0.9) {
      k.sound = 0.19;
      c.audio.dig(block.sound);
      this.debris.chip(h.point, h.normal, h.id, this.tintAt(h.x, h.z, h.id));
    }
    this.crack.visible = B.SOLID[h.id] === 1;
    this.crack.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
    this.crackMat.uniforms.uLayer.value = B.tileIndex('crack0') + clamp(Math.floor(k.progress * 6), 0, 5);
    if (k.progress >= 1) {
      c.world.set(h.x, h.y, h.z, B.AIR);
      c.debris(h.x, h.y, h.z, h.id);
      c.audio.break(block.sound);
      c.events.emit('blockBroken', { id: h.id, x: h.x, y: h.y, z: h.z });
      k.active = false; this.crack.visible = false; this.minePause = 0.09;
    }
  }

  // --- Frame --------------------------------------------------------------

  private frame(now: number) {
    const real = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.realTime += real;
    let scale = 1;
    if (this.stop > 0) { this.stop -= real; scale = 0.03; } else if (this.slow.left > 0) { this.slow.left -= real; scale = this.slow.scale; }
    this.tick(real, real * scale);
    const c = this.ctx, r = this.renderer;
    r.info.reset();
    c.post.render(c.scene, c.camera, () => { if (c.ui.screen !== 'title') c.hero.renderView(r, c.camera); });
    this.reporter.frame();
    this.measure(real);
    if (this.ctx.ui.screen === 'play' && !document.hidden) this.probe.frame(real);
  }

  private tick(real: number, dt: number) {
    const { ctx: c, input } = this, p = c.player, screen = c.ui.screen;
    const running = screen === 'play' || (c.mode === 'builder' && screen === 'panel');
    const control = screen === 'play' && !c.cam.inCinematic && !c.combat.dead;
    if (!running) dt = 0;
    c.time += running ? dt : real * (screen === 'title' ? 1 : 0);
    shared.uTime.value = c.time % 3600;

    c.world.update(p.pos.x, p.pos.z);
    if (!running) {
      const near = c.world.progress(Math.floor(p.pos.x), Math.floor(p.pos.z), 2);
      if (near >= 1 && !this.spawned) this.place0();
      c.ui.setReady(near, this.hasSave);
      if (this.auto && near >= 1 && screen === 'title') this.play();
    }
    const [mx, my] = input.takeMouse(), pad = this.pad, flip = c.settings.invertY ? -1 : 1;
    pad.update(real, !control);
    if (control) {
      p.look(mx, my * flip, (c.settings.sensitivity / 50) * 0.0022);
      const [lx, ly] = stickLook(c, pad.look.x, pad.look.y * flip, real, c.settings.aimAssist);
      if (lx || ly) p.look(lx, ly, 1);
    }

    if (running) {
      const f = control ? clamp(+this.held('forward') - +this.held('back') + pad.move.y, -1, 1) : 0;
      const s = control ? clamp(+this.held('right') - +this.held('left') + pad.move.x, -1, 1) : 0;
      p.update(dt, {
        forward: f, strafe: s, jump: control && this.held('jump'), sneak: control && this.held('sneak'),
        sprint: control && this.held('sprint') && this.realTime - this.shiftAt > 0.2,
      });
      this.motion(dt, f, s);
      this.actors.update(dt);
      c.combat.update(dt);
      c.rites.update(dt);
      c.rpg.update(dt);
      if (!this.night) c.story.update(dt);
      for (const e of this.extras) e.update(dt);
      this.sim.update(dt);
      this.enterSites();
      c.ui.prompt(control ? this.nearest()?.prompt ?? null : null);
      this.saveClock += dt;
      if (this.saveClock > (this.changed.size ? 5 : 20)) void this.save();
    }
    c.hero.setView(c.cam.first && !c.cam.inCinematic);
    if (!running) (c.hero as Hero).prepare();
    c.fx.update(dt);
    this.debris.update(dt);
    c.cam.update(screen === 'title' ? real : dt);
    c.sky.update(running ? dt : 0, c.camera.position);
    c.world.cull(c.camera.position, c.sky.light);
    this.build(dt);
    const e = c.camera.position, under = screen !== 'title' && B.waterLevel(c.world.get(Math.floor(e.x), Math.floor(e.y + 0.12), Math.floor(e.z))) > 0;
    shared.uUnder.value = under ? 1 : 0;
    document.body.classList.toggle('wet', under);
    c.audio.update(real, e, p.yaw);
    c.post.update(real);
    c.ui.update(real);
  }

  private motion(dt: number, forward: number, strafe: number) {
    const c = this.ctx, p = c.player, held = c.rpg.held, def = c.rpg.heldDef;
    const key = held ? held.id + temper(held.level) + (held.enchants?.map((e) => e.id).join() ?? '') : '';
    if (key !== this.heldKey) {
      this.heldKey = key;
      c.hero.setBlock(def?.kind === 'block' ? +def.id.slice(6) : null);
      c.hero.setWeapon(def?.kind === 'weapon' ? (def.id as never) : null, edgeElement(c.rpg, held), held?.level);
    }
    c.hero.setGarb(c.rpg.garb);
    c.hero.update(dt, {
      pos: p.pos, yaw: p.yaw, pitch: p.pitch, move: _move.set(strafe, forward), speed: Math.hypot(p.vel.x, p.vel.z), vy: p.vel.y,
      onGround: p.onGround || p.wallRunning > 0, sneaking: p.sneaking, sprinting: p.sprinting, swimming: p.inWater && !p.flying, flying: p.flying,
      stride: p.stride, walk: p.walkAmount, light: this.lightAt(p.pos, _light), time: c.time,
    });
  }
  private heldKey: string | null = null;

  private enterSites() {
    const p = this.ctx.player.pos, now = this.ctx.sites(p.x, p.z, 0)[0] ?? null;
    if (now?.id === this.site?.id) return;
    this.site = now;
    if (now) this.ctx.events.emit('siteEntered', { site: now });
  }

  private measure(dt: number) {
    const f = this.fps, c = this.ctx;
    f.frames++; f.clock += dt;
    if (f.clock < 0.5) return;
    f.value = Math.round(f.frames / f.clock);
    f.frames = f.clock = 0;
    this.meter.set(f.value);
    if (c.ui.screen === 'play' && !document.hidden) this.adapt(f.value);
    if (!this.debugOn) return;
    const p = c.player.pos, i = this.renderer.info.render, st = c.world.stats();
    c.ui.debug([
      `${f.value} fps   ${i.calls} draws   ${(i.triangles / 1e6).toFixed(2)}M triangles`,
      `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}   sea ${SEA}`,
      `${BIOMES[c.world.gen.column(Math.floor(p.x), Math.floor(p.z)).biome]}   seed ${c.world.seed}   ${this.site?.name ?? ''}`,
      `${st.chunks} chunks   ${st.busy} jobs   ${c.actors.list.length} actors   ${this.pixelRatio.toFixed(2)}x`,
    ].join('\n'));
  }

  /**
   * Called every half second. Trades sharpness for smoothness when the graphics chip falls behind, as in a crowded
   * fight, and gives it back once things are calm. A step up that fails right away makes the next try wait longer.
   */
  private adapt(fps: number) {
    const s = this.sharp, was = this.pixelRatio;
    s.since += 0.5;
    if (fps < 54) { s.good = 0; s.bad++; } else { s.bad = 0; s.good += 0.5; }
    if (s.bad >= 2 && was > s.min) {
      if (s.raised && s.since < 5) s.wait = Math.min(120, s.wait * 2);
      this.pixelRatio = Math.max(s.min, was - 0.25); s.raised = false;
    } else if (s.good >= s.wait && was < s.max) { this.pixelRatio = Math.min(s.max, was + 0.25); s.raised = true; }
    if (this.pixelRatio === was) return;
    s.bad = s.good = s.since = 0;
    this.resize();
  }

  get frameRate() { return this.fps.value; }
}

const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _light = new THREE.Color(), _move = new THREE.Vector2();
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
function seedFrom(text: string): number {
  if (/^\d{1,9}$/.test(text)) return +text;
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 1;
}

declare global { interface Window { game: Game } }
// Creating the game already fails where the browser has no 3D graphics, so that is caught too.
try {
  window.game = new Game();
  await window.game.start();
} catch (e) {
  console.error(e);
  document.getElementById('tagline')!.textContent = 'The game could not start. Try the latest Chrome or Safari with hardware acceleration on.';
  for (const b of document.querySelectorAll<HTMLElement>('#menu nav button')) b.hidden = true;
}
