import * as THREE from 'three';
import { TS } from './textures';

/** Uniforms shared by every world material. Objects are mutated in place by the sky and game. */
export const shared = {
  uTiles: { value: null as THREE.DataArrayTexture | null },
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uSkyLight: { value: new THREE.Color() },
  uFogNear: { value: 100 },
  uFogFar: { value: 160 },
  /** 1 while the camera is under water. */
  uUnder: { value: 0 },
  uWaterFog: { value: new THREE.Color(0.02, 0.11, 0.24) },
};

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir, uZenith, uHorizon, uGlow;
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 3.2));
  float s = max(dot(d, uSunDir), 0.0);
  return c + uGlow * (pow(s, 5.0) * 0.55 + pow(s, 40.0) * 0.5) * (1.0 - h * 0.7);
}
`;

const VERT_PARS = /* glsl */ `
attribute vec4 aTex;
attribute vec4 aLight;
attribute vec4 aTint;
uniform float uTime;
varying vec2 vTile;
flat varying float vLayer;
flat varying float vPlant;
varying vec4 vLit;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vFaceN;
`;

/** Positions are in 1/16 block units, so offsets here are too. */
const VERT_BEGIN = /* glsl */ `
vec3 transformed = position;
vTile = aTex.xy / ${TS}.0;
vLayer = aTex.z;
vLit = aLight;
vTint = pow(aTint.rgb, vec3(2.2));
vPlant = step(8.0, aTex.w) * step(aTex.w, 15.5);
vec3 wpos = (modelMatrix * vec4(position, 1.0)).xyz;
#ifdef CUTOUT
  float gust = 0.6 + 0.4 * sin(uTime * 0.5 + wpos.x * 0.05 + wpos.z * 0.04);
  if (vPlant > 0.5) {
    float bend = (1.0 - vTile.y) * gust;
    transformed.x += sin(uTime * 2.1 + wpos.x * 0.9 + wpos.z * 0.7) * 1.7 * bend;
    transformed.z += cos(uTime * 1.7 + wpos.x * 0.6 - wpos.z * 0.8) * 1.3 * bend;
  } else if (aTex.w > 15.5) {
    transformed.x += sin(uTime * 1.5 + wpos.y * 1.1 + wpos.z * 0.7) * 0.45 * gust;
    transformed.z += cos(uTime * 1.3 + wpos.x * 0.8 + wpos.y * 0.9) * 0.45 * gust;
  }
#endif
#ifdef WATER
  transformed.y += (sin(uTime * 1.4 + wpos.x * 0.7 + wpos.z * 0.35) + sin(uTime * 1.1 - wpos.z * 0.8 + wpos.x * 0.2)) * 0.55 * aLight.z;
#endif
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAG_PARS = /* glsl */ `
uniform highp sampler2DArray uTiles;
uniform float uTime, uFogNear, uFogFar, uUnder;
uniform vec3 uSkyLight, uWaterFog;
varying vec2 vTile;
flat varying float vLayer;
flat varying float vPlant;
varying vec4 vLit;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vFaceN;
${SKY_GLSL}

/** Keeps leaves and grass from thinning out as mipmaps blur their holes. */
float cutoutAlpha(float a) {
  vec2 t = vTile * ${TS}.0;
  vec2 dx = dFdx(t), dy = dFdy(t);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  return a * (1.0 + lod * 0.45);
}
float ripple(vec2 p) {
  return sin(p.x * 1.3 + uTime * 1.1) * 0.5 + sin(p.y * 1.7 - uTime * 0.9) * 0.4
    + sin((p.x + p.y) * 2.9 + uTime * 1.7) * 0.25 + sin((p.x * 0.8 - p.y) * 4.3 - uTime * 1.9) * 0.16;
}
`;

const FRAG_MAP = /* glsl */ `
#ifndef WATER
  vec4 texel = texture(uTiles, vec3(vTile, vLayer));
  #ifdef CUTOUT
    if (cutoutAlpha(texel.a) < 0.5) discard;
    diffuseColor.rgb = texel.rgb * vTint;
  #else
    diffuseColor.rgb = texel.rgb * mix(vec3(1.0), vTint, texel.a);
  #endif
#endif
`;

