import * as THREE from 'three';
import type { Element, Humanoid, HumanoidAnim, HumanoidLook, WeaponId } from '../core/contract';

/** STUB: a plain figure. Owned by the hero agent. Used by NPCs, enemies and bosses. Faces -Z. */
export function makeHumanoid(look: HumanoidLook): Humanoid {
  const root = new THREE.Group(), h = look.height, mats: THREE.MeshLambertMaterial[] = [];
  const box = (w: number, hh: number, d: number, x: number, y: number, z: number, c: number) => {
    const mat = new THREE.MeshLambertMaterial({ color: c }); mats.push(mat);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w * h, hh * h, d * h), mat);
    m.position.set(x * h, y * h, z * h); m.castShadow = true; root.add(m); return m;
  };
  box(0.26, 0.38, 0.14, 0, 0.58, 0, look.primary); box(0.2, 0.2, 0.2, 0, 0.88, 0, look.skin); box(0.22, 0.08, 0.22, 0, 0.98, 0.01, look.hair);
  const legs = [box(0.1, 0.38, 0.12, -0.07, 0.2, 0, look.secondary), box(0.1, 0.38, 0.12, 0.07, 0.2, 0, look.secondary)];
  const arms = [box(0.08, 0.36, 0.1, -0.18, 0.58, 0, look.primary), box(0.08, 0.36, 0.1, 0.18, 0.58, 0, look.primary)];
  let left = 0, length = 1, hit: (() => void) | undefined, stride = 0;
  const at = (s: number, out: THREE.Vector3) => root.localToWorld(out.set(0.2 * h * s, 0.5 * h, -0.25 * h));
  return {
    root,
    play(_a: HumanoidAnim, o = {}) { length = left = 0.6 / (o.speed ?? 1); hit = o.onHit; return length; },
    setWeapon(_id: WeaponId | null, _e?: Element | null) {},
    hand: (side, out) => at(side === 'R' ? 1 : -1, out),
    blade(base, tip) { at(1, base); root.localToWorld(tip.set(0.2 * h, 0.6 * h, -h)); },
    update(dt, s) {
      if (left > 0) { const b = left; left -= dt; if (b > length * 0.5 && left <= length * 0.5) { hit?.(); hit = undefined; } }
      stride += s.speed * dt * 3;
      const sw = Math.sin(stride) * Math.min(1, s.speed / 3) * 0.12 * h, a = Math.sin((left > 0 ? left / length : 0) * Math.PI) * 0.4 * h;
      legs[0].position.z = sw; legs[1].position.z = -sw; arms[0].position.z = -sw; arms[1].position.z = sw - a;
      for (const m of mats) m.emissive.setScalar(0);
    },
    setFlash(v) { for (const m of mats) m.emissive.setScalar(v); },
    dispose() { root.removeFromParent(); },
  };
}
