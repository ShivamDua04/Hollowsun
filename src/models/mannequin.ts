import * as THREE from 'three';
import type { GarbId } from '../core/contract';
import { HERO_LOOK } from '../hero/look';
import { dressed, GARB_LOOKS } from './garbs';
import { Figure } from './figure';
import type { GaitInput } from './gait';

const STILL: GaitInput = { speed: 0, dirX: 0, dirZ: 1, vy: 0, onGround: true, sneaking: false, sprinting: false, swimming: false, flying: false, alert: false, time: 0 };
const AHEAD = { aim: 0, lookYaw: 0, lookPitch: 0, slouch: 0, steering: false };

/** One small picture of the hero in any garb, drawn by a renderer of its own. Copied to a 2D canvas, so one is enough for every panel. */
class Mannequin {
  private renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  private figure = new Figure(HERO_LOOK);
  private worn: GarbId = 'grave-coat';
  private time = 0;

  constructor() {
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.figure.uniforms.uLight.value.setScalar(1.3);
    this.scene.add(this.figure.root);
  }

  dress(id: GarbId) {
    if (id === this.worn) return;
    this.worn = id;
    this.figure.dress(dressed(HERO_LOOK, id));
    this.figure.uniforms.uTint.value.set(GARB_LOOKS[id].light);
    // Lets the cloth fall into place before anyone sees it.
    for (let i = 0; i < 40; i++) this.step(1 / 30);
  }
  private step(dt: number) { this.time += dt; STILL.time = this.time; this.figure.update(dt, STILL, AHEAD); }

  /** `turn` is how far it has turned away, 0 facing the viewer. */
  draw(width: number, height: number, turn: number, dt: number, close = false): HTMLCanvasElement {
    const { renderer: r, camera: c, figure: f } = this;
    f.root.rotation.y = Math.PI + turn;
    f.uniforms.uTintGlow.value = 0.6;
    this.step(dt);
    r.setSize(width, height, false);
    c.aspect = width / height;
    const y = close ? 1.2 : 0.98;
    c.position.set(0, y + 0.12, close ? 3.1 : 5.6); c.lookAt(0, y, 0);
    c.updateProjectionMatrix();
    r.render(this.scene, c);
    return r.domElement;
  }
}

let shared: Mannequin | null = null;
/** Made on first use and kept: browsers allow only a few renderers at once. */
export const mannequin = () => (shared ??= new Mannequin());

const icons = new Map<GarbId, string>();
/** Portrait of a garb from behind the shoulder, as a data URL. */
export function garbIcon(id: GarbId): string {
  const hit = icons.get(id);
  if (hit) return hit;
  const m = mannequin();
  m.dress(id);
  const url = m.draw(160, 160, 2.5, 0, true).toDataURL();
  icons.set(id, url);
  return url;
}
