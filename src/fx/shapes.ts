import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch, type Clock } from './batch';

// Each function builds one kind of instanced effect. The comment above each lists its iP and iQ parameters.

const quad = () => new THREE.PlaneGeometry(2, 2);

/** Sphere with shared corners, which keeps the noise in the vertex shaders cheap. */
function ball(detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return mergeVertices(g);
}

/** Unit strip: uv.x runs along it 0..1, uv.y across it 0..1. */
function strip(along: number, across: number) {
  const g = new THREE.PlaneGeometry(1, 1, along, across);
  g.deleteAttribute('normal');
  return g;
}

export const SPARK = { streak: 0, mote: 1, flake: 2, smoke: 3 } as const;

/** iB = velocity, or the point to fly to when converging. iP = size, gravity, drag, kind (+10 converges). iQ = floor, spin, opacity, growth. */
const PARTICLE = {
  vertex: /* glsl */ `
    varying vec2 vUv; varying vec4 vQ; flat varying float vKind;
    void place() {
      vUv = position.xy; vQ = iQ;
      bool pull = iP.w > 9.5;
      vKind = pull ? iP.w - 10.0 : iP.w;
      vec3 p, v;
      if (pull) {
        float k = t * t * (1.6 - 0.6 * t), a = iQ.y * (1.0 - k), c = cos(a), s = sin(a);
        vec3 o = (iA.xyz - iB.xyz) * (1.0 - k);
        o.xz = mat2(c, s, -s, c) * o.xz;
        p = iB.xyz + o; v = -normalize(o + 1e-4) * (2.0 + 16.0 * t);
      } else {
        float k = max(iP.z, 0.02), e = 1.0 - exp(-k * age);
        p = iA.xyz + iB.xyz * e / k; p.y -= iP.y * (age / k - e / (k * k));
        v = iB.xyz * (1.0 - e); v.y -= iP.y * e / k;
        if (p.y < iQ.x) { p.y = iQ.x + 0.03; v = vec3(v.x, 0.0, v.z) * 0.3; }
      }
      vec4 mv = viewMatrix * vec4(p, 1.0);
      float size = iP.x;
      if (vKind < 0.5) {
        vec2 d = (viewMatrix * vec4(v, 0.0)).xy; float sp = length(d);
        d = sp > 0.01 ? d / sp : vec2(0.0, 1.0);
        size *= 1.0 - t * t;
        size = max(size, -mv.z * 0.0011);
        mv.xy += d * position.y * (size + min(sp * 0.035, 1.6)) + vec2(-d.y, d.x) * position.x * size;
      } else {
        float a = iC.w * 6.28 + iQ.y * age * (pull ? 0.0 : 1.0), c = cos(a), s = sin(a);
        vec2 q = mat2(c, s, -s, c) * position.xy;
        if (vKind > 1.5 && vKind < 2.5) { q.x *= cos(age * (6.0 + 9.0 * iC.w)); size *= 1.0 - t * t * t; }
        if (vKind > 0.5 && vKind < 1.5) size *= sin(3.1416 * sqrt(t)) * (0.75 + 0.25 * sin(age * 21.0 + iC.w * 40.0));
        size *= (1.0 + iQ.w * ease(t)) * smoothstep(0.2, 2.5, -mv.z);
        mv.xy += q * size;
      }
      gl_Position = projectionMatrix * mv;
    }`,
  fragment: /* glsl */ `
    varying vec2 vUv; varying vec4 vQ; flat varying float vKind;
    vec4 shade() {
      float r = length(vUv);
      if (vKind < 0.5) {
        float w = 1.0 - abs(vUv.x), l = 1.0 - abs(vUv.y), a = smoothstep(0.0, 0.6, w * l);
        return vec4(mix(vC.rgb, vec3(max(vC.r, max(vC.g, vC.b))), smoothstep(0.5, 1.0, w * l) * (1.0 - vT)) * a * (1.0 - vT * 0.7), 0.0);
      }
      if (vKind < 1.5) return vec4(vC.rgb * (pow(max(0.0, 1.0 - r), 2.5) + smoothstep(0.34, 0.2, r)), 0.0);
      if (vKind < 2.5) {
        // Torn flake: a slim diamond with a lit edge.
        float d = abs(vUv.x) * 1.7 + abs(vUv.y);
        if (d > 1.0) discard;
        float a = vQ.z;
        return vec4(vC.rgb * (0.35 + 1.3 * smoothstep(0.55, 1.0, d)) * (1.0 - vT * 0.5), a);
      }
      // Brush-like puff, eaten away from the inside as it ages.
      float n = fbm2(vUv * 1.7 + vC.w * 37.0 + vec2(0.0, -vAge * 0.35));
      float body = smoothstep(1.0, 0.35, r + (n - 0.5) * 0.9);
      body *= smoothstep(vT * 1.15 - 0.25, vT * 1.15 + 0.12, n + 0.18 * (1.0 - r));
      float a = body * vQ.z * smoothstep(0.0, 0.08, vT);
      float light = 0.55 + 0.6 * smoothstep(-0.6, 0.9, vUv.y + (n - 0.5) * 1.4);
      return vec4(vC.rgb * light * a, a);
    }`,
};
export const sparks = (c: Clock) => new Batch(c, { geometry: quad(), capacity: 7000, order: 14, ...PARTICLE });
export const puffs = (c: Clock) => new Batch(c, { geometry: quad(), capacity: 700, order: 9, ...PARTICLE });

