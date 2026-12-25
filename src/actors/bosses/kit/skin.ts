import * as THREE from 'three';
import type { Ctx } from '../../../core/contract';

const NOISE = /* glsl */ `
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; return fract(p * (p + p)); }
`;
const SHADE = /* glsl */ `
uniform vec3 uLight, uKey, uRim, uTint;
uniform float uFlash, uGlow, uDissolve, uTime, uRimPower;
varying vec3 vW;
vec3 shade(vec3 base, vec3 n, float glow) {
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  // Two hard steps of light, as inked in a manga panel.
  float k = dot(n, uKey) * 0.5 + 0.5;
  float lit = 0.34 + 0.42 * smoothstep(0.46, 0.54, k) + 0.3 * smoothstep(0.8, 0.86, k);
  float edge = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  vec3 c = base * uTint * (uLight * lit + uRim * 0.05);
  c += uRim * smoothstep(0.35, 0.8, edge) * uRimPower * (0.35 + 0.65 * smoothstep(-0.6, 0.6, n.y));
  c += base * glow * uGlow;
  return mix(c, vec3(1.6), uFlash * 0.85);
}
/** Crumbles into small cubes with burning edges. */
vec3 crumble(vec3 c) {
  if (uDissolve <= 0.0) return c;
  float h = hash13(floor(vW * 13.0) + 3.7) * 0.75 + clamp((vW.y - uFloor) / uTall, 0.0, 1.0) * 0.25;
  float left = h - uDissolve * 1.02;
  if (left < 0.0) discard;
  return c + uRim * 5.0 * smoothstep(0.09, 0.0, left);
}
`;
const HEAD = 'uniform float uFloor, uTall;\n';

/** Look of one boss: a set of uniforms shared by all of its materials. */
export class Skin {
  readonly u = {
    uLight: { value: new THREE.Color(1, 1, 1) }, uKey: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uRim: { value: new THREE.Color() },
    uTint: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: 0 }, uGlow: { value: 1.6 }, uDissolve: { value: 0 }, uTime: { value: 0 }, uRimPower: { value: 0.8 },
    uFloor: { value: 0 }, uTall: { value: 2 },
  };
  readonly solid: THREE.ShaderMaterial;
  private made: THREE.Material[] = [];

  constructor(rim: number) {
    this.u.uRim.value.set(rim);
    this.solid = this.keep(new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aGlow;
        varying vec3 vW, vN, vC; varying float vG;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = aColor; vG = aGlow;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${HEAD}${NOISE}${SHADE}
        varying vec3 vN, vC; varying float vG;
        void main() {
          gl_FragColor = vec4(crumble(shade(vC, normalize(vN), vG)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  }
  private keep<T extends THREE.Material>(m: T): T { this.made.push(m); return m; }

  mesh(geometry: THREE.BufferGeometry): THREE.Mesh {
    const m = new THREE.Mesh(geometry, this.solid);
    m.castShadow = true;
    return m;
  }

  /** Cloth: colour fades from top to hem, the hem is torn, trims and patterns can glow. */
  cloth(o: { top: number; hem: number; trim?: number; trimGlow?: number; tatter?: number; pattern?: number }): THREE.ShaderMaterial {
    const c = (v: number) => ({ value: new THREE.Color(v) });
    return this.keep(new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: Object.assign({
        uTop: c(o.top), uHem: c(o.hem), uTrim: c(o.trim ?? o.hem), uTrimOn: { value: o.trim === undefined ? 0 : 1 }, uTrimGlow: { value: o.trimGlow ?? 0 },
        uTatter: { value: o.tatter ?? 0 }, uPattern: { value: o.pattern ?? 0 },
      }, this.u),
      vertexShader: 'varying vec3 vW; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${HEAD}${NOISE}${SHADE}
        uniform vec3 uTop, uHem, uTrim; uniform float uTrimOn, uTrimGlow, uTatter, uPattern;
        varying vec2 vUv;
        void main() {
          float strip = floor(vUv.x * 13.0), f = fract(vUv.x * 13.0);
          float cut = uTatter * (0.25 + 0.75 * hash11(strip + 1.7)) * (0.6 + 0.4 * abs(f * 2.0 - 1.0));
          if (vUv.y > 1.0 - cut) discard;
          if (uTatter > 0.0 && vUv.y > 0.45 && hash13(vec3(floor(vUv * vec2(16.0, 24.0)), 2.0)) > 1.0 - uTatter * 0.16) discard;
          vec3 base = mix(uTop, uHem, smoothstep(0.1, 1.0, vUv.y));
          float side = min(vUv.x, 1.0 - vUv.x), glow = 0.0;
          float trim = uTrimOn * max(smoothstep(0.045, 0.035, side), smoothstep(0.945, 0.955, vUv.y + cut));
          if (uPattern > 0.5 && uPattern < 1.5) { // storm clouds and bolts along the hem
            float x = vUv.x * 9.0, z = abs(fract(x + floor(vUv.y * 26.0) * 0.37) - 0.5);
            trim = max(trim, step(0.42, z) * smoothstep(0.55, 0.95, vUv.y) * step(hash11(floor(x) + 4.0), 0.62));
          } else if (uPattern > 1.5) { // scattered eyes
            vec2 q = vUv * vec2(5.0, 9.0), id = floor(q); vec2 e = fract(q) - 0.5;
            float open = step(0.72, hash13(vec3(id, 5.0))) * step(0.06, fract(uTime * 0.13 + hash13(vec3(id, 9.0))));
            float lid = 0.2 * (1.0 - pow(abs(e.x) / 0.42, 2.0));
            trim = max(trim, open * step(abs(e.y), lid) * step(0.1, length(e * vec2(1.0, 0.7))));
          }
          base = mix(base, uTrim, trim); glow = trim * uTrimGlow;
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
          gl_FragColor = vec4(crumble(shade(base, n, glow)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  }

  update(ctx: Ctx, light: THREE.Color, flash: number, feet: THREE.Vector3, tall: number) {
    const u = this.u, sun = ctx.sky.light;
    // Kept between two limits, so nobody drowns in a dark arena or burns out in a bright one.
    const fit = (v: number, low: number) => Math.min(1.1, Math.max(low, v * 1.5));
    u.uLight.value.setRGB(fit(light.r, 0.46), fit(light.g, 0.43), fit(light.b, 0.48));
    u.uKey.value.copy(sun.position).sub(sun.target.position).normalize();
    u.uFlash.value = flash; u.uTime.value = ctx.time; u.uFloor.value = feet.y; u.uTall.value = tall;
  }
  dispose() { for (const m of this.made) m.dispose(); }
}
