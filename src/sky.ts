import * as THREE from 'three';
import { shared, SKY_GLSL } from './materials';
import { Noise, smoothstep } from './noise';
import type { SkyApi, SovereignId } from './core/contract';

/** Real seconds for a full day and night. */
export const DAY_SECONDS = 1200;
/** Fraction of the cycle that is daytime. */
const DAY_SHARE = 0.66;

const CLOUD_CELL = 12, CLOUD_GRID = 48, CLOUD_SPAN = CLOUD_CELL * CLOUD_GRID, CLOUD_Y = 142;
const col = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

const NIGHT_ZENITH = col(0.006, 0.01, 0.032), DAY_ZENITH = col(0.11, 0.31, 0.78);
const NIGHT_HORIZON = col(0.018, 0.028, 0.065), DAY_HORIZON = col(0.5, 0.71, 0.94);
const DUSK_HORIZON = col(0.86, 0.4, 0.2), GLOW = col(1.0, 0.42, 0.12);
const NIGHT_AMBIENT = col(0.075, 0.1, 0.19), DAY_AMBIENT = col(0.64, 0.69, 0.77), DUSK_AMBIENT = col(0.42, 0.34, 0.38);
const NOON_SUN = col(1.0, 0.95, 0.84), LOW_SUN = col(1.0, 0.56, 0.26), MOON = col(0.42, 0.56, 1.0);

export class Sky implements SkyApi {
  shards = 0;
  setMood(_mood: SovereignId | 'calm' | null) {}
  /** 0 = sunrise, DAY_SHARE = sunset, 1 = next sunrise. */
  time = 0.09;
  readonly light = new THREE.DirectionalLight(0xffffff, 1);
  /** Light on open ground, used to shade the player and held items. */
  readonly ambient = new THREE.HemisphereLight(0xffffff, 0x8a8070, 1);
  private dome: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private clouds = new THREE.Group();
  private cloudMat: THREE.ShaderMaterial;
  private drift = 0;
  private shadowSpan = 0;

