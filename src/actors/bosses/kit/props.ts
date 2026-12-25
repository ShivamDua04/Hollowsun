import * as THREE from 'three';

const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** Many glowing straight lines in one draw call: hanging cuts, lightning lanes, sight lines. */
export class Threads {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private used: boolean[];
  private colour = new THREE.Color();
  constructor(count: number, color: number) {
    this.colour.set(color);
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), count);
    this.mesh.frustumCulled = false; this.used = Array(count).fill(false);
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) { this.mesh.setMatrixAt(i, _m); this.mesh.setColorAt(i, this.colour); }
  }
  /** Reserves a line, or returns -1 when all are in use. */
  take(): number { const i = this.used.indexOf(false); if (i >= 0) this.used[i] = true; return i; }
  set(i: number, a: THREE.Vector3, b: THREE.Vector3, width: number, bright: number) {
    if (i < 0) return;
    _d.subVectors(b, a); const len = _d.length();
    _q.setFromUnitVectors(Z, _d.normalize());
    this.mesh.setMatrixAt(i, _m.compose(_p.lerpVectors(a, b, 0.5), _q, _s.set(width, width, len)));
    this.mesh.setColorAt(i, _c.copy(this.colour).multiplyScalar(bright));
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
  free(i: number) { if (i < 0) return; this.used[i] = false; this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.mesh.instanceMatrix.needsUpdate = true; }
  clear() { for (let i = 0; i < this.used.length; i++) if (this.used[i]) this.free(i); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
const _c = new THREE.Color();

/** Crystals that burst out of the ground, stand for a moment and sink back. One draw call for all of them. */
export class Crystals {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private live: { x: number; y: number; z: number; h: number; q: THREE.Quaternion; t: number; life: number }[] = [];
  constructor(private count: number, color: number, core: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.24, 1, 5, 1).toNonIndexed().translate(0, 0.42, 0), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uCore: { value: new THREE.Color(core) } },
      vertexShader: 'varying vec3 vW; varying float vH; void main() { vH = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uCore; varying vec3 vW; varying float vH;
        void main() {
          vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW);
          float f = 1.0 - abs(dot(n, v)), side = 0.45 + 0.55 * clamp(n.y * 0.5 + n.x * 0.4 + 0.5, 0.0, 1.0);
          gl_FragColor = vec4(uCore * side * (0.25 + 0.5 * vH) + uColor * (0.12 + f * f * 0.9 + smoothstep(0.55, 0.95, vH) * 0.5), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), count);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0;
  }
  spawn(at: THREE.Vector3, height: number, seconds: number, lean = 0.35) {
    if (this.live.length >= this.count) this.live.shift();
    this.live.push({ x: at.x, y: at.y - 0.1, z: at.z, h: height, q: new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * lean * 2, Math.random() * 6, (Math.random() - 0.5) * lean * 2)), t: 0, life: seconds });
  }
  /** A clump of different sizes. */
  clump(at: THREE.Vector3, radius: number, n: number, height: number, seconds: number) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * radius; this.spawn(_p2.set(at.x + Math.sin(a) * r, at.y, at.z + Math.cos(a) * r), height * (1.15 - (r / Math.max(0.1, radius)) * 0.6) * (0.7 + Math.random() * 0.5), seconds); }
  }
  update(dt: number) {
    this.live = this.live.filter((c) => (c.t += dt) < c.life);
    this.live.forEach((c, i) => {
      const up = Math.min(1, c.t / 0.08), down = Math.min(1, (c.life - c.t) / 0.25), k = up * (1 + 0.25 * Math.max(0, 1 - c.t / 0.2)) * down;
      this.mesh.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), c.q, _s.set(c.h * 0.55 * Math.min(1, k + 0.2), c.h * k, c.h * 0.55 * Math.min(1, k + 0.2))));
    });
    this.mesh.count = this.live.length; this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.live.length = 0; this.mesh.count = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
const _p2 = new THREE.Vector3();

const NOISE = /* glsl */ `
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 3.7) * 0.3 + n2(p * 4.3 + 9.1) * 0.15; }
`;

