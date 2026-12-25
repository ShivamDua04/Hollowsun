import * as THREE from 'three';
import type { Ctx, Humanoid, HumanoidLook, Marker, Site } from '../core/contract';
import { makeHumanoid } from '../models/humanoid';
import type { NpcId } from './types';

const LOOKS: Record<NpcId, HumanoidLook> = {
  maren: { height: 1.74, skin: 0xb87c5a, hair: 0xe9e0d0, hairStyle: 'ponytail', eyes: 0xffb067, outfit: 'coat', primary: 0x6b3f25, secondary: 0x241a22, accent: 0xff7a1f },
  tomo: { height: 1.7, skin: 0xe0c4a8, hair: 0x2a1c16, hairStyle: 'wild', eyes: 0xffb82e, outfit: 'kimono', primary: 0x7a1420, secondary: 0x1c1218, accent: 0xffb82e, mask: 'fox', scarf: true },
  'brother-ash': { height: 1.84, skin: 0xd8c5b1, hair: 0x9a928c, hairStyle: 'hood', eyes: 0xb8b4b0, outfit: 'robe', primary: 0x3a333f, secondary: 0x1f1a24, accent: 0xa8f0ff, mask: 'half', cape: true },
  iori: { height: 1.56, skin: 0xf4fbff, hair: 0xcfe6f2, hairStyle: 'long', eyes: 0x9fd8f0, eyeGlow: 0xbfeaff, outfit: 'dress', primary: 0xe4f3fa, secondary: 0xb9dced, accent: 0xe3122c },
};
export const NAMES: Record<NpcId, string> = { maren: 'Maren', tomo: 'Tomo', 'brother-ash': 'Brother Ash', iori: 'Iori' };
const RESIDENTS: NpcId[] = ['maren', 'tomo', 'brother-ash'];

interface Person { id: NpcId; at: THREE.Vector3; home: number; yaw: number; body: Humanoid | null; light: THREE.Color; speaks: number; talking: boolean }
const person = (id: NpcId, at: THREE.Vector3, yaw: number): Person => ({ id, at, home: yaw, yaw, body: null, light: new THREE.Color(), speaks: 0, talking: false });

/** The people of the Last Lantern, and Iori when she chooses to be seen. */
export class People {
  private all = new Map<NpcId, Person>();
  private mark: THREE.Mesh[] = [];
  private ghost = 0; private float = 0;

  constructor(private ctx: Ctx, private use: (id: NpcId) => void, private news: (id: NpcId) => boolean, private gone: () => boolean) {}

