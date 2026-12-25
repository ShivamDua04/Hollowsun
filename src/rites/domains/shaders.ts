import { NOISE, OUTPUT } from '../../fx/glsl';

/** Index used by the shaders for each school. */
export const SCHOOL_INDEX = { cleave: 0, storm: 1, ember: 2, frost: 3, void: 4, blood: 5 } as const;

const COMMON = /* glsl */ `
uniform float uAge, uOpen, uCrack, uBreak, uRadius; uniform int uSchool; uniform vec3 uColor, uFront;
${NOISE}
float band(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
float heart(float t) { t = fract(t * 1.1); return exp(-t * 9.0) + 0.6 * exp(-abs(t - 0.22) * 16.0); }
`;

/** Every triangle carries its centre, so the dome can burst into real shards. */
export const DOME_VERTEX = /* glsl */ `
attribute vec3 aCentre; attribute float aSeed;
varying vec3 vDir, vWorld, vBary; varying float vSeed;
attribute vec3 aBary;
${COMMON}
vec3 turn(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void main() {
  vec3 p = position; vDir = normalize(position); vSeed = aSeed; vBary = aBary;
  if (uBreak > 0.0) {
    float k = max(0.0, uBreak * 1.35 - aSeed * 0.25), a = k * (3.0 + 7.0 * aSeed);
    vec3 axis = normalize(vec3(aSeed - 0.5, fract(aSeed * 7.0) - 0.5, fract(aSeed * 13.0) - 0.5));
    p = aCentre + turn(position - aCentre, axis, a) * (1.0 - 0.55 * k);
    p += normalize(aCentre) * k * uRadius * (0.25 + 0.5 * fract(aSeed * 5.0)) - vec3(0.0, k * k * uRadius * 0.9, 0.0);
  }
  vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const DOME_FRAGMENT = /* glsl */ `
