import * as THREE from 'three';
import { ELEMENT_COLOR, type Ctx, type Element, type RiteDef, type RitesApi, type RiteSlot } from '../core/contract';

/** STUB: one slash. Owned by the rites agent. */
export class Rites implements RitesApi {
  readonly defs: RiteDef[] = [{ id: 'crescent', name: 'Crescent', school: 'cleave', description: 'A flying cut.', cost: 15, cooldown: 1.5, input: 'tap', unlock: {} }];
  readonly known = new Set(['crescent']);
  readonly equipped: (string | null)[] = ['crescent', null, null, null];
  domainRite: string | null = null;
  activeDomain: { school: Element; left: number } | null = null;
  charge = 0;
  private cd = new Map<string, number>();
  constructor(private ctx: Ctx) {}
  learn(id: string) { const rite = this.defs.find((d) => d.id === id); if (rite && !this.known.has(id)) { this.known.add(id); this.ctx.events.emit('riteLearned', { rite }); } }
  equip(id: string, slot: RiteSlot) { if (slot === 'domain') this.domainRite = id; else this.equipped[slot] = id; }
  press(slot: RiteSlot) {
    const id = slot === 'domain' ? this.domainRite : this.equipped[slot], rite = this.defs.find((d) => d.id === id);
    if (!rite || this.cooldown(rite.id) > 0 || !this.ctx.combat.spendDread(rite.cost)) return;
    this.cd.set(rite.id, rite.cooldown);
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    this.ctx.combat.aim(o, d);
    this.ctx.hero.play('castSweep');
    this.ctx.audio.sfx('cleave');
    this.ctx.fx.slash(o, d, { color: ELEMENT_COLOR.cleave, size: 4 });
    this.ctx.actors.damageLine('player', o, o.clone().addScaledVector(d, 12), 1.2, { amount: 30, element: 'cleave', source: this.ctx.combat.actor, kind: 'rite', poise: 30, knockback: d.clone().multiplyScalar(8) });
    this.ctx.events.emit('cast', { rite, charge: 1 });
  }
  release(_s: RiteSlot) {}
  cooldown(id: string) { return this.cd.get(id) ?? 0; }
  update(dt: number) { for (const [k, v] of this.cd) this.cd.set(k, Math.max(0, v - dt)); }
  serialize() { return { known: [...this.known], equipped: this.equipped, domain: this.domainRite }; }
  restore(d: unknown) { const s = d as { known: string[]; equipped: (string | null)[]; domain: string | null }; s.known.forEach((k) => this.known.add(k)); s.equipped.forEach((e, i) => { this.equipped[i] = e; }); this.domainRite = s.domain; }
}
