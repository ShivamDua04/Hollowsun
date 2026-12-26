import * as THREE from 'three';
import { shared } from '../materials';
import type { Temper } from '../rpg/tempering';
import { MIDS } from './runes';
import type { ToonUniforms } from './toon';

/** How brightly tinted parts burn at each stage of forging. */
export const TEMPER_GLOW: Record<Temper, number> = { 0: 0, 1: 0.45, 2: 0.6, 3: 0.8 };

/** Where a blade is, for light to follow: how far it runs, and its middle and half width at `MIDS` places between. */
export interface Edge { from: number; to: number; /** Runs forward along -Z, like a scythe, instead of up the handle. */ lies: boolean; mid: THREE.Vector2[] }

const edges = new WeakMap<THREE.BufferGeometry, Edge>();
export function edgeOf(g: THREE.BufferGeometry, from: number, to: number, lies: boolean): Edge {
  const hit = edges.get(g);
  if (hit) return hit;
  const p = g.getAttribute('position'), step = (to - from) / (MIDS - 1), lists: number[][] = Array.from({ length: MIDS }, () => []);
  for (let i = 0; i < p.count; i++) { const k = Math.round(((lies ? -p.getZ(i) : p.getY(i)) - from) / step); if (k >= 0 && k < MIDS) lists[k].push(lies ? p.getY(i) : p.getZ(i)); }
  const mid: THREE.Vector2[] = [];
  for (const [i, l] of lists.entries()) { const a = Math.min(...l), b = Math.max(...l); mid.push(l.length ? new THREE.Vector2((a + b) / 2, Math.max(0.012, (b - a) / 2)) : mid[i - 1]?.clone() ?? new THREE.Vector2(0, 0.03)); }
  const edge = { from, to, lies, mid };
  edges.set(g, edge);
  return edge;
}

export function runeUniforms(tier: Temper, { from, to, lies, mid }: Edge): Record<string, THREE.IUniform> {
  const size = Math.min(0.075, (to - from) / 7);
  return { uEdge: { value: [0, 1.2, 1, 1.1][tier] }, uRunes: { value: new THREE.Vector3(size, [0, 0, 0.75, 1][tier], tier === 3 ? 1.4 : 0.25) }, uSpan: { value: new THREE.Vector2(from + 0.04, to) }, uMid: { value: mid }, uLies: { value: +lies } };
}

/** From along and across the blade to the weapon's own axes. */
const PLACE = /* glsl */ `
uniform float uLies;
vec3 place(vec3 p) { return uLies > 0.5 ? vec3(p.x, p.z, -p.y) : p; }`;

const COUNT = 40;
let seeds: THREE.BufferGeometry | null = null;
/** Every ember is worked out on the graphics card from four random numbers, so one set serves all weapons. */
function emberGeometry() {
  if (seeds) return seeds;
  seeds = new THREE.BufferGeometry();
  const a = new Float32Array(COUNT * 3), b = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) { a.set([((i * 0.618) % 1), (i * 0.7548) % 1, (i * 0.5698) % 1], i * 3); b[i] = i / COUNT; }
  seeds.setAttribute('position', new THREE.BufferAttribute(a, 3));
  seeds.setAttribute('aOrder', new THREE.BufferAttribute(b, 1));
  return seeds;
}
/** Sparks that leave the edge and drift up. A handful at +6, a slow stream at +10. */
export function embers(tier: Temper, { from, to, lies, mid }: Edge, u: ToonUniforms) {
  const m = new THREE.Points(emberGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uTint: u.uTint, uSpan: { value: new THREE.Vector2(from, to) }, uMid: { value: mid }, uLies: { value: +lies }, uAmount: { value: tier === 3 ? 1 : 0.35 } },
    vertexShader: /* glsl */ `
      attribute float aOrder;
      uniform float uTime, uAmount; uniform vec2 uMid[${MIDS}], uSpan;
      varying float vLight;${PLACE}
      void main() {
        float t = uTime * (0.35 + 0.3 * position.y) + position.z * 5.0, life = fract(t), turn = floor(t);
        float k = fract(position.x + turn * 0.37), s = k * ${(MIDS - 1).toFixed(1)}; int i = int(s);
        vec3 p = vec3((position.z - 0.5) * 0.03, mix(uSpan.x, uSpan.y, k), mix(uMid[i], uMid[i + 1], fract(s)).x + (position.y - 0.5) * 0.05);
        vec4 w = modelMatrix * vec4(place(p), 1.0);
        float sway = uTime * 1.9 + aOrder * 40.0;
        w.xyz += vec3(sin(sway) * 0.05, 0.05 + 0.34 * life, cos(sway * 0.8) * 0.05) * life;
        vLight = step(aOrder, uAmount) * sin(3.14159 * sqrt(life)) * (0.6 + 0.4 * sin(uTime * 17.0 + aOrder * 90.0));
        vec4 v = viewMatrix * w;
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((9.0 + 9.0 * position.y) / -v.z, 1.5, 11.0) * step(0.001, vLight);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; varying float vLight;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0, core = 1.0 - smoothstep(0.1, 0.45, d);
        gl_FragColor = vec4((uTint * (1.0 - smoothstep(0.2, 1.0, d)) + core * 0.7) * vLight * 1.3, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

let quad: THREE.BufferGeometry | null = null;
/** Soft light standing around the blade. Turns about the blade to face the viewer, and stays faint enough to see through. */
export function halo(tier: Temper, { from, to, lies, mid }: Edge, u: ToonUniforms) {
  quad ??= new THREE.PlaneGeometry(2, 1, 1, MIDS - 1).translate(0, 0.5, 0);
  const wide = Math.max(...mid.map((m) => m.y));
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uTint: u.uTint, uSpan: { value: new THREE.Vector2(from - 0.05, to + 0.14) }, uMid: { value: mid }, uLies: { value: +lies }, uWide: { value: wide + [0, 0.045, 0.07, 0.16][tier] }, uPower: { value: [0, 0.28, 0.36, 0.72][tier] } },
    vertexShader: /* glsl */ `
      uniform vec2 uMid[${MIDS}], uSpan; uniform float uWide;
      varying vec2 vAt;${PLACE}
      void main() {
        float s = position.y * ${(MIDS - 1).toFixed(1)}; int i = int(s + 0.5);
        vec4 w = modelMatrix * vec4(place(vec3(0.0, mix(uSpan.x, uSpan.y, position.y), uMid[i].x)), 1.0);
        vec3 along = normalize(mat3(modelMatrix) * place(vec3(0.0, 1.0, 0.0))), side = cross(along, normalize(cameraPosition - w.xyz));
        w.xyz += side / max(length(side), 0.2) * position.x * uWide;
        vAt = position.xy;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform float uTime, uPower;
      varying vec2 vAt;
      void main() {
        float lick = 0.75 + 0.25 * sin(vAt.y * 23.0 - uTime * 6.0 + sin(vAt.y * 9.0 + uTime * 2.3) * 2.0);
        float across = max(0.0, 1.0 - abs(vAt.x) / lick), ends = smoothstep(0.0, 0.12, vAt.y) * smoothstep(1.0, 0.82, vAt.y);
        gl_FragColor = vec4(uTint * across * across * ends * uPower * (0.6 + 0.5 * vAt.y), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}
