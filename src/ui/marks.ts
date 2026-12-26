import { SOVEREIGNS, type Ctx } from '../core/contract';
import type { Combat } from '../combat/combat';
import type { Enemy } from '../actors/enemy';
import { GLYPHS, glyphSvg } from '../combat/reactions/glyphs';
import { el, hex, live, type Live } from './dom';

/** The statuses of a boss, in a row under its health bar. Dim while it cannot react. */
export class BossMarks {
  readonly root = el('div', 'boss-marks');
  private row = live(this.root);
  private cells: Live[];

  constructor(private ctx: Ctx) {
    this.cells = GLYPHS.map((g) => { const e = el('i', { html: glyphSvg(g.path), title: g.name }); e.style.color = hex(g.color); this.root.append(e); return live(e); });
  }

  update() {
    const { ctx } = this;
    let boss: Enemy | null = null;
    for (const a of ctx.actors.list as readonly Enemy[]) if (a.isBoss && a.alive && (!boss || a.kind in SOVEREIGNS)) boss = a;
    this.row.toggle('spent', !!boss && (ctx.combat as Combat).reactions.spent(boss));
    for (let i = 0; i < GLYPHS.length; i++) {
      const kind = GLYPHS[i].kind, s = boss?.statuses.get(kind);
      this.cells[i].toggle('on', !!boss && (kind === 'frozen' ? boss.ice > 0 : !!s && !(kind === 'chill' && boss.ice > 0)));
      if (s) this.cells[i].style('--left', (Math.ceil((s.left / s.total) * 20) / 20).toFixed(2));
    }
  }
}
