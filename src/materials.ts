import * as THREE from 'three';
import { TILES } from './blocks';
import { noiseTexture } from './look/noise';

/** Uniforms shared by every world material, the sky, the weather and the final image. Mutated in place. */
export const shared = {
  uTiles: { value: null as THREE.DataArrayTexture | null },
  uNoise: { value: noiseTexture() },
  uTime: { value: 0 },
  /** Direction of the eclipse. The light comes from the same side but higher up. */
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uSkyLight: { value: new THREE.Color() },
  uLimb: { value: new THREE.Color() },
  uRim: { value: new THREE.Color() },
  uMist: { value: new THREE.Color() },
  uMistiness: { value: 1 },
  uFogNear: { value: 100 },
  uFogFar: { value: 160 },
  /** 1 while the camera is under water. */
  uUnder: { value: 0 },
  uWaterFog: { value: new THREE.Color(0.05, 0.05, 0.14) },
  /** How open the sky is above the camera, 0 in caves. */
  uOutdoor: { value: 1 },
};

/** Angular size of the eclipse (sine of its radius). */
export const ECLIPSE_SIZE = 0.165;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir, uZenith, uHorizon, uGlow;
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 3.6));
  float s = max(dot(d, uSunDir), 0.0);
  return c + uGlow * (pow(s, 4.0) * 0.3 + pow(s, 22.0) * 0.55) * (1.0 - h * 0.6);
}
`;

const VERT_PARS = /* glsl */ `
attribute vec4 aTex;
attribute vec4 aLight;
attribute vec4 aTint;
uniform float uTime;
varying vec2 vTile;
flat varying float vLayer;
/** 0 block, 1 plant, 2 leaves. */
flat varying float vKind;
varying vec4 vLit;
varying vec3 vHue;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vFaceN;
`;

/** Positions and tile coordinates are in 1/16 block units. */
const VERT_BEGIN = /* glsl */ `
vec3 transformed = position;
vTile = aTex.xy / 16.0;
vLayer = aTex.z;
vLit = aLight;
vTint = pow(aTint.rgb, vec3(2.2));
// Hue of the block light as shares of red, green and blue. Red 0 means none was given: warm lamplight.
// Resolved per corner, so corners without a hue never blend towards green.
vHue = vec3(0.53, 0.33, 0.14);
#ifndef WATER
  if (aTint.w > 0.0) vHue = vec3(aTint.w, max(0.0, 1.0 - aTint.w - aLight.w), aLight.w);
#endif
vKind = aTex.w > 15.5 ? 2.0 : step(8.0, aTex.w);
vec3 wpos = (modelMatrix * vec4(position, 1.0)).xyz;
#ifdef CUTOUT
  float gust = 0.6 + 0.4 * sin(uTime * 0.5 + wpos.x * 0.05 + wpos.z * 0.04);
  if (vKind == 1.0) {
    float bend = (1.0 - vTile.y) * gust;
    transformed.x += sin(uTime * 2.1 + wpos.x * 0.9 + wpos.z * 0.7) * 2.1 * bend;
    transformed.z += cos(uTime * 1.7 + wpos.x * 0.6 - wpos.z * 0.8) * 1.6 * bend;
  } else if (vKind == 2.0) {
    // Every corner of a leaf block is pushed off the grid, so canopies grow into ragged clumps instead of boxes.
    // The push depends only on the corner's place in the world, which keeps neighbouring blocks joined.
    vec3 corner = floor(wpos + 0.5);
    vec3 h = fract(sin(vec3(dot(corner, vec3(12.99, 78.23, 37.72)), dot(corner, vec3(39.35, 11.14, 83.16)), dot(corner, vec3(73.16, 52.24, 9.15)))) * 4375.85);
    transformed += (h - 0.5) * vec3(12.0, 13.0, 12.0);
    transformed.x += sin(uTime * 1.5 + wpos.y * 1.1 + wpos.z * 0.7) * 0.5 * gust;
    transformed.z += cos(uTime * 1.3 + wpos.x * 0.8 + wpos.y * 0.9) * 0.5 * gust;
  }
#endif
#ifdef WATER
  transformed.y += (sin(uTime * 1.4 + wpos.x * 0.7 + wpos.z * 0.35) + sin(uTime * 1.1 - wpos.z * 0.8 + wpos.x * 0.2)) * 0.55 * aLight.z;
