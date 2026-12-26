import * as THREE from 'three';
import type { Ctx, Site } from '../core/contract';
import type { UI } from '../ui/ui';
import { NAMES, type People } from './people';
import type { QuestLog } from './quests';
import { CHOICE, DAWN, DAWN_GOODBYES, ECLIPSE, LAST, LEFT_BEHIND } from './script/turn';
import type { Memory, NpcId, Script } from './types';

interface Hooks { play(s: Script, then?: () => void, dark?: boolean): void; log: QuestLog; people: People; grave(): THREE.Vector3; home(): Site }

/** The last question, and a short walk through the world it makes. */
export class Endings {
  private ready = false;
  /** What comes once the camera has finished its move. */
  private after: (() => void) | null = null;
  constructor(private ctx: Ctx, private m: Memory, private h: Hooks) {}

  last(done: () => void) { this.h.play(LAST, () => { done(); this.ask(); }, true); }
  ask() { this.h.play(CHOICE, undefined, true); }

  start(which: 'dawn' | 'eclipse') {
    const { ctx, h } = this, maren = h.people.where('maren'), home = h.home();
    ctx.flags.add(`${which}-walk`);
    h.log.open(which); h.log.track(which);
    // Back to the lantern, a few steps in front of where Maren stands.
    const at = maren?.clone() ?? new THREE.Vector3(home.x + 6.5, home.y, home.z + 6.5), to = new THREE.Vector3(home.x + 0.5 - at.x, 0, home.z + 0.5 - at.z).normalize();
    at.addScaledVector(to, 2.6);
    ctx.player.pos.copy(at); ctx.player.vel.set(0, 0, 0);
    ctx.player.yaw = Math.atan2(to.x, to.z); ctx.player.pitch = 0;
    (ctx.ui as UI).curtain();
    this.resume();
    ctx.ui.banner(which === 'dawn' ? { title: 'Tomorrow', subtitle: 'It is getting light', kind: 'chapter' } : { title: 'No tomorrow', subtitle: 'One lamp is still burning', kind: 'chapter' });
    ctx.save();
  }

  /** Puts the sky back the way the ending left it. */
  resume() {
    const { sky } = this.ctx;
    if (this.m.has('dawn-walk')) {
      sky.shards = 5; sky.setMood('dawn'); sky.time = 0;
    }
    if (this.m.has('eclipse-walk')) sky.setMood('vey');
  }

  update() {
    const { ctx, h, m } = this;
    if (this.after && !ctx.cam.inCinematic) { const f = this.after; this.after = null; f(); }
    if (this.ready) return;
    if (m.has('dawn-walk') && !m.has('ending:dawn')) {
      this.ready = true;
      ctx.interactables.set('lie-down', { id: 'lie-down', pos: h.grave(), radius: 2.4, prompt: 'Lie down', use: () => this.dawn() });
    } else if (m.has('eclipse-walk') && !m.has('ending:eclipse')) {
      this.ready = true;
      for (const l of LEFT_BEHIND) { const at = h.people.where(l.npc), id = `left:${l.npc}`; if (at) ctx.interactables.set(id, { id, pos: at, radius: 2.6, prompt: l.prompt, use: () => h.play(l.script) }); }
      const s = h.home();
      ctx.interactables.set('last-light', { id: 'last-light', pos: new THREE.Vector3(s.x + 0.5, s.y, s.z + 0.5), radius: 7, prompt: 'Put it out', use: () => this.eclipse() });
    }
  }

  /** On the last morning everyone has something of their own to say. */
  goodbye(id: NpcId, talked: Set<string>): boolean {
    if (!this.m.has('dawn-walk') || this.m.has('ending:dawn')) return false;
    const key = `bye:${id}`;
    this.h.play(talked.has(key) ? [[NAMES[id], 'Go on. It is all right.']] : DAWN_GOODBYES[id], () => talked.add(key));
    return true;
  }

  private dawn() {
    const { ctx, h } = this, g = h.grave();
    ctx.interactables.delete('lie-down');
    h.people.summon(8);
    h.play(DAWN_GOODBYES.iori, () => {
      ctx.player.pos.copy(g);
      ctx.hero.play('death', { speed: 0.5 });
      ctx.audio.music('dawn');
      ctx.post.flash(0xfff0d0, 0.8, 4);
      ctx.cam.cinematic({ from: g.clone().add(new THREE.Vector3(1.4, 1.8, 1.4)), to: g.clone().add(new THREE.Vector3(3, 17, 3)), look: g, seconds: 5, fov: 50 });
      (ctx.ui as UI).letterbox();
      this.after = () => h.play(DAWN, () => this.end('dawn', 'Dawn', 'You gave it back'), true);
    });
  }

  private eclipse() {
    this.ctx.interactables.delete('last-light');
    this.ctx.audio.sfx('void');
    this.ctx.audio.music('eclipse');
    this.h.play(ECLIPSE, () => this.end('eclipse', 'Eclipse', 'You kept it'), true);
  }

  private end(which: 'dawn' | 'eclipse', title: string, subtitle: string) {
    const { ctx, h } = this, ui = ctx.ui as UI;
    ctx.flags.add(`ending:${which}`); ctx.flags.add(`${which}-done`);
    h.log.close(which);
    ui.curtain();
    ctx.audio.sfx('bell');
    ui.banner({ title, subtitle, kind: 'victory', seconds: 6 });
    ui.banner({ title: 'Hollowsun', subtitle: 'Thank you for staying up', kind: 'chapter', seconds: 6 });
    if (which === 'dawn') { ctx.hero.play('rise', { speed: 0.6 }); ui.whisper('Iori', 'Oh, for goodness\' sake. You cannot even do this on time.', 6); ui.whisper('Iori', 'It never ate the last piece, did it? The part with you in. I think it put you back.', 7); }
    ui.notice({ kind: 'New Game+', title: 'Walk it again', text: 'Whenever you like, from the pause menu. You keep your level, gear and home. The Sovereigns come back stronger.', seconds: 9 });
    this.resume();
    ctx.save();
  }
}
