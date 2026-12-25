import * as THREE from 'three';
import { PREMULTIPLIED } from './batch';
import { NOISE, OUTPUT } from './glsl';

const POINTS = 40;

/** Ribbon left behind by a moving edge, such as a blade. */
export class Trail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pos = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3);
  private age = new THREE.BufferAttribute(new Float32Array(POINTS * 2), 1);
  private base: THREE.Vector3[] = []; private tip: THREE.Vector3[] = []; private born: number[] = [];
  private count = 0;
  private sample: ((b: THREE.Vector3, t: THREE.Vector3) => void) | null = null;
  private alive: () => boolean = () => false;
  private seconds = 0.2;

  constructor() {
    const g = new THREE.BufferGeometry(), side = new Float32Array(POINTS * 2), idx: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      side[i * 2 + 1] = 1;
      this.base.push(new THREE.Vector3()); this.tip.push(new THREE.Vector3()); this.born.push(0);
      if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v, v - 1, v + 1); }
    }
    g.setAttribute('position', this.pos); g.setAttribute('aAge', this.age); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1)); g.setIndex(idx);
    this.pos.setUsage(THREE.DynamicDrawUsage); this.age.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...PREMULTIPLIED, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color() }, uSeed: { value: 0 } },
      vertexShader: 'attribute float aAge, aSide; varying float vAge, vSide; void main() { vAge = aAge; vSide = aSide; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uSeed; varying float vAge, vSide;
        ${NOISE}
        void main() {
          float n = n2(vec2(vAge * 5.0 + uSeed, vSide * 13.0)), k = 1.0 - vAge;
          float keep = smoothstep(vAge * 1.1 - 0.15, vAge * 1.1 + 0.1, n * 0.6 + vSide * 0.55);
          float edge = smoothstep(0.82, 0.97, vSide), body = vSide * vSide;
          vec3 c = (uColor * body * (0.5 + 0.8 * n) + mix(uColor, vec3(1.0), 0.8) * edge * 1.0 * k) * keep * k;
          gl_FragColor = vec4(c, (0.4 * body * (1.0 - edge)) * keep * k);
          ${OUTPUT}
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
  }

  get busy() { return !!this.sample; }

  start(sample: (b: THREE.Vector3, t: THREE.Vector3) => void, color: THREE.Color, seconds: number, alive: () => boolean) {
    this.sample = sample; this.alive = alive; this.seconds = seconds; this.count = 0;
    (this.mesh.material.uniforms.uColor.value as THREE.Color).copy(color);
    this.mesh.material.uniforms.uSeed.value = Math.random() * 50;
  }
  stop() { this.sample = null; this.count = 0; }

  update(now: number, dt: number) {
    if (!this.sample) return;
    const live = this.alive();
    if (live && dt > 0) {
      // Newest point is index 0. In very slow time the head only moves, so the ribbon does not bunch up.
      if (this.count < 2 || now - this.born[1] > 0.006) {
        this.base.unshift(this.base.pop()!); this.tip.unshift(this.tip.pop()!); this.born.unshift(this.born.pop()!);
        this.count = Math.min(POINTS, this.count + 1);
      }
      this.sample(this.base[0], this.tip[0]); this.born[0] = now;
    }
    while (this.count && now - this.born[this.count - 1] > this.seconds) this.count--;
    if (!live && !this.count) { this.stop(); return; }
    for (let i = 0; i < POINTS; i++) {
      const k = Math.min(i, Math.max(0, this.count - 1)), b = this.base[k], t = this.tip[k], a = Math.min(1, (now - this.born[k]) / this.seconds);
      this.pos.setXYZ(i * 2, b.x, b.y, b.z); this.pos.setXYZ(i * 2 + 1, t.x, t.y, t.z);
      this.age.setX(i * 2, a); this.age.setX(i * 2 + 1, a);
    }
    this.pos.needsUpdate = this.age.needsUpdate = true;
  }
}

/** Darkens or tints everything except the effects drawn after it, so powers are the only light left. */
export class Veil {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private from = 0; private to = 0; private now = 0; private peak = 0; private attack = 0; private left = 0; private release = 0.4;
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({
      ...PREMULTIPLIED, depthTest: false, depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color() }, uAmount: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uAmount; varying vec2 vP;
        void main() { float a = uAmount * mix(0.82, 1.0, smoothstep(0.2, 1.3, length(vP))); gl_FragColor = vec4(uColor * a, a); ${OUTPUT} }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  /** Strength 0..1 is reached after `attack` seconds, held, and released over `release`. */
  set(color: THREE.Color, strength: number, seconds: number, attack: number, release: number) {
    (this.mesh.material.uniforms.uColor.value as THREE.Color).copy(color);
    this.from = this.now; this.to = strength; this.peak = Math.max(this.from, strength); this.attack = attack; this.left = seconds; this.release = release; this.clock = 0;
  }
  private clock = 0;
  update(dt: number, warm: boolean) {
    this.clock += dt;
    if (this.clock < this.attack) this.now = this.from + (this.to - this.from) * (this.clock / this.attack);
    else if (this.clock < this.left) this.now = this.to;
    else this.now = Math.max(0, this.now - (dt / this.release) * this.peak);
    this.mesh.material.uniforms.uAmount.value = this.now;
    this.mesh.visible = warm || this.now > 0.002;
  }
}
