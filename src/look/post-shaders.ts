export const FULLSCREEN = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Manga line art from depth. 1/z is a straight line across any flat surface, so its second difference is zero
 * on planes at every angle and only reacts to real edges.
 * Out: R ink, G rim light, B distance (log scale).
 */
export const INK = /* glsl */ `
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform sampler2D tScene;
uniform vec2 uPixel, uSun, uPlanes;
/** Screen height relative to 1080, and the size of one pixel at distance 1. */
uniform float uScale, uLens;
float inv(vec2 o) { return mix(1.0 / uPlanes.x, 1.0 / uPlanes.y, texture2D(tDepth, vUv + o * uPixel).r); }
void main() {
  float w = inv(vec2(0.0)), z = 1.0 / w;
  float far = clamp(log2(z + 1.0) / 8.5, 0.0, 1.0);
  float solid = texture2D(tScene, vUv).a;
  if (z > uPlanes.y * 0.9) { gl_FragColor = vec4(0.0, 0.0, 1.0, 1.0); return; }
  float px = max(1.0, uScale * mix(1.9, 0.8, smoothstep(3.0, 34.0, z)));
  float a = inv(vec2(px, 0.0)) + inv(vec2(-px, 0.0)) - 2.0 * w, b = inv(vec2(0.0, px)) + inv(vec2(0.0, -px)) - 2.0 * w;
  float q = px * 0.7071;
  float c = inv(vec2(q, q)) + inv(vec2(-q, -q)) - 2.0 * w, d = inv(vec2(q, -q)) + inv(vec2(-q, q)) - 2.0 * w;
  // Negative means the surface falls away here: an outline, drawn on the nearer side only.
  float fall = max(max(-a, -b), max(-c, -d)) * z;
  float cut = 0.011 + 0.0011 * z;
  float line = smoothstep(cut, cut * 2.2, fall) * (1.0 - smoothstep(26.0, 78.0, z));
  // Corners between two faces get a finer line, close up only.
  float crease = smoothstep(1.1, 2.4, max(fall, max(max(a, b), max(c, d)) * z * 0.8) / (uLens * px)) * (1.0 - smoothstep(7.0, 26.0, z)) * 0.42;
  float ink = max(line, crease) * clamp(solid, 0.0, 1.0);
  // Rim: a step towards the eclipse leaves this object.
  vec2 reach = uSun * uScale * mix(5.0, 1.6, smoothstep(2.0, 30.0, z));
  float rim = smoothstep(0.05 + 0.004 * z, 0.12 + 0.008 * z, 1.0 - inv(reach) * z) * (1.0 - smoothstep(30.0, 90.0, z)) * (0.35 + 0.65 * clamp(solid, 0.0, 1.0));
  gl_FragColor = vec4(ink, rim, far, 1.0);
}`;

export const BLOOM_DOWN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uPixel;
uniform float uFirst;
vec3 grab(vec2 o) {
  vec3 c = min(texture2D(tSrc, vUv + o * uPixel).rgb, vec3(40.0));
  if (uFirst < 0.5) return c;
  // Only what is brighter than paper glows. Dividing by brightness stops single hot pixels from flickering.
  float l = max(c.r, max(c.g, c.b)), k = max(0.0, l - 1.0);
  c *= k / max(l, 0.0001) * (k / (k + 0.6));
  return c;
}
void main() {
  vec3 a = grab(vec2(-1.0, -1.0)), b = grab(vec2(1.0, -1.0)), c = grab(vec2(-1.0, 1.0)), d = grab(vec2(1.0, 1.0)), e = grab(vec2(0.0));
  if (uFirst > 0.5) {
    vec4 w = 1.0 / (1.0 + vec4(dot(a, vec3(0.33)), dot(b, vec3(0.33)), dot(c, vec3(0.33)), dot(d, vec3(0.33))) * 0.35);
    float we = 2.0 / (1.0 + dot(e, vec3(0.33)) * 0.35);
    gl_FragColor = vec4((a * w.x + b * w.y + c * w.z + d * w.w + e * we) / (w.x + w.y + w.z + w.w + we), 1.0);
  } else gl_FragColor = vec4((a + b + c + d) * 0.125 + e * 0.5, 1.0);
}`;

export const BLOOM_UP = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uPixel;
uniform float uGain;
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float s = float(i & 1) * 2.0 - 1.0, t = float(i >> 1) * 2.0 - 1.0;
    c += texture2D(tSrc, vUv + vec2(s, t) * uPixel * 0.75).rgb * 2.0;
    c += texture2D(tSrc, vUv + (i < 2 ? vec2(s, 0.0) : vec2(0.0, s)) * uPixel * 1.5).rgb;
  }
  gl_FragColor = vec4(c / 12.0 * uGain, 1.0);
}`;

/** Bright sky only, so everything in front of the eclipse cuts a shadow into the light. */
export const RAY_MASK = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene, tInk;
void main() { gl_FragColor = vec4(min(texture2D(tScene, vUv).rgb, vec3(3.0)) * step(0.999, texture2D(tInk, vUv).b), 1.0); }`;

export const RAYS = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uSun;
uniform float uSpan;
void main() {
  vec2 s = (uSun - vUv) * uSpan / 14.0;
  vec3 c = vec3(0.0);
  float w = 0.0;
  for (int i = 0; i < 14; i++) { float k = 1.0 - float(i) / 17.0; c += texture2D(tSrc, vUv + s * float(i)).rgb * k; w += k; }
  gl_FragColor = vec4(c / w, 1.0);
}`;

