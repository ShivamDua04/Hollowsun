import * as THREE from 'three';
import { shared, SKY_GLSL } from '../materials';
import { RUNES_GLSL } from './runes';

/** Uniforms one character (body, outline, weapon and its glow) shares between its materials. */
export interface ToonUniforms {
  uLight: { value: THREE.Color };
  uFlash: { value: number };
  /** Enchantment or element colour, linear. */
  uTint: { value: THREE.Color };
  /** 0..1, how brightly tinted parts burn. */
  uTintGlow: { value: number };
  uRim: { value: THREE.Color };
  uFace: { value: THREE.Texture | null };
  /** 0 open eyes, 1 closed. */
  uBlink: { value: number };
}
export function toonUniforms(face: THREE.Texture | null = null, rim = 0xb9a8c8): ToonUniforms {
  return {
    uLight: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: 0 }, uTint: { value: new THREE.Color(1, 0.1, 0.12) }, uTintGlow: { value: 0 },
    uRim: { value: new THREE.Color(rim) }, uFace: { value: face }, uBlink: { value: 0 },
  };
}

const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 aHull;
attribute vec4 aColor, aFx;
varying vec4 vColor, vFx;
varying vec3 vN, vW, vL;
varying vec2 vFaceUv;
uniform float uTime;
#ifdef RUNES
  varying float vSide;
