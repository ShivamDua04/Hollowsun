import * as THREE from 'three';
import { ECLIPSE_SIZE, shared, SKY_GLSL } from '../materials';

export interface DomeUniforms {
  [name: string]: THREE.IUniform;
  uCorona: THREE.IUniform<THREE.Color>; uSmoke: THREE.IUniform<THREE.Color>; uSmokeLit: THREE.IUniform<THREE.Color>; uVeil: THREE.IUniform<THREE.Color>;
  uReach: THREE.IUniform<number>; uCover: THREE.IUniform<number>; uStars: THREE.IUniform<number>; uShards: THREE.IUniform<number>;
  uFlash: THREE.IUniform<number>; uInvert: THREE.IUniform<number>; uBleed: THREE.IUniform<number>; uSun: THREE.IUniform<number>; uRush: THREE.IUniform<number>;
}

/** The whole sky: gradient, stars, the eclipse and the ink clouds in front of it. Drawn after the terrain so hidden pixels cost nothing. */
export function makeDome(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial & { uniforms: DomeUniforms }> {
  const color = () => ({ value: new THREE.Color() }), num = (value = 0) => ({ value });
  const uniforms: DomeUniforms = {
    ...shared,
    uCorona: color(), uSmoke: color(), uSmokeLit: color(), uVeil: color(),
    uReach: num(1), uCover: num(0.5), uStars: num(), uShards: num(), uFlash: num(), uInvert: num(), uBleed: num(), uSun: num(), uRush: num(),
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform sampler2D uNoise;
      uniform float uTime, uReach, uCover, uStars, uShards, uFlash, uInvert, uBleed, uSun, uRush, uUnder;
      uniform vec3 uCorona, uSmoke, uSmokeLit, uVeil, uLimb, uSkyLight, uWaterFog;
      ${SKY_GLSL}
      const float TAU = 6.2831853;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }

      void main() {
        vec3 d = normalize(vDir);
        if (uUnder > 0.5) {
          gl_FragColor = vec4(uWaterFog * (0.35 + uSkyLight * 1.6), 0.0);
        } else {
        float up = smoothstep(0.0, 0.16, d.y), t = uTime;
        vec3 c = skyColor(d);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir)), top = cross(uSunDir, right);
        vec3 ahead = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
        float near = max(dot(d, uSunDir), 0.0);

        // Stars, scattered and few, some of them red.
        vec3 q3 = d * 95.0, cell = floor(q3);
        float h = hash(cell);
        float star = step(0.9965, h) * smoothstep(0.42, 0.0, length(fract(q3) - 0.5)) * (0.6 + 0.4 * sin(t * 2.0 + h * 9000.0));
        c += star * uStars * up * (0.4 + 3.2 * fract(h * 7919.0)) * mix(vec3(0.75, 0.8, 1.1), vec3(1.4, 0.3, 0.35), step(0.8, fract(h * 1733.0)));

        // Flat sky plane, turned so clouds stream across the eclipse.
        vec2 plane = d.xz / (max(d.y, 0.0) + 0.14);
        vec2 q = vec2(dot(plane, vec2(right.x, right.z)), dot(plane, vec2(ahead.x, ahead.z)));
        vec2 warp = texture2D(uNoise, q * 0.05 + t * 0.0011).rb - 0.5;

        // Veins of light behind the clouds.
        float vein = texture2D(uNoise, q * vec2(0.055, 0.03) + warp * 0.22 + t * 0.0009).g * texture2D(uNoise, q * 0.021 - t * 0.0007).r;
        c += uVeil * (smoothstep(0.3, 0.62, vein) * 0.55 + pow(smoothstep(0.42, 0.6, vein), 3.0) * 1.8) * up;

        // Pieces of the sun, still falling a few at a time.
        float lane = atan(d.x, d.z) / TAU * 26.0 + d.y * 1.6, id = floor(lane), hl = hash(vec3(id, 3.0, 7.0));
        float fall = fract(t * 0.03 * (0.5 + hl) + hl * 13.0), above = d.y - (1.05 - fall * 1.25);
        float tail = step(0.0, above) * exp(-above * 26.0) * smoothstep(0.02 * exp(-above * 9.0) + 0.002, 0.0, abs(fract(lane) - 0.5));
        c += vec3(5.0, 0.9, 0.35) * tail * step(0.76, hl) * up * (0.3 + uStars * 0.7) * (1.0 - uInvert);

        // The eclipse.
        float disc = 0.0;
        vec2 p = vec2(dot(d, right), dot(d, top)) / ${ECLIPSE_SIZE.toFixed(3)};
        float r = length(p), front = step(0.0, dot(d, uSunDir));
        if (front > 0.5 && r < 7.0) {
          float a = atan(p.y, p.x) / TAU, lr = log(max(r, 0.2));
          float slow = textureLod(uNoise, vec2(a * 2.0, lr * 0.16 - t * 0.004), 0.0).r;
          float fil = textureLod(uNoise, vec2(a * 3.0 + slow * 0.12, lr * 0.26 - t * 0.011), 0.0).g;
          float hair = textureLod(uNoise, vec2(a * 11.0 + slow * 0.3, lr * 0.5 - t * 0.02), 0.0).b;
          // It was bitten, not covered: one side burns harder.
          float bite = pow(0.5 + 0.5 * cos((a - 0.62) * TAU), 2.0);
          float outside = max(r - 1.0, 0.0), reach = uReach * (0.32 + 0.95 * slow * slow * 2.2) * (0.7 + 0.8 * bite) * (1.0 + uShards * 0.09);
          float flame = exp(-outside / reach) * (0.2 + 1.7 * pow(fil, 2.2) * (0.35 + hair)) + exp(-outside * 0.75) * 0.1;
          float edge = exp(-outside * 13.0) * (0.5 + 1.5 * bite) + exp(-outside * 45.0) * 1.2;
          disc = 1.0 - smoothstep(0.985, 1.005, r);
          float power = 1.0 + uShards * 0.16;
          vec3 burn = (uCorona * flame + uLimb * edge) * power;
          // Turned inside out: a white hole with black fire around it.
          c = mix(c + burn * (1.0 - disc), c * exp(-(flame * 3.4 + edge * 0.4) * (1.0 - disc)) + uLimb * exp(-abs(r - 1.02) * 26.0) * 0.3, uInvert);

          vec2 s = p * 0.24 + 0.37;
          float grain = texture2D(uNoise, s * 1.7).r, crack = texture2D(uNoise, s).a;
          float open = 0.035 + uShards * 0.075;
          float split = smoothstep(1.0 - open, 1.0, crack * (0.86 + 0.22 * grain)) * smoothstep(0.1, 0.32, grain + uShards * 0.12 - 0.22);
          float heart = smoothstep(1.0 - open * 3.2, 1.0, crack * (0.86 + 0.22 * grain));
          vec3 dark = vec3(0.0035, 0.0018, 0.005) + uCorona * 0.028 * smoothstep(0.62, 1.0, r) * (0.4 + bite) * grain;
          vec3 face = dark + (uLimb * split * (0.35 + 0.3 * uShards) + uCorona * heart * 0.055 * uShards) * (0.8 + 0.2 * sin(t * 1.3 + r * 3.0));
          face = mix(face, uLimb * (0.55 + 0.1 * grain), uSun);
          c = mix(c, mix(face, uLimb * (0.16 + 0.05 * grain), uInvert), disc);
        }

        // Torn ink smoke in long streaks, burning where it passes in front of the light.
        vec2 run = vec2(t * 0.0032 * uRush, t * 0.0007 * uRush);
        vec2 u1 = q * vec2(0.036, 0.1) + warp * 0.08 + run, u2 = q * vec2(0.075, 0.27) + warp * 0.12 + run * 2.1;
        float torn = texture2D(uNoise, q * vec2(0.13, 0.62) + warp * 0.1 + run * 3.0).b * 0.34;
        float body = texture2D(uNoise, u1).r * 0.62 + texture2D(uNoise, u2).g * 0.24 + torn;
        float beyond = texture2D(uNoise, u1 + vec2(0.0, 0.035)).r * 0.62 + texture2D(uNoise, u2 + vec2(0.0, 0.05)).g * 0.24 + torn;
        float lo = 0.69 - uCover * 0.28, cover = smoothstep(lo, lo + 0.13, body) * up;
        float under = clamp(0.32 + (body - beyond) * 3.4, 0.0, 1.0), thin = cover * (1.0 - cover) * 4.0;
        vec3 smoke = uSmoke * (0.7 + 0.9 * under) + uSmokeLit * (1.0 - disc * 0.93) * (under * under * (0.1 + 0.95 * pow(near, 5.0)) + thin * (0.08 + 1.1 * pow(near, 14.0)));
        // Lightning inside the cloud, never the bolt itself.
        float cellLight = texture2D(uNoise, q * 0.022 + floor(t * 0.7) * 0.37).r;
        smoke += vec3(0.55, 0.75, 1.5) * uFlash * pow(smoothstep(0.42, 0.8, cellLight), 1.5) * (0.25 + 1.4 * body) * 2.2;
        c = mix(c, smoke, cover * 0.94);

        // Blood running down the sky.
        if (uBleed > 0.01) {
          float az = atan(dot(d, right), dot(d, ahead)) / TAU;
          float sway = (texture2D(uNoise, vec2(az * 2.0, d.y * 0.4)).b - 0.5) * 0.03;
          float drip = texture2D(uNoise, vec2(az * 14.0 + sway, d.y * 0.2 + t * 0.005)).g * texture2D(uNoise, vec2(az * 37.0 + sway * 2.0, d.y * 0.12 + t * 0.009)).r;
          c = mix(c, uCorona * (0.07 + 0.16 * pow(near, 4.0)), smoothstep(0.29, 0.37, drip) * uBleed * 0.9 * smoothstep(-0.02, 0.1, d.y));
        }
        // Zero alpha tells the ink pass there is nothing to outline here.
        gl_FragColor = vec4(c, 0.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2) as THREE.BufferGeometry, mat);
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m as unknown as ReturnType<typeof makeDome>;
}
