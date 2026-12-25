import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ELEMENT_COLOR, type Ctx, type Element } from '../../core/contract';
import { PREMULTIPLIED } from '../../fx/batch';
import { Drape, DRAPE_VERTEX, NO_GROUND, surfaceY } from '../../fx/ground';
import { DOME_FRAGMENT, DOME_VERTEX, FLOOR_FRAGMENT, PROP_FRAGMENT, PROP_VERTEX, SCHOOL_INDEX } from './shaders';

export type School = Exclude<Element, 'steel'>;
type G = THREE.BufferGeometry;

/** Tags a piece of scenery with how much it glows and moves it into place. */
function piece(g: G, x: number, y: number, z: number, glow = 0, rx = 0, rz = 0): G {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  if (rx) out.rotateX(rx);
  if (rz) out.rotateZ(rz);
  out.translate(x, y, z);
  out.computeVertexNormals();
  out.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(out.getAttribute('position').count).fill(glow), 1));
  return out;
}
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, glow = 0, rx = 0, rz = 0) => piece(new THREE.BoxGeometry(w, h, d), x, y, z, glow, rx, rz);
const tube = (r0: number, r1: number, h: number, n: number, x = 0, y = 0, z = 0, glow = 0, rx = 0, rz = 0) => piece(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z, glow, rx, rz);

interface Scenery { geometry: () => G; count: number; base: number; place: (i: number, n: number) => { r: number; a: number; y?: number; tilt?: number; yaw?: number; scale: number; float?: boolean } }
const R = Math.random;
const rnd = (a: number, b: number) => a + R() * (b - a);

const SCENERY: Record<School, Scenery> = {
  // Swords left standing in a field.
  cleave: {
    count: 130, base: 0x2a2024,
    geometry: () => mergeGeometries([box(0.13, 1.5, 0.035, 0, 0.55), box(0.02, 1.4, 0.05, 0.07, 0.55, 0, 0.8), box(0.5, 0.07, 0.12, 0, 1.33), box(0.07, 0.42, 0.07, 0, 1.56), box(0.12, 0.1, 0.12, 0, 1.8, 0, 0.35)]),
    place: () => ({ r: 5 + 23 * Math.sqrt(R()), a: R() * 6.283, tilt: rnd(-0.35, 0.35), yaw: R() * 6.283, scale: R() < 0.1 ? rnd(2.6, 4.2) : rnd(0.8, 1.6) }),
  },
  // A ring of thunder drums on lacquered frames.
  storm: {
    count: 9, base: 0x1b1f30,
    geometry: () => mergeGeometries([tube(1.5, 1.5, 0.9, 18, 0, 4, 0, 0, Math.PI / 2), tube(1.32, 1.32, 1, 18, 0, 4, 0, 0.75, Math.PI / 2), tube(0.45, 0.45, 1.06, 3, 0, 4, 0, 0, Math.PI / 2), box(0.35, 6.4, 0.35, -2, 3.2), box(0.35, 6.4, 0.35, 2, 3.2), box(5.6, 0.4, 0.5, 0, 6.3), box(6.4, 0.25, 0.7, 0, 6.75), box(4.4, 0.25, 0.3, 0, 1.6)]),
    place: (i, n) => ({ r: 19, a: (i / n) * 6.283, scale: 1.25, yaw: NaN }),
  },
  // Chimneys with fire in their seams.
  ember: {
    count: 12, base: 0x241a1a,
    geometry: () => mergeGeometries([tube(0.9, 1.3, 9, 8, 0, 4.5), tube(1.25, 1.25, 0.5, 8, 0, 3), tube(1.15, 1.15, 0.4, 8, 0, 6.5), tube(1.02, 1.02, 0.35, 8, 0, 4.7, 0, 1), tube(0.75, 0.75, 0.3, 8, 0, 9.05, 0, 1), box(0.35, 1.5, 0.3, 0, 1.4, 1.2, 1), box(0.35, 1.5, 0.3, 0, 1.4, -1.2, 1), box(0.5, 9.4, 0.5, 1.1, 4.7), box(0.5, 9.4, 0.5, -1.1, 4.7)]),
    place: (i, n) => ({ r: i % 2 ? 24 : 18, a: (i / n) * 6.283, scale: i % 2 ? 1.5 : 1, yaw: NaN }),
  },
  // Organ pipes of ice.
  frost: {
    count: 11, base: 0x4d7488,
    geometry: () => mergeGeometries([-3, -2, -1, 0, 1, 2, 3].flatMap((i) => { const h = 9 - Math.abs(i) * 1.5; return [tube(0.42, 0.42, h, 7, i * 0.95, h / 2 + 0.8), tube(0.2, 0.42, 0.9, 7, i * 0.95, 0.45), box(0.4, 0.3, 0.14, i * 0.95, 2, 0.4, 0.9), tube(0.3, 0.3, 0.08, 7, i * 0.95, h + 0.82, 0, 0.8)]; }).concat([box(7.6, 0.7, 1.4, 0, 0.35)])),
    place: (i, n) => ({ r: 23, a: (i / n) * 6.283, scale: 1.15, yaw: NaN }),
  },
  // Pieces of a throne hall, falling upwards.
  void: {
    count: 26, base: 0x1a1428,
    geometry: () => mergeGeometries([box(1.2, 5, 1.2, 0, 0), box(1.7, 0.5, 1.7, 0, 2.6), box(1.7, 0.5, 1.7, 0, -2.6), box(1.3, 0.14, 1.3, 0, 1.2, 0, 1), box(1.3, 0.14, 1.3, 0, -1.2, 0, 1), box(0.7, 0.9, 0.7, 0.4, 3.4, 0.2)]),
    place: () => ({ r: rnd(12, 27), a: R() * 6.283, y: rnd(5, 17), tilt: rnd(-1.4, 1.4), yaw: R() * 6.283, scale: rnd(0.4, 1.35), float: true }),
  },
  // Ribs closing over a red garden.
  blood: {
    count: 16, base: 0xa88f80,
    geometry: () => mergeGeometries(Array.from({ length: 9 }, (_, i) => { const t = i / 8, a = t * 1.75; return tube(0.52 * (1 - t * 0.8) * 0.82, 0.52 * (1 - t * 0.7), 1.75, 6, 0, Math.sin(a) * 9, 9 * (1 - Math.cos(a)) * 0.72, 0, a * 0.92); })),
    place: (i, n) => ({ r: 25, a: (i / n) * 6.283, scale: 1.3, yaw: NaN }),
  },
};

