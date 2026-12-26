import * as THREE from 'three';
import type { PostApi } from './core/contract';
import type { Quality } from './settings';
import { clamp } from './noise';
import { FINAL, INK, BLOOM_DOWN, BLOOM_UP, RAYS, RAY_MASK, FULLSCREEN } from './look/post-shaders';
import { shared } from './materials';

const BLOOM_LEVELS = 6;

/**
 * Turns the raw scene into the finished picture:
 * scene (HDR) -> ink lines and rim light from depth -> first-person overlay -> bloom -> light shafts -> grade.
 */
export class Post implements PostApi {
  private scene = this.makeScene(4);
  private ink = this.target(THREE.UnsignedByteType, THREE.NearestFilter);
  private bloom = Array.from({ length: BLOOM_LEVELS }, () => this.target(THREE.HalfFloatType, THREE.LinearFilter));
  private shafts = [this.target(THREE.HalfFloatType, THREE.LinearFilter), this.target(THREE.HalfFloatType, THREE.LinearFilter)];
  private level: Quality = 'high';
  private width = 1; private height = 1; private ratio = 1;

  private quad = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial());
  private stage = new THREE.Scene().add(this.quad);
  private lens = new THREE.OrthographicCamera();

  private time = 0;
  private flashAt = { color: new THREE.Color(), strength: 0, left: 0, total: 1 };
  private punch = 0;
  private wave = { open: false, reach: 0, fade: 0, seconds: 1 };
  private fear = 0;

  private mInk = this.pass(INK, { tDepth: null, tScene: null, uPixel: new THREE.Vector2(), uSun: new THREE.Vector2(), uPlanes: new THREE.Vector2(), uScale: 1, uLens: 1 });
  private mDown = this.pass(BLOOM_DOWN, { tSrc: null, uPixel: new THREE.Vector2(), uFirst: 0 });
  private mUp = this.pass(BLOOM_UP, { tSrc: null, uPixel: new THREE.Vector2(), uGain: 1 }, true);
  private mMask = this.pass(RAY_MASK, { tScene: null, tInk: null });
  private mRays = this.pass(RAYS, { tSrc: null, uSun: new THREE.Vector2(), uSpan: 1 });
  private mFinal = this.pass(FINAL, {
    tScene: null, tDepth: null, tInk: null, tBloom: null, tRays: null, uPixel: new THREE.Vector2(), uRim: shared.uRim.value, uOutdoor: 1, uUnder: 0,
    uTime: 0, uOverlay: 0, uRays: 0, uRayColor: new THREE.Color(), uFlash: new THREE.Vector4(), uPunch: 0, uDomain: new THREE.Color(), uWave: new THREE.Vector2(), uDanger: 0, uAspect: 1,
  });

  constructor(private r: THREE.WebGLRenderer) {
    // Tone mapping happens in the last pass, after bloom.
    r.toneMapping = THREE.NoToneMapping;
    this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad.frustumCulled = false;
  }

  private makeScene(samples: number) {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    t.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    return t;
  }
  private target(type: THREE.TextureDataType, filter: THREE.MagnificationTextureFilter & THREE.MinificationTextureFilter) {
    return new THREE.WebGLRenderTarget(1, 1, { type, magFilter: filter, minFilter: filter, depthBuffer: false });
  }
  private pass(fragmentShader: string, values: Record<string, unknown>, add = false) {
    return new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN, fragmentShader, depthTest: false, depthWrite: false,
      uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
      ...(add ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : { blending: THREE.NoBlending }),
    });
  }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.r.setRenderTarget(to);
    this.r.render(this.stage, this.lens);
  }

  setSize(w: number, h: number, pixelRatio: number) {
    this.r.setPixelRatio(pixelRatio);
    this.r.setSize(w, h, false);
    this.width = Math.max(1, Math.floor(w * pixelRatio)); this.height = Math.max(1, Math.floor(h * pixelRatio)); this.ratio = pixelRatio;
    this.resize();
  }
  private resize() {
    const { width: w, height: h } = this, at = (t: THREE.WebGLRenderTarget, d: number) => t.setSize(Math.max(1, w >> d), Math.max(1, h >> d));
    at(this.scene, 0); at(this.ink, 0);
    // The cheap mode starts the glow one step smaller, which quarters its cost.
    const high = this.level === 'high';
    this.bloom.forEach((t, i) => at(t, i + (high ? 1 : 2)));
    this.shafts.forEach((t) => at(t, high ? 2 : 6));
  }
  setQuality(level: Quality) {
    if (level === this.level) return;
    const samples = level === 'high' ? 4 : 0, was = this.level === 'high' ? 4 : 0;
    this.level = level;
    if (samples !== was) { this.scene.dispose(); this.scene.depthTexture?.dispose(); this.scene = this.makeScene(samples); }
    this.resize();
  }

  flash(color: number, strength: number, seconds: number) {
    const f = this.flashAt;
    f.color.set(color); f.strength = clamp(strength, 0, 1.5); f.left = f.total = Math.max(0.03, seconds);
  }
  impact(strength: number) { this.punch = Math.max(this.punch, clamp(strength, 0, 1)); }
  /** `seconds` is how long the wave takes to cover the world, at most 1.6. It stays until called with null. */
  domain(color: number | null, seconds = 1.1) {
    const w = this.wave;
    w.seconds = clamp(seconds, 0.15, 1.6);
    w.open = color !== null;
    if (color !== null) { this.mFinal.uniforms.uDomain.value.set(color); w.reach = 0; w.fade = 1; }
  }
  danger(v: number) { this.fear = clamp(v, 0, 1); }

  update(dt: number) {
    this.time = (this.time + dt) % 1000;
    this.flashAt.left = Math.max(0, this.flashAt.left - dt);
    this.punch *= Math.exp(-dt * 8);
    const w = this.wave;
    if (w.open) w.reach = Math.min(1, w.reach + dt / w.seconds); else w.fade = Math.max(0, w.fade - dt / 0.7);
    const u = this.mFinal.uniforms;
    u.uDanger.value += (this.fear - u.uDanger.value) * (1 - Math.exp(-dt * 5));
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, overlay: () => void) {
    const { r, scene: hdr } = this, stats = r.info.render;
    r.setRenderTarget(hdr);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, camera);

    // Where the eclipse is on screen. Behind the camera it is pushed far off so rim light still leans the right way.
    _sun.copy(shared.uSunDir.value).transformDirection(camera.matrixWorldInverse);
    const facing = -_sun.z, k = camera.projectionMatrix.elements, depth = Math.max(0.12, facing);
    _screen.set((_sun.x / depth) * k[0], (_sun.y / depth) * k[5]);

    const ink = this.mInk.uniforms;
    ink.tDepth.value = hdr.depthTexture; ink.tScene.value = hdr.texture;
    ink.uPixel.value.set(1 / this.width, 1 / this.height);
    ink.uSun.value.set(_sun.x, _sun.y).normalize();
    ink.uPlanes.value.set(camera.near, camera.far);
    ink.uScale.value = this.height / 1080;
    ink.uLens.value = 2 / (k[5] * this.height);
    this.draw(this.mInk, this.ink);

    r.setRenderTarget(hdr);
    const before = stats.calls;
    overlay();
    const drewOverlay = stats.calls > before;

    this.mDown.uniforms.uFirst.value = 1;
    let src: THREE.WebGLRenderTarget = hdr;
    const levels = this.level === 'high' ? BLOOM_LEVELS : this.level === 'medium' ? BLOOM_LEVELS - 1 : BLOOM_LEVELS - 2;
    for (let i = 0; i < levels; i++) {
      this.mDown.uniforms.tSrc.value = src.texture;
      this.mDown.uniforms.uPixel.value.set(1 / src.width, 1 / src.height);
      this.draw(this.mDown, this.bloom[i]);
      this.mDown.uniforms.uFirst.value = 0;
      src = this.bloom[i];
    }
    r.autoClear = false;
    for (let i = levels - 1; i > 0; i--) {
      const from = this.bloom[i];
      this.mUp.uniforms.tSrc.value = from.texture;
      this.mUp.uniforms.uPixel.value.set(1 / from.width, 1 / from.height);
      this.mUp.uniforms.uGain.value = i > 3 ? 0.62 : 0.85;
      this.draw(this.mUp, this.bloom[i - 1]);
    }

    const rays = this.level === 'high' ? clamp((facing - 0.1) * 1.6, 0, 1) * shared.uOutdoor.value * (1 - shared.uUnder.value) : 0;
    if (rays > 0.01) {
      this.mMask.uniforms.tScene.value = this.bloom[0].texture; this.mMask.uniforms.tInk.value = this.ink.texture;
      this.draw(this.mMask, this.shafts[0]);
      const u = this.mRays.uniforms;
      u.uSun.value.set(_screen.x * 0.5 + 0.5, _screen.y * 0.5 + 0.5);
      for (const [from, to, span] of [[0, 1, 0.85], [1, 0, 0.14]]) { u.tSrc.value = this.shafts[from].texture; u.uSpan.value = span; this.draw(this.mRays, this.shafts[to]); }
    }

    const u = this.mFinal.uniforms, f = this.flashAt, left = f.left / f.total;
    u.tScene.value = hdr.texture; u.tDepth.value = hdr.depthTexture; u.tInk.value = this.ink.texture; u.tBloom.value = this.bloom[0].texture; u.tRays.value = this.shafts[0].texture;
    u.uPixel.value.set(this.ratio / this.width, this.ratio / this.height);
    u.uAspect.value = this.width / this.height;
    u.uOutdoor.value = shared.uOutdoor.value; u.uUnder.value = shared.uUnder.value;
    u.uTime.value = this.time; u.uOverlay.value = drewOverlay ? 1 : 0; u.uRays.value = rays;
    u.uFlash.value.set(f.color.r, f.color.g, f.color.b, f.strength * left * left);
    u.uPunch.value = this.punch > 0.004 ? this.punch : 0;
    u.uWave.value.set(this.wave.reach, this.wave.fade);
    this.draw(this.mFinal, null);
  }
}

const _sun = new THREE.Vector3(), _screen = new THREE.Vector2();