/**
 * Crescent cut. iA = centre, iB = facing. iP = radius, roll, half arc, thickness. iQ = curl, ink amount, brightness, reveal share.
 */
export const slashes = (c: Clock) => new Batch(c, {
  geometry: strip(48, 6), capacity: 160, order: 12,
  vertex: /* glsl */ `
    varying vec2 vUv; varying vec4 vQ; varying float vThick;
    void place() {
      vUv = uv; vQ = iQ;
      vec3 f = normalize(iB.xyz), r = normalize(cross(f, abs(f.y) > 0.98 ? vec3(1, 0, 0) : vec3(0, 1, 0))), u = cross(r, f);
      float cr = cos(iP.y), sr = sin(iP.y);
      vec3 rr = r * cr + u * sr, uu = u * cr - r * sr;
      float a = (uv.x - 0.5) * 2.0 * iP.z, taper = pow(max(0.0, sin(3.14159 * uv.x)), 0.7);
      vThick = taper;
      float grow = 0.86 + 0.14 * ease(t * 3.0) + 0.1 * t;
      float rad = iP.x * grow, inner = iP.w * taper;
      float d = rad - inner * uv.y;
      vec3 p = iA.xyz + rr * sin(a) * d + f * (cos(a) * d - iP.x * iQ.x) + uu * inner * uv.y * uv.y * 0.35;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec2 vUv; varying vec4 vQ; varying float vThick;
    vec4 shade() {
      float u = vUv.x, v = vUv.y, head = ease(vT / max(vQ.w, 0.01)) * 1.15;
      if (u > head) discard;
      float out_ = clamp((vT - vQ.w) / (1.0 - vQ.w), 0.0, 1.0);
      float strands = n2(vec2(u * 5.0 + vC.w * 50.0, v * 17.0)), grain = n2(vec2(u * 26.0, v * 7.0 + vC.w * 30.0));
      // The tail lets go first, then the whole stroke frays from the inside edge outwards.
      float cut = out_ * 1.35 + (1.0 - u) * out_ * 0.5 + v * (0.25 + out_ * 0.6);
      float keep = smoothstep(cut - 0.12, cut + 0.1, 0.55 + strands * 0.6 + grain * 0.15 + 0.12 * vThick);
      float edge = smoothstep(0.0, 0.03, v) * smoothstep(0.16, 0.05, v);
      float body = smoothstep(0.66, 0.1, v + (strands - 0.5) * 0.25) * smoothstep(0.0, 0.05, v);
      float tip = smoothstep(0.16, 0.0, head - u) * step(vT, vQ.w * 1.3);
      vec3 light = vC.rgb * body * (0.7 + 0.9 * strands) + mix(vC.rgb, vec3(1.0), 0.7) * (edge * 1.8 + tip * 1.0);
      float ink = vQ.y * smoothstep(0.3, 0.52, v) * smoothstep(1.0, 0.7, v + (strands - 0.5) * 0.8);
      float fade = 1.0 - out_ * out_;
      return vec4(light * keep * fade * vQ.z * (1.0 - ink * 0.75), min(1.0, ink + body * 0.8 + edge) * keep * fade);
    }`,
});

/**
 * Lightning. iA to iB = whole path. iP = width, first and last fraction drawn, jaggedness. iQ = fork: offset to its own end, fork point (or -1).
 */
