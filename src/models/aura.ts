import * as THREE from 'three';
import { shared } from '../materials';
import type { Figure } from './figure';
import { DIM } from './skeleton';

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
/** Premultiplied: colour adds light, alpha hides what is behind. Both at once make a flame that is black inside and bright at its edge. */
const BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} satisfies THREE.ShaderMaterialParameters;

const TONGUE = tongueGeometry(5);
function tongueGeometry(rows: number) {
  const g = new THREE.BufferGeometry(), p: number[] = [], index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    p.push(-0.5, i / rows, 0, 0.5, i / rows, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

export interface FlameShape {
  count: number;
  /** Radius of the ring they rise from, and the height range they start in. */
  radius: number; from: number; to: number;
  /** How far they climb in one life, their width and height, and lives per second. */
  rise: number; width: number; height: number; rate: number;
  /** Pushed this far away from the viewer. */
  behind?: number;
}

/** Tongues of black flame, animated entirely on the graphics card. One draw call. */
export class Flames {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly color = new THREE.Color(0xff1428);
  /** World velocity of the thing on fire; flames stream away from it. */
  readonly drift = new THREE.Vector3();
  private uPower = { value: 0 };

  constructor(o: FlameShape) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = TONGUE.index; g.setAttribute('position', TONGUE.getAttribute('position'));
    const seeds = new Float32Array(o.count * 4);
    for (let i = 0; i < o.count; i++) seeds.set([i * 2.39996, 0.55 + ((i * 0.618) % 1) * 0.6, (i * 0.7548) % 1, i / o.count], i * 4);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = o.count;
    const material = new THREE.ShaderMaterial({
      ...BLEND, side: THREE.DoubleSide,
      uniforms: {
        uTime: shared.uTime, uPower: this.uPower, uColor: { value: this.color }, uDrift: { value: this.drift },
        uBehind: { value: o.behind ?? 0 }, uRing: { value: new THREE.Vector3(o.radius, o.from, o.to) }, uSize: { value: new THREE.Vector4(o.width, o.height, o.rise, o.rate) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uPower, uBehind; uniform vec3 uRing, uDrift; uniform vec4 uSize;
        varying vec2 vUv; varying vec3 vSeed;
        void main() {
          float speed = uSize.w * (0.8 + 0.5 * fract(aSeed.z * 7.3)), t = uTime * speed + aSeed.z, life = fract(t), turn = floor(t);
          float a = aSeed.x + turn * 1.7, scale = length(modelMatrix[1].xyz);
          vec3 at = vec3(cos(a) * uRing.x * aSeed.y, mix(uRing.y, uRing.z, fract(aSeed.w * 5.7 + turn * 0.37)) + life * uSize.z * (0.6 + 0.6 * uPower), sin(a) * uRing.x * aSeed.y);
          at.xz *= 1.0 - life * 0.35;
          vec3 w = (modelMatrix * vec4(at, 1.0)).xyz;
          // Burn behind the body, never over its face.
          w -= normalize(vec3(cameraPosition.x - w.x, 0.0, cameraPosition.z - w.z)) * uBehind * scale;
          vec3 up = normalize(vec3(0.0, 1.0, 0.0) - uDrift * 0.11), side = normalize(cross(cameraPosition - w, up));
          float live = step(aSeed.w, uPower * 1.15 - 0.02) * sin(3.14159 * pow(life, 0.75)) * (0.55 + 0.45 * uPower) * scale;
          float sway = sin(uTime * 7.0 + aSeed.x * 3.0 + position.y * 4.0) * 0.18 * position.y;
          w += side * (position.x + sway) * uSize.x * live + up * position.y * uSize.y * live * (0.8 + 0.5 * fract(aSeed.x)) - uDrift * life * 0.1;
          vUv = vec2(position.x * 2.0, position.y); vSeed = vec3(aSeed.x, turn, life);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uPower; uniform vec3 uColor;
        varying vec2 vUv; varying vec3 vSeed;
        ${NOISE}
        void main() {
          float n = noise(vec3(vUv.x * 2.4 + vSeed.x, vUv.y * 2.2 - uTime * 3.2, vSeed.x + vSeed.y)) * 0.6 + noise(vec3(vUv.x * 5.5, vUv.y * 4.5 - uTime * 6.0, vSeed.x)) * 0.4;
          // A teardrop, wide near the bottom, eaten away by noise towards the tip.
          float body = (1.0 - vUv.y) * smoothstep(0.0, 0.16, vUv.y) * 1.25 - abs(vUv.x) * 0.8;
          float f = body + (n - 0.7) * (0.8 + vUv.y * 1.6);
          float shape = smoothstep(0.0, 0.12, f), core = smoothstep(0.1, 0.34, f);
          if (shape < 0.01) discard;
          float fade = 1.0 - vSeed.z * 0.5;
          vec3 c = mix(uColor * 1.3, uColor * 0.012, core);
          gl_FragColor = vec4(c * shape * fade, shape * fade * mix(0.15, 0.86, core));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** 0..1, how many tongues burn and how high. */
  set power(v: number) { this.uPower.value = v; this.mesh.visible = v > 0.01; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

/** One skin of fire hugging a body: the body's own mesh, swollen upwards. */
function shellMaterial(color: THREE.Color, power: { value: number }, swell: number) {
  return new THREE.ShaderMaterial({
    ...BLEND, side: THREE.FrontSide,
    uniforms: { uTime: shared.uTime, uPower: power, uColor: { value: color }, uSwell: { value: swell } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec3 aHull;
      uniform float uTime, uPower, uSwell;
      varying vec3 vN, vW, vL;
      ${NOISE}
      void main() {
        vec3 transformed = position, objectNormal = aHull;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        vL = transformed;
        vec4 w = modelMatrix * vec4(transformed, 1.0);
        vN = normalize(mat3(modelMatrix) * objectNormal);
        float n = noise(vec3(transformed.xz * 7.0, transformed.y * 5.0 - uTime * 4.5));
        w.xyz += (vN * (0.35 + n) + vec3(0.0, n * n * 2.2, 0.0) * step(-0.2, vN.y)) * uSwell * (0.35 + 0.65 * uPower);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower, uSwell; uniform vec3 uColor;
      varying vec3 vN, vW, vL;
      ${NOISE}
      void main() {
        float edge = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)));
        float n = noise(vec3(vL.xz * 9.0, vL.y * 6.0 - uTime * 5.0)) * 0.6 + noise(vec3(vL.xz * 21.0, vL.y * 13.0 - uTime * 9.0)) * 0.4;
        float f = smoothstep(0.35, 0.8, edge * 0.75 + n * 0.5) * edge;
        float tongue = smoothstep(0.42, 0.7, n + edge * 0.25);
        float a = f * f * f * tongue * uPower * 0.4;
        gl_FragColor = vec4(uColor * a * (0.9 + edge), a * 0.3);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Power made visible: burning skins around the body and black flames climbing off it. */
export class Aura {
  readonly color = new THREE.Color(0xff1428);
  private want = 0; private now = 0;
  private uPower = { value: 0 };
  private shells: THREE.SkinnedMesh[];
  private flames: Flames | null = null;

  /** `standing` adds the column of flame; leave it off for a first-person view. */
  constructor(private figure: Figure, standing = true) {
    this.shells = [0.02, 0.05].map((s) => figure.skinned(figure.body.geometry, shellMaterial(this.color, this.uPower, s)));
    for (const m of this.shells) { m.visible = false; m.renderOrder = 2; figure.root.add(m); }
    if (!standing) return;
    this.flames = new Flames({ count: 60, radius: 0.42, from: -0.1, to: 1.25, rise: 0.8, width: 0.36, height: 1.05, rate: 1.1, behind: 0.42 });
    this.flames.color.copy(this.color);
    this.flames.mesh.renderOrder = 3;
    figure.root.add(this.flames.mesh);
  }
  set(color: THREE.ColorRepresentation, intensity: number) {
    this.want = Math.max(0, intensity);
    if (intensity > 0) { this.color.set(color); this.flames?.color.copy(this.color); }
  }
  /** Current strength, eased. */
  get power() { return this.now; }
  update(dt: number, velocity?: THREE.Vector3) {
    this.now += (this.want - this.now) * (1 - Math.exp(-dt * (this.want > this.now ? 9 : 3)));
    if (this.want === 0 && this.now < 0.01) this.now = 0;
    this.uPower.value = this.now;
    for (const m of this.shells) m.visible = this.now > 0.01;
    this.figure.cloth.lift = this.now;
    if (!this.flames) return;
    this.flames.power = this.now;
    if (velocity) this.flames.drift.lerp(velocity, 1 - Math.exp(-dt * 8));
  }
  /** Hides everything, for a body that only casts a shadow. */
  hide() { for (const m of this.shells) m.visible = false; if (this.flames) this.flames.mesh.visible = false; }
  dispose() { for (const m of this.shells) { (m.material as THREE.Material).dispose(); m.removeFromParent(); } this.flames?.dispose(); }
}

/** The flame that never goes out in the open chest of the hero (and of whoever wears his face). Place on the chest bone. */
export function chestFlame(): Flames {
  const f = new Flames({ count: 7, radius: 0.014, from: -0.035, to: 0.01, rise: 0.07, width: 0.075, height: 0.13, rate: 1.7 });
  f.power = 1;
  return f;
}
/** Middle of the wound relative to the chest bone. */
export const CHEST_WOUND = new THREE.Vector3(0, 1.31 - DIM.chest, -0.135);
/** A flame held in a casting hand. */
export const handFlame = () => new Flames({ count: 9, radius: 0.03, from: -0.03, to: 0.03, rise: 0.12, width: 0.11, height: 0.2, rate: 2 });
