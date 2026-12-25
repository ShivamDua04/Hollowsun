/** Shader pieces shared by every effect. */
export const NOISE = /* glsl */ `
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 17.3), h31(p + 41.7)); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm2(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 7.7) * 0.3 + n2(p * 4.3 + 3.1) * 0.15; }
float fbm3(vec3 p) { return n3(p) * 0.6 + n3(p * 2.1 + 5.3) * 0.28 + n3(p * 4.2 + 1.7) * 0.12; }
/** Distance to the nearest cell border, for cracks, glass and crystal. */
float cells(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = vec2(h21(i + g), h21(i + g + 57.0)) * 0.9;
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
float ease(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - (1.0 - x) * (1.0 - x) * (1.0 - x); }
/** Rises over a, holds, falls over the last b of the life. */
float envelope(float t, float a, float b) { return smoothstep(0.0, a, t) * (1.0 - smoothstep(1.0 - b, 1.0, t)); }
`;

/** Colours are premultiplied: alpha 0 adds light, alpha 1 covers what is behind. */
export const OUTPUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
