import * as THREE from 'three';
import type { Ctx, Damage, Projectile, Team } from '../../core/contract';

const ball = new THREE.IcosahedronGeometry(1, 1), dart = new THREE.OctahedronGeometry(1, 0).scale(0.35, 0.35, 1.6);
const mats = new Map<number, THREE.MeshBasicMaterial>();
/** Unlit glow, brighter than white so bloom picks it up. Shared per colour. */
export function glowMaterial(color: number, strength = 1.7): THREE.MeshBasicMaterial {
  const key = color * 8 + Math.round(strength * 2);
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial(); m.color.set(color).multiplyScalar(strength); mats.set(key, m); }
  return m;
}
const ink = new THREE.MeshBasicMaterial({ color: 0x0a0610 });

export interface Shot {
  from: THREE.Vector3; vel: THREE.Vector3; color: number; size: number; life: number; damage: Damage; team: Team;
  shape?: 'orb' | 'dart'; homing?: Projectile['homing']; gravity?: number; mesh?: THREE.Object3D; pierce?: boolean;
  onHit?: Projectile['onHit']; onUpdate?: Projectile['onUpdate'];
}
/** Fires a glowing projectile: a dark heart in a coloured shell, with a fading wake. */
export function orb(ctx: Ctx, s: Shot) {
  let mesh = s.mesh;
  if (!mesh) {
    const core = new THREE.Mesh(s.shape === 'dart' ? dart : ball, glowMaterial(s.color));
    core.scale.setScalar(s.size);
    mesh = new THREE.Group().add(core);
    if (s.shape !== 'dart') { const heart = new THREE.Mesh(ball, ink); heart.scale.setScalar(s.size * 0.62); heart.position.z = s.size * 0.55; mesh.add(heart); }
  }
  let wake = 0;
  ctx.actors.shoot({
    pos: s.from.clone(), vel: s.vel, radius: s.size, life: s.life, team: s.team, damage: s.damage, homing: s.homing, gravity: s.gravity, pierce: s.pierce, mesh,
    onUpdate: (p, dt) => {
      if ((wake -= dt) <= 0) { wake = 0.05; ctx.fx.burst(p.pos, { color: s.color, count: 1, speed: 0.4, size: s.size * 0.5, seconds: 0.35 }); }
      s.onUpdate?.(p, dt);
    },
    onHit: (p, a) => { ctx.fx.burst(p.pos, { color: s.color, count: 10, speed: 4, size: 0.09, seconds: 0.4 }); s.onHit?.(p, a); },
  });
}