export const bolts = (c: Clock) => new Batch(c, {
  geometry: strip(18, 1), capacity: 520, order: 13,
  vertex: /* glsl */ `
    varying float vV, vS; varying float vThin;
    vec3 path(vec3 a, vec3 b, float s, float seed, float jag) {
      vec3 d = b - a; float len = length(d); d /= max(len, 1e-3);
      vec3 x = normalize(cross(d, abs(d.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), y = cross(d, x);
      float beat = floor(uClock * 22.0 + seed * 9.0), f = len * 0.22, amp = jag * min(1.0, 0.25 + len * 0.055);
      vec2 o = vec2(0.0);
      for (int i = 0; i < 4; i++) {
        float q = s * f, c = floor(q), e = fract(q), k = float(i) * 13.7 + seed * 91.0 + beat * (i == 0 ? 0.0 : 3.1);
        o += (mix(vec2(h11(c + k), h11(c + k + 5.5)), vec2(h11(c + 1.0 + k), h11(c + 1.0 + k + 5.5)), e) - 0.5) * amp;
        f *= 2.3; amp *= 0.52;
      }
      return mix(a, b, s) + (x * o.x + y * o.y) * 2.2 * smoothstep(0.0, 0.06, s) * smoothstep(0.0, 0.05, 1.0 - s);
    }
    vec3 point(float s) {
      if (iQ.w < 0.0) return path(iA.xyz, iB.xyz, s, iC.w, iP.w);
      vec3 root = path(iA.xyz, iB.xyz, iQ.w, iC.w, iP.w);
      return path(root, root + iQ.xyz, s, iC.w + 0.37 + iQ.w, iP.w * 0.8);
    }
    void place() {
      float s = mix(iP.y, iP.z, uv.x), e = 0.012;
      vec3 p = point(s), n = point(min(1.0, s + e)), m = point(max(0.0, s - e));
      vec3 side = normalize(cross(n - m, cameraPosition - p) + 1e-5);
      float dist = distance(cameraPosition, p), w = max(min(iP.x, dist * 0.011), dist * 0.0022); // capped on screen, so a bolt beside the camera stays a line
      w *= mix(1.0, 0.3, smoothstep(0.25, 0.9, t));
      if (iQ.w >= 0.0) w *= 1.0 - s * 0.85;
      vV = uv.y * 2.0 - 1.0; vS = s; vThin = iQ.w >= 0.0 ? 0.6 : 1.0;
      gl_Position = projectionMatrix * viewMatrix * vec4(p + side * vV * w * 5.0, 1.0);
    }`,
  fragment: /* glsl */ `
    varying float vV, vS; varying float vThin;
    vec4 shade() {
      float r = abs(vV);
      // Leader races down, main stroke flashes, two restrikes, then a cooling afterglow.
      float lead = step(vS, vT * 14.0);
      float power = exp(-vAge * 9.0) * 1.6 + 0.9 * smoothstep(0.24, 0.27, vT) * exp(-(vT - 0.25) * 11.0) + 0.6 * smoothstep(0.47, 0.5, vT) * exp(-(vT - 0.48) * 13.0);
      power *= 0.75 + 0.25 * h11(floor(uClock * 40.0) + vC.w * 100.0);
      float after = (1.0 - vT) * 0.24;
      float core = smoothstep(0.17, 0.07, r), glow = pow(1.0 - r, 3.0);
      vec3 c = mix(vC.rgb, vec3(1.0), 0.86) * core * (power * 2.8 + after * 2.0) + vC.rgb * glow * (power * 1.4 + after);
      return vec4(c * lead * vThin, core * lead * min(1.0, power) * 0.5);
    }`,
});

