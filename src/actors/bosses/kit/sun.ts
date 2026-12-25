import * as THREE from 'three';

export const sunGeometry = new THREE.IcosahedronGeometry(1, 5);
/** The sun he asked for: an eaten one, black veins over boiling gold. */
export const sunMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec3 vP, vN, vV; void main() { vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vV; uniform float uTime;
    float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main() {
      float n = n3(vP * 3.0 + uTime * 0.4) * 0.6 + n3(vP * 7.0 - uTime * 0.7) * 0.4, v = smoothstep(0.03, 0.12, abs(n - 0.5));
      float rim = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
      vec3 c = mix(vec3(0.05, 0.0, 0.0), vec3(1.9, 0.9, 0.2), v * (0.35 + n)) + vec3(1.6, 0.5, 0.1) * pow(rim, 2.0);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
