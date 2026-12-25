import * as THREE from 'three';
import type { Ctx } from './core/contract';
import { BIOMES } from './worldgen';
import { shared } from './materials';
import type { Sky } from './sky';
import { clamp } from './noise';

const COUNT = 9000;
/** Particles live in a box this wide that follows the camera and wraps around it. */
const SPAN = 36;

/** What each kind of land adds to the air. Matched by name, so new biomes pick up something sensible. */
const FLAVOURS: { match: RegExp; petals?: number; embers?: number; ash?: number; snow?: number; souls?: number; petal?: [number, number, number] }[] = [
  { match: /snow|frost|ice/i, snow: 0.7, ash: -0.6, petals: -0.3 },
  { match: /crimson|maple|lily/i, petals: 0.5 },
  { match: /pale|blossom|birch/i, petals: 0.55, petal: [0.8, 0.52, 0.62] },
  { match: /ember|scorch|caldera|furnace|desert|waste/i, embers: 0.5, ash: 0.3 },
  { match: /marsh|mire|grave|bog/i, souls: 0.5 },
  { match: /mountain|peak|spire/i, ash: 0.3 },
];

/** Ash, embers, petals, snow and soul lights around the camera. One draw call, all motion on the GPU. */
export class Ambience {
  private amounts = { petals: 0, embers: 0, ash: 0, snow: 0, souls: 0 };
  private petal = new THREE.Color();
  private drift = new THREE.Vector3();
  private look = 0;
  private flavour: (typeof FLAVOURS)[number] | undefined;
  private points: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor(private ctx: Ctx) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = COUNT;
    this.points = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // Premultiplied: alpha 0 adds light, alpha 1 covers.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uTime: shared.uTime, uSkyLight: shared.uSkyLight, uRim: shared.uRim, uSunDir: shared.uSunDir,
        uDrift: { value: this.drift }, uMix: { value: new THREE.Vector4() }, uSouls: { value: 0 }, uPetal: { value: this.petal },
      },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    ctx.scene.add(this.points);
  }

  update(dt: number) {
    const { ctx } = this, eye = ctx.camera.position, mood = (ctx.sky as Sky).mood;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.5;
      const name = BIOMES[ctx.world.gen.column(Math.floor(eye.x), Math.floor(eye.z)).biome] ?? '';
      this.flavour = FLAVOURS.find((f) => f.match.test(name));
    }
    const k = 1 - Math.exp(-dt * 1.5), a = this.amounts, f = mood.storm + mood.invert + mood.bleed > 0.5 ? undefined : this.flavour;
    const [sky] = ctx.world.lightAt(Math.floor(eye.x), clamp(Math.floor(eye.y), 0, 127), Math.floor(eye.z));
    shared.uOutdoor.value += (clamp((sky - 0.3) / 0.5, 0, 1) - shared.uOutdoor.value) * (1 - Math.exp(-dt * 4));
    const open = shared.uOutdoor.value;
    for (const key of ['petals', 'embers', 'ash', 'snow', 'souls'] as const) {
      const want = clamp(mood[key] + (f?.[key] ?? 0) * (key === 'souls' ? mood.souls : 1), 0, 1) * (key === 'ash' ? 0.25 + 0.75 * open : open);
      a[key] += (want - a[key]) * k;
    }
    const p = f?.petal ?? mood.petal;
    this.petal.lerp(_color.setRGB(p[0], p[1], p[2]), k);
    this.drift.x += mood.wind[0] * dt; this.drift.y += mood.wind[1] * dt; this.drift.z += mood.wind[2] * dt;
    this.points.material.uniforms.uMix.value.set(a.petals, a.embers, a.ash, a.snow);
    this.points.material.uniforms.uSouls.value = a.souls;
    this.points.visible = shared.uUnder.value < 0.5;
  }
}

const _color = new THREE.Color();

const VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime, uSouls;
uniform vec3 uDrift, uSkyLight, uRim, uPetal, uSunDir;
uniform vec4 uMix; // petals, embers, ash, snow
varying vec2 vP;
varying vec3 vColor;
varying float vKind, vCover, vFade;
void main() {
  // The kind is fixed per particle; the mix decides how many of each kind are visible.
  float bucket = floor(aSeed.w * 8.0), rank = pow(fract(aSeed.w * 8.0), 0.6);
  // Petals and snow come in storms, so they get more of the pool.
  float kind = bucket < 2.0 ? 0.0 : bucket < 3.0 ? 1.0 : bucket < 4.0 ? 2.0 : bucket < 7.0 ? 3.0 : 4.0;
  float much = kind < 0.5 ? uMix.x : kind < 1.5 ? uMix.y : kind < 2.5 ? uMix.z : kind < 3.5 ? uMix.w : uSouls * 0.3;
  vKind = kind; vP = position.xy;
  float t = uTime, own = aSeed.x * 40.0 + aSeed.y * 17.0;
  vec3 fall = kind < 0.5 ? vec3(0.0, -0.9, 0.0) : kind < 1.5 ? vec3(0.0, 1.1, 0.0) : kind < 2.5 ? vec3(0.0, -0.42, 0.0) : kind < 3.5 ? vec3(0.0, -1.7, 0.0) : vec3(0.0, 0.06, 0.0);
  vec3 sway = vec3(sin(t * (0.6 + aSeed.z) + own), 0.4 * sin(t * 0.9 + own * 1.7), cos(t * (0.5 + aSeed.x) + own * 1.3)) * (kind < 0.5 ? 1.1 : kind > 3.5 ? 1.6 : 0.55);
  vec3 at = aSeed.xyz * ${SPAN}.0 + uDrift * (kind > 3.5 ? 0.15 : 0.55 + 0.6 * aSeed.y) + fall * t * (0.6 + 0.8 * aSeed.z) + sway;
  vec3 rel = mod(at - cameraPosition, ${SPAN}.0) - ${SPAN / 2}.0;
  float dist = length(rel);
  float size = kind < 0.5 ? 0.125 : kind < 1.5 ? 0.026 : kind < 2.5 ? 0.034 : kind < 3.5 ? 0.045 : 0.13;
  size *= 0.6 + 0.8 * aSeed.y;
  vFade = smoothstep(${SPAN / 2}.0, ${SPAN / 2 - 7}.0, dist) * smoothstep(0.7, 2.4, dist) * step(rank, much);
  float flicker = 0.55 + 0.45 * sin(t * (3.0 + 5.0 * aSeed.y) + own * 3.0);
  float back = pow(max(dot(normalize(rel), uSunDir), 0.0), 3.0);
  vCover = kind < 0.5 ? 0.95 : kind < 1.5 ? 0.0 : kind < 2.5 ? 0.6 : kind < 3.5 ? 0.75 : 0.0;
  vColor = kind < 0.5 ? uPetal * (uSkyLight * 2.4 + uRim * (0.25 + 0.9 * back))
    : kind < 1.5 ? mix(vec3(6.0, 1.3, 0.25), vec3(3.0, 0.3, 0.12), aSeed.z) * flicker
    : kind < 2.5 ? mix(vec3(0.02), vec3(0.5), aSeed.z * aSeed.z) * uSkyLight + uRim * back * 0.16
    : kind < 3.5 ? uSkyLight * 1.7 + vec3(0.04)
    : mix(vec3(0.5, 2.2, 2.6), vec3(2.6, 0.5, 1.3), step(0.8, aSeed.z)) * pow(0.5 + 0.5 * sin(t * 0.8 + own * 2.0), 3.0);
  vec3 world = cameraPosition + rel;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  if (kind < 0.5) {
    // Petals tumble in three dimensions.
    float s = t * (1.5 + 2.0 * aSeed.z) + own;
    vec3 ax = normalize(vec3(sin(own), 0.6, cos(own))), side = normalize(cross(ax, vec3(0.3, 1.0, 0.2))), up = cross(ax, side);
    vec3 u = side * cos(s) + up * sin(s);
    mv = viewMatrix * vec4(world + (u * position.x * 0.62 + ax * position.y) * size, 1.0);
  } else {
    // Embers stretch into sparks as they rise.
    mv.xy += position.xy * size * (kind > 0.5 && kind < 1.5 ? vec2(0.7, 1.9) : vec2(1.0));
  }
  gl_Position = vFade > 0.001 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vP;
varying vec3 vColor;
varying float vKind, vCover, vFade;
void main() {
  float r = length(vP), a;
  if (vKind < 0.5) {
    // A notched petal.
    float w = 0.95 * sqrt(max(0.0, 1.0 - vP.y * vP.y)) * (0.75 + 0.25 * vP.y);
    a = smoothstep(0.0, 0.12, w - abs(vP.x)) * smoothstep(0.0, 0.1, 1.0 - vP.y - 0.35 * max(0.0, 0.4 - abs(vP.x)));
  } else if (vKind > 3.5) a = exp(-r * r * 26.0) * 1.6 + exp(-r * r * 4.0) * 0.12 * (1.0 - smoothstep(0.7, 1.0, r));
  else a = 1.0 - smoothstep(0.45, 1.0, r);
  a *= vFade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, a * vCover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
