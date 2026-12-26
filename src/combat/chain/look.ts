import * as THREE from 'three';
import { ELEMENT_COLOR } from '../../core/contract';

/** Distance between link centres. Links overlap, as real ones do. */
const SPACING = 0.12, MOST = 340;
/** Every so many links one still holds the heat of the forge, so the chain reads against dark stone. */
const EMBER_EVERY = 5;

/** One oval iron link, long along +Z. */
function linkGeometry() {
  const g = new THREE.TorusGeometry(0.048, 0.015, 4, 10);
  g.scale(1, 1.55, 1);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A three-pronged grave hook pointing along +Z, with a hot crimson bite. */
function hookParts(iron: THREE.Material, glow: THREE.Material) {
  const hook = new THREE.Group(), add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    hook.add(mesh);
  };
  add(new THREE.BoxGeometry(0.055, 0.055, 0.36), iron, 0, 0, 0.02);
  add(new THREE.TorusGeometry(0.05, 0.014, 4, 10), iron, 0, 0, -0.18, 0, Math.PI / 2, 0);
  const prong = new THREE.BoxGeometry(0.04, 0.04, 0.2), tip = new THREE.BoxGeometry(0.026, 0.026, 0.09);
  for (let k = 0; k < 3; k++) {
    const arm = new THREE.Group();
    arm.rotation.z = (k / 3) * Math.PI * 2;
    const m = new THREE.Mesh(prong, iron); m.position.set(0.075, 0, 0.13); m.rotation.y = 2.56; arm.add(m);
    const t = new THREE.Mesh(tip, glow); t.position.set(0.13, 0, 0.05); t.rotation.y = 2.3; arm.add(t);
    hook.add(arm);
  }
  return hook;
}

/**
 * The black chain and its hook. Links are laid along a curve from the hand to the hook that can sag and
 * carry a travelling wave, so the chain whips taut as it flies, rings when it bites and goes slack on the way back.
 */
export class ChainLook {
  private readonly iron = new THREE.MeshLambertMaterial({ color: 0x29242a, emissive: 0x0b0406 });
  private readonly glow = new THREE.MeshBasicMaterial({ color: ELEMENT_COLOR.cleave });
  private readonly heat = new THREE.MeshBasicMaterial({ color: ELEMENT_COLOR.cleave, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  private readonly links: THREE.InstancedMesh;
  private readonly embers: THREE.InstancedMesh;
  private readonly hook: THREE.Group;

  constructor(scene: THREE.Scene) {
    this.links = new THREE.InstancedMesh(linkGeometry(), this.iron, MOST);
    this.links.frustumCulled = false;
    this.links.count = 0;
    this.embers = new THREE.InstancedMesh(this.links.geometry, this.heat, Math.ceil(MOST / EMBER_EVERY));
    this.embers.frustumCulled = false;
    this.embers.count = 0;
    this.hook = hookParts(this.iron, this.glow);
    this.hook.visible = false;
    scene.add(this.links, this.embers, this.hook);
  }

  hide() { this.links.count = this.embers.count = 0; this.hook.visible = false; }

  /**
   * `sag` is how far the middle hangs, `wave` the size of the ripple running from hand to hook, `phase` where
   * it is, `heading` the way the hook points and `glow` how hot the ember links burn, 0..1.
   */
  draw(from: THREE.Vector3, to: THREE.Vector3, sag: number, wave: number, phase: number, heading: THREE.Vector3, glow: number) {
    _d.subVectors(to, from);
    const len = _d.length(), n = Math.min(MOST, Math.floor(len / SPACING));
    _d.divideScalar(Math.max(1e-4, len));
    // Sag falls straight down, minus the part along the chain; the ripple runs across it.
    _down.set(0, -1, 0).addScaledVector(_d, _d.y);
    if (_down.lengthSq() < 1e-4) _down.set(1, 0, 0); else _down.normalize();
    _side.crossVectors(_d, _down);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / Math.max(1, n);
      point(from, t, len, sag, wave, phase, _p);
      point(from, Math.min(1, t + 0.01), len, sag, wave, phase, _q);
      _q.sub(_p);
      if (_q.lengthSq() < 1e-8) _q.copy(_d); else _q.normalize();
      _rot.setFromUnitVectors(Z, _q);
      if (i & 1) _rot.multiply(ROLL);
      this.links.setMatrixAt(i, _m.compose(_p, _rot, ONE));
      if (i % EMBER_EVERY === 2) this.embers.setMatrixAt((i / EMBER_EVERY) | 0, _m.compose(_p, _rot, EMBER));
    }
    this.links.count = n;
    this.embers.count = Math.floor((n + EMBER_EVERY - 3) / EMBER_EVERY);
    this.links.instanceMatrix.needsUpdate = this.embers.instanceMatrix.needsUpdate = true;
    this.heat.opacity = 0.3 + 0.7 * glow;
    this.hook.visible = true;
    this.hook.position.copy(to);
    _q.copy(to).add(heading);
    this.hook.lookAt(_q);
  }
}

/** A point on the chain, `t` from the hand (0) to the hook (1). Uses the axes set up in `draw`. */
function point(from: THREE.Vector3, t: number, len: number, sag: number, wave: number, phase: number, out: THREE.Vector3) {
  const belly = 4 * t * (1 - t), ripple = Math.sin(t * Math.PI * 3.2 - phase) * belly * wave;
  return out.copy(from).addScaledVector(_d, t * len).addScaledVector(_down, sag * belly + ripple * 0.35).addScaledVector(_side, ripple);
}

const Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1), EMBER = new THREE.Vector3(1.25, 1.25, 1.1), ROLL = new THREE.Quaternion().setFromAxisAngle(Z, Math.PI / 2);
const _d = new THREE.Vector3(), _down = new THREE.Vector3(), _side = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _rot = new THREE.Quaternion(), _m = new THREE.Matrix4();
