import * as THREE from 'three';
import type { Ctx } from '../core/contract';
import { propMaterial, Sculpt } from '../rpg/world/sculpt';

const INK = 0x0c090e, LACQUER = 0x2a0a12, RED = 0xff2e3c, BONE = 0xcfc3ab, IRON = 0x3c3640;
let shape: THREE.BufferGeometry | null = null;

/** A black coffin with the sun's own wound on the lid. Shared by every cache. */
function model() {
  if (shape) return shape;
  const s = new Sculpt();
  s.box(0.9, 0.12, 1.8, INK, { at: [0, 0.06, 0] });
  s.box(0.78, 0.5, 1.64, LACQUER, { at: [0, 0.37, 0] });
  s.box(0.86, 0.1, 1.72, INK, { at: [0, 0.66, 0] });
  for (const z of [-0.55, 0, 0.55]) s.box(0.9, 0.08, 0.08, IRON, { at: [0, 0.5, z] });
  s.post(0.24, 0.24, 0.04, 16, INK, { at: [0, 0.73, -0.2] });
  s.ring(0.25, 0.03, RED, { at: [0, 0.74, -0.2] }, 24);
  s.post(0.16, 0.16, 0.05, 16, 0x000000, { at: [0, 0.75, -0.2] });
  // Cracks that let the red out.
  for (const [x, z, r] of [[0.18, 0.3, 0.5], [-0.2, 0.55, -0.4], [0.05, 0.62, 0.9], [-0.1, -0.62, 0.2]]) s.box(0.24, 0.015, 0.025, RED, { at: [x, 0.72, z], turn: [0, r, 0], glow: 1 });
  for (const x of [-0.4, 0.4]) s.box(0.02, 0.32, 0.3, RED, { at: [x, 0.36, 0.2], glow: 1 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, x = Math.cos(a) * 1.25, z = Math.sin(a) * 1.4; s.post(0.04, 0.05, 0.16 + (i % 3) * 0.06, 6, BONE, { at: [x, 0.08, z] }); s.gem(0.03, RED, { at: [x, 0.22 + (i % 3) * 0.06, z], glow: 1 }, 1.6); }
  return (shape = s.build());
}

/** The red cache of an eclipse night. Opens once, and only until dawn. */
export class Cache {
  readonly root = new THREE.Group();
  private mat = propMaterial();
  private lightClock = 0; private beam = 0;

  constructor(private ctx: Ctx, readonly at: THREE.Vector3, prompt: string, use: () => void) {
    const m = new THREE.Mesh(model(), this.mat);
    m.castShadow = true;
    this.root.add(m);
    this.root.position.copy(at);
    this.root.rotation.y = (at.x * 7.1 + at.z * 3.3) % Math.PI;
    (this.mat.uniforms.uRim.value as THREE.Color).setRGB(1.2, 0.08, 0.1);
    ctx.scene.add(this.root);
    ctx.interactables.set('eclipse-cache', { id: 'eclipse-cache', pos: at.clone().setY(at.y + 0.6), radius: 2.6, prompt, use });
  }

  update(dt: number, near: number) {
    const { ctx } = this;
    this.mat.uniforms.uGlow.value = 0.75 + Math.sin(ctx.time * 3.1) * 0.25;
    if ((this.lightClock -= dt) <= 0) { this.lightClock = 0.5; ctx.lightAt(this.root.position, this.mat.uniforms.uLight.value as THREE.Color); }
    // A pillar of red that can be seen from far off, so nobody has to look at the map twice.
    if (near < 320 && (this.beam -= dt) <= 0) {
      this.beam = 1.4;
      ctx.fx.beam(_a.copy(this.at).setY(this.at.y + 0.6), _b.copy(this.at).setY(this.at.y + 46), { color: RED, width: 1.1, seconds: 1.6 });
      if (near < 60) ctx.fx.light(_a.copy(this.at).setY(this.at.y + 1.2), { color: RED, intensity: 2.4, radius: 9, seconds: 1.5 });
    }
  }

  dispose() {
    this.ctx.interactables.delete('eclipse-cache');
    this.root.removeFromParent();
    this.mat.dispose();
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