#endif
void main() {
  #ifdef RUNES
    vSide = normal.x;
  #endif
  vec3 transformed = position, objectNormal = normal;
  #ifdef HULL
    objectNormal = aHull;
  #endif
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vColor = aColor; vFx = aFx; vFaceUv = uv; vL = position;
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  // Slivers too thin to have a direction would otherwise turn into burning white pixels.
  vec3 facing = mat3(modelMatrix) * objectNormal;
  vN = facing / max(length(facing), 1e-6);
  #ifdef INK
    w.xyz += vN * clamp(distance(w.xyz, cameraPosition) * 0.00125, 0.0022, 0.02) * aFx.w;
  #endif
  #ifdef SHIMMER
    float wave = 0.5 + 0.5 * sin(position.y * 9.0 - uTime * 7.0 + position.z * 14.0);
    w.xyz += vN * (0.006 + 0.014 * wave) * aFx.y;
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG_PARS = /* glsl */ `
#include <common>
varying vec4 vColor, vFx;
varying vec3 vN, vW, vL;
varying vec2 vFaceUv;
uniform vec3 uLight, uTint, uRim, uSkyLight, uWaterFog;
uniform float uFlash, uTintGlow, uBlink, uTime, uFogNear, uFogFar, uUnder;
uniform sampler2D uFace;
${SKY_GLSL}
vec3 fogged(vec3 c) {
  vec3 toEye = cameraPosition - vW;
  float d = length(toEye);
  c = mix(c, skyColor(-toEye / d), smoothstep(uFogNear, uFogFar, max(length(toEye.xz), d * 0.85)));
  if (uUnder > 0.5) c = mix(uWaterFog * (0.25 + uSkyLight * 1.4), c * vec3(0.62, 0.86, 1.0), exp(-d * 0.055));
  return c;
}
`;

const BODY_FRAG = /* glsl */ `
${FRAG_PARS}
#ifdef RUNES
  ${RUNES_GLSL}
#endif
void main() {
  // Antialiased edges sample a little outside the triangle, where dark colours dip below zero.
  vec3 base = pow(max(vColor.rgb, 0.0), vec3(2.2));
  float glow = vFx.x;
  if (vFaceUv.x > 0.0) {
    vec2 f = clamp(vFaceUv, 0.01, 0.99);
    vec2 at = vec2(f.x, f.y + (uBlink > 0.5 ? 0.0 : 1.0)) * 0.5;
    vec4 paint = texture2D(uFace, at);
    base = mix(base, paint.rgb, paint.a);
    glow = max(glow, texture2D(uFace, at + vec2(0.5, 0.0)).r);
  }
  float tint = vFx.y * step(0.001, uTintGlow);
  base = mix(base, uTint, tint * 0.75);

  vec3 n = vN / max(length(vN), 1e-6), eye = normalize(cameraPosition - vW);
  // The eclipse hangs low, so lift the key light a little to model faces well.
  vec3 key = normalize(uSunDir + vec3(0.0, 0.55, 0.0) + eye * 0.35);
  float ndl = dot(n, key);
  float lit = smoothstep(-0.03, 0.05, ndl) * 0.62 + smoothstep(0.42, 0.5, ndl) * 0.2;
  float up = 0.5 + 0.5 * n.y;
  vec3 light = uLight * (mix(vec3(0.5, 0.43, 0.6), vec3(1.12, 1.08, 1.04), lit) + 0.12 * up);
  vec3 c = base * light * mix(0.35, 1.0, vColor.a);

  float power = dot(uLight, vec3(0.33)), ndv = max(dot(n, eye), 0.0);
  float shine = smoothstep(0.9, 0.96, dot(n, normalize(key + eye)));
  c += (base * 0.8 + 0.2) * uLight * shine * vFx.z;
  c += base * uLight * vFx.z * 0.55 * smoothstep(0.35, 0.95, abs(sin(dot(reflect(-eye, n), vec3(2.1, 5.3, 1.7)))));
  float rim = smoothstep(0.7, 0.85, 1.0 - ndv) * (0.35 + 0.65 * up) * mix(0.25, 1.0, vColor.a) * (0.3 + 0.7 * smoothstep(-0.2, 0.6, dot(n, uSunDir)));
  c += uRim * rim * (0.1 + 0.42 * min(power, 1.4));

  c = mix(c, base * (1.6 + 1.2 * glow), glow);
  c += uTint * tint * uTintGlow * (0.9 + 0.35 * sin(uTime * 5.0 + vL.y * 8.0));
  #ifdef RUNES
    c += runes(vL, vSide);
  #endif
  c = mix(c, vec3(1.7), clamp(uFlash, 0.0, 1.0) * 0.85);
  gl_FragColor = vec4(fogged(c), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const INK_FRAG = /* glsl */ `
${FRAG_PARS}
void main() {
  vec3 c = pow(max(vColor.rgb, 0.0), vec3(2.2)) * uLight * 0.07;
  c = mix(c, vec3(1.7), clamp(uFlash, 0.0, 1.0) * 0.6);
  gl_FragColor = vec4(fogged(c), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SHIMMER_FRAG = /* glsl */ `
${FRAG_PARS}
void main() {
  if (vFx.y < 0.02) discard;
  float edge = pow(1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.4);
  float band = pow(0.5 + 0.5 * sin(vL.y * 11.0 - uTime * 6.0 + sin(vL.z * 21.0 + uTime * 2.0) * 1.6), 3.0);
  gl_FragColor = vec4(uTint * uTintGlow * vFx.y * (edge * 0.5 + band * 0.5), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const material = (u: ToonUniforms, o: THREE.ShaderMaterialParameters) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, ...o, uniforms: { ...shared, ...u } });

/** `runes` lights its edge and writes on it: see `runeUniforms`. */
export const bodyMaterial = (u: ToonUniforms, runes?: Record<string, THREE.IUniform>) => {
  const m = material(u, { fragmentShader: BODY_FRAG, defines: runes ? { RUNES: '' } : {} });
  Object.assign(m.uniforms, runes);
  return m;
};
/** Ink line: the same mesh again, pushed out along its normals and seen from inside. */
export const inkMaterial = (u: ToonUniforms) => material(u, { fragmentShader: INK_FRAG, defines: { HULL: '', INK: '' }, side: THREE.BackSide });
/** Light crawling over an enchanted blade. */
export const shimmerMaterial = (u: ToonUniforms) => material(u, {
  fragmentShader: SHIMMER_FRAG, defines: { HULL: '', SHIMMER: '' }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
