/** Slices along a blade at which its middle and half width are known, so light and writing can follow a curve. */
export const MIDS = 9;

/**
 * Writing that climbs a blade, one letter above the other. Letters are strokes between the points of a small
 * grid, picked at random but always the same for the same place. `uRunes` is size, brightness and how strongly light runs along it;
 * `uEdge` is how brightly the cutting edge burns.
 */
export const RUNES_GLSL = /* glsl */ `
varying float vSide;
uniform vec3 uRunes; uniform vec2 uSpan; uniform vec2 uMid[${MIDS}]; uniform float uEdge, uLies;
float runeHash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float stroke(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
vec3 runes(vec3 at, float side) {
  if (uLies > 0.5) at = vec3(at.x, -at.z, at.y);
  float k = (at.y - uSpan.x) / (uSpan.y - uSpan.x);
  if (k < 0.0 || k > 1.0) return vec3(0.0);
  float s = k * ${(MIDS - 1).toFixed(1)}; int i = int(s);
  vec2 shape = mix(uMid[i], uMid[min(i + 1, ${MIDS - 1})], fract(s));
  float run = pow(0.5 + 0.5 * sin(k * 9.0 - uTime * 3.4), 6.0);
  // The edge faces the handle's front, or down if the blade lies across, and burns brightest towards the tip.
  float rim = smoothstep(0.35, 1.0, (shape.x - at.z) / shape.y);
  vec3 light = mix(uTint, vec3(1.0), 0.35 * rim) * rim * uEdge * (0.55 + 0.6 * k + run * uRunes.z * 0.5);
  if (uRunes.y <= 0.0 || k > 0.86 || abs(side) < 0.5) return light;
  float y = at.y / uRunes.x, id = floor(y);
  vec2 p = vec2((at.z - shape.x) / uRunes.x * 1.7, fract(y) - 0.5);
  if (abs(p.x) > 0.55) return light;
  float r = runeHash(id), r2 = runeHash(id + 7.0), r3 = runeHash(id + 13.0);
  // A stem, and two or three strokes hanging off it.
  float stem = r < 0.5 ? -0.18 : 0.12;
  float d = stroke(p, vec2(stem, -0.34), vec2(stem, 0.34));
  d = min(d, stroke(p, vec2(stem, r2 < 0.5 ? 0.3 : 0.08), vec2(-stem * 1.7, r2 < 0.3 ? 0.3 : -0.04)));
  d = min(d, stroke(p, vec2(stem, r3 < 0.5 ? -0.02 : -0.28), vec2(-stem * 1.7, r3 < 0.4 ? 0.14 : -0.3)));
  if (r > 0.6) d = min(d, stroke(p, vec2(-stem * 1.7, -0.3), vec2(-stem * 1.7, 0.02)));
  float line = 1.0 - smoothstep(0.045, 0.1, d), halo = 1.0 - smoothstep(0.0, 0.3, d);
  float breath = 0.8 + 0.2 * sin(uTime * 1.7 + id);
  vec3 ink = mix(uTint, vec3(1.0), 0.35 + 0.3 * run);
  return light + (ink * line * 1.5 + uTint * halo * 0.22) * uRunes.y * (breath + run * uRunes.z) * min(1.6, uTintGlow + 0.3);
}`;