/**
 * The world inside a Domain: a floor that floods outwards, a dome that closes overhead, scenery and the final shatter.
 * Drive it with `open`, `crack` and `burst`. One instance can be reused, and nothing is drawn while it is closed.
 */
export class DomainStage {
  readonly radius = 30;
  readonly centre = new THREE.Vector3();
  private floor: Drape;
  private dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private props = new Map<School, THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>>();
  private propMat: THREE.ShaderMaterial;
  private u = {
    uAge: { value: 0 }, uOpen: { value: 0 }, uCrack: { value: 0 }, uBreak: { value: 0 }, uRadius: { value: this.radius }, uSchool: { value: 0 },
    uColor: { value: new THREE.Color() }, uFront: { value: new THREE.Vector3(0, 0, -1) },
  };
  private uCentre = { value: this.centre };
  private warm = 3;
  private on = false;
  private opening = 0; private openFor = 1; private cracking = 0; private breaking = 0;
  school: School = 'cleave';

  constructor(private ctx: Ctx) {
    this.floor = new Drape(new THREE.ShaderMaterial({ ...PREMULTIPLIED, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { ...this.u, uCentre: this.uCentre, uLift: { value: 0.018 } }, vertexShader: DRAPE_VERTEX, fragmentShader: FLOOR_FRAGMENT }), 6.5);
    this.dome = new THREE.Mesh(shards(this.radius), new THREE.ShaderMaterial({ ...PREMULTIPLIED, depthWrite: true, side: THREE.DoubleSide, uniforms: this.u, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 6.4;
    this.propMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { ...this.u, uBase: { value: new THREE.Color() } }, vertexShader: PROP_VERTEX, fragmentShader: PROP_FRAGMENT });
    ctx.scene.add(this.floor.mesh, this.dome);
    for (const s of Object.keys(SCENERY) as School[]) this.props.set(s, this.scenery(s));
  }

  private scenery(s: School) {
    const o = SCENERY[s], src = o.geometry(), g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'aGlow']) g.setAttribute(k, src.getAttribute(k));
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(o.count * 4), 4)); g.setAttribute('iRot', new THREE.InstancedBufferAttribute(new Float32Array(o.count * 4), 4));
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, this.propMat);
    m.frustumCulled = false; m.renderOrder = 6.6; m.visible = false;
    this.ctx.scene.add(m);
    return m;
  }

  get active() { return this.on; }
  inside(p: THREE.Vector3) { return this.on && p.distanceTo(this.centre) < this.radius; }

  /** Starts flooding the ground around `at`. `front` is the direction the caster faces. */
  open(school: School, at: THREE.Vector3, front: THREE.Vector3, seconds = 1.1) {
    this.school = school; this.on = true;
    this.centre.copy(at);
    this.u.uSchool.value = SCHOOL_INDEX[school]; this.u.uColor.value.set(ELEMENT_COLOR[school]); this.u.uFront.value.copy(front);
    this.u.uAge.value = this.opening = this.cracking = this.breaking = 0; this.openFor = seconds;
    this.u.uCrack.value = this.u.uBreak.value = this.u.uOpen.value = 0;
    this.floor.build(this.ctx.world, at, this.radius);
    this.dome.position.copy(at).y -= 1.5; this.dome.updateMatrixWorld();
    const o = SCENERY[school], m = this.props.get(school)!, pos = m.geometry.getAttribute('iPos') as THREE.InstancedBufferAttribute, rot = m.geometry.getAttribute('iRot') as THREE.InstancedBufferAttribute;
    let n = 0;
    for (let i = 0; i < o.count; i++) {
      const p = o.place(i, o.count), a = p.a + Math.atan2(front.z, front.x) + Math.PI / o.count, x = at.x + Math.cos(a) * p.r, z = at.z + Math.sin(a) * p.r;
      const ground = p.float ? at.y : surfaceY(this.ctx.world, x, at.y + 0.3, z, 14, 14);
      if (ground === NO_GROUND) continue;
      pos.setXYZW(n, x, ground + (p.y ?? 0), z, (p.r / this.radius) * 0.8);
      rot.setXYZW(n, p.yaw === undefined || Number.isNaN(p.yaw) ? a + Math.PI / 2 : p.yaw, p.tilt ?? 0, p.scale, p.float ? 1 : 0);
      n++;
    }
    m.geometry.instanceCount = n; pos.needsUpdate = rot.needsUpdate = true;
    this.propMat.uniforms.uBase.value.set(o.base);
  }

  /** Fractures spread over the dome. */
  crack(seconds: number) { this.cracking = 1 / seconds; }
  /** The dome bursts into falling shards and the floor drains away. */
  burst(seconds = 1.5) { this.u.uCrack.value = 1; this.breaking = 1 / seconds; }
  close() { this.on = false; }

  update(dt: number) {
    const u = this.u;
    if (this.on) {
      u.uAge.value += dt; this.opening += dt; u.uOpen.value = Math.min(1, this.opening / this.openFor);
      if (this.cracking) u.uCrack.value = Math.min(1, u.uCrack.value + dt * this.cracking);
      if (this.breaking) { u.uBreak.value += dt * this.breaking; if (u.uBreak.value >= 1) this.on = false; }
    }
    // Drawn for a few frames at the start so the shaders are ready before the first Domain.
    const warm = this.warm > 0; if (warm) this.warm--;
    this.floor.mesh.visible = this.dome.visible = this.on || warm;
    for (const [s, m] of this.props) m.visible = (this.on && s === this.school) || warm;
  }
}

function shards(radius: number): G {
  const g = new THREE.IcosahedronGeometry(radius, 6);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.getAttribute('position'), n = p.count, centre = new Float32Array(n * 3), seed = new Float32Array(n), bary = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    const s = R(), c = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3);
    for (let j = 0; j < 3; j++) { centre.set(c, (i + j) * 3); seed[i + j] = s; bary[(i + j) * 3 + j] = 1; }
  }
  g.setAttribute('aCentre', new THREE.BufferAttribute(centre, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  return g;
}
