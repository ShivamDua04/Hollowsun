import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { AimKind } from './aim';

/**
 * Shows where the chain would bite before it is thrown: pale brackets on stone, crimson ones round an enemy that
 * would be dragged in, a wider ring round one that would drag you, and a struck-through mark where it may not go.
 */
export class ChainSight {
  private readonly el = document.createElement('div');
  private kind = ''; private at = ''; private cool = '';

  constructor(private ctx: Ctx) {
    this.el.className = 'chain-sight';
    this.el.innerHTML = '<i></i><i></i><i></i><i></i>';
    document.getElementById('hud')?.append(this.el);
  }

  /** `ready` is 0 just after a throw and 1 when it can be thrown again. */
  show(kind: AimKind | 'off', point: THREE.Vector3, heavy: boolean, ready: number) {
    const on = kind !== 'off' && kind !== 'none' && _p.copy(point).project(this.ctx.camera).z < 1;
    const k = on ? `${kind}${heavy ? ' heavy' : ''}${ready < 1 ? ' cool' : ''}` : '';
    if (k !== this.kind) { this.kind = k; this.el.className = `chain-sight${on ? ' on ' + k : ''}`; }
    if (!on) return;
    const x = ((_p.x + 1) * 50).toFixed(1), y = ((1 - _p.y) * 50).toFixed(1), at = `translate(${x}vw, ${y}vh)`;
    if (at !== this.at) { this.at = at; this.el.style.transform = at; }
    const cool = ready.toFixed(2);
    if (cool !== this.cool) { this.cool = cool; this.el.style.setProperty('--ready', cool); }
  }
}

const _p = new THREE.Vector3();