/** Beam from iA to iB. iP = radius, grow share, fade share, flow speed. iQ = darkness of the core (void beams), taper (1 = start, 2 = both ends, like a cut), brightness. */
export const beams = (c: Clock) => new Batch(c, {
  geometry: new THREE.CylinderGeometry(1, 1, 1, 24, 12, true), capacity: 64, order: 13,
  vertex: /* glsl */ `
    varying vec3 vN, vView; varying float vAlong, vLen, vRad; varying vec4 vQ; varying vec4 vP; varying float vAng;
    // The part of the view along the axis is removed, so the core stays bright when looking down the beam.
    void place() {
      vec3 d = iB.xyz - iA.xyz; float len = length(d); d /= max(len, 1e-3);
      vec3 x = normalize(cross(d, abs(d.y) > 0.95 ? vec3(1, 0, 0) : vec3(0, 1, 0))), y = cross(d, x);
      float s = position.y + 0.5, m = s * len;
      float on = ease(t / max(iP.y, 0.001)), off = 1.0 - smoothstep(1.0 - iP.z, 1.0, t);
      float r = iP.x * (on + 0.35 * sin(3.14159 * clamp(t / max(iP.y, 0.001), 0.0, 1.0))) * mix(0.04, 1.0, off * off);
      r *= iQ.y > 1.5 ? pow(max(0.0, sin(3.14159 * s)), 0.8) + 0.02 : mix(1.0, smoothstep(0.0, iP.x * 2.2, m), iQ.y) * (1.0 + 0.07 * sin(m * 1.1 - age * 40.0));
      vec3 axis = mix(iA.xyz, iB.xyz, s);
      r = max(r, min(iP.x, distance(cameraPosition, axis) * 0.0016)); // thin lines never break into dots
      vN = x * position.x + y * position.z;
      vec3 p = axis + vN * r;
      vView = cameraPosition - p; vView -= d * dot(vView, d); vAlong = m; vLen = len; vRad = max(r, 0.02); vQ = iQ; vP = iP; vAng = atan(position.z, position.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    }`,
  fragment: /* glsl */ `
    varying vec3 vN, vView; varying float vAlong, vLen, vRad; varying vec4 vQ; varying vec4 vP; varying float vAng;
    vec4 shade() {
      float f = abs(dot(normalize(vN), normalize(vView)));
      float flow = vAge * vP.w;
      float swirl = n2(vec2(vAng * 1.9 + vAlong * 0.5, (vAlong - flow) * 0.6)) * 0.6 + n2(vec2(vAng * 4.0 - vAlong * 0.9, (vAlong - flow * 1.6) * 1.1)) * 0.4;
      if (vP.w <= 0.0) swirl = 0.5;
      float ends = smoothstep(0.0, 0.4, vAlong) * smoothstep(0.0, 0.6, vLen - vAlong);
      float core = smoothstep(0.8, 0.97, f + (swirl - 0.5) * 0.12), shell = pow(f, 2.4) * (0.35 + 1.2 * swirl), rim = smoothstep(0.55, 0.05, f) * smoothstep(0.0, 0.12, f);
      if (vQ.x > 0.5) {
        // A hole with a burning edge.
        float hole = smoothstep(0.3, 0.55, f + (swirl - 0.5) * 0.3);
        return vec4(vC.rgb * ((1.0 - hole) * pow(f + 0.35, 1.5) * 4.0 + smoothstep(0.62, 0.8, swirl) * hole * 0.6) * ends, hole * ends);
      }
      vec3 col = mix(vC.rgb, vec3(1.0), 0.58) * core * 1.9 + vC.rgb * (shell * 1.15 + rim * 0.4);
      return vec4(col * ends * vQ.z, core * ends * 0.6);
    }`,
});

/**
 * Fire that turns to smoke. iA = start, iB = velocity. iP = radius, drag, buoyancy, growth. iQ = heat lost over life, noise scale, smoke darkness, ring roll.
 */