  /** Finds everyone's place. Worlds without markers get a circle around the lantern. */
  settle(home: Site) {
    const places = this.ctx.world.gen.structures, r = (home.radius + 16) >> 4, cx = home.x >> 4, cz = home.z >> 4, found = new Map<string, Marker>();
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const m of places.markersIn(cx + i, cz + j)) if (m.kind === 'npc' && m.type) found.set(m.type, m);
    RESIDENTS.forEach((id, i) => {
      const m = found.get(id), a = 0.6 + i * 1.5, x = m?.x ?? home.x + Math.round(Math.cos(a) * 7), z = m?.z ?? home.z + Math.round(Math.sin(a) * 7);
      this.all.set(id, person(id, new THREE.Vector3(x + 0.5, m?.y ?? -1, z + 0.5), m?.yaw ?? Math.atan2(home.x - x, home.z - z)));
    });
  }

  where(id: NpcId): THREE.Vector3 | null { const p = this.all.get(id); return p && p.at.y >= 0 ? p.at : null; }

  /** Iori steps out of the light in front of the player. */
  summon(seconds = 2.5) {
    const { ctx } = this, p = ctx.player, w = ctx.world, at = p.pos.clone();
    for (const [turn, far] of [[0, 2.8], [0.6, 2.8], [-0.6, 2.8], [1.2, 2.6], [-1.2, 2.6], [2.2, 2.4], [-2.2, 2.4], [0, 1.6]]) {
      const x = p.pos.x - Math.sin(p.yaw + turn) * far, z = p.pos.z - Math.cos(p.yaw + turn) * far, bx = Math.floor(x), bz = Math.floor(z);
      let y = Math.floor(p.pos.y + 1.2);
      while (y > p.pos.y - 3 && !w.isSolid(bx, y - 1, bz)) y--;
      at.set(x, y, z);
      if (!w.isSolid(bx, y, bz) && !w.isSolid(bx, y + 1, bz) && w.isSolid(bx, y - 1, bz)) break;
    }
    const old = this.all.get('iori'), yaw = Math.atan2(at.x - p.pos.x, at.z - p.pos.z), iori = old ?? person('iori', at, yaw);
    iori.at.copy(at); iori.yaw = iori.home = yaw;
    this.all.set('iori', iori);
    this.ghost = seconds;
    const chest = at.clone().setY(at.y + 1);
    ctx.fx.burst(chest, { color: 0xbfeaff, count: 34, speed: 1.4, size: 0.07, seconds: 1.4, gravity: -1.5 });
    ctx.fx.light(chest, { color: 0xbfeaff, intensity: 2.4, radius: 7, seconds: 1.6 });
    ctx.audio.sfx('shrine', { at, pitch: 1.4, volume: 0.6 });
    this.step(iori, 0, true);
  }

  update(dt: number) {
    if (this.ghost > 0 && (this.ghost -= dt) <= 0) this.fade();
    this.float += dt;
    for (const p of this.all.values()) this.step(p, dt, false);
    this.marks();
  }
  /** Keeps faces moving while the world is paused for talk. */
  animate(dt: number) { this.float += dt; for (const p of this.all.values()) this.step(p, dt, true); }

  private fade() {
    const p = this.all.get('iori');
    if (!p) return;
    this.ctx.fx.burst(p.at.clone().setY(p.at.y + 1), { color: 0xbfeaff, count: 26, speed: 1, size: 0.06, seconds: 1.8, gravity: -2 });
    p.body?.root.removeFromParent();
    p.body?.dispose();
    this.all.delete('iori');
  }

  private step(p: Person, dt: number, talk: boolean) {
    const { ctx } = this, me = ctx.player.pos, key = `npc:${p.id}`, iori = p.id === 'iori', away = !iori && this.gone(), rest = iori ? 'hover' : 'idle';
    const bx = Math.floor(p.at.x), bz = Math.floor(p.at.z);
    if (p.at.y < 0 && ctx.world.isReady(bx, bz)) p.at.y = ctx.world.topSolid(bx, bz) + 1;
    if (away || p.at.y < 0 || p.at.distanceTo(me) > 90) { if (p.body) p.body.root.visible = false; if (away) ctx.interactables.delete(key); return; }
    if (!p.body) {
      p.body = makeHumanoid(LOOKS[p.id]);
      ctx.scene.add(p.body.root);
      p.body.play(rest, { loop: true });
      if (!iori) ctx.interactables.set(key, { id: key, pos: p.at, radius: 3, prompt: `Talk to ${NAMES[p.id]}`, use: () => this.use(p.id) });
    }
    const b = p.body, dx = me.x - p.at.x, dz = me.z - p.at.z, want = dx * dx + dz * dz < 36 || talk ? Math.atan2(-dx, -dz) : p.home;
    p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * Math.min(1, dt * 6);
    b.root.visible = true;
    b.root.position.copy(p.at);
    if (iori) b.root.position.y += 0.12 + Math.sin(this.float * 1.6) * 0.05;
    b.root.rotation.y = p.yaw;
    if (p.talking && (p.speaks -= dt) <= 0) { p.talking = false; b.play(rest, { loop: true }); }
    ctx.lightAt(p.at, p.light);
    if (iori) p.light.setRGB(Math.max(p.light.r, 0.75), Math.max(p.light.g, 0.95), Math.max(p.light.b, 1.1));
    b.update(dt, { speed: 0, onGround: true, light: p.light, time: ctx.time });
  }

  /** Eye position of a speaker. Also starts them gesturing. */
  look(who: string, out: THREE.Vector3): boolean {
    for (const p of this.all.values()) {
      if (NAMES[p.id] !== who || !p.body?.root.visible) continue;
      if (!p.talking) { p.talking = true; p.body.play('talk', { loop: true }); }
      p.speaks = 2.6;
      out.copy(p.at).y += LOOKS[p.id].height * 0.9;
      return true;
    }
    return false;
  }

  /** A small crimson cut in the air over anyone with something new to say. */
  private marks() {
    let i = 0;
    for (const p of this.all.values()) {
      if (p.id === 'iori' || !p.body?.root.visible || !this.news(p.id)) continue;
      const m = (this.mark[i++] ??= this.makeMark());
      m.visible = true;
      m.position.copy(p.at).y += LOOKS[p.id].height + 0.5 + Math.sin(this.float * 2.4) * 0.06;
      m.rotation.y = this.float * 1.6;
    }
    for (; i < this.mark.length; i++) this.mark[i].visible = false;
  }
  private makeMark() {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: 0xff2440 }));
    m.scale.y = 1.7;
    this.ctx.scene.add(m);
    return m;
  }
}
