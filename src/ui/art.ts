import { ELEMENT_COLOR, type Ctx } from '../core/contract';
import type { Combat } from '../combat/combat';
import { isWeapon } from '../combat/arts/mastery';
import { ARTS } from '../combat/arts/table';
import { kbd } from '../controls/keys';
import { el, hex, live } from './dom';

/** The weapon art beside the rites: the held weapon in a gem, its cooldown, and a thin line of mastery. */
export class ArtGem {
  readonly root = live(el('div', 'rite art'));
  private img = el('img', { attr: { alt: '' } });
  private veil = live(el('i', 'veil'));
  private time = live(el('b'));
  private mastery = live(el('i', 'fill'));
  private id = '';
  private wasCooling = false;

  constructor(private ctx: Ctx) {
    this.root.el.append(el('div', 'gem', this.img, this.veil.el, el('i', 'flash')), this.time.el, kbd('art'), el('div', 'mastery', this.mastery.el));
  }

  update() {
    const { rpg } = this.ctx, arts = (this.ctx.combat as Combat).arts, id = rpg.held?.id;
    const weapon = isWeapon(id) ? id : null;
    this.root.toggle('on', !!weapon);
    if (!weapon) return;
    if (weapon !== this.id) {
      this.id = weapon;
      this.img.src = rpg.icon(weapon);
      const e = rpg.heldDef?.weapon?.element ?? 'steel';
      this.root.style('--accent', hex(ELEMENT_COLOR[e === 'steel' ? 'cleave' : e]));
      this.root.el.title = ARTS[weapon].name;
    }
    const tier = arts.mastery.tier(weapon), left = arts.cooldown;
    this.root.toggle('unlearned', tier === 0).toggle('honed', tier === 2);
    this.mastery.fill(arts.mastery.progress(weapon));
    this.veil.style('transform', `scaleY(${(tier ? arts.cooling : 1).toFixed(2)})`);
    this.time.text(tier && left > 0.95 ? String(Math.ceil(left)) : '');
    if (this.wasCooling && left <= 0 && tier) this.root.kick('ready');
    this.wasCooling = left > 0;
  }
}