export const balls = (c: Clock) => new Batch(c, {
  geometry: ball(6), capacity: 260, order: 10, depthWrite: true, side: THREE.FrontSide,
  vertex: /* glsl */ `
    varying vec3 vPos, vN, vEye; varying vec4 vQ; varying float vBump;
    void place() {
      float k = max(iP.y, 0.02), e = 1.0 - exp(-k * age);
      vec3 c = iA.xyz + iB.xyz * e / k; c.y += iP.z * (age / k - e / (k * k));
      vec3 q = position * iQ.y + iC.w * 60.0 - vec3(0.0, age * iQ.w, 0.0);
      vBump = fbm3(q);
      float swell = ease(t * 5.0) * (1.0 + iP.w * t);
      vec3 p = position * iP.x * swell * (0.55 + 0.95 * vBump) * smoothstep(0.5, 3.0 + iP.x, distance(cameraPosition, c));
      vPos = q; vN = normalize(position); vQ = iQ;
      vec4 w = vec4(c + p, 1.0); vEye = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragment: /* glsl */ `
    varying vec3 vPos, vN, vEye; varying vec4 vQ; varying float vBump;
    vec4 shade() {
      float n = fbm3(vPos * 1.8 + 9.0), f = max(0.0, dot(vN, normalize(vEye)));
      float gone = smoothstep(0.55, 1.0, vT);
      if (n * 0.75 + vBump * 0.35 < gone * 1.05 + 0.02) discard;
      float heat = clamp(1.3 - vT * vQ.x * 1.5 + (vBump - 0.5) * 1.5 + (n - 0.5) * 1.1, 0.0, 1.6);
      // Flat bands of colour, like painted animation fire.
      vec3 hot = mix(vC.rgb, vec3(1.0, 0.94, 0.8), 0.82) * 2.6, mid = mix(vC.rgb, vec3(max(vC.r, max(vC.g, vC.b))), 0.12) * 1.25, low = vC.rgb * vC.rgb * 0.5 + vC.rgb * 0.12;
      float lit = 0.35 + 0.65 * smoothstep(-0.3, 0.7, vN.y + (vBump - 0.5) * 1.6);
      vec3 smoke = (vec3(0.03, 0.026, 0.034) + uSkyLight * 0.13) * (1.0 - vQ.z * 0.6) * (0.35 + lit);
      vec3 c = smoke;
      c = mix(c, low, smoothstep(0.34, 0.4, heat)); c = mix(c, mid, smoothstep(0.62, 0.69, heat)); c = mix(c, hot, smoothstep(0.98, 1.06, heat));
      c += vC.rgb * pow(1.0 - f, 3.0) * 0.8 * smoothstep(0.1, 0.6, heat);
      c += vC.rgb * smoothstep(0.1, 0.0, n * 0.75 + vBump * 0.35 - gone * 1.05) * 1.4 * step(0.01, gone) * smoothstep(1.0, 0.7, vT);
      return vec4(c, 1.0);
    }`,
});

export const GLOW = { soft: 0, flare: 1, impact: 2, halo: 3, sigil: 4, eclipse: 5, streaks: 6 } as const;

/**
 * Flat light shapes. iB = facing (zero faces the camera). iP = size, kind, grow, brightness. iQ = spin, detail, ink, fade-in share.
 */
export const glows = (c: Clock) => new Batch(c, {
  geometry: quad(), capacity: 420, order: 15,
  vertex: /* glsl */ `
    varying vec2 vUv; varying vec4 vP, vQ;
    void place() {
      vUv = position.xy; vP = iP; vQ = iQ;
      float size = iP.x * (1.0 + iP.z * ease(t)), a = iQ.x * age, c = cos(a), s = sin(a);
      vec2 q = mat2(c, s, -s, c) * position.xy * size;
      if (dot(iB.xyz, iB.xyz) < 0.01) {
        vec4 mv = viewMatrix * vec4(iA.xyz, 1.0); mv.xy += q;
        // Pull towards the eye so a glow is not cut in half by the ground or body it sits on.
        mv.xyz *= 1.0 - min(0.6, size * 0.4 / max(-mv.z, 0.1));
        gl_Position = projectionMatrix * mv;
      } else {
        vec3 f = normalize(iB.xyz), r = normalize(cross(f, abs(f.y) > 0.98 ? vec3(1, 0, 0) : vec3(0, 1, 0))), u = cross(r, f);
        gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + r * q.x + u * q.y, 1.0);
      }
    }`,
  fragment: /* glsl */ `
    varying vec2 vUv; varying vec4 vP, vQ;
    float band(float r, float at, float w) { return smoothstep(w, 0.0, abs(r - at)); }
    vec4 shade() {
      float r = length(vUv), a = atan(vUv.y, vUv.x), k = vP.y, b = vP.w * smoothstep(0.0, max(vQ.w, 0.001), vT);
      vec3 white = mix(vC.rgb, vec3(1.0), 0.85);
      if (r > 1.0 && k != 6.0) discard;
      if (k < 0.5) return vec4(vC.rgb * pow(1.0 - r, 2.4) * b * (1.0 - vT) * (1.0 - vT), 0.0);
      if (k < 1.5) {
        // Lens star with long thin arms.
        float f = pow(1.0 - vT, 2.0), arms = 0.0;
        arms = 0.012 / (abs(vUv.y) + 0.006) * pow(1.0 - abs(vUv.x), 3.0) + 0.008 / (abs(vUv.x) + 0.006) * pow(1.0 - abs(vUv.y), 5.0);
        return vec4((white * (arms + smoothstep(0.2, 0.0, r) * 2.5) + vC.rgb * pow(1.0 - r, 3.0)) * b * f * smoothstep(1.0, 0.6, r), 0.0);
      }
      if (k < 2.5) {
        // Comic impact: spikes of light with ink between them.
        float n = 9.0 + floor(vQ.y), s = floor((a / 6.2832 + 0.5) * n * 2.0), len = 0.35 + 0.65 * h11(s + floor(vC.w * 900.0));
        float w = abs(fract((a / 6.2832 + 0.5) * n * 2.0) - 0.5) * 2.0, reach = len * ease(vT * 4.0);
        float hollow = smoothstep(0.0, 1.0, (vT - 0.15) * 1.5), spike = step(w, 1.0 - r / max(reach, 0.01)) * step(hollow * reach, r);
        float isInk = step(0.55, h11(s * 1.7 + vC.w * 300.0)) * vQ.z;
        float centre = smoothstep(0.24, 0.0, r) * (1.0 - smoothstep(0.1, 0.35, vT));
        return vec4(mix(mix(vC.rgb, white, 0.6) * 1.9, vec3(0.0), isInk) * spike * b + white * 2.0 * centre * b, max(spike, centre * 0.4) * smoothstep(0.0, max(vQ.w, 0.001), vT));
      }
      if (k < 3.5) {
        float n = n2(vec2(a * 5.0, vC.w * 80.0)), at = 0.86;
        float ring = band(r, at, 0.02 + 0.09 * (1.0 - vT)) * 2.0 + smoothstep(at - 0.5 * (1.0 - vT), at, r) * step(r, at) * 0.5 * n;
        return vec4(mix(vC.rgb, white, band(r, at, 0.03)) * ring * b * (1.0 - vT), 0.0);
      }
      if (k < 4.5) {
        // Rite circle: rings, ticks, brush marks and a turning polygon.
        float on = smoothstep(r - 0.1, r, vT * 6.0) * (1.0 - smoothstep(0.75, 1.0, vT + n2(vUv * 7.0) * 0.12));
        float ang = a / 6.2832 + 0.5, sides = max(3.0, vQ.y), l = 0.0;
        l += band(r, 0.95, 0.016) + band(r, 0.9, 0.008) + band(r, 0.6, 0.012) + band(r, 0.25, 0.012);
        float tk = fract(ang * 48.0 + vAge * 0.4); l += step(abs(tk - 0.5), 0.12) * step(0.84, r) * step(r, 0.89);
        float glyph = floor(ang * 16.0 - vAge * 0.25); vec2 g = vec2(fract(ang * 16.0 - vAge * 0.25) - 0.5, (r - 0.74) / 0.18);
        if (abs(g.y) < 0.5 && abs(g.x) < 0.36) { vec2 c = floor((g + 0.5) * vec2(5.0, 5.0)); l += step(0.52, h21(c + glyph * 3.7 + vC.w * 10.0)) * 0.9; }
        for (int i = 0; i < 2; i++) {
          float sa = a + vAge * (i == 0 ? 0.6 : -0.6), seg = 6.2832 / sides;
          float d = cos(floor(0.5 + sa / seg) * seg - sa) * r;
          l += band(d, 0.6 * cos(3.14159 / sides), 0.012);
        }
        return vec4(mix(vC.rgb, white, 0.12) * 1.5 * l * on * b + vC.rgb * pow(1.0 - r, 2.0) * 0.4 * on * b, min(1.0, on * vQ.z * step(r, 0.96)));
      }
      if (k < 5.5) {
        // Black disc with a burning corona.
        float open = ease(vT * 5.0) * (1.0 - smoothstep(0.85, 1.0, vT)), R = 0.42 * open;
        float fl = fbm2(vec2(a * 3.0, r * 3.0 - vAge * 1.4)) , c = pow(max(0.0, 1.0 - (r - R) / 0.58), 4.0) * step(R, r) * (0.4 + 1.6 * fl);
        float rim = band(r, R, 0.03) * 3.0;
        return vec4((vC.rgb * c * 2.0 + white * rim) * b * open, smoothstep(R + 0.01, R - 0.01, r));
      }
      // Speed lines rushing past the camera edge.
      float n = floor(a * 28.0), s = h11(n + floor(uClock * 18.0) * 3.0), line = step(0.72, s) * smoothstep(0.55 + 0.35 * h11(n * 2.3), 1.0, r) * smoothstep(0.5, 0.1, abs(fract(a * 28.0) - 0.5));
      return vec4(white * line * b * (1.0 - vT), line * vQ.z * (1.0 - vT));
    }`,
});

export const SHELL = { shock: 0, orb: 1, sun: 2, ward: 3 } as const;

/** Spheres. iP = radius, kind, grow, brightness. iQ = grow share, fade share, spin. */
export const shells = (c: Clock) => new Batch(c, {
  geometry: ball(12), capacity: 64, order: 11,
  vertex: /* glsl */ `
    varying vec3 vN, vEye, vPos; varying vec4 vP, vQ;
    void place() {
      vP = iP; vQ = iQ; vPos = position;
      float s = iP.x * mix(1.0 - iP.z, 1.0, ease(t / max(iQ.x, 0.001)));
      if (iP.y > 0.5 && iP.y < 2.5) s *= 1.0 - smoothstep(1.0 - iQ.y, 1.0, t);
      if (iP.y > 1.5 && iP.y < 2.5) s *= 0.94 + 0.12 * fbm3(position * 2.5 + age * 0.7);
      vN = position;
      vec4 w = vec4(iA.xyz + position * s, 1.0); vEye = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragment: /* glsl */ `
    varying vec3 vN, vEye, vPos; varying vec4 vP, vQ;
    vec4 shade() {
      vec3 e = normalize(vEye), n = normalize(vN); float f = dot(n, e), k = vP.y; vec3 white = mix(vC.rgb, vec3(1.0), 0.85);
      if (k < 0.5) {
        float off = 1.0 - vT, r = pow(1.0 - abs(f), 3.0), wisp = fbm3(vPos * 5.0 + vC.w * 9.0);
        return vec4((vC.rgb * r * (0.7 + wisp) + white * pow(1.0 - abs(f), 9.0)) * off * off * vP.w, 0.0);
      }
      if (k < 1.5) {
        // Hole in the world: solid black, thin burning rim, and a disc of swallowed light.
        if (f < 0.0) discard;
        float swirl = fbm2(vec2(atan(vPos.z, vPos.x) * 2.0 + vAge * vQ.z, vPos.y * 5.0 + vAge));
        float rim = pow(1.0 - f, 2.2);
        return vec4(vC.rgb * rim * (1.0 + 2.6 * swirl) * vP.w + white * pow(1.0 - f, 7.0) * 2.5 * vP.w, 1.0);
      }
      if (k < 2.5) {
        if (f < 0.0) discard;
        // Small sun: cracked black crust over white fire.
        float c = cells(vec2(atan(vPos.z, vPos.x) * 2.2, vPos.y * 3.4) + vAge * 0.12), n1 = fbm3(vPos * 4.0 + vAge * 0.8);
        float crust = smoothstep(0.05, 0.22, c + (n1 - 0.5) * 0.25);
        vec3 fire = mix(vC.rgb * 3.0, vec3(5.0, 4.4, 3.2), smoothstep(0.35, 0.65, n1));
        return vec4(mix(fire, vC.rgb * vC.rgb * 0.35, crust) + vC.rgb * pow(1.0 - f, 2.0) * 4.0, 1.0);
      }
      float on = envelope(vT, 0.12, 0.25), r = pow(1.0 - abs(f), 2.0);
      float c = cells(vPos.xy * 3.0 + vPos.z * 2.0), edge = smoothstep(0.07, 0.0, c);
      return vec4((vC.rgb * r * 1.2 + white * edge * (0.25 + r)) * on * vP.w, 0.12 * on);
    }`,
});