#endif
vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAG_PARS = /* glsl */ `
uniform highp sampler2DArray uTiles;
uniform sampler2D uNoise;
uniform float uTime, uFogNear, uFogFar, uUnder, uMistiness;
uniform vec3 uSkyLight, uWaterFog, uLimb, uRim, uMist;
varying vec2 vTile;
flat varying float vLayer;
flat varying float vKind;
varying vec4 vLit;
varying vec3 vHue;
varying vec3 vTint;
varying vec3 vWorld;
varying vec3 vFaceN;
${SKY_GLSL}

/** Keeps leaves and grass from thinning out as mipmaps blur their holes. */
float cutoutAlpha(float a) {
  vec2 t = vTile * 64.0;
  vec2 dx = dFdx(t), dy = dFdy(t);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  return a * (1.0 + lod * 0.3);
}
/** Neutral paint takes the biome tint, coloured paint (crimson tips) keeps its own. */
vec3 tinted(vec3 c, vec3 tint) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  return c * mix(tint, vec3(1.0), smoothstep(0.15, 0.5, (hi - lo) / max(hi, 0.001)));
}
/** Flat steps with soft edges, so light falls off in painted bands. */
float bands(float v, float n) {
  float s = v * n;
  return mix(v, (floor(s) + smoothstep(0.35, 0.65, fract(s))) / n, 0.65);
}
/** Density of mist at a height: full in the valleys, gone on the hills. */
float mistAt(float y) { return exp(-max(y - 50.0, 0.0) / 7.0); }
`;

const FRAG_MAP = /* glsl */ `
#ifndef WATER
  vec4 texel = texture(uTiles, vec3(vTile, vLayer));
  #ifdef CUTOUT
    if (cutoutAlpha(texel.a) < 0.5) discard;
    diffuseColor.rgb = tinted(texel.rgb, vTint);
  #else
    diffuseColor.rgb = texel.rgb * mix(vec3(1.0), vTint, texel.a);
    // Broad stains across many blocks hide the grid.
    vec2 broad = abs(vFaceN.y) > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y * 1.6);
    diffuseColor.rgb *= 0.5 + 0.95 * mix(texture2D(uNoise, broad * 0.017).r, texture2D(uNoise, broad * 0.071).b, 0.35);
  #endif
#endif
`;

const FRAG_LIGHT = /* glsl */ `
// Antialiased edges sample slightly outside the triangle, where these can leave 0..1 and turn powers into NaN.
vec4 lit = clamp(vLit, 0.0, 1.0);
vec3 toEye = cameraPosition - vWorld;
float eyeDist = length(toEye);
vec3 eyeDir = toEye / eyeDist;
float ao = mix(0.26, 1.0, pow(lit.z, 1.25));
#ifdef WATER
  ao = 1.0;
#endif
float skyAmount = pow(lit.x, 2.4);
float open = smoothstep(0.35, 0.9, lit.x);
float lampAmount = pow(bands(lit.y, 6.0), 1.3);
float side = vKind == 1.0 ? 0.95 : dot(abs(vFaceN), vec3(0.7, vFaceN.y > 0.0 ? 1.0 : 0.5, 0.82));
vec3 flatSun = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
// Red light washes over everything that faces the eclipse, even in shadow.
vec3 ambient = (uSkyLight * side + uGlow * max(dot(vFaceN, flatSun), 0.0) * 0.16) * skyAmount + vec3(0.052, 0.042, 0.078) * side;
// Lamplight is bright and pale at the flame, and sinks into its deepest hue as it dies away (gold into crimson).
float strongest = max(vHue.r, max(vHue.g, vHue.b));
vec3 deep = vHue * vHue * vHue / max(strongest * strongest, 0.001) * 2.8;
vec3 lamp = mix(deep, vHue * 3.6, smoothstep(0.1, 0.75, lampAmount)) * lampAmount * mix(1.0, side, 0.6);
#ifndef WATER
  vec4 fire = texture(uTiles, vec3(vTile, vLayer + ${TILES.length}.0));
  if (lit.y > 0.995) lamp *= 0.3;
#endif
vec3 sun = reflectedLight.directDiffuse * open * mix(0.6, 1.0, ao);
vec3 outgoingLight = sun + diffuseColor.rgb * (ambient * mix(vec3(0.72, 0.7, 1.0), vec3(1.0), ao) + lamp) * ao;
float sunlit = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 0.001), 0.0, 2.0) * open;
float against = max(dot(-eyeDir, uSunDir), 0.0);
#ifdef CUTOUT
  // Leaves and petals light up when the eclipse is behind them.
  outgoingLight += diffuseColor.rgb * uLimb * 0.2 * (0.12 + pow(against, 3.0)) * open * ao * (0.35 + sunlit);
#endif
#ifndef WATER
  // Low light glancing off the ground.
  vec3 glance = reflect(-eyeDir, vFaceN);
  if (vKind < 0.5) outgoingLight += uRim * pow(max(dot(glance, uSunDir), 0.0), 9.0) * (0.02 + 0.5 * dot(diffuseColor.rgb, vec3(0.33))) * open * (0.3 + sunlit) * ao;
  float pulse = 0.86 + 0.14 * sin(uTime * 1.6 + dot(floor(vWorld - vFaceN * 0.02), vec3(1.3, 2.1, 1.7)));
  outgoingLight = outgoingLight * (1.0 - fire.a * 0.6) + fire.rgb * fire.a * 2.7 * pulse;
#endif
#ifdef WATER
  vec3 wn = vec3(0.0, 1.0, 0.0);
  if (abs(vFaceN.y) > 0.5) {
    vec2 q = vWorld.xz;
    vec2 slope = texture2D(uNoise, q * 0.045 + uTime * vec2(0.006, 0.003)).rb + texture2D(uNoise, q * 0.017 - uTime * vec2(0.002, 0.004)).br - 1.0;
    wn = normalize(vec3(slope.x * 0.4, 1.0, slope.y * 0.4) + vec3(0.0, eyeDist * 0.02, 0.0));
  } else wn = normalize(vFaceN);
  float facing = abs(dot(wn, eyeDir));
  float fresnel = 0.05 + 0.85 * pow(1.0 - facing, 3.2);
  vec3 bounce = reflect(-eyeDir, wn);
  bounce.y = abs(bounce.y);
  bounce = normalize(bounce);
  float toSun = dot(bounce, uSunDir);
  // The eclipse in the water: a black disc inside a broken ring of fire.
  float r = sqrt(max(0.0, 1.0 - toSun * toSun)) / ${ECLIPSE_SIZE.toFixed(3)};
  vec3 mirror = skyColor(bounce) * 0.85 * mix(1.0, 0.12, step(0.0, toSun) * (1.0 - smoothstep(0.75, 1.0, r)));
  mirror += step(0.0, toSun) * uLimb * (exp(-abs(r - 1.05) * 7.0) * 0.5 + exp(-r * 0.9) * 0.1);
  outgoingLight = mix(diffuseColor.rgb * (uSkyLight * skyAmount * 2.0 + lamp * 3.0) + uMist * 0.05 * skyAmount, mirror * skyAmount, uUnder > 0.5 ? 0.15 : fresnel);
  // Shoreline: a thin line of light where the water gets shallow.
  float shore = 1.0 - smoothstep(0.02, 0.14, lit.w + (texture2D(uNoise, vWorld.xz * 0.11 + uTime * 0.01).r - 0.5) * 0.12);
  if (abs(vFaceN.y) > 0.5) outgoingLight += (uRim * 0.16 + uSkyLight * 0.35) * shore * skyAmount;
  diffuseColor.a = clamp(mix(0.55, 0.96, smoothstep(0.0, 0.5, lit.w)) + fresnel * 0.5, 0.0, 0.98);
  if (uUnder > 0.5) diffuseColor.a = 0.55;
#endif
`;