const FRAG_LIGHT = /* glsl */ `
float ao = mix(0.42, 1.0, vLit.z);
#ifdef WATER
  ao = 1.0;
#endif
float skyAmount = pow(vLit.x, 2.4);
float lampAmount = pow(vLit.y, 1.7);
// Gentle per-side shading keeps block edges readable, even in shadow.
float side = vPlant > 0.5 ? 0.95 : dot(abs(vFaceN), vec3(0.72, vFaceN.y > 0.0 ? 1.0 : 0.55, 0.84));
vec3 ambient = (uSkyLight * skyAmount + vec3(0.016, 0.017, 0.022)) * side;
vec3 lamp = vec3(1.7, 1.16, 0.68) * lampAmount * mix(1.0, side, 0.6);
// Sunlight fades with sky exposure, so none leaks into caves beyond the shadow map.
vec3 sun = reflectedLight.directDiffuse * smoothstep(0.35, 0.9, vLit.x) * mix(0.72, 1.0, ao);
vec3 outgoingLight = sun + diffuseColor.rgb * (ambient + lamp) * ao;
vec3 toEye = cameraPosition - vWorld;
float eyeDist = length(toEye);
vec3 eyeDir = toEye / eyeDist;
#ifdef WATER
  vec3 wn = vec3(0.0, 1.0, 0.0);
  if (abs(vFaceN.y) > 0.5) {
    float e = 0.08, r0 = ripple(vWorld.xz);
    float calm = 0.55 / (1.0 + eyeDist * 0.03);
    wn = normalize(vec3((r0 - ripple(vWorld.xz + vec2(e, 0.0))) * calm, 1.0, (r0 - ripple(vWorld.xz + vec2(0.0, e))) * calm));
  } else wn = normalize(vFaceN);
  float facing = abs(dot(wn, eyeDir));
  float fresnel = 0.03 + 0.8 * pow(1.0 - facing, 4.0);
  vec3 bounce = reflect(-eyeDir, wn);
  bounce.y = abs(bounce.y);
  float shade = smoothstep(0.35, 0.9, vLit.x);
  vec3 mirror = skyColor(normalize(bounce)) * skyAmount;
  float sunlit = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 0.001), 0.0, 2.0);
  mirror += vec3(1.0, 0.86, 0.62) * pow(max(dot(bounce, uSunDir), 0.0), 260.0) * 5.0 * sunlit * shade;
  outgoingLight = mix(outgoingLight, mirror, uUnder > 0.5 ? 0.15 : fresnel);
  diffuseColor.a = clamp(mix(0.42, 0.92, smoothstep(0.0, 0.75, vLit.w)) + fresnel * 0.6, 0.0, 0.97);
  if (uUnder > 0.5) diffuseColor.a = 0.55;
#endif
`;

const FRAG_FOG = /* glsl */ `
#include <opaque_fragment>
{
  float flatDist = length(toEye.xz);
  float f = smoothstep(uFogNear, uFogFar, max(flatDist, eyeDist * 0.85));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(-eyeDir), f);
  if (uUnder > 0.5) gl_FragColor.rgb = mix(uWaterFog * (0.25 + uSkyLight * 1.4), gl_FragColor.rgb * vec3(0.62, 0.86, 1.0), exp(-eyeDist * 0.055));
  #ifdef WATER
    gl_FragColor.a = mix(gl_FragColor.a, 1.0, f);
  #endif
}
`;

function replaceOnce(src: string, from: string, to: string): string {
  if (!src.includes(from)) throw new Error(`Shader hook missing: ${from.slice(0, 60)}`);
  return src.replace(from, () => to);
}

function patchVertex(shader: THREE.WebGLProgramParametersWithUniforms, withNormal: boolean) {
  Object.assign(shader.uniforms, shared);
  let v = replaceOnce(shader.vertexShader, '#include <common>', `#include <common>\n${VERT_PARS}`);
  v = replaceOnce(v, '#include <begin_vertex>', VERT_BEGIN + (withNormal ? 'vFaceN = normal;' : 'vFaceN = vec3(0.0, 1.0, 0.0);'));
  shader.vertexShader = v;
}