export const FINAL = /* glsl */ `
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform sampler2D tScene, tInk, tBloom, tRays;
uniform vec2 uPixel, uWave;
uniform vec3 uRim, uDomain;
uniform vec4 uFlash;
uniform float uOutdoor, uUnder, uTime, uOverlay, uRays, uPunch, uDanger, uAspect;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/** Edges of whatever the first-person overlay drew, which has its own depth. */
float overlayInk(float d) {
  float r = 1.0 / d, m = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = (i == 0 ? vec2(1.0, 0.0) : i == 1 ? vec2(0.0, 1.0) : i == 2 ? vec2(0.7) : vec2(0.7, -0.7)) * uPixel * 1.1;
    m = max(m, 2.0 - (2.0 - texture2D(tDepth, vUv + o).r - texture2D(tDepth, vUv - o).r) * r);
  }
  return smoothstep(0.03, 0.07, m);
}
/** Filmic curve. Mostly keeps hue, so crimson burns crimson instead of turning orange. */
vec3 film(vec3 c) {
  vec3 per = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  float p = max(max(c.r, max(c.g, c.b)), 0.0001), t = clamp((p * (2.51 * p + 0.03)) / (p * (2.43 * p + 0.59) + 0.14), 0.0, 1.0);
  vec3 keep = mix(c / p * t, vec3(t), smoothstep(3.0, 16.0, p) * 0.75);
  return mix(per, keep, 0.62);
}

void main() {
  vec2 uv = vUv, mid = uv - 0.5;
  float edge = dot(mid * vec2(min(uAspect, 1.9) / 1.9 + 0.1, 1.0), mid) * 2.0;
  vec3 c;
  if (uPunch > 0.0) {
    c = vec3(0.0);
    float jitter = hash(gl_FragCoord.xy) / 7.0, amount = uPunch * 0.09 * (0.25 + edge * 1.6);
    for (int i = 0; i < 7; i++) {
      float k = (float(i) / 7.0 + jitter) * amount;
      c += vec3(texture2D(tScene, uv - mid * k * 1.6).r, texture2D(tScene, uv - mid * k).g, texture2D(tScene, uv - mid * k * 0.4).b);
    }
    c /= 7.0;
  } else c = texture2D(tScene, uv).rgb;

  vec4 lines = texture2D(tInk, uv);
  lines.r *= 1.0 - uPunch * 0.8;
  float dist = exp2(lines.b * 8.5) - 1.0;
  if (uOverlay > 0.5) {
    float d = 1.0 - texture2D(tDepth, uv).r;
    if (d > 0.0) { lines = vec4(overlayInk(d) * 0.85, 0.0, 0.0, 1.0); dist = 0.5; }
  }
  float light = dot(c, LUMA);
  c += uRim * lines.g * (0.05 * uOutdoor + light * 0.9) * (1.0 - uUnder);
  // Lines never cut through things that burn.
  c = mix(c, vec3(0.0035, 0.002, 0.006) + c * 0.05, lines.r * (1.0 - smoothstep(0.7, 2.2, light)) * (1.0 - uUnder * 0.6));

  c += texture2D(tBloom, uv).rgb * 0.36;
  if (uRays > 0.0) c += texture2D(tRays, uv).rgb * vec3(1.0, 0.6, 0.7) * uRays * 0.2;

  // A Domain rolls outwards from the caster and leaves the world in two colours.
  if (uWave.y > 0.0) {
    float away = min(dist, 190.0) + (hash(floor(uv * 90.0)) - 0.5) * 2.0;
    float front = uWave.x * uWave.x * 215.0;
    float inside = smoothstep(front + 1.0, front - 7.0, away) * uWave.y;
    float l = dot(c, vec3(0.4, 0.4, 0.2));
    float steps = mix(l, (floor(sqrt(l) * 7.0 + 0.5) / 7.0) * (floor(sqrt(l) * 7.0 + 0.5) / 7.0), 0.55);
    vec3 two = uDomain * (0.035 + steps * 2.3) + vec3(1.0) * pow(steps, 2.2) * 0.8;
    c = mix(c, mix(two, c, smoothstep(0.9, 3.0, l) * 0.6), inside * 0.86);
    c += uDomain * exp(-abs(away - front) * 0.22) * 2.6 * (1.0 - uWave.x) * uWave.y;
  }

  c = film(c * 1.12);
  float l = dot(c, LUMA);
  // Split tone: violet ink in the shadows, embers in the lights.
  c += vec3(0.012, 0.0, 0.03) * (1.0 - smoothstep(0.0, 0.32, l));
  c = mix(c, c * vec3(1.07, 0.975, 0.92), smoothstep(0.25, 0.9, l));
  c = mix(vec3(l), c, 1.1);
  c = max(c - 0.006, 0.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);

  float vignette = smoothstep(0.12, 0.62, edge);
  c *= 1.0 - vignette * 0.5;
  if (uDanger > 0.002) {
    float beat = 0.72 + 0.28 * pow(0.5 + 0.5 * sin(uTime * 6.0), 3.0);
    c = mix(c, vec3(dot(c, LUMA)) * vec3(1.08, 0.94, 0.95), uDanger * 0.62);
    float veins = smoothstep(0.1 + 0.1 * (1.0 - uDanger), 0.66, edge + (hash(floor(uv * vec2(300.0, 170.0))) - 0.5) * 0.02);
    c = mix(c, vec3(0.055, 0.0, 0.004), veins * uDanger * beat * 0.88);
  }
  c = mix(c, uFlash.rgb, min(1.0, uFlash.a * 0.92)) + uFlash.rgb * uFlash.a * 0.15;

  c = mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float grain = hash(gl_FragCoord.xy + fract(uTime * 7.13) * 611.0) - 0.5;
  c += grain * (0.016 + 0.014 * (1.0 - smoothstep(0.0, 0.5, l)));
  gl_FragColor = vec4(c, 1.0);
}`;