const FRAG_FOG = /* glsl */ `
#include <opaque_fragment>
{
  // Mist pools in low ground and drifts. Sheltered surfaces are spared so caves stay clear.
  float drift = texture2D(uNoise, vWorld.xz * 0.011 + uTime * vec2(0.0035, 0.0016)).r;
  float thick = (mistAt(cameraPosition.y) + 4.0 * mistAt((cameraPosition.y + vWorld.y) * 0.5) + mistAt(vWorld.y)) / 6.0;
  float m = 1.0 - exp(-thick * max(eyeDist - 5.0, 0.0) * 0.021 * uMistiness * (0.25 + 1.5 * drift));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist + uGlow * pow(against, 6.0) * 0.4, m * 0.86 * smoothstep(0.25, 0.8, lit.x));

  float f = smoothstep(uFogNear * 0.55, uFogFar, max(length(toEye.xz), eyeDist * 0.85));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(-eyeDir), f);
  if (uUnder > 0.5) gl_FragColor.rgb = mix(uWaterFog * (0.35 + uSkyLight * 1.6), gl_FragColor.rgb * vec3(0.7, 0.75, 1.1), exp(-eyeDist * 0.05));
  // For everything opaque, alpha tells the ink pass how strongly to outline: not at all in fog or on foliage.
  #ifdef WATER
    gl_FragColor.a = mix(gl_FragColor.a, 1.0, f);
  #elif defined(CUTOUT)
    gl_FragColor.a = vKind > 0.5 ? 0.0 : 1.0 - max(f, m);
  #else
    gl_FragColor.a = 1.0 - max(f, m);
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
      if (vKind == 1.0) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      else if (vKind == 2.0) {
        vec3 slant = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        slant *= sign(dot(slant, cameraPosition - vWorld));
        normal = normalize((viewMatrix * vec4(slant + vec3(0.0, 0.35, 0.0), 0.0)).xyz);
      }`);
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
  color: new THREE.Color(0.02, 0.014, 0.036), transparent: true, side: THREE.DoubleSide, depthWrite: false,
});

/** Lets light fall through the gaps between leaves. */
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
    ? 'if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * 0.4, 0.8);'
    : `bool cutout = fract(vLayer) > 0.1;
        if (cutout && t.a < 0.5) discard;
        vec4 fire = textureLod(uTiles, vec3(vTile, floor(vLayer) + ${TILES.length}.0), 0.0);
        float hi = max(t.r, max(t.g, t.b)), lo = min(t.r, min(t.g, t.b));
        float own = cutout ? smoothstep(0.15, 0.5, (hi - lo) / max(hi, 0.001)) : 1.0 - t.a;
        gl_FragColor = vec4(t.rgb * mix(vTint, vec3(1.0), own) * vShade * uLightColor * (1.0 - fire.a * 0.6) + fire.rgb * fire.a * 2.4, 1.0);`}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
