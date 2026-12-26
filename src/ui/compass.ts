import type { Ctx } from '../core/contract';
import type { Story } from '../story/story';
import { el, live, type Live } from './dom';
import { siteIcon, type Mark } from './icons';
import { pins } from '../world/pins';

/** Rem per degree along the strip. */
const SCALE = 0.17, HALF = 90;
interface Pip { root: Live; text: Live; kind: string }

/** A strip of bearings with nearby places and the quest target. North is -Z. */
export class Compass {
  readonly root = el('div', 'compass');
  private strip = live(el('div', 'strip'));
  private pips: Pip[] = [];
  private sites: { x: number; z: number; kind: Mark }[] = [];
  private clock = 0;

  constructor(private ctx: Ctx) {
    for (let d = -180; d < 540; d += 15) {
      const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[((d % 360) + 360) % 360];
      const t = el('i', name ? 'letter' : d % 45 === 0 ? 'long' : '', name);
      t.style.left = `${d * SCALE}rem`;
      this.strip.el.append(t);
    }
    this.root.append(this.strip.el, el('b', 'needle'));
    for (let i = 0; i < 9; i++) {
      const p = { root: live(el('div', 'pip')), text: live(el('span')), kind: '' };
      this.root.append(p.root.el);
      this.pips.push(p);
    }
  }

  hide(on: boolean) { this.root.classList.toggle('off', on); }

  update() {
    const c = this.ctx, story = c.story as Story, p = c.player.pos;
    let heading = (-c.player.yaw * 180) / Math.PI % 360;
    if (heading < 0) heading += 360;
    this.strip.style('transform', `translateX(${(-heading * SCALE).toFixed(2)}rem)`);
    if (this.clock-- <= 0) {
      this.clock = 30;
      const home = c.rpg.homestead.hearth, graves = c.rpg.graves.slice(-2);
      this.sites = c.sites(p.x, p.z, 420).filter((s) => story.seen.has(s.id) || s.kind === 'sanctuary' || Math.hypot(s.x - p.x, s.z - p.z) < s.radius + 70).slice(0, 8 - graves.length - (home ? 1 : 0));
      if (home) this.sites.push({ x: home.x + 0.5, z: home.z + 0.5, kind: 'hearth' });
      for (const g of graves) this.sites.push({ x: g.pos.x, z: g.pos.z, kind: 'grave' });
      for (const n of pins()) if (n.kind === 'cache' && this.sites.length < 8) this.sites.push(n);
    }
    const target = story.trackedQuest?.target;
    this.pips.forEach((pip, i) => {
      const quest = i === 0, site = quest ? null : this.sites[i - 1], at = quest ? target : site;
      const gap = at ? Math.hypot(at.x - p.x, at.z - p.z) : 0;
      if (!at || gap < (quest ? 6 : 4)) { pip.root.toggle('on', false); return; }
      let d = (Math.atan2(at.x - p.x, -(at.z - p.z)) * 180) / Math.PI - heading;
      d = ((d + 540) % 360) - 180;
      const kind = quest ? 'quest' : site!.kind, grave = kind === 'grave' || kind === 'cache';
      if (pip.kind !== kind) { pip.kind = kind; pip.root.el.className = `pip ${kind}`; pip.root.el.innerHTML = siteIcon(kind); pip.root.el.append(pip.text.el); }
      const edge = Math.abs(d) > HALF - 4;
      if (edge && !quest && !grave) { pip.root.toggle('on', false); return; }
      pip.root.toggle('on', true);
      pip.root.toggle('edge', edge);
      pip.root.style('transform', `translateX(${(Math.max(-HALF + 4, Math.min(HALF - 4, d)) * SCALE).toFixed(2)}rem)`);
      pip.text.text(quest || grave ? `${Math.round(gap)} m` : '');
    });
  }
}
