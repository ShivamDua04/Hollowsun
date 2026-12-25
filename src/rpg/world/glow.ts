import * as THREE from 'three';

const MAX = 360, ORB = 0, BEAM = 1, FLAME = 2;

/**
 * Every soft light the item world needs (ash motes, loot halos, rarity beams, flames) in one draw call.
 * Call `begin`, add shapes, then `end`, once per frame.
 */
export class Glow {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private form = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  private n = 0;
  private color = new THREE.Color();

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('position', q.getAttribute('position'));
    g.setAttribute('uv', q.getAttribute('uv'));
    g.setIndex(q.getIndex());
    for (const [name, a] of [['iAt', this.at], ['iTint', this.tint], ['iForm', this.form]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); }
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 iAt;    // xyz, width
        attribute vec4 iTint;  // linear rgb, strength
        attribute vec3 iForm;  // kind, height, seed
        varying vec2 vUv; varying vec4 vTint; varying vec2 vForm;
        void main() {
          vUv = uv; vTint = iTint; vForm = iForm.xz;
          vec4 mv;
          if (iForm.x < 0.5) {
            mv = viewMatrix * vec4(iAt.xyz, 1.0);
            mv.xy += position.xy * iAt.w;
          } else {
            // Beams and flames stand upright and turn to face the camera.
            vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - iAt.xyz));
            mv = viewMatrix * vec4(iAt.xyz + side * position.x * iAt.w + vec3(0.0, uv.y * iForm.y, 0.0), 1.0);
          }
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv; varying vec4 vTint; varying vec2 vForm;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          vec3 c = vTint.rgb; float a;
          if (vForm.x < 0.5) {
            float d = length(p);
            a = pow(max(0.0, 1.0 - d), 2.6) + smoothstep(0.26, 0.0, d) * 0.9;
            c = mix(c, vec3(1.0), smoothstep(0.24, 0.0, d) * 0.7);
          } else if (vForm.x < 1.5) {
            float core = exp(-p.x * p.x * 26.0) + 0.35 * exp(-p.x * p.x * 4.5) * (1.0 - abs(p.x));
            float motes = smoothstep(0.62, 0.9, noise(vec2(vUv.x * 7.0 + vForm.y, vUv.y * 16.0 - uTime * 1.3)));
            a = (core + motes * 0.5 * (1.0 - abs(p.x))) * pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.03, vUv.y);
          } else {
            float y = vUv.y, lick = noise(vec2(p.x * 1.8 + vForm.y, y * 2.6 - uTime * 2.6)) - 0.5;
            float x = p.x + lick * 0.9 * y;
            float body = 1.0 - abs(x) / (0.62 * pow(1.0 - y, 0.75) * smoothstep(-0.12, 0.2, y) + 0.001);
            a = smoothstep(0.0, 0.45, body) * smoothstep(1.0, 0.72, y);
            c = mix(c, vec3(1.0, 0.93, 0.8) * max(c.r, max(c.g, c.b)), smoothstep(0.35, 0.95, body) * (1.0 - y) * 0.85);
            a *= 1.35;
          }
          if (a < 0.004) discard;
          gl_FragColor = vec4(c * a * vTint.a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  begin(time: number) { this.n = 0; this.mesh.material.uniforms.uTime.value = time % 1000; }
  private add(kind: number, x: number, y: number, z: number, width: number, height: number, color: number, strength: number, seed: number) {
    if (this.n >= MAX || strength <= 0) return;
    const i = this.n++, c = this.color.set(color);
    this.at.setXYZW(i, x, y, z, width);
    this.tint.setXYZW(i, c.r, c.g, c.b, strength);
    this.form.setXYZ(i, kind, height, seed);
  }
  orb(x: number, y: number, z: number, size: number, color: number, strength: number) { this.add(ORB, x, y, z, size, 0, color, strength, 0); }
  beam(x: number, y: number, z: number, width: number, height: number, color: number, strength: number, seed = 0) { this.add(BEAM, x, y, z, width, height, color, strength, seed); }
  flame(x: number, y: number, z: number, width: number, height: number, color: number, strength: number, seed = 0) { this.add(FLAME, x, y, z, width, height, color, strength, seed); }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.at.needsUpdate = this.tint.needsUpdate = this.form.needsUpdate = true;
  }
}