function lit(defines: Record<string, string>, params: THREE.MeshLambertMaterialParameters): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ fog: false, ...params });
  m.defines = { ...m.defines, ...defines };
  m.onBeforeCompile = (shader) => {
    patchVertex(shader, true);
    let f = replaceOnce(shader.fragmentShader, '#include <common>', `#include <common>\n${FRAG_PARS}`);
    f = replaceOnce(f, '#include <map_fragment>', FRAG_MAP);
    f = replaceOnce(f, '#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (vPlant > 0.5) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);`);
    f = replaceOnce(f, 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', FRAG_LIGHT);
    f = replaceOnce(f, '#include <opaque_fragment>', FRAG_FOG);
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `voxel:${Object.keys(defines).join()}`;
  return m;
}

export const solidMaterial = lit({}, {});
export const cutoutMaterial = lit({ CUTOUT: '' }, { side: THREE.DoubleSide });
export const waterMaterial = lit({ WATER: '' }, {
  color: new THREE.Color(0.035, 0.2, 0.36), transparent: true, side: THREE.DoubleSide, depthWrite: false,
});

/** Lets sunlight fall through the gaps between leaves. */
export const cutoutDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
cutoutDepthMaterial.defines = { CUTOUT: '' };
cutoutDepthMaterial.onBeforeCompile = (shader) => {
  patchVertex(shader, false);
  let f = replaceOnce(shader.fragmentShader, '#include <common>', `#include <common>
    uniform highp sampler2DArray uTiles;
    varying vec2 vTile;
    flat varying float vLayer;`);
  f = replaceOnce(f, '#include <map_fragment>', 'if (texture(uTiles, vec3(vTile, vLayer)).a < 0.5) discard;');
  shader.fragmentShader = f;
};
cutoutDepthMaterial.customProgramCacheKey = () => 'voxel-depth';

/**
 * Simple tile material for the held block, block debris and the crack overlay.
 * A layer value of n + 0.25 marks tile n as cutout (alpha is visibility, not tint).
 */
export function itemMaterial(opts: { instanced?: boolean; overlay?: boolean } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: opts.instanced ? { DEBRIS: '' } : {},
    uniforms: { uTiles: shared.uTiles, uLightColor: { value: new THREE.Color(1, 1, 1) }, uLayer: { value: -1 } },
    transparent: !!opts.overlay,
    depthWrite: !opts.overlay,
    polygonOffset: !!opts.overlay, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    side: opts.instanced ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uLayer;
      varying vec2 vTile; flat varying float vLayer; varying vec3 vTint; varying float vShade;
      #ifdef DEBRIS
        attribute vec4 iPos;   // xyz, size
        attribute vec4 iTile;  // u, v, layer, brightness
        attribute vec3 iTint;
      #else
        attribute vec3 aTile;
        attribute vec3 aTint;
      #endif
      void main() {
        #ifdef DEBRIS
          vTile = iTile.xy + uv * 0.25; vLayer = iTile.z; vTint = pow(iTint, vec3(2.2)); vShade = iTile.w;
          vec4 mv = viewMatrix * vec4(iPos.xyz, 1.0);
          mv.xy += position.xy * iPos.w;
        #else
          vTile = aTile.xy; vLayer = uLayer < 0.0 ? aTile.z : uLayer; vTint = pow(aTint, vec3(2.2));
          vec3 n = normalize(mat3(modelMatrix) * normal);
          vShade = 0.78 + 0.3 * n.y + 0.1 * n.z - 0.06 * n.x;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
        #endif
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform highp sampler2DArray uTiles;
      uniform vec3 uLightColor;
      varying vec2 vTile; flat varying float vLayer; varying vec3 vTint; varying float vShade;
      void main() {
        vec4 t = textureLod(uTiles, vec3(vTile, floor(vLayer)), 0.0);
        ${opts.overlay
    ? 'if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * 0.4, 0.62);'
    : `bool cutout = fract(vLayer) > 0.1;
        if (cutout && t.a < 0.5) discard;
        gl_FragColor = vec4(t.rgb * mix(vec3(1.0), vTint, cutout ? 1.0 : t.a) * vShade * uLightColor, 1.0);`}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
