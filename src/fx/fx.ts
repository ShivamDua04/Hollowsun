import * as THREE from 'three';
import type { Ctx, FxApi } from '../core/contract';

/** STUB: every effect is a fading glow shape. Owned by the rites agent. */
export class Fx implements FxApi {
  private live: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; s: number; from: number; to: number }[] = [];
  constructor(private ctx: Ctx) {}
  private add(g: THREE.BufferGeometry, at: THREE.Vector3, color: number, s: number, from: number, to: number) {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(at); this.ctx.scene.add(m); this.live.push({ m, t: 0, s, from, to }); m.scale.setScalar(from);
    return m;
  }
  slash(at: THREE.Vector3, dir: THREE.Vector3, o: { color: number; size: number; roll?: number; seconds?: number }) {
    const m = this.add(new THREE.RingGeometry(0.75, 1, 24, 1, Math.PI * 0.15, Math.PI * 0.7), at, o.color, o.seconds ?? 0.2, o.size * 0.7, o.size);
    m.lookAt(at.clone().add(dir)); m.rotateX(-1.3); m.rotateY(o.roll ?? 0);
  }
  lightning(a: THREE.Vector3, b: THREE.Vector3, o: { color: number; width?: number; seconds?: number }) { this.beam(a, b, { color: o.color, width: o.width ?? 0.1, seconds: o.seconds }); }
  burst(at: THREE.Vector3, o: { color: number; size?: number; seconds?: number }) { this.add(new THREE.IcosahedronGeometry(0.4, 0), at, o.color, o.seconds ?? 0.3, 0.5, 1.5); }
  ring(at: THREE.Vector3, o: { color: number; radius: number; seconds?: number }) { this.add(new THREE.RingGeometry(0.85, 1, 40), at, o.color, o.seconds ?? 0.5, 0.2, o.radius).rotateX(-Math.PI / 2); }
  beam(a: THREE.Vector3, b: THREE.Vector3, o: { color: number; width: number; seconds?: number }) {
    const m = this.add(new THREE.BoxGeometry(o.width, o.width, a.distanceTo(b)), a.clone().lerp(b, 0.5), o.color, o.seconds ?? 0.2, 1, 1); m.lookAt(b);
  }
  explosion(at: THREE.Vector3, o: { color: number; radius: number; seconds?: number }) { this.add(new THREE.IcosahedronGeometry(1, 2), at, o.color, o.seconds ?? 0.6, 0.3, o.radius); }
  telegraph(at: THREE.Vector3, o: { color: number; radius: number; seconds: number }) { this.add(new THREE.CircleGeometry(1, 32), at.clone().setY(at.y + 0.08), o.color, o.seconds, o.radius, o.radius).rotateX(-Math.PI / 2); }
  trail(_s: (b: THREE.Vector3, t: THREE.Vector3) => void, _o: { color: number; alive: () => boolean }) {}
  light(_at: THREE.Vector3, _o: { color: number; intensity: number; radius: number; seconds: number }) {}
  smoke(_at: THREE.Vector3, _o: { color: number }) {}
  update(dt: number) {
    this.live = this.live.filter((e) => {
      e.t += dt / e.s;
      e.m.scale.setScalar(e.from + (e.to - e.from) * Math.min(1, e.t)); e.m.material.opacity = 0.8 * Math.max(0, 1 - e.t);
      if (e.t >= 1) { e.m.removeFromParent(); e.m.geometry.dispose(); e.m.material.dispose(); }
      return e.t < 1;
    });
  }
}