  constructor(private scene: THREE.Scene, seed: number) {
    this.dome = this.makeDome();
    this.cloudMat = this.makeCloudMaterial();
    const geo = this.makeCloudGeometry(seed);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, this.cloudMat);
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.position.set(((i % 3) - 1) * CLOUD_SPAN, 0, (Math.floor(i / 3) - 1) * CLOUD_SPAN);
      this.clouds.add(m);
    }
    this.light.castShadow = true;
    this.setShadowQuality(true);
    scene.add(this.dome, this.clouds, this.light, this.light.target, this.ambient);
  }

  setShadowQuality(fancy: boolean) {
    const s = this.light.shadow;
    const size = fancy ? 4096 : 2048;
    this.shadowSpan = fancy ? 84 : 60;
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size);
      s.map?.dispose();
      s.map = null;
    }
    const c = s.camera;
    c.left = c.bottom = -this.shadowSpan;
    c.right = c.top = this.shadowSpan;
    c.near = 1; c.far = 420;
    c.updateProjectionMatrix();
    s.bias = -0.0004;
    s.normalBias = 0.06;
    s.radius = 1.6;
  }

  get isNight() { return this.time >= DAY_SHARE; }

  update(dt: number, eye: THREE.Vector3) {
    this.time = (this.time + dt / DAY_SECONDS) % 1;
    const t = this.time;
    const angle = t < DAY_SHARE ? (t / DAY_SHARE) * Math.PI : Math.PI + ((t - DAY_SHARE) / (1 - DAY_SHARE)) * Math.PI;
    const sun = shared.uSunDir.value.set(Math.cos(angle), Math.sin(angle), 0.36).normalize();
    const e = sun.y;
    const day = smoothstep(-0.12, 0.24, e);
    const dusk = Math.exp(-((e / 0.2) ** 2));

    shared.uZenith.value.lerpColors(NIGHT_ZENITH, DAY_ZENITH, day);
    shared.uHorizon.value.lerpColors(NIGHT_HORIZON, DAY_HORIZON, day).lerp(DUSK_HORIZON, dusk * 0.42);
    shared.uGlow.value.copy(GLOW).multiplyScalar(dusk * 0.95 + day * 0.1);
    shared.uSkyLight.value.lerpColors(NIGHT_AMBIENT, DAY_AMBIENT, day).lerp(DUSK_AMBIENT, dusk * 0.35);

    const sunPower = smoothstep(-0.01, 0.16, e), moonPower = smoothstep(0.02, 0.18, -e);
    const dir = sunPower > 0 ? sun : _dir.set(-sun.x, -sun.y, sun.z);
    if (sunPower > 0) {
      this.light.color.lerpColors(LOW_SUN, NOON_SUN, smoothstep(0.02, 0.42, e));
      this.light.intensity = sunPower * Math.PI * 1.25;
    } else {
      this.light.color.copy(MOON);
      this.light.intensity = moonPower * Math.PI * 0.17;
    }
    this.placeLight(dir, eye);

    this.ambient.color.copy(shared.uSkyLight.value);
    this.ambient.intensity = Math.PI * 0.95;

    this.dome.position.copy(eye);
    this.dome.material.uniforms.uNight.value = 1 - smoothstep(-0.18, 0.06, e);
    this.dome.material.uniforms.uSpin.value = angle;

    this.drift += dt * 0.9;
    const bx = Math.floor((eye.x - this.drift) / CLOUD_SPAN + 0.5) * CLOUD_SPAN + this.drift;
    const bz = Math.floor(eye.z / CLOUD_SPAN + 0.5) * CLOUD_SPAN;
    this.clouds.position.set(bx, CLOUD_Y, bz);
    this.cloudMat.uniforms.uBright.value.copy(this.light.color).multiplyScalar(0.62 * sunPower + 0.03 * moonPower)
      .add(_col.copy(shared.uSkyLight.value).multiplyScalar(0.62));
  }

  /** Moves the shadow frustum in whole texels so shadow edges stay still as you walk. */
  private placeLight(dir: THREE.Vector3, eye: THREE.Vector3) {
    const texel = (this.shadowSpan * 2) / this.light.shadow.mapSize.x;
    _right.crossVectors(_up.set(0, 1, 0), dir).normalize();
    _up.crossVectors(dir, _right);
    const r = Math.round(eye.dot(_right) / texel) * texel;
    const u = Math.round(eye.dot(_up) / texel) * texel;
    const d = eye.dot(dir);
    this.light.target.position.set(0, 0, 0).addScaledVector(_right, r).addScaledVector(_up, u).addScaledVector(dir, d);
    this.light.position.copy(this.light.target.position).addScaledVector(dir, 210);
    this.light.target.updateMatrixWorld();
    this.light.updateMatrixWorld();
  }

  private makeDome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: {
        uSunDir: shared.uSunDir, uZenith: shared.uZenith, uHorizon: shared.uHorizon, uGlow: shared.uGlow,
        uUnder: shared.uUnder, uWaterFog: shared.uWaterFog, uSkyLight: shared.uSkyLight,
        uNight: { value: 0 }, uSpin: { value: 0 },
      },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform float uNight, uSpin, uUnder;
        uniform vec3 uWaterFog, uSkyLight;
        ${SKY_GLSL}
        float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        /** 1 inside a square of the given half-size facing direction c. */
        vec3 disc(vec3 d, vec3 c, float size) {
          vec3 r = normalize(cross(vec3(0.0, 0.0, 1.0), c)), u = cross(c, r);
          vec2 p = vec2(dot(d, r), dot(d, u)) / size;
          return vec3(p, step(max(abs(p.x), abs(p.y)), 1.0) * step(0.0, dot(d, c)));
        }
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = skyColor(d);
          float above = smoothstep(-0.02, 0.12, d.y);
          float cs = cos(uSpin), sn = sin(uSpin);
          vec3 q = vec3(d.x * cs + d.y * sn, -d.x * sn + d.y * cs, d.z) * 90.0;
          vec3 cell = floor(q);
          float h = hash(cell);
          float star = step(0.9972, h) * smoothstep(0.62, 0.1, length(fract(q) - 0.5));
          c += star * uNight * above * (0.5 + 0.9 * fract(h * 7919.0)) * vec3(0.85, 0.92, 1.0);
          vec3 s = disc(d, uSunDir, 0.055);
          c = mix(c, vec3(3.2, 2.7, 1.7), s.z * above);
          vec3 m = disc(d, normalize(vec3(-uSunDir.x, -uSunDir.y, uSunDir.z)), 0.042);
          vec2 px = floor(m.xy * 4.0);
          float crater = step(0.72, hash(vec3(px, 3.0)));
          c = mix(c, vec3(0.8, 0.86, 0.96) * (1.0 - crater * 0.28), m.z * above * uNight);
          if (uUnder > 0.5) c = uWaterFog * (0.25 + uSkyLight * 1.4);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), mat);
    m.frustumCulled = false;
    m.renderOrder = -10;
    return m;
  }

  private makeCloudMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uSunDir: shared.uSunDir, uZenith: shared.uZenith, uHorizon: shared.uHorizon, uGlow: shared.uGlow,
        uUnder: shared.uUnder, uBright: { value: new THREE.Color() },
      },
      vertexShader: 'varying vec3 vW, vN; void main() { vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN;
        uniform vec3 uBright;
        uniform float uUnder;
        ${SKY_GLSL}
        void main() {
          vec3 d = vW - cameraPosition;
          float fade = 1.0 - smoothstep(260.0, 560.0, length(d.xz));
          if (fade <= 0.01 || uUnder > 0.5) discard;
          float shade = vN.y > 0.5 ? 1.0 : vN.y < -0.5 ? 0.76 : 0.87 + 0.04 * vN.x;
          gl_FragColor = vec4(mix(skyColor(normalize(d)), uBright * shade, 0.9), 0.86 * fade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }

  /** Blocky clouds that tile seamlessly every CLOUD_SPAN blocks. */
  private makeCloudGeometry(seed: number): THREE.BufferGeometry {
    const noise = new Noise(seed ^ 0xc10d), n = CLOUD_GRID;
    const wrapped = (i: number, j: number, s: number) => {
      const a = (i / n) * Math.PI * 2, b = (j / n) * Math.PI * 2, r = s;
      return noise.n3(Math.cos(a) * r + 20, Math.sin(a) * r + Math.cos(b) * r + 40, Math.sin(b) * r + 60);
    };
    const filled = (i: number, j: number) => {
      i = (i + n) % n; j = (j + n) % n;
      return wrapped(i, j, 1.6) + wrapped(i, j, 4.2) * 0.6 > 0.14;
    };
    const pos: number[] = [], nor: number[] = [], idx: number[] = [];
    const quad = (o: number[], u: number[], v: number[], nn: number[]) => {
      const b = pos.length / 3;
      for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        pos.push(o[0] + u[0] * a + v[0] * c, o[1] + u[1] * a + v[1] * c, o[2] + u[2] * a + v[2] * c);
        nor.push(...nn);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const s = CLOUD_CELL, t = 4.5, half = CLOUD_SPAN / 2;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        if (!filled(i, j)) continue;
        const x = i * s - half, z = j * s - half;
        quad([x, t, z + s], [s, 0, 0], [0, 0, -s], [0, 1, 0]);
        quad([x, 0, z], [s, 0, 0], [0, 0, s], [0, -1, 0]);
        if (!filled(i + 1, j)) quad([x + s, 0, z + s], [0, 0, -s], [0, t, 0], [1, 0, 0]);
        if (!filled(i - 1, j)) quad([x, 0, z], [0, 0, s], [0, t, 0], [-1, 0, 0]);
        if (!filled(i, j + 1)) quad([x, 0, z + s], [s, 0, 0], [0, t, 0], [0, 0, 1]);
        if (!filled(i, j - 1)) quad([x + s, 0, z], [-s, 0, 0], [0, t, 0], [0, 0, -1]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }

  dispose() {
    this.scene.remove(this.dome, this.clouds, this.light, this.light.target, this.ambient);
  }
}

const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _col = new THREE.Color();
