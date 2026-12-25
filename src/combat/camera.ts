import * as THREE from 'three';
import type { CameraApi, Ctx } from '../core/contract';
import { raycast } from '../raycast';
import { SEA } from '../worldgen';

/** STUB: first person, simple third person, title orbit. Owned by the combat agent. */
export class CameraRig implements CameraApi {
  first = false;
  private shakeAmount = 0;
  private shot: Parameters<CameraApi['cinematic']>[0] = null; private shotTime = 0;
  constructor(private ctx: Ctx) {}
  get inCinematic() { return !!this.shot; }
  shake(s: number) { this.shakeAmount = Math.max(this.shakeAmount, s); }
  punch(_d: number) {}
  cinematic(s: Parameters<CameraApi['cinematic']>[0]) { this.shot = s; this.shotTime = 0; }
  update(dt: number) {
    const { player: p, camera: c, ui, settings } = this.ctx;
    c.rotation.order = 'YXZ';
    if (Math.abs(c.fov - settings.fov) > 0.01) { c.fov = settings.fov; c.updateProjectionMatrix(); }
    if (ui.screen === 'title') {
      const a = this.ctx.time * 0.035;
      c.position.set(p.pos.x + Math.sin(a) * 30, Math.max(SEA, p.pos.y) + 21, p.pos.z + Math.cos(a) * 30); c.rotation.set(-0.36, a + 0.25, 0); return;
    }
    if (this.shot) {
      this.shotTime += dt;
      const s = this.shot, t = Math.min(1, this.shotTime / s.seconds);
      c.position.lerpVectors(s.from, s.to, t * t * (3 - 2 * t)); c.lookAt(typeof s.look === 'function' ? s.look() : s.look);
      if (t >= 1) this.shot = null;
      return;
    }
    const eye = p.eye(new THREE.Vector3());
    if (this.first) { c.position.copy(eye); c.rotation.set(p.pitch, p.yaw, 0); } else {
      const back = new THREE.Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), -Math.sin(p.pitch), Math.cos(p.yaw) * Math.cos(p.pitch));
      eye.x += Math.cos(p.yaw) * 0.6; eye.z -= Math.sin(p.yaw) * 0.6;
      const wall = raycast(this.ctx.world, eye, back, 4.4, true);
      c.position.copy(eye).addScaledVector(back, wall ? Math.max(0.3, wall.dist - 0.25) : 4.2); c.rotation.set(p.pitch, p.yaw, 0);
    }
    this.shakeAmount *= Math.exp(-dt * 7);
    if (this.shakeAmount > 0.005) c.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shakeAmount));
  }
}
