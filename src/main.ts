import * as THREE from 'three';
import * as B from './blocks';
import { BIOMES, FOREST, PLAINS, SEA, WorldGen } from './worldgen';
import { World, type Edits } from './world';
import { Sky } from './sky';
import { Player } from './player';
import { Avatar } from './avatar';
import { Debris } from './debris';
import { Simulation, canStandOn } from './sim';
import { Sound } from './audio';
import { Input } from './input';
import { UI, type Screen } from './ui';
import { SaveStore, type SaveState } from './save';
import { loadSettings, saveSettings } from './settings';
import { raycast, type Hit } from './raycast';
import { isFlat, itemGeometry, itemTint } from './item';
import { itemMaterial, shared } from './materials';
import { createTileTexture } from './textures';
import { clamp, lerp } from './noise';

const REACH = 5.5;
const STARTER = ['stone_bricks', 'oak_planks', 'glass', 'oak_log', 'bricks', 'lamp', 'torch', 'grass', 'water'].map(B.blockId);
const TIMES: [string, number][] = [['Morning', 0.09], ['Midday', 0.33], ['Sunset', 0.615], ['Night', 0.8]];

class Game {
  readonly settings = loadSettings();
  readonly renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance',
  });
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(75, 1, 0.08, 1400);
  readonly input = new Input(this.renderer.domElement);
  readonly ui = new UI(this.settings);
  readonly sound = new Sound();
  screen: Screen = 'title';
  world!: World;
  sky!: Sky;
  player!: Player;
  sim!: Simulation;
  debris!: Debris;
  hotbar = [...STARTER];
  slot = 0;
  /** 0 first person, 1 behind, 2 in front. */
  view = 0;
  private avatar = new Avatar();
  private store: SaveStore | null = null;
  private fresh = true;
  private needsSpawn = true;

  // Held item, drawn in its own pass so it never clips into walls
  private handScene = new THREE.Scene();
  private handCamera = new THREE.PerspectiveCamera(62, 1, 0.01, 10);
  private hand = new THREE.Group();
  private itemMat = itemMaterial();
  private handItem = new THREE.Mesh(itemGeometry(STARTER[0]), this.itemMat);
  private avatarItem = new THREE.Mesh(itemGeometry(STARTER[0]), this.itemMat);
  private equip = 1;
  private swing = 0;
  private sway = new THREE.Vector2();

  // Block targeting
  private hit: Hit | null = null;
  private outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0x0a0c08, transparent: true, opacity: 0.7 }),
  );
  private crackMat = itemMaterial({ overlay: true });
  private crack = new THREE.Mesh(itemGeometry(B.STONE), this.crackMat);
  private breaking = { x: 0, y: 0, z: 0, progress: 0, sound: 0, active: false };
  private breakPause = 0;
  private placePause = 0;

  private last = performance.now();
  private time = 0;
  private lastSpace = -1;
  private lastForward = -1;
  private runLatch = false;
  private fovScale = 1;
  private changed = new Set<number>();
  private saveClock = 0;
  private debugOn = false;
  private fps = { frames: 0, clock: 0, value: 0, slow: 0 };
  private pixelRatio = 1;

  async start() {
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.autoClear = false;
    r.info.autoReset = false;
    shared.uTiles.value = createTileTexture(Math.min(8, r.capabilities.getMaxAnisotropy()));

    this.scene.add(this.camera, this.outline, this.crack, this.avatar.root);
    this.outline.visible = this.crack.visible = false;
    this.crack.scale.setScalar(1.002);
    this.crack.renderOrder = 3;
    this.avatar.hand.add(this.avatarItem);
    this.handScene.add(this.hand);
    this.hand.add(this.handItem);

    this.bind();
    addEventListener('resize', () => this.resize());
    let saved: { state: SaveState; edits: Map<number, Edits> } | null = null;
    try {
      this.store = await SaveStore.open();
      saved = await this.store.load();
    } catch (e) {
      console.warn('Saving is unavailable:', e);
      this.ui.toast('Your browser blocked saving, so this world will not be kept.');
    }
    this.openWorld(saved?.state.seed ?? randomSeed(), saved);
    this.applySettings();
    this.ui.show('title');
    r.setAnimationLoop((t) => this.frame(t));
  }

  // --- World lifecycle ----------------------------------------------------

  private openWorld(seed: number, saved: { state: SaveState; edits: Map<number, Edits> } | null) {
    this.world?.dispose();
    this.sky?.dispose();
    this.debris?.mesh.removeFromParent();
    this.changed.clear();

    this.world = new World(seed, saved?.edits ?? new Map());
    this.sky = new Sky(this.scene, seed);
    this.player = new Player(this.world);
    this.sim = new Simulation(this.world);
    this.debris = new Debris(this.world);
    this.scene.add(this.world.group, this.debris.mesh);
    this.world.onEdit = (k) => this.changed.add(k);
    this.world.onChange = (x, y, z) => this.sim.notify(x, y, z);
    this.sim.onPop = (x, y, z, id) => this.debris.burst(x, y, z, id, this.tintAt(x, z, id));

    const p = this.player;
    p.onStep = () => this.sound.step(this.groundSound());
    p.onLand = (v) => this.sound.land(this.groundSound(), v);
    p.onSplash = (v) => this.sound.splash(v);

    this.fresh = this.needsSpawn = !saved;
    if (saved) {
      const s = saved.state;
      p.pos.set(s.player.x, s.player.y, s.player.z);
      p.yaw = s.player.yaw; p.pitch = s.player.pitch; p.flying = s.player.flying;
      this.sky.time = s.time;
      this.hotbar = s.hotbar.map((id) => (B.BLOCKS[id] ? id : B.STONE));
      this.slot = s.slot;
    } else {
      const [x, z] = findSpawn(this.world.gen);
      p.pos.set(x + 0.5, 100, z + 0.5);
      this.hotbar = [...STARTER];
      this.slot = 0;
    }
    this.hit = null;
    this.breaking.active = false;
    this.selectSlot(this.slot, false);
    this.applySettings();
  }

  /** Picks open grass near the spawn point once the terrain exists. */
  private placeOnGround() {
    const p = this.player, bx = Math.floor(p.pos.x), bz = Math.floor(p.pos.z), w = this.world;
    this.needsSpawn = false;
    // Prefer flat, open ground, and accept rougher spots only if there is none nearby.
    for (const slope of [2, 4, 7]) {
      for (let r = 0; r < 28; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = bx + dx, z = bz + dz, y = w.topSolid(x, z);
        if (w.get(x, y, z) !== B.GRASS || !this.isOpen(x, y, z, slope)) continue;
        p.pos.set(x + 0.5, y + 1, z + 0.5);
        p.yaw = this.bestView();
        return;
      }
    }
    p.pos.y = w.topSolid(bx, bz) + 1;
    p.yaw = this.bestView();
  }

  /** No trees or cliffs within a few blocks. */
  private isOpen(x: number, y: number, z: number, slope: number) {
    for (let dz = -6; dz <= 6; dz += 2) for (let dx = -6; dx <= 6; dx += 2) {
      if (Math.abs(this.world.topSolid(x + dx, z + dz) - y) > slope) return false;
    }
    return true;
  }

  /** Direction with the longest clear view, so the first thing you see is a landscape. */
  private bestView() {
    const eye = this.player.eye(new THREE.Vector3());
    let best = 0, far = -1;
    for (let k = 0; k < 24; k++) {
      const yaw = (k / 24) * Math.PI * 2;
      let sum = 0;
      for (const o of [-0.35, 0, 0.35]) {
        const d = new THREE.Vector3(-Math.sin(yaw + o), 0.02, -Math.cos(yaw + o)).normalize();
        sum += raycast(this.world, eye, d, 70)?.dist ?? 70;
      }
      if (sum > far) { far = sum; best = yaw; }
    }
    return best;
  }

  save(): Promise<void> {
    if (!this.store || this.needsSpawn) return Promise.resolve();
    const p = this.player;
    const state: SaveState = {
      seed: this.world.seed, time: this.sky.time, hotbar: this.hotbar, slot: this.slot,
      player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying },
    };
    const batch = [...this.changed].map((k) => [k, this.world.edits.get(k)!] as [number, Edits]);
    this.changed.clear();
    this.saveClock = 0;
    return this.store.write(state, batch).catch((e) => {
      batch.forEach(([k]) => this.changed.add(k));
      console.error('Save failed:', e);
      this.ui.toast('Could not save. Check that your disk is not full.');
    });
  }

  // --- Screens and controls -----------------------------------------------

  private setScreen(s: Screen) {
    this.screen = s;
    this.ui.show(s);
    this.ui.needsCapture(false);
  }

  private play() {
    this.sound.start();
    this.fresh = false;
    this.setScreen('play');
    void this.input.lock();
  }

  private bind() {
    const { ui, input } = this;
    ui.onPlay = () => this.play();
    ui.onQuit = () => { void this.save(); this.setScreen('title'); };
    ui.onClick = () => this.sound.click();
    ui.onSettings = () => { saveSettings(this.settings); this.applySettings(); };
    ui.onNewWorld = async (text) => {
      this.sound.start();
      await this.store?.clear().catch((e) => console.error(e));
      this.openWorld(text ? seedFrom(text) : randomSeed(), null);
      this.setScreen('title');
    };
    ui.onPick = (id) => { this.hotbar[this.slot] = id; this.selectSlot(this.slot); };
    ui.onSlot = (i) => this.selectSlot(i);
    ui.onCloseInventory = () => this.play();

    input.onLockChange = (locked) => {
      if (locked) this.ui.needsCapture(false);
      else if (this.screen === 'play') { this.setScreen('pause'); void this.save(); }
    };
    // Browsers refuse to re-capture the mouse for about a second after Esc.
    input.onLockFailed = () => { if (this.screen === 'play') this.ui.needsCapture(true); };
    input.onWheel = (d) => this.selectSlot((this.slot + d + 9) % 9);
    input.onButton = (b) => {
      if (this.screen !== 'play') return;
      if (b === 2) { this.place(); this.placePause = 0.24; }
      if (b === 1) this.copyBlock();
    };
    input.onKey = (code) => this.key(code);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.save(); });
    addEventListener('pagehide', () => void this.save());
  }

  private key(code: string) {
    const digit = /^Digit([1-9])$/.exec(code);
    if (this.screen === 'inventory') {
      if (code === 'KeyE') this.play();
      else if (code === 'Escape') { this.setScreen('pause'); void this.save(); }
      else if (digit) {
        if (this.ui.hovered) this.hotbar[+digit[1] - 1] = this.ui.hovered;
        this.selectSlot(+digit[1] - 1);
      }
      return;
    }
    if (this.screen !== 'play') return;
    if (digit) return this.selectSlot(+digit[1] - 1);
    switch (code) {
      case 'KeyE': this.setScreen('inventory'); this.input.unlock(); break;
      case 'KeyQ': this.copyBlock(); break;
      case 'KeyF': this.place(); this.placePause = 0.24; break;
      case 'KeyV': this.view = (this.view + 1) % 3; break;
      case 'KeyT': {
        const next = TIMES.find(([, t]) => t > this.sky.time + 0.01) ?? TIMES[0];
        this.sky.time = next[1];
        this.ui.toast(next[0]);
        break;
      }
      case 'Backquote': case 'F3': this.debugOn = !this.debugOn; if (!this.debugOn) this.ui.debug(null); break;
      case 'KeyW': case 'ArrowUp':
        this.runLatch = this.time - this.lastForward < 0.28;
        this.lastForward = this.time;
        break;
      case 'Space':
        if (this.time - this.lastSpace < 0.3) {
          this.player.flying = !this.player.flying;
          this.player.vel.y = 0;
          this.lastSpace = -1;
          this.ui.toast(this.player.flying ? 'Flying' : 'Walking');
        } else {
          this.lastSpace = this.time;
          this.player.pressJump();
        }
        break;
    }
  }

  private selectSlot(i: number, announce = true) {
    const before = this.handItem.geometry;
    this.slot = i;
    const id = this.hotbar[i];
    this.ui.hotbar(this.hotbar, i, announce);
    this.handItem.geometry = this.avatarItem.geometry = itemGeometry(id);
    this.avatarItem.position.set(0, isFlat(id) ? 0.5 : 0, -0.25);
    if (before !== this.handItem.geometry) this.equip = 0;
  }

  private applySettings() {
    const s = this.settings;
    this.world.radius = s.distance;
    shared.uFogFar.value = (s.distance - 0.6) * 16;
    shared.uFogNear.value = shared.uFogFar.value * 0.62;
    this.sky.setShadowQuality(s.fancy);
    this.sound.setVolume(s.volume / 100);
    this.player.autoJump = s.autoJump;
    this.pixelRatio = Math.min(devicePixelRatio, s.fancy ? 2 : 1);
    this.fps.slow = 0;
    this.resize();
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.handCamera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.handCamera.updateProjectionMatrix();
  }

  // --- Building -----------------------------------------------------------

  private tintAt(x: number, z: number, id: number): number[] {
    const t = B.BLOCKS[id].tint;
    if (t === 'none') return [1, 1, 1];
    if (t !== 'grass') return itemTint(id).map((v) => v / 255);
    const out = [0, 0, 0];
    this.world.gen.grassTint(x, z, out);
    // Broken grass blocks throw up soil, which is not tinted.
    return B.BLOCKS[id].shape === 'cube' ? [1, 1, 1] : out.map((v) => v / 255);
  }

  private groundSound(): B.SoundKind {
    const p = this.player.pos;
    for (const [dx, dz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      const id = this.world.get(Math.floor(p.x + dx), Math.floor(p.y - 0.1), Math.floor(p.z + dz));
      if (id > 0 && B.SOLID[id]) return B.BLOCKS[id].sound;
    }
    return 'grass';
  }

  private copyBlock() {
    if (!this.hit) return;
    const found = this.hotbar.indexOf(this.hit.id);
    if (found >= 0) return this.selectSlot(found);
    this.hotbar[this.slot] = this.hit.id;
    this.selectSlot(this.slot);
  }

  place(): boolean {
    const h = this.hit;
    if (!h) return false;
    const id = this.hotbar[this.slot];
    let { x, y, z } = h;
    if (!B.REPLACEABLE[h.id]) { x += h.normal.x; y += h.normal.y; z += h.normal.z; }
    const old = this.world.get(x, y, z);
    if (old < 0 || !B.REPLACEABLE[old] || old === id) return false;
    if (B.SOLID[id] && this.player.overlapsCell(x, y, z)) return false;
    if (!canStandOn(id, this.world.get(x, y - 1, z))) return false;
    if (!this.world.set(x, y, z, id)) return false;
    if (id === B.WATER) this.sound.splash(6); else this.sound.place(B.BLOCKS[id].sound);
    this.swing = 1;
    return true;
  }

  breakBlock(h: Hit) {
    this.world.set(h.x, h.y, h.z, B.AIR);
    this.debris.burst(h.x, h.y, h.z, h.id, this.tintAt(h.x, h.z, h.id));
    this.sound.break(B.BLOCKS[h.id].sound);
  }

  private interact(dt: number, eye: THREE.Vector3, dir: THREE.Vector3) {
    const h = (this.hit = raycast(this.world, eye, dir, REACH));
    this.outline.visible = !!h;
    if (h) {
      const b = B.hitBox(h.id);
      this.outline.position.set(h.x + (b[0] + b[3]) / 2, h.y + (b[1] + b[4]) / 2, h.z + (b[2] + b[5]) / 2);
      this.outline.scale.set(b[3] - b[0] + 0.004, b[4] - b[1] + 0.004, b[5] - b[2] + 0.004);
    }

    this.placePause -= dt;
    if ((this.input.right || this.input.down('KeyF')) && this.placePause <= 0) { this.place(); this.placePause = 0.2; }

    const k = this.breaking;
    this.breakPause -= dt;
    if (this.input.left && this.swing <= 0) this.swing = 1;
    if (!this.input.left || !h) { k.active = false; this.crack.visible = false; return; }
    if (!k.active || k.x !== h.x || k.y !== h.y || k.z !== h.z) Object.assign(k, { x: h.x, y: h.y, z: h.z, progress: 0, sound: 0, active: true });
    const block = B.BLOCKS[h.id];
    if (this.breakPause > 0 || block.hardness === Infinity) { this.crack.visible = false; return; }
    k.progress += dt / block.hardness;
    k.sound -= dt;
    if (k.sound <= 0 && k.progress < 0.9) {
      k.sound = 0.19;
      this.sound.dig(block.sound);
      this.debris.chip(h.point, h.normal, h.id, this.tintAt(h.x, h.z, h.id));
    }
    this.crack.visible = B.SOLID[h.id] === 1;
    this.crack.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
    this.crackMat.uniforms.uLayer.value = B.tileIndex('crack0') + clamp(Math.floor(k.progress * 6), 0, 5);
    if (k.progress >= 1) {
      this.breakBlock(h);
      k.active = false;
      this.crack.visible = false;
      this.breakPause = 0.09;
    }
  }

  // --- Frame --------------------------------------------------------------

  private frame(now: number) {
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    this.time += dt;
    this.tick(dt);
    this.render();
    this.measure(dt);
  }

  private tick(dt: number) {
    const { player: p, world, input } = this;
    const playing = this.screen === 'play', active = playing || this.screen === 'inventory';
    shared.uTime.value = this.time % 3600;

    world.update(p.pos.x, p.pos.z);
    if (!active) {
      const near = world.progress(Math.floor(p.pos.x), Math.floor(p.pos.z), 2);
      if (near >= 1 && this.needsSpawn) this.placeOnGround();
      this.ui.setReady(near, this.fresh);
    }

    if (playing) {
      const [mx, my] = input.takeMouse();
      const s = (this.settings.sensitivity / 50) * 0.0022;
      p.look(mx, my, s);
      this.sway.x = clamp(this.sway.x - mx * 0.00035, -0.06, 0.06);
      this.sway.y = clamp(this.sway.y + my * 0.00035, -0.06, 0.06);
    }
    if (active) {
      const f = playing ? +input.down('KeyW', 'ArrowUp') - +input.down('KeyS', 'ArrowDown') : 0;
      const r = playing ? +input.down('KeyD', 'ArrowRight') - +input.down('KeyA', 'ArrowLeft') : 0;
      if (f <= 0) this.runLatch = false;
      p.update(dt, {
        forward: f, strafe: r, jump: playing && input.down('Space'),
        sneak: playing && input.down('KeyC'), sprint: playing && (input.down('ShiftLeft', 'ShiftRight') || this.runLatch),
      });
      this.sim.update(dt);
      this.saveClock += dt;
      if (this.saveClock > (this.changed.size ? 4 : 20)) void this.save();
    }
    this.debris.update(dt);
    this.placeCamera(dt, active);
    this.sky.update(active ? dt : 0, this.camera.position);

    const eye = p.eye(_eye);
    const dir = _dir.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
    if (playing) this.interact(dt, eye, dir);
    else { this.outline.visible = this.crack.visible = false; this.breaking.active = false; }

    const under = active ? this.cameraInWater() : false;
    shared.uUnder.value = under ? 1 : 0;
    this.ui.underwater(under);
    this.updateBodies(dt, eye, active);
  }

  private cameraInWater() {
    if (this.view === 0) return this.player.headInWater;
    const c = this.camera.position;
    return B.waterLevel(this.world.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z))) > 0;
  }

  private placeCamera(dt: number, active: boolean) {
    const p = this.player, c = this.camera;
    c.rotation.order = 'YXZ';
    if (!active && this.screen === 'title') {
      // Slow fly-around behind the title screen
      const a = this.time * 0.035, r = 30, y = Math.max(SEA, p.pos.y);
      c.position.set(p.pos.x + Math.sin(a) * r, y + 21, p.pos.z + Math.cos(a) * r);
      c.rotation.set(-0.36, a + 0.25, 0);
      this.setFov(this.settings.fov);
      return;
    }
    const eye = p.eye(_eye);
    eye.y -= p.dip;
    const bob = this.settings.bobbing ? p.walkAmount : 0, phase = p.stride * 1.55;
    if (this.view === 0) {
      const side = Math.sin(phase) * 0.045 * bob;
      c.position.set(eye.x + Math.cos(p.yaw) * side, eye.y - Math.abs(Math.cos(phase)) * 0.06 * bob, eye.z - Math.sin(p.yaw) * side);
      c.rotation.set(p.pitch, p.yaw, -Math.sin(phase) * 0.004 * bob);
    } else {
      const flip = this.view === 2 ? -1 : 1;
      const back = _dir.set(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch)).multiplyScalar(flip);
      const wall = raycast(this.world, eye, back, 4.4, true);
      c.position.copy(eye).addScaledVector(back, wall ? Math.max(0.3, wall.dist - 0.25) : 4.2);
      c.rotation.set(p.pitch * flip, p.yaw + (flip < 0 ? Math.PI : 0), 0);
    }
    const running = p.sprinting && Math.hypot(p.vel.x, p.vel.z) > 5;
    this.fovScale = lerp(this.fovScale, (running ? 1.1 : 1) * (p.headInWater ? 0.93 : 1), 1 - Math.exp(-dt * 8));
    this.setFov(this.settings.fov * this.fovScale);
  }

  private setFov(f: number) {
    if (Math.abs(this.camera.fov - f) < 0.01) return;
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
  }

  private updateBodies(dt: number, eye: THREE.Vector3, active: boolean) {
    const p = this.player;
    this.swing = Math.max(0, this.swing - dt / 0.26);
    this.equip = Math.min(1, this.equip + dt / 0.18);
    this.sway.multiplyScalar(Math.exp(-dt * 9));

    // Items and the character are lit by the block light where the player stands.
    const [skyL, lamp] = this.world.lightAt(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
    const open = Math.pow(skyL, 2.4), glow = Math.pow(lamp, 2);
    const light = (this.itemMat.uniforms.uLightColor.value as THREE.Color).copy(this.sky.light.color)
      .multiplyScalar((this.sky.light.intensity / Math.PI) * 0.6 * open);
    light.add(_color.copy(shared.uSkyLight.value).multiplyScalar(open * 0.9)).add(_color.setRGB(1.1 * glow, 0.75 * glow, 0.44 * glow)).addScalar(0.02);

    const id = this.hotbar[this.slot], third = active && this.view !== 0;
    this.avatar.root.visible = active || this.screen === 'pause';
    this.avatar.setVisible(third || this.screen === 'pause' && this.view !== 0);
    this.avatar.update(dt, {
      pos: p.pos, yaw: p.yaw, pitch: p.pitch, stride: p.stride, walk: p.walkAmount, onGround: p.onGround, sneaking: p.sneaking,
      swimming: p.inWater && !p.flying, flying: p.flying, swing: this.swing, holding: true, light: Math.max(0.06, open, glow), time: this.time,
    });

    // First-person hand
    const flat = isFlat(id), s = Math.sin(this.swing * Math.PI), s2 = Math.sin(Math.sqrt(this.swing) * Math.PI);
    const bob = this.settings.bobbing ? p.walkAmount : 0, phase = p.stride * 1.55;
    this.hand.position.set(
      0.74 + Math.sin(phase) * 0.026 * bob - s2 * 0.3 + this.sway.x,
      -0.6 - Math.abs(Math.cos(phase)) * 0.03 * bob - (1 - this.equip) * 0.55 + s2 * 0.14 + this.sway.y - p.dip * 0.3,
      -1.2 - s * 0.24,
    );
    this.hand.rotation.set(-s2 * 0.75, 0.12 + s2 * 0.35, s2 * 0.15);
    this.handItem.scale.setScalar(flat ? 0.38 : 0.29);
    this.handItem.position.set(0, flat ? 0.16 : 0.02, 0);
    this.handItem.rotation.set(flat ? 0 : 0.06, flat ? -0.35 : Math.PI / 4 - 0.12, 0);
  }

  private render() {
    const r = this.renderer;
    r.info.reset();
    r.clear();
    r.render(this.scene, this.camera);
    if ((this.screen === 'play' || this.screen === 'inventory') && this.view === 0) {
      r.clearDepth();
      r.render(this.handScene, this.handCamera);
    }
  }

  private measure(dt: number) {
    const f = this.fps;
    f.frames++; f.clock += dt;
    if (f.clock < 0.5) return;
    f.value = Math.round(f.frames / f.clock);
    f.frames = f.clock = 0;
    // If the Mac cannot keep up for a while, trade sharpness for smoothness.
    if (this.screen === 'play' && !document.hidden) {
      f.slow = f.value < 45 ? f.slow + 1 : Math.max(0, f.slow - 1);
      if (f.slow >= 8 && this.pixelRatio > 0.8) { this.pixelRatio -= 0.25; f.slow = 0; this.resize(); }
    }
    if (this.debugOn) {
      const p = this.player.pos, x = Math.floor(p.x), z = Math.floor(p.z), i = this.renderer.info.render, st = this.world.stats();
      this.ui.debug([
        `${f.value} fps   ${i.calls} draws   ${(i.triangles / 1e6).toFixed(2)}M triangles`,
        `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}`,
        `${BIOMES[this.world.gen.column(x, z).biome]}   seed ${this.world.seed}`,
        `${st.chunks} chunks   ${st.busy} jobs   ${this.pixelRatio.toFixed(2)}x scale`,
      ].join('\n'));
    }
  }

  get frameRate() { return this.fps.value; }
}

const _eye = new THREE.Vector3(), _dir = new THREE.Vector3(), _color = new THREE.Color();

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);
function seedFrom(text: string): number {
  if (/^\d{1,9}$/.test(text)) return +text;
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 1;
}

/** Nearest gentle, grassy land to the origin. */
function findSpawn(gen: WorldGen): [number, number] {
  // Open plains make the best first view; fall back to forest on worlds without any nearby.
  for (const biome of [PLAINS, FOREST]) {
    for (let r = 0; r < 60; r++) {
      const n = Math.max(1, r * 4);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, x = Math.round(Math.cos(a) * r * 24), z = Math.round(Math.sin(a) * r * 24);
        const c = gen.column(x, z);
        if (c.biome === biome && c.h > SEA + 2 && c.h < SEA + 22) return [x, z];
      }
    }
  }
  return [0, 0];
}

const game = new Game();
declare global { interface Window { game: Game } }
window.game = game;
game.start().catch((e) => {
  console.error(e);
  document.getElementById('tagline')!.textContent = 'The game could not start. Try the latest Chrome or Safari with hardware acceleration on.';
});
