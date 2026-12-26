import * as THREE from 'three';
import { shared } from './materials';
import { clamp, hash3, smoothstep } from './noise';
import { makeDome } from './look/dome';
import { BLOOD, blendMood, moodFor, newMood, type Mood } from './look/moods';
import type { SkyApi, SkyMood, SovereignId } from './core/contract';

/** Real seconds for a full dusk and night. */
export const DAY_SECONDS = 1200;
/** Point in the cycle where deep night begins. */
const NIGHT_AT = 0.66;
/** Seconds to blend from one mood to another. */
const BLEND = 2;

/** Sky, light and weather. The current mood is in `mood`, which the ambience also reads. */
export class Sky implements SkyApi {
  shards = 0;
  time = 0.09;
  /** 0..1, how far an eclipse night has taken the open sky. Arenas keep their own. */
  red = 0;
  readonly light = new THREE.DirectionalLight(0xffffff, 1);
  /** Light on open ground, used by models that are not blocks. */
  readonly ambient = new THREE.HemisphereLight(0xffffff, 0x8a7a90, 1);
  readonly mood: Mood = newMood();
  private target = newMood();
  private from = newMood();
  private blend = 1;
  private wanted: SkyMood | null = null;
  private place: SkyMood | null = null;
  private cast: SovereignId | null = null;
  private dome = makeDome();
  private shardGlow = 0;
  private shadowSpan = 0;
  private started = false;

  constructor(private scene: THREE.Scene, private seed: number) {
    this.setShadowQuality(4096);
    scene.add(this.dome, this.light, this.light.target, this.ambient);
  }

  setMood(mood: SkyMood | null) { this.place = mood; this.settle(); }
  setCastMood(mood: SovereignId | null) { this.cast = mood; this.settle(); }

  private settle() {
    const mood = this.cast ?? this.place;
    if (mood === this.wanted) return;
    this.wanted = mood;
    blendMood(this.from, this.mood, this.mood, 0);
    this.blend = 0;
  }

  setShadowQuality(size: number) {
    // Changing whether there are shadows at all rebuilds the shaders once; changing only the size does not.
    this.light.castShadow = size > 0;
    size = Math.max(size, 1024);
    const s = this.light.shadow;
    this.shadowSpan = size >= 4096 ? 64 : 48;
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
    s.radius = 1.4;
  }

  get isNight() { return this.time >= NIGHT_AT; }

  update(dt: number, eye: THREE.Vector3) {
    this.time = (this.time + dt / DAY_SECONDS) % 1;
    const t = this.time, m = this.mood;
    const night = smoothstep(0.54, NIGHT_AT, t) * (1 - smoothstep(0.93, 1, t));
    this.blend = Math.min(1, this.blend + dt / BLEND);
    moodFor(this.wanted, night, this.target);
    if (this.red > 0 && (!this.wanted || this.wanted === 'calm')) blendMood(this.target, this.target, BLOOD, this.red);
    blendMood(m, this.from, this.target, this.blend * this.blend * (3 - 2 * this.blend));
    this.shardGlow += (this.shards - this.shardGlow) * (this.started ? 1 - Math.exp(-dt * 0.8) : 1);
    this.started = true;

    // The eclipse never sets. It hangs low and sways over the horizon as the hours pass.
    const swing = -Math.PI / 2 + 0.32 + Math.sin(t * Math.PI * 2) * 0.75;
    const lift = 0.36 + 0.1 * Math.sin(t * Math.PI * 2 - 0.6) + 0.06 * night;
    shared.uSunDir.value.set(Math.cos(swing) * Math.cos(lift), Math.sin(lift), Math.sin(swing) * Math.cos(lift));
    // Light falls from higher up than the disc, or shadows would swallow the ground.
    const high = lift + 0.32;
    _dir.set(Math.cos(swing) * Math.cos(high), Math.sin(high), Math.sin(swing) * Math.cos(high));

    const flash = m.storm > 0.01 ? m.storm * this.lightning() : 0;
    shared.uZenith.value.fromArray(m.zenith);
    shared.uHorizon.value.fromArray(m.horizon);
    shared.uGlow.value.fromArray(m.glow);
    shared.uSkyLight.value.fromArray(m.ambient).add(_color.setRGB(0.22, 0.3, 0.55).multiplyScalar(flash));
    shared.uLimb.value.fromArray(m.limb);
    shared.uRim.value.fromArray(m.rim);
    shared.uMist.value.fromArray(m.mist);
    shared.uMistiness.value = m.mistiness;

    const power = Math.max(...m.key);
    this.light.color.fromArray(m.key).multiplyScalar(1 / power);
    this.light.intensity = power * Math.PI;
    this.placeLight(_dir, eye);
    this.ambient.color.copy(shared.uSkyLight.value);
    this.ambient.intensity = Math.PI * 1.15;

    this.dome.position.copy(eye);
    const u = this.dome.material.uniforms;
    u.uCorona.value.fromArray(m.corona);
    u.uSmoke.value.fromArray(m.smoke);
    u.uSmokeLit.value.fromArray(m.smokeLit);
    u.uVeil.value.fromArray(m.veil);
    u.uReach.value = m.reach; u.uCover.value = m.cover; u.uStars.value = m.stars; u.uRush.value = m.rush;
    u.uInvert.value = m.invert; u.uBleed.value = m.bleed; u.uSun.value = m.sun; u.uFlash.value = flash; u.uShards.value = this.shardGlow;
  }

  /** Silent double flashes at uneven intervals, driven by game time so they pause and slow down. */
  private lightning(): number {
    const t = shared.uTime.value * 0.7, n = Math.floor(t), f = t - n;
    if (hash3(n, 1, 0, this.seed) > 0.62) return 0;
    const start = hash3(n, 2, 0, this.seed) * 0.5, x = f - start;
    return x < 0 ? 0 : clamp(Math.exp(-x * 16) + (x > 0.12 ? 0.8 * Math.exp(-(x - 0.12) * 11) : 0), 0, 1);
  }

  /** Moves the shadow frustum in whole texels so shadow edges stay still as you walk. */
  private placeLight(dir: THREE.Vector3, eye: THREE.Vector3) {
    const texel = (this.shadowSpan * 2) / this.light.shadow.mapSize.x;
    _right.crossVectors(_up.set(0, 1, 0), dir).normalize();
    _up.crossVectors(dir, _right);
    const r = Math.round(eye.dot(_right) / texel) * texel;
    const u = Math.round(eye.dot(_up) / texel) * texel;
    this.light.target.position.set(0, 0, 0).addScaledVector(_right, r).addScaledVector(_up, u).addScaledVector(dir, eye.dot(dir));
    this.light.position.copy(this.light.target.position).addScaledVector(dir, 210);
    this.light.target.updateMatrixWorld();
    this.light.updateMatrixWorld();
  }

  dispose() {
    this.scene.remove(this.dome, this.light, this.light.target, this.ambient);
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.light.dispose();
  }
}

const _dir = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(), _color = new THREE.Color();
