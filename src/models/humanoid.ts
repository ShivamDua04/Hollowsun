import * as THREE from 'three';
import type { Humanoid, HumanoidAnim, HumanoidLook } from '../core/contract';
import { Figure, RIG_HEIGHT } from './figure';
import type { GaitInput } from './gait';

const FIGHTING = /^(slash|heavy|airSlash|plunge|guard|parry|dash|execute|cast|taunt|spin)/;
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();

/** An anime-proportioned figure for NPCs, enemies and bosses. Faces -Z, feet at the origin of `root`. */
export function makeHumanoid(look: HumanoidLook): Humanoid {
  const f = new Figure(look), scale = look.height / RIG_HEIGHT;
  const gait: GaitInput = { speed: 0, dirX: 0, dirZ: 1, vy: 0, onGround: true, sneaking: false, sprinting: false, swimming: false, flying: false, alert: false, time: 0 };
  const dir = { aim: 0, lookYaw: 0, lookPitch: 0, slouch: look.outfit === 'rags' ? 1 : 0, steering: false }, last = new THREE.Vector3(NaN, 0, 0);
  let fierce = 0;
  return {
    root: f.root,
    play(anim: HumanoidAnim, o) { if (FIGHTING.test(anim)) fierce = 5; return f.play(anim, o); },
    setWeapon(id, enchant) { f.setWeapon(id, enchant ?? null); },
    hand: (side, out) => f.hand(side, out),
    blade: (base, tip) => f.blade(base, tip),
    update(dt, s) {
      fierce = Math.max(0, fierce - dt);
      // The way it really moved decides which way the legs step.
      f.root.updateWorldMatrix(true, false);
      _p.setFromMatrixPosition(f.root.matrixWorld);
      if (dt > 0 && !Number.isNaN(last.x)) {
        _d.subVectors(_p, last).applyQuaternion(_q.setFromRotationMatrix(_rot.extractRotation(f.root.matrixWorld)).invert());
        gait.vy = _d.y / dt / scale;
        const flat = Math.hypot(_d.x, _d.z);
        if (flat > 0.002) { gait.dirX = _d.x / flat; gait.dirZ = -_d.z / flat; } else { gait.dirX = 0; gait.dirZ = 1; }
      }
      last.copy(_p);
      gait.speed = s.speed / scale; gait.onGround = s.onGround; gait.time = s.time; gait.alert = !!f.weapon || fierce > 0; gait.sprinting = gait.speed > 6;
      dir.steering = s.speed > 0.4;
      f.uniforms.uLight.value.copy(s.light);
      f.update(dt, gait, dir);
    },
    setFlash(v) { f.uniforms.uFlash.value = v; },
    dispose() { f.dispose(); },
  };
}
const _rot = new THREE.Matrix4();
