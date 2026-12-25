import * as THREE from 'three';
import type { Creature } from './creature';

const _d = new THREE.Vector3(), _g = new THREE.Vector3();

/**
 * Harmless beasts only count as targets up close. Otherwise lock-on, homing rites and the
 * combat music would chase every deer on the horizon.
 */
export const teamOf = (dist: number, hurt: boolean) => (dist < 6 || hurt ? 'beast' : 'neutral');

/** A point to run to, away from the threat and bent a little so herds fan out. */
export function away(c: Creature, from: THREE.Vector3, distance: number, bend: number): THREE.Vector3 {
  _d.set(c.pos.x - from.x, 0, c.pos.z - from.z).normalize().applyAxisAngle(_g.set(0, 1, 0), bend);
  return _g.copy(c.pos).addScaledVector(_d, distance);
}