varying vec3 vDir, vWorld, vBary; varying float vSeed;
${COMMON}
vec3 skyCleave(vec3 d, float a, float h) {
  float mist = fbm2(vec2(a * 2.6, h * 9.0 - uAge * 0.05));
  vec3 c = mix(vec3(0.42, 0.012, 0.02), vec3(0.018, 0.0, 0.006), smoothstep(-0.05, 0.62, h + (mist - 0.5) * 0.35));
  // A torn white moon, half eaten.
  vec3 m = normalize(uFront + vec3(0.0, 0.46, 0.0)), r = normalize(cross(m, vec3(0, 1, 0))), u = cross(r, m);
  vec2 q = vec2(dot(d, r), dot(d, u)) * step(0.0, dot(d, m)) + step(dot(d, m), 0.0) * 9.0;
  float moon = smoothstep(0.31, 0.3, length(q)) * smoothstep(0.268, 0.285, length(q - vec2(0.1, 0.06)));
  c += vec3(1.0, 0.1, 0.12) * pow(max(0.0, 1.0 - length(q) * 1.15), 3.0) * 0.55 + vec3(2.1, 1.75, 1.65) * moon * (0.75 + 0.4 * n2(q * 22.0));
  // Cuts that open across the whole sky and heal.
  for (int i = 0; i < 7; i++) {
    float f = float(i), beat = uAge * 0.9 + f * 0.37, id = floor(beat) * 7.0 + f, t = fract(beat);
    vec3 n = normalize(h33(vec3(id, f, 3.0)) - 0.5); float l = dot(d, n), along = dot(d, normalize(cross(n, vec3(0.3, 1.0, 0.2))));
    float w = 0.013 * exp(-t * 4.0) * (1.0 - along * along), on = step(abs(along), min(1.0, t * 14.0));
    c = mix(c, vec3(0.0), smoothstep(w * 5.0, w * 1.5, abs(l + w * 2.0)) * on * (1.0 - t) * 0.9);
    c += (vec3(1.0, 0.75, 0.72) * 3.0 * smoothstep(w, w * 0.3, abs(l)) + uColor * smoothstep(w * 4.0, 0.0, abs(l)) * 0.6) * on * (1.0 - t);
  }
  // Graves to the horizon: swords standing in rows.
  for (int i = 0; i < 3; i++) {
    float n = 60.0 + 34.0 * float(i), x = a / 6.2832 * n + float(i) * 0.3, id = floor(x), f = fract(x) - 0.5 + (h11(id + float(i) * 40.0) - 0.5) * 0.4, H = (0.2 - 0.055 * float(i)) * (0.45 + 0.7 * h11(id * 1.7 + 9.0));
    float lean = f + (h - H * 0.5) * (h11(id * 3.1) - 0.5) * 2.2;
    float s = max(step(abs(lean), 0.05) * step(h, H), step(abs(lean), 0.17) * step(abs(h - H * 0.72), 0.006));
    c = mix(c, mix(vec3(0.012, 0.0, 0.004), vec3(0.2, 0.006, 0.012), float(i) * 0.33), s * step(-0.2, h));
  }
  return c;
}
vec3 skyStorm(vec3 d, float a, float h) {
  float r = acos(clamp(h, -1.0, 1.0)), sw = a + 1.7 / (r + 0.25) + uAge * 0.22;
  float n = fbm2(vec2(sw * 1.9, r * 4.2 - uAge * 0.35)), n1 = fbm2(vec2(sw * 3.8 + 9.0, r * 9.0 - uAge * 0.6));
  float arms = smoothstep(0.32, 0.75, n * 0.7 + n1 * 0.3 + 0.12 * sin(sw * 5.0));
  vec3 c = mix(vec3(0.006, 0.012, 0.035), vec3(0.11, 0.18, 0.34), arms) * (0.5 + 0.7 * smoothstep(1.5, 0.2, r));
  float strobe = step(0.86, h11(floor(uAge * 9.0))) * (0.4 + h11(floor(uAge * 27.0)));
  c += vec3(0.35, 0.55, 1.0) * arms * strobe * smoothstep(0.35, 0.95, n2(vec2(a * 1.4 + floor(uAge * 3.0) * 3.0, r * 2.0)));
  float eye = smoothstep(0.34, 0.1, r + (n1 - 0.5) * 0.12);
  c += mix(uColor, vec3(1.0), 0.6) * eye * 1.7 + uColor * smoothstep(0.7, 0.2, r) * 0.35;
  // Veins of lightning crawling through the cloud, and strokes standing on the horizon.
  float v = abs(n2(vec2(sw * 3.0, r * 6.0 - floor(uAge * 11.0) * 0.7)) - 0.5);
  c += mix(uColor, vec3(1.0), 0.7) * smoothstep(0.018, 0.0, v) * step(0.45, h11(floor(uAge * 7.0) + floor(a * 2.0))) * 2.4 * smoothstep(0.1, 0.5, r);
  for (int i = 0; i < 5; i++) {
    float f = float(i), k = floor(uAge * 2.4 + f * 0.43), at = (h11(k + f * 17.0) - 0.5) * 6.2832, x = a - at + (n2(vec2(h * 16.0, k + f)) - 0.5) * 0.16 + (n2(vec2(h * 50.0, k)) - 0.5) * 0.04, t = fract(uAge * 2.4 + f * 0.43);
    c += (vec3(0.85, 0.93, 1.0) * 3.0 * smoothstep(0.007, 0.0, abs(x)) + uColor * smoothstep(0.09, 0.0, abs(x)) * 0.8) * exp(-t * 6.0) * step(h, 0.62);
  }
  return c;
}
vec3 skyEmber(vec3 d, float a, float h) {
  float heat = fbm2(vec2(a * 4.0, h * 5.0 - uAge * 0.7));
  vec3 c = mix(vec3(1.25, 0.3, 0.03), vec3(0.05, 0.006, 0.003), smoothstep(-0.1, 0.55, h + (0.5 - heat) * 0.5));
  // Iron ribs and hoops of a furnace seen from inside.
  float seg = a / 6.2832 * 14.0, x = abs(fract(seg) - 0.5), rib = smoothstep(0.17, 0.15, x), hoop = 0.0, lit = smoothstep(0.17, 0.12, x) * smoothstep(0.07, 0.15, x);
  for (int i = 0; i < 4; i++) { float y = 0.14 + 0.21 * float(i); hoop = max(hoop, smoothstep(0.026, 0.022, abs(h - y))); lit += band(h - y + 0.022, 0.007); }
  float bolts = smoothstep(0.03, 0.02, length(vec2(x * 0.5, fract(h * 14.0) * 0.07 - 0.035)));
  float iron = max(rib, hoop) * step(h, 0.86);
  vec3 metal = vec3(0.022, 0.014, 0.014) + vec3(0.9, 0.2, 0.03) * lit * (0.3 + 0.5 * smoothstep(0.6, 0.0, h)) + bolts * vec3(0.12, 0.05, 0.03);
  // Slits between the plates show the fire behind.
  float plate = smoothstep(0.07, 0.1, abs(fract(h * 9.5 + floor(seg) * 0.5) - 0.5)); c = mix(mix(vec3(2.6, 1.0, 0.14), vec3(1.2, 0.2, 0.02), heat), c * 0.75, plate);
  c = mix(c, metal, iron);
  float mouth = acos(clamp(h, -1.0, 1.0)), edge = 0.42 + 0.02 * sin(a * 9.0 + uAge * 2.0);
  vec3 melt = mix(vec3(2.6, 0.7, 0.06), vec3(4.0, 3.0, 1.5), smoothstep(0.35, 0.7, fbm2(d.xz * 7.0 + uAge * 0.35)));
  c = mix(c, melt, smoothstep(edge, edge - 0.03, mouth)); c += vec3(1.0, 0.35, 0.05) * band(mouth - edge, 0.09) * 1.4;
  // Drips running down from it.
  float dr = floor(a * 11.0), len = 0.25 + 0.55 * fract(h11(dr) + uAge * 0.14);
  c += vec3(2.4, 0.8, 0.1) * smoothstep(0.3, 0.12, abs(fract(a * 11.0) - 0.5)) * step(mouth, edge + len) * step(edge, mouth) * step(0.62, h11(dr * 3.3));
  return c;
}
vec3 skyFrost(vec3 d, float a, float h) {
  vec3 c = mix(vec3(0.05, 0.12, 0.2), vec3(0.004, 0.008, 0.026), smoothstep(-0.05, 0.5, h));
  for (int i = 0; i < 3; i++) {
    float f = float(i), x = a * (1.5 + f * 0.6) + f * 2.0, fold = n2(vec2(x * 2.0 + uAge * 0.1, f * 9.0)) * 0.28 + 0.3 + f * 0.13, y = h - fold - 0.05 * sin(x * 5.0 + uAge * 0.5);
    float curtain = smoothstep(-0.015, 0.03, y) * exp(-max(0.0, y) * 5.5) * (0.45 + 0.75 * n2(vec2(x * 26.0, f + uAge * 0.3)));
    c += mix(vec3(0.16, 0.85, 0.85), vec3(0.55, 0.4, 1.0), clamp(y * 3.4 + 0.2 * f, 0.0, 1.0)) * curtain * 0.75;
  }
  // Tall pointed windows of a cathedral around the edge.
  float n = 18.0, x = fract(a / 6.2832 * n) - 0.5, H = 0.36, w = 0.31, arch = h < H * 0.62 ? abs(x) - w : length(vec2(abs(x) + 0.32, (h - H * 0.62) * 2.35)) - (w + 0.32);
  float wall = smoothstep(0.52, 0.5, h + 0.09 * abs(x));
  vec3 stone = vec3(0.018, 0.034, 0.06) * (0.7 + 0.6 * n2(vec2(a * 50.0, h * 60.0)));
  vec3 glass = mix(vec3(0.35, 0.75, 0.95), vec3(0.85, 0.98, 1.0), smoothstep(0.35, 0.0, h)) * (0.35 + 0.5 * smoothstep(0.02, 0.05, cells(vec2(a * 22.0, h * 26.0)))) * (0.75 + 0.25 * sin(uAge * 1.3 + floor(a / 6.2832 * n)));
  float bars = max(band(x, 0.016), band(fract(h * 11.0) - 0.5, 0.05));
  c = mix(c, stone, wall); c = mix(c, glass * (1.0 - bars * 0.85), smoothstep(0.01, -0.01, arch) * wall); c += vec3(0.6, 0.9, 1.0) * band(arch, 0.022) * wall * 0.7;
  // The choir: white masks hanging in rows, mouths opening on the beat.
  for (int i = 0; i < 2; i++) {
    float f = float(i), k = 11.0 + 5.0 * (1.0 - f), sx = a / 6.2832 * k + f * 0.5, id = floor(sx); vec2 q = vec2((fract(sx) - 0.5) * 1.35, (h - 0.63 - 0.14 * f - 0.012 * sin(uAge * 1.1 + id * 2.0)) * (6.0 + f * 2.0));
    float face = length(vec2(q.x * (1.0 + 0.35 * step(q.y, 0.0) * -q.y * 2.0), q.y * 0.72)) - 0.235, open = 0.02 + 0.055 * pow(max(0.0, sin(uAge * 2.6 + id * 1.3)), 2.0);
    float eyes = min(length((vec2(abs(q.x) - 0.095, q.y - 0.055)) * vec2(1.0, 2.6)) - 0.045, length((q + vec2(0.0, 0.16)) * vec2(1.0, 0.7)) - open);
    float on = smoothstep(0.012, -0.012, face);
    c = mix(c, mix(vec3(0.5, 0.62, 0.74), vec3(1.05, 1.1, 1.15), smoothstep(-0.25, 0.25, q.y + q.x * 0.5)), on); c = mix(c, vec3(0.0, 0.01, 0.03), smoothstep(0.012, -0.012, eyes) * on); c += vec3(0.5, 0.85, 1.0) * band(face, 0.05) * 0.35;
  }
  return c;
}
float eye(vec2 q, float open, out float iris) {
  float lid = 0.42 * open * (1.0 - q.x * q.x * 1.6); iris = length(q * vec2(1.0, 1.0));
  return smoothstep(0.02, -0.02, abs(q.y) - max(0.0, lid)) * step(abs(q.x), 0.79);
}
vec3 skyVoid(vec3 d, float a, float h) {
  float neb = fbm3(d * 2.4 + vec3(0.0, uAge * 0.03, 0.0)), neb1 = fbm3(d * 5.0 - uAge * 0.04);
  vec3 c = vec3(0.004, 0.002, 0.012) + vec3(0.24, 0.05, 0.5) * pow(neb * neb1 * 2.6, 2.2) + vec3(0.02, 0.05, 0.2) * smoothstep(0.5, 0.8, neb1);
  for (int i = 0; i < 2; i++) { vec3 g = d * (46.0 + 50.0 * float(i)), k = floor(g); float s = h31(k); c += vec3(0.85, 0.8, 1.0) * step(0.985, s) * smoothstep(0.42, 0.05, length(fract(g) - 0.5)) * (0.6 + 0.8 * sin(uAge * 2.0 + s * 900.0)); }
  // The black sun over an empty throne.
  vec3 m = normalize(uFront + vec3(0.0, 0.5, 0.0)), r = normalize(cross(m, vec3(0, 1, 0))), u = cross(r, m); vec2 q = vec2(dot(d, r), dot(d, u)) + step(dot(d, m), 0.0) * 9.0;
  float R = length(q), an = atan(q.y, q.x), lens = fbm2(vec2(an * 2.5 + uAge * 0.5, R * 9.0 - uAge * 0.8));
  c = mix(c, vec3(0.0), smoothstep(0.3, 0.285, R)); c += mix(uColor, vec3(1.0), 0.7) * band(R - 0.3, 0.012) * 2.6 + uColor * pow(max(0.0, 1.0 - abs(R - 0.3) * 4.0), 3.0) * step(0.29, R) * (0.4 + 1.4 * lens);
  vec2 e = vec2(q.x, q.y * 5.2 - q.x * 0.8); float D = length(e), disc = smoothstep(0.34, 0.42, D) * smoothstep(0.86, 0.5, D) * (0.3 + 1.2 * n2(vec2(D * 34.0, an * 2.0 - uAge * 2.0)));
  c += (mix(uColor, vec3(1.0, 0.9, 1.0), smoothstep(0.62, 0.42, D))) * disc * (q.y * 5.2 - q.x * 0.8 < 0.0 || R > 0.3 ? 1.6 : 0.0);
  // Eyes that open wherever you are not looking.
  float ex = a / 6.2832 * 9.0, ey = h * 4.6; vec2 id = floor(vec2(ex, ey)), f = (fract(vec2(ex, ey)) - 0.5) * vec2(2.1, 2.1);
  float seed = h21(id + 4.0), blink = smoothstep(0.35, 0.75, sin(uAge * (0.5 + seed) + seed * 40.0)); f = (f - (vec2(h21(id), h21(id + 9.0)) - 0.5) * 0.5) * (1.5 + seed);
  if (seed > 0.55 && h > 0.06 && R > 0.5) { float ir, o = eye(f, blink, ir); c = mix(c, vec3(0.75, 0.7, 0.85), o); c = mix(c, uColor * 1.6, o * smoothstep(0.27, 0.24, ir)); c = mix(c, vec3(0.0), o * smoothstep(0.1, 0.08, ir * (1.0 + abs(f.x) * 3.0))); c += uColor * band(abs(f.y) - 0.42 * blink * (1.0 - f.x * f.x * 1.6), 0.05) * step(abs(f.x), 0.78) * 0.9; }
  return c;
}
vec3 skyBlood(vec3 d, float a, float h) {
  float b = heart(uAge), n = fbm3(d * 3.4 + vec3(0.0, uAge * 0.06, 0.0)), fold = abs(n2(vec2(a * 5.0 + n * 3.0, h * 7.0 - uAge * 0.12)) - 0.5) * 2.0;
  vec3 c = mix(vec3(0.05, 0.0, 0.006), vec3(0.36, 0.006, 0.03), fold * (0.6 + 0.5 * n)) * (0.75 + 0.5 * b);
  float vein = smoothstep(0.05, 0.0, abs(n2(d.xz * 5.0 + d.y * 4.0 + n * 2.0) - 0.5)); c += vec3(0.9, 0.05, 0.09) * vein * (0.25 + 0.9 * b);
  // Ridges of a palate running up to the throat.
  float rid = pow(abs(sin(h * 26.0 + sin(a * 3.0) * 1.2)), 6.0) * smoothstep(0.3, 0.6, h); c = mix(c, vec3(0.03, 0.0, 0.004), rid * 0.65);
  float throat = acos(clamp(h, -1.0, 1.0)); c = mix(c, vec3(0.0), smoothstep(0.5 + 0.05 * b, 0.28, throat)); c += uColor * band(throat - 0.52 - 0.05 * b, 0.07) * (0.7 + 1.5 * b);
  // Two rows of teeth all the way round.
  for (int i = 0; i < 2; i++) {
    float f = float(i), k = 26.0 - 5.0 * f, x = a / 6.2832 * k + 0.5 * f, id = floor(x), q = abs(fract(x) - 0.5) * 2.0, H = (0.3 - 0.1 * f) * (0.55 + 0.6 * h11(id + f * 31.0)), y = h + 0.02;
    float t = smoothstep(0.02, 0.0, q - 0.92 * pow(max(0.0, 1.0 - y / H), 0.6)) * step(y, H);
    vec3 bone = mix(vec3(0.5, 0.2, 0.17), vec3(1.05, 0.86, 0.7), smoothstep(0.0, H, y)) * (0.55 + 0.45 * (1.0 - q)) * (0.8 - 0.35 * f);
    c = mix(c, bone, t);
  }
  return c;
}
void main() {
  vec3 d = normalize(vDir); float a = atan(d.z, d.x), h = d.y;
  // The wall climbs from the ground as wet ink and closes overhead.
  float climb = uOpen * 1.5 - 0.35, front = climb - h * 0.9 + (fbm2(vec2(a * 7.0, h * 3.0)) - 0.5) * 0.3;
  if (front < 0.0) discard;
  vec3 c = uSchool == 0 ? skyCleave(d, a, h) : uSchool == 1 ? skyStorm(d, a, h) : uSchool == 2 ? skyEmber(d, a, h) : uSchool == 3 ? skyFrost(d, a, h) : uSchool == 4 ? skyVoid(d, a, h) : skyBlood(d, a, h);
  float wet = smoothstep(0.45, 0.0, front) * step(uOpen, 0.999);
  c = mix(c, vec3(0.004, 0.002, 0.006), wet); c += uColor * smoothstep(0.05, 0.0, front) * 2.5 * step(uOpen, 0.999);
  if (!gl_FrontFacing) {} else c = vec3(0.006, 0.004, 0.01) + uColor * pow(1.0 - abs(dot(d, normalize(cameraPosition - vWorld))), 3.0) * 1.5;
  float edge = min(vBary.x, min(vBary.y, vBary.z)), glass = 0.0;
  if (uCrack > 0.0) {
    float reach = step(vSeed, uCrack * 1.15), w = 0.012 + 0.03 * uCrack;
    glass = smoothstep(w, w * 0.2, edge) * reach; c = mix(c, vec3(1.0), glass * 0.9) + glass * mix(uColor, vec3(1.0), 0.6) * 1.4;
    c *= 1.0 + (vSeed - 0.5) * 0.5 * uCrack;
  }
  float alpha = 1.0;
  if (uBreak > 0.0) { alpha = 1.0 - smoothstep(0.35, 1.0, uBreak + vSeed * 0.2); c = mix(c, uColor * 0.6 + 0.25, 0.3) + uColor * smoothstep(0.08, 0.0, edge) * 1.5; if (alpha < 0.02) discard; }
  gl_FragColor = vec4(c * alpha, alpha);
  ${OUTPUT}
}`;

export const FLOOR_FRAGMENT = /* glsl */ `
varying vec2 vP; varying float vTop; varying vec3 vWorld;
${COMMON}
void main() {
  float r = length(vP), a = atan(vP.y, vP.x);
  // Ink races out from the caster's feet with a ragged, dripping front.
  float ragged = (fbm2(vec2(a * 6.0, r * 0.25)) - 0.5) * 7.0 + (n2(vec2(a * 34.0, 2.0)) - 0.5) * 3.0, front = min(uOpen * 2.6, 1.0) * (uRadius + 6.0) - r + ragged * smoothstep(0.0, 6.0, r) * step(uOpen, 0.6);
  if (uBreak > 0.0) front = min(front, (1.0 - uBreak * 1.5) * uRadius - r + ragged);
  if (front < 0.0 || r > uRadius) discard;
  vec3 c = vec3(0.0); float t = uAge;
  vec2 dir = normalize(uFront.xz + 1e-4); float ahead = dot(vP, dir), aside = dot(vP, vec2(-dir.y, dir.x));
  if (uSchool == 0) {
    // Ankle-deep red water that carries the moon.
    float w = 0.0; for (int i = 0; i < 5; i++) { vec2 o = (vec2(h11(float(i) * 3.0 + floor(t * 0.5 + float(i) * 0.2)), h11(float(i) * 7.0 + 2.0 + floor(t * 0.5 + float(i) * 0.2))) - 0.5) * uRadius * 1.3; float q = length(vP - o), k = fract(t * 0.5 + float(i) * 0.2); w += band(q - k * 9.0, 0.35) * (1.0 - k) * 0.8 + band(q - k * 9.0 + 0.8, 0.25) * (1.0 - k) * 0.5; }
    float sheen = n2(vP * vec2(0.5, 0.5) + vec2(t * 0.15, 0.0)) * n2(vP * 1.7 - t * 0.2);
    c = vec3(0.055, 0.002, 0.006) + vec3(0.5, 0.02, 0.03) * sheen + vec3(1.0, 0.22, 0.2) * w * 0.55;
    c += vec3(1.3, 0.85, 0.75) * smoothstep(2.6, 0.0, abs(aside) + (n2(vec2(ahead * 2.6, t)) - 0.5) * 3.0) * smoothstep(4.0, uRadius, ahead) * step(0.45, n2(vec2(aside * 0.7, ahead * 3.2 - t))) * 0.7;
  } else if (uSchool == 1) {
    float tile = cells(vP * 0.3), pulse = pow(max(0.0, sin(r * 0.55 - t * 6.0)), 8.0), v = abs(n2(vP * 0.8 + floor(t * 9.0) * 3.0) - 0.5);
    c = vec3(0.012, 0.018, 0.035) + vec3(0.03, 0.045, 0.08) * n2(vP * 2.0) + uColor * smoothstep(0.09, 0.0, tile) * (0.22 + 1.7 * pulse) + vec3(0.7, 0.85, 1.0) * smoothstep(0.02, 0.0, v) * step(0.6, h11(floor(t * 9.0) + floor(a * 2.0))) * 1.5;
  } else if (uSchool == 2) {
    float q = cells(vP * 0.34 + 0.05 * t) + (n2(vP * 2.6) - 0.5) * 0.14, flow = fbm2(vP * 0.8 - t * 0.35);
    vec3 crust = vec3(0.03, 0.014, 0.012) * (0.5 + n2(vP * 3.0)); vec3 lava = mix(vec3(1.5, 0.26, 0.02), vec3(3.0, 1.7, 0.45), smoothstep(0.4, 0.7, flow));
    c = mix(lava, crust, smoothstep(0.06, 0.17, q)) + vec3(0.7, 0.12, 0.01) * smoothstep(0.42, 0.05, q) * 0.6;
  } else if (uSchool == 3) {
    float sc = smoothstep(0.012, 0.0, abs(n2(vP * vec2(0.6, 2.8)) - 0.5) * 0.4), staff = 0.0, ring = mod(r, 7.0);
    for (int i = 0; i < 5; i++) staff += band(ring - 3.0 - 0.42 * float(i), 0.035);
    float g = a * 7.0 + floor(r / 7.0) * 2.0 + t * 0.5, id = floor(g); vec2 note = vec2((fract(g) - 0.5) * r / 7.0, ring - 3.0 - 0.42 * floor(h11(id + floor(r / 7.0) * 9.0) * 5.0));
    float dot_ = smoothstep(0.25, 0.2, length(note * vec2(0.85, 1.25))) + step(abs(note.x - 0.18), 0.03) * step(0.0, note.y) * step(note.y, 1.25);
    c = mix(vec3(0.05, 0.13, 0.2), vec3(0.24, 0.44, 0.56), fbm2(vP * 0.4) * 0.8 + 0.1 * sc) + vec3(0.7, 0.95, 1.05) * staff * 0.55; c = mix(c, vec3(0.9, 1.1, 1.2) * 1.3, min(1.0, dot_) * step(0.4, h11(id * 3.0 + 1.0)));
  } else if (uSchool == 4) {
    vec2 g = vP * 1.6; float s = h21(floor(g)), star = step(0.9, s) * smoothstep(0.3, 0.0, length(fract(g) - 0.5)) * (0.6 + 0.5 * sin(t * 2.0 + s * 99.0)), rings = 0.0;
    for (int i = 1; i < 6; i++) { float R = float(i * i) * 0.95 + 2.0; rings += band(r - R, 0.05) + smoothstep(0.55, 0.4, length(vP - R * vec2(cos(t * (1.2 / float(i)) + float(i) * 2.0), sin(t * (1.2 / float(i)) + float(i) * 2.0)))) * 1.5; }
    c = vec3(0.004, 0.002, 0.012) + vec3(0.12, 0.03, 0.26) * pow(fbm2(vP * 0.25 + t * 0.05), 2.0) + vec3(0.9, 0.85, 1.0) * star + uColor * rings;
  } else {
    float n = fbm2(vP * 0.7 + vec2(t * 0.1, 0.0)), fold = pow(1.0 - abs(n2(vP * 0.55 + n * 2.0 - t * 0.08) - 0.5) * 2.0, 5.0), b = heart(t - r * 0.02);
    c = mix(vec3(0.06, 0.0, 0.006), vec3(0.42, 0.006, 0.03), n) + vec3(0.9, 0.12, 0.13) * fold * (0.12 + 0.45 * b);
  }
  c *= mix(0.5, 1.0, vTop) * (0.8 + 0.2 * smoothstep(uRadius, uRadius * 0.6, r));
  float lip = smoothstep(1.6, 0.0, front) * step(uOpen, 0.6), dark = smoothstep(5.0, 0.0, front) * step(uOpen, 0.6);
  c = mix(c, vec3(0.002), dark) + uColor * lip * 2.6;
  if (uCrack > 0.0) c += mix(uColor, vec3(1.0), 0.6) * smoothstep(0.05, 0.0, cells(vP * 0.42)) * uCrack * 1.6;
  gl_FragColor = vec4(c, 0.97);
  ${OUTPUT}
}`;

/** Scenery: dark toon shapes with lit rims that grow out of the floor. */
export const PROP_VERTEX = /* glsl */ `
attribute vec4 iPos, iRot; attribute float aGlow;
varying vec3 vN, vEye; varying float vGlow, vH;
${COMMON}
void main() {
  float k = clamp(uOpen * 3.2 - 1.2 - iPos.w, 0.0, 1.0), up = 1.0 - pow(1.0 - k, 3.0); up *= 1.0 - smoothstep(0.0, 0.6, uBreak);
  float c = cos(iRot.x), s = sin(iRot.x), ct = cos(iRot.y), st = sin(iRot.y);
  vec3 p = position * iRot.z, n = normal;
  vH = position.y;
  p.yz = mat2(ct, st, -st, ct) * p.yz; n.yz = mat2(ct, st, -st, ct) * n.yz;
  p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  if (iRot.w > 0.0) { p.y = p.y * up + iRot.w * 6.0 * (1.0 - up) + sin(uAge * 0.8 + iPos.x) * 0.3; p.xz *= up; } else p.y -= (1.0 - up) * 5.0 * iRot.z;
  vec4 w = modelMatrix * vec4(p + iPos.xyz, 1.0); if (up < 0.01) w.xyz = vec3(0.0, -999.0, 0.0);
  vN = n; vEye = cameraPosition - w.xyz; vGlow = aGlow;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const PROP_FRAGMENT = /* glsl */ `
varying vec3 vN, vEye; varying float vGlow, vH; uniform vec3 uBase;
${COMMON}
void main() {
  vec3 n = normalize(vN), e = normalize(vEye); float f = max(0.0, dot(n, e)), l = floor((0.5 + 0.5 * dot(n, normalize(vec3(-uFront.x * -0.6, 0.55, -uFront.z * -0.6)))) * 3.99) / 4.0;
  vec3 c = uBase * (0.25 + 0.9 * l) + uColor * pow(1.0 - f, 2.5) * 0.75;
  c = mix(c, mix(uColor, vec3(1.0), 0.35) * (1.3 + 0.5 * sin(uAge * 3.0 + vH)), vGlow);
  gl_FragColor = vec4(c, 1.0);
  ${OUTPUT}
}`;
