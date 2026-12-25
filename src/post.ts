import * as THREE from 'three';
import type { PostApi } from './core/contract';

/** STUB: draws straight to the screen. Owned by the look agent. */
export class Post implements PostApi {
  constructor(private r: THREE.WebGLRenderer) {
    r.toneMapping = THREE.NeutralToneMapping;
  }
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, overlay: () => void) { this.r.clear(); this.r.render(scene, camera); overlay(); }
  setSize(w: number, h: number, pr: number) { this.r.setPixelRatio(pr); this.r.setSize(w, h, false); }
  setQuality(_f: boolean) {}
  flash(_c: number, _s: number, _t: number) {}
  impact(_s: number) {}
  domain(_c: number | null, _s?: number) {}
  danger(_v: number) {}
  update(_dt: number) {}
}