/** Six-sided crystal pointing up, one block tall, with flat faces. */
function spikeGeometry() {
  const g = new THREE.CylinderGeometry(0.32, 0.5, 0.62, 6, 1).translate(0, 0.31, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(0.32, 0.38, 6, 1, true).translate(0, 0.81, 0).toNonIndexed();
  const merge = (k: string, n: number) => new THREE.Float32BufferAttribute([...g.getAttribute(k).array, ...tip.getAttribute(k).array], n);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', merge('position', 3));
  out.computeVertexNormals();
  return out;
}

/** Crystal spikes. iB = direction. iP = length, width, rise share, fall share. iQ = glow, milkiness, delay jitter. */
export const spikes = (c: Clock) => new Batch(c, {
  geometry: spikeGeometry(), capacity: 520, order: 8, depthWrite: true, side: THREE.FrontSide,
  vertex: /* glsl */ `
    varying vec3 vN, vEye, vL; varying vec4 vQ;
    void place() {
      vec3 u = normalize(iB.xyz), r = normalize(cross(u, abs(u.y) > 0.95 ? vec3(1, 0, 0) : vec3(0, 1, 0))), f = cross(u, r);
      float a = iC.w * 6.28, up = t / max(iP.z, 0.001);
      float rise = up < 1.0 ? ease(up) * 1.06 : 1.0 + 0.06 * exp(-(up - 1.0) * 4.0) * cos((up - 1.0) * 9.0);
      float fall = 1.0 - smoothstep(1.0 - iP.w, 1.0, t);
      mat3 m = mat3(r, u, f);
      vec3 q = position; q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz;
      vL = position;
      vec3 p = m * (q * vec3(iP.y * mix(0.4, 1.0, fall) , iP.x * rise, iP.y * mix(0.4, 1.0, fall))) - u * iP.x * (1.0 - fall) * 0.8;
      vec3 n = normal; n.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * n.xz; vN = normalize(m * n); vQ = iQ;
      vec4 w = vec4(iA.xyz + p, 1.0); vEye = cameraPosition - w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragment: /* glsl */ `
    varying vec3 vN, vEye, vL; varying vec4 vQ;
    vec4 shade() {
      vec3 n = normalize(vN), e = normalize(vEye); float f = abs(dot(n, e));
      float facet = 0.5 + 0.5 * dot(n, normalize(vec3(0.5, 0.8, 0.35))), band = floor(facet * 4.0) / 4.0;
      float vein = smoothstep(0.1, 0.0, cells(vec2(vL.x + vL.z, vL.y * 2.6) * 2.4 + vC.w * 20.0));
      vec3 deep = vC.rgb * vC.rgb * 0.22 + uSkyLight * vC.rgb * 0.2;
      vec3 c = mix(deep, vC.rgb * 0.85 + 0.12 * vQ.y, band) * (0.55 + 0.75 * vL.y);
      c += mix(vC.rgb, vec3(1.0), 0.6) * (pow(1.0 - f, 3.0) * 0.9 + vein * 0.35 + smoothstep(0.82, 1.0, vL.y) * 0.8) * vQ.x;
      c += vC.rgb * exp(-vAge * 5.0) * 2.0;
      return vec4(c, 1.0);
    }`,
});

/**
 * Chunks of real blocks, textured from the world. iB = velocity or the point to be dragged to.
 * iP = size, gravity, drag, pull (0 or 1). iQ = tile layer, floor, glow colour amount, swirl.
 */
export const rocks = (c: Clock) => new Batch(c, {
  geometry: new THREE.BoxGeometry(1, 1, 1), capacity: 420, order: 7, depthWrite: true, side: THREE.FrontSide,
  vertex: /* glsl */ `
    varying vec3 vN; varying vec2 vUv; varying vec4 vQ;
    vec3 turn(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
    void place() {
      vUv = uv; vQ = iQ;
      vec3 p; float size = iP.x, spin = age * (2.0 + 7.0 * iC.w);
      if (iP.w > 0.5) {
        float k = smoothstep(0.0, 1.0, t); k *= k;
        float a = iQ.w * k, cs = cos(a), sn = sin(a);
        vec3 o = (iA.xyz - iB.xyz) * (1.0 - k); o.xz = mat2(cs, sn, -sn, cs) * o.xz;
        p = iB.xyz + o + vec3(0.0, sin(3.1416 * k) * 1.5, 0.0); size *= 1.0 - 0.85 * k * k;
      } else {
        float k = max(iP.z, 0.02), e = 1.0 - exp(-k * age);
        p = iA.xyz + iB.xyz * e / k; p.y -= iP.y * (age / k - e / (k * k));
        if (p.y < iQ.y + size * 0.5) { p.y = iQ.y + size * 0.5; spin = floor(spin); }
        size *= 1.0 - smoothstep(0.8, 1.0, t);
      }
      size *= smoothstep(1.0, 3.5, distance(cameraPosition, p)); // never fills the screen
      vec3 axis = normalize(vec3(iC.w - 0.5, 0.6, fract(iC.w * 7.0) - 0.5));
      vN = turn(normal, axis, spin);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + turn(position, axis, spin) * size, 1.0);
    }`,
  fragment: /* glsl */ `
    uniform highp sampler2DArray uTiles;
    varying vec3 vN; varying vec2 vUv; varying vec4 vQ;
    vec4 shade() {
      vec4 x = textureLod(uTiles, vec3(vUv * 0.5 + 0.25 * floor(vC.w * 3.0), vQ.x), 0.0);
      float l = 0.35 + 0.4 * max(0.0, vN.y) + 0.25 * abs(vN.x);
      vec3 c = x.rgb * (uSkyLight * 1.5 + 0.06) * l * 1.6;
      return vec4(c + vC.rgb * vQ.z * (0.25 + 0.9 * max(0.0, -vN.y) + 0.4 * abs(vN.z)) * (1.0 - vT * 0.6), 1.0);
    }`,
});
