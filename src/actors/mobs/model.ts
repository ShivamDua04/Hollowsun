import * as THREE from 'three';
import { shared } from '../../materials';
import type { Blueprint } from './sculpt';

const PARS = /* glsl */ `
uniform vec3 uLight, uRim, uEmber;
uniform float uFlash, uGlow, uDissolve, uFade, uFogNear, uFogFar;
varying float vGlow;
varying vec3 vLocal;
varying float vDist;
float inkHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float inkNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(inkHash(i), inkHash(i + vec3(1,0,0)), f.x), mix(inkHash(i + vec3(0,1,0)), inkHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(inkHash(i + vec3(0,0,1)), inkHash(i + vec3(1,0,1)), f.x), mix(inkHash(i + vec3(0,1,1)), inkHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float inkBurn = 0.0;
`;

const CUT = /* glsl */ `
#include <color_fragment>
{
  // Distant and half-seen bodies thin out in a dither instead of popping.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (grain >= uFade * (1.0 - smoothstep(uFogNear, uFogFar, vDist))) discard;
  if (uDissolve > 0.0) {
    float n = inkNoise(vLocal * 5.0) * 0.65 + inkNoise(vLocal * 14.0) * 0.35 - uDissolve * 1.15 + 0.08;
    if (n < 0.0) discard;
    inkBurn = smoothstep(0.13, 0.0, n);
    diffuseColor.rgb *= 1.0 - smoothstep(0.35, 0.05, n);
  }
}
`;

const LIGHT = /* glsl */ `
vec3 inkUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
float inkFacing = max(dot(normal, normalize(vViewPosition)), 0.0);
float inkSky = 0.62 + 0.38 * dot(normal, inkUp);
float inkRim = pow(1.0 - inkFacing, 3.0) * (0.45 + 0.55 * inkSky);
vec3 outgoingLight = reflectedLight.directDiffuse * 0.6 + diffuseColor.rgb * (uLight * inkSky + 0.035);
outgoingLight += uRim * inkRim * (0.35 + 0.65 * clamp(dot(uLight, vec3(0.4)), 0.0, 1.0));
outgoingLight += vColor.rgb * vGlow * uGlow * (0.75 + 0.5 * inkFacing);
outgoingLight = mix(outgoingLight, vec3(1.5), uFlash) + uEmber * inkBurn * 3.0;
`;

function hook(src: string, from: string, to: string) {
  if (!src.includes(from)) throw new Error(`Creature shader hook missing: ${from.slice(0, 50)}`);
  return src.replace(from, () => to);
}

function inkMaterial() {
  const u = {
    uLight: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color() }, uEmber: { value: new THREE.Color(1, 0.12, 0.05) },
    uFlash: { value: 0 }, uGlow: { value: 1 }, uDissolve: { value: 0 }, uFade: { value: 1 },
  };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uFogNear: shared.uFogNear, uFogFar: shared.uFogFar });
    s.vertexShader = hook(s.vertexShader, '#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow, vDist; varying vec3 vLocal;');
    s.vertexShader = hook(s.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvGlow = aGlow; vLocal = position; vDist = length(mvPosition.xyz);');
    let f = hook(s.fragmentShader, '#include <common>', `#include <common>\n${PARS}`);
    f = hook(f, '#include <color_fragment>', CUT);
    s.fragmentShader = hook(f, 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', LIGHT);
  };
  m.customProgramCacheKey = () => 'ink-creature';
  return { m, u };
}

/** One living copy of a blueprint. Geometry is shared; bones and tints are its own. */
export class Model<B extends string = string> {
  readonly mesh: THREE.SkinnedMesh;
  readonly b = {} as Record<B, THREE.Bone>;
  private rest = new Map<THREE.Bone, THREE.Vector3>();
  private u: ReturnType<typeof inkMaterial>['u'];
  private mat: THREE.Material;

  constructor(print: Blueprint, rim: number, ember = rim) {
    const { m, u } = inkMaterial();
    this.mat = m; this.u = u;
    u.uRim.value.set(rim); u.uEmber.value.set(ember);
    this.mesh = new THREE.SkinnedMesh(print.geometry, m);
    const bones = print.bones.map((s) => {
      const bone = new THREE.Bone();
      bone.name = s.name; bone.rotation.order = 'YXZ'; bone.position.copy(s.rest);
      this.b[s.name as B] = bone; this.rest.set(bone, s.rest);
      return bone;
    });
    print.bones.forEach((s, i) => (s.parent < 0 ? this.mesh : bones[s.parent]).add(bones[i]));
    this.mesh.bind(new THREE.Skeleton(bones, print.bones.map((s) => new THREE.Matrix4().makeTranslation(-s.at.x, -s.at.y, -s.at.z))), new THREE.Matrix4());
    // Limbs reach far beyond the rest pose, so cull with a generous ball.
    const ball = print.geometry.boundingSphere!;
    this.mesh.boundingSphere = new THREE.Sphere(ball.center.clone(), ball.radius * 1.8 + 0.5);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /** Moves a joint away from its rest place. */
  shift(name: B, x: number, y: number, z: number) { const j = this.b[name], r = this.rest.get(j)!; j.position.set(r.x + x, r.y + y, r.z + z); }
  turn(name: B, x: number, y: number, z: number) { this.b[name].rotation.set(x, y, z); }

  shade(light: THREE.Color, flash: number) { this.u.uLight.value.copy(light); this.u.uFlash.value = flash * 0.85; }
  /** Strength of eyes, cracks and cores. 1 is rest. */
  set glow(v: number) { this.u.uGlow.value = v; }
  get glow() { return this.u.uGlow.value; }
  set fade(v: number) { this.u.uFade.value = v; this.mesh.castShadow = v > 0.6; }
  get fade() { return this.u.uFade.value; }
  /** 0 is whole, 1 is gone. */
  set dissolve(v: number) { this.u.uDissolve.value = v; if (v > 0.5) this.mesh.castShadow = false; }
  rim(color: number, strength = 1) { this.u.uRim.value.set(color).multiplyScalar(strength); }
  dispose() { this.mesh.removeFromParent(); this.mesh.skeleton.dispose(); this.mat.dispose(); }
}

const prints = new Map<string, Blueprint>();
/** Builds a blueprint once, however many creatures use it. */
export function blueprint(kind: string, make: () => Blueprint): Blueprint {
  let p = prints.get(kind);
  if (!p) prints.set(kind, (p = make()));
  return p;
}