/** Flame that rises behind a body and always faces the camera. */
export class Aura {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  strength = 0.5;
  private shown = 0;
  constructor(color: number, private width: number, private height: number) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uPower: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime, uPower; varying vec2 vUv; ${NOISE}
        void main() {
          vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
          p.x += (n2(vec2(p.x * 2.0, p.y * 3.0 - uTime * 1.5)) - 0.5) * 0.3 * p.y;
          float n = fbm(vec2(p.x * 7.0, p.y * 2.2 - uTime * 1.9)), over = n - (0.3 + abs(p.x) * 0.5 + p.y * 0.42 - 0.1 * smoothstep(0.3, 0.0, p.y));
          // Thin tongues with bright edges, almost empty inside, so the figure stays dark against them.
          float k = smoothstep(0.0, 0.03, over) * (0.22 + 0.9 * smoothstep(0.1, 0.02, over));
          k *= smoothstep(1.0, 0.7, abs(p.x)) * smoothstep(0.0, 0.1, p.y) * (1.0 - smoothstep(0.7, 1.0, p.y));
          gl_FragColor = vec4(uColor * k * uPower * (0.35 + n * 0.6), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  update(dt: number, time: number, at: THREE.Vector3, camera: THREE.Camera) {
    this.shown += (this.strength - this.shown) * (1 - Math.exp(-4 * dt));
    this.mesh.visible = this.shown > 0.01;
    const dx = camera.position.x - at.x, dz = camera.position.z - at.z, l = Math.hypot(dx, dz) || 1;
    // Slightly behind the body so the flame frames the silhouette.
    this.mesh.position.set(at.x - (dx / l) * 0.45, at.y - 0.1, at.z - (dz / l) * 0.45);
    this.mesh.rotation.y = Math.atan2(dx, dz);
    this.mesh.scale.set(this.width, this.height * (0.85 + this.shown * 0.3), 1);
    const u = this.mesh.material.uniforms; u.uTime.value = time; u.uPower.value = this.shown;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export type ZoneStyle = 'molten' | 'void' | 'frost' | 'storm' | 'blood' | 'safe';
const STYLES: ZoneStyle[] = ['molten', 'void', 'frost', 'storm', 'blood', 'safe'];
const zoneGeometry = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);

/** A dangerous (or safe) patch of ground that stays for a while. */
export class Zone {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** 0..1 visibility, driven by the owner. */
  power = 0;
  constructor(readonly at: THREE.Vector3, public radius: number, style: ZoneStyle, color: number, private inner = 0) {
    this.mesh = new THREE.Mesh(zoneGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uPower: { value: 0 }, uRadius: { value: radius }, uStyle: { value: STYLES.indexOf(style) }, uInner: { value: 0 } },
      vertexShader: 'varying vec2 vP; uniform float uRadius; void main() { vP = position.xz * uRadius; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uTime, uPower, uRadius, uInner; uniform int uStyle; varying vec2 vP; ${NOISE}
        void main() {
          float d = length(vP); vec2 p = vP * 0.55;
          float rim = uRadius - d + (fbm(vP * 1.3) - 0.5) * 0.7, inside = smoothstep(0.0, 0.25, rim);
          if (uInner > 0.0) { float r2 = d - uInner; inside *= smoothstep(0.0, 0.2, r2); rim = min(rim, r2); }
          float edge = smoothstep(0.45, 0.05, abs(rim - 0.12));
          vec3 c; float a;
          if (uStyle == 0) { float v = fbm(p + fbm(p * 1.7 + uTime * 0.12) * 1.6); float crack = 1.0 - smoothstep(0.0, 0.16, abs(v - 0.5)); c = mix(uColor * 0.12, uColor * vec3(2.6, 2.0, 1.2), crack); c += edge * uColor * 1.5; a = 0.9; }
          else if (uStyle == 1) { float an = atan(vP.y, vP.x), sw = n2(vec2(an * 2.0 + d * 1.6 - uTime * 2.2, d * 0.8 + uTime)); c = uColor * (smoothstep(0.55, 0.9, sw) * 0.8 + edge * 2.2); a = 0.9; }
          else if (uStyle == 2) { vec2 q = p * 2.0, i = floor(q), f = fract(q); float m1 = 9.0, m2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); float l = length(g + vec2(h2(i + g), h2(i + g + 7.0)) - f); if (l < m1) { m2 = m1; m1 = l; } else m2 = min(m2, l); } c = uColor * (0.22 + smoothstep(0.09, 0.0, m2 - m1) * 1.1 + edge * 1.4); a = 0.62; }
          else if (uStyle == 3) { float v = abs(fbm(p * 1.8 + vec2(floor(uTime * 14.0) * 1.7, 0.0)) - 0.5); c = uColor * (0.12 + smoothstep(0.035, 0.0, v) * 2.6 + edge * 2.0); a = 0.55; }
          else if (uStyle == 4) { float v = fbm(p * 1.2 - uTime * 0.2); c = uColor * (0.25 + smoothstep(0.5, 0.75, v) * 1.2 + edge * 2.0); a = 0.8; }
          else { float ringy = step(0.5, fract(d * 1.4 - uTime * 0.9)); c = uColor * (0.18 + edge * 2.4 + ringy * 0.22); a = 0.5; }
          float alpha = a * inside * uPower;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(c * (0.4 + 0.6 * uPower), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.copy(at).setY(at.y + 0.07);
    this.mesh.renderOrder = 1;
  }
  update(time: number) {
    const u = this.mesh.material.uniforms;
    u.uTime.value = time; u.uPower.value = this.power; u.uRadius.value = this.radius; u.uInner.value = this.inner;
    this.mesh.position.set(this.at.x, this.at.y + 0.07, this.at.z); this.mesh.scale.setScalar(this.radius);
  }
  /** Feet inside and close to the ground. */
  holds(p: THREE.Vector3): boolean { const d = Math.hypot(p.x - this.at.x, p.z - this.at.z); return d < this.radius && d > this.inner && Math.abs(p.y - this.at.y) < 0.6; }
  setInner(r: number) { this.inner = r; }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); }
}

/** Wall of light that seals an arena. */
export class Barrier {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  power = 0;
  constructor(at: THREE.Vector3, readonly radius: number, color: number) {
    const tall = 26;
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tall, 96, 1, true).translate(0, tall / 2 - 5, 0), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uPower: { value: 0 }, uEye: { value: new THREE.Vector3() }, uRound: { value: radius * Math.PI * 2 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uEye; uniform float uTime, uPower, uRound; varying vec2 vUv; varying vec3 vW; ${NOISE}
        void main() {
          float h = vUv.y * ${tall}.0 - 5.0; vec2 p = vec2(vUv.x * uRound, h);
          float near = smoothstep(9.0, 0.5, distance(vW, uEye));
          float flame = fbm(vec2(p.x * 0.35, p.y * 0.22 - uTime * 0.7));
          float col = floor(p.x / 0.5), run = fract(uTime * (0.25 + 0.3 * h2(vec2(col, 1.0))) + h2(vec2(col, 5.0)));
          float dash = step(0.82, h2(vec2(col, 9.0))) * smoothstep(0.12, 0.0, abs(h / 14.0 - run)) * step(abs(fract(p.x / 0.5) - 0.5), 0.12);
          float base = smoothstep(3.6, 0.0, h) * smoothstep(-5.0, -1.0, h);
          float k = base * smoothstep(0.35, 0.75, flame + base * 0.25) * 0.5 + dash * 0.6 + near * (0.06 + smoothstep(0.52, 0.62, flame) * 0.45);
          gl_FragColor = vec4(uColor * k * uPower, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.position.copy(at); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  update(time: number, eye: THREE.Vector3) { const u = this.mesh.material.uniforms; u.uTime.value = time; u.uPower.value = this.power; u.uEye.value.copy(eye); this.mesh.visible = this.power > 0.01; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
