import * as THREE from 'three';
import type { World } from '../world';
import { SOLID } from '../blocks';
import { PREMULTIPLIED, type Clock } from './batch';
import { NOISE, OUTPUT } from './glsl';

const UP = 5, DOWN = 9;
export const NO_GROUND = -999;

/** Height of the walkable surface nearest to `y` in a column, or NO_GROUND. */
export function surfaceY(world: World, x: number, y: number, z: number, up = UP, down = DOWN): number {
  x = Math.floor(x); z = Math.floor(z);
  const solid = (h: number) => { const id = world.get(x, h, z); return id > 0 && SOLID[id] === 1; };
  let h = Math.floor(y);
  if (solid(h)) {
    for (let i = 1; i <= up; i++) if (!solid(h + i)) return h + i;
    return NO_GROUND;
  }
  for (let i = 1; i <= down; i++) if (solid(h - i)) return h - i + 1;
  return NO_GROUND;
}

/** Drapes a surface over the terrain: one quad on top of every block column and one down every step. */
export class Drape {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private cells = new THREE.InstancedBufferAttribute(new Float32Array(256 * 4), 4);
  /** Share of the area that had ground under it. */
  cover = 0;

  constructor(material: THREE.ShaderMaterial, order = 7) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iCell', this.cells);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  build(world: World, at: THREE.Vector3, radius: number, inside?: (dx: number, dz: number) => boolean) {
    const ox = Math.floor(at.x), oy = Math.floor(at.y + 0.2), oz = Math.floor(at.z), R = Math.ceil(radius) + 1, W = R * 2 + 3;
    const heights = new Float32Array(W * W).fill(NO_GROUND);
    const out: number[] = [];
    let found = 0, total = 0;
    const wanted = (x: number, z: number) => { const dx = ox + x + 0.5 - at.x, dz = oz + z + 0.5 - at.z; return Math.hypot(dx, dz) <= radius + 0.8 && (!inside || inside(dx, dz)); };
    // Follow the slope outwards from the middle, so a hillside is covered as well as a floor.
    for (let ring = 0; ring <= R; ring++) for (let z = -ring; z <= ring; z++) for (let x = -ring; x <= ring; x += Math.abs(z) === ring ? 1 : Math.max(1, ring * 2)) {
      if (!wanted(x, z)) continue;
      total++;
      const toward = heights[(z - Math.sign(z) + R + 1) * W + (x - Math.sign(x) + R + 1)];
      const y = surfaceY(world, ox + x, ring && toward !== NO_GROUND ? toward + oy : oy, oz + z);
      if (y === NO_GROUND) continue;
      found++;
      heights[(z + R + 1) * W + (x + R + 1)] = y - oy;
      out.push(x, y - oy, z, 0);
    }
    for (let k = 0, n = out.length; k < n; k += 4) {
      const x = out[k], y = out[k + 1], z = out[k + 2], i = (z + R + 1) * W + x + R + 1;
      [i + 1, i - 1, i + W, i - W].forEach((j, side) => {
        const drop = heights[j] === NO_GROUND ? 0 : y - heights[j];
        if (drop > 0) out.push(x, y, z, (side + 1) * 16 + Math.min(12, drop));
      });
    }
    this.cover = total ? found / total : 0;
    if (out.length > this.cells.array.length) {
      this.cells = new THREE.InstancedBufferAttribute(new Float32Array(Math.ceil(out.length * 1.3)), 4);
      this.mesh.geometry.dispose(); // three.js remembers the first buffer's instance limit until then
      this.mesh.geometry.setAttribute('iCell', this.cells);
    }
    (this.cells.array as Float32Array).set(out);
    this.cells.clearUpdateRanges();
    this.cells.addUpdateRange(0, out.length);
    this.cells.needsUpdate = true;
    this.mesh.geometry.instanceCount = out.length / 4;
    this.mesh.position.set(ox, oy, oz);
    this.mesh.updateMatrixWorld();
  }
}

/** Vertex shader for draped surfaces. Gives `vP` (offset from uCentre in blocks), `vTop` (1 on top faces) and `vWorld`. */
export const DRAPE_VERTEX = /* glsl */ `
attribute vec4 iCell;
uniform vec3 uCentre; uniform float uLift;
varying vec2 vP; varying float vTop; varying vec3 vWorld;
void main() {
  vec2 u = position.xy; vec3 p = iCell.xyz; float side = floor(iCell.w / 16.0), drop = iCell.w - side * 16.0;
  if (side < 0.5) p += vec3(u.x, uLift, u.y);
  else {
    float o = side < 2.5 ? (side < 1.5 ? 1.0 + uLift : -uLift) : (side < 3.5 ? 1.0 + uLift : -uLift);
    p += side < 2.5 ? vec3(o, uLift - drop * u.y, u.x) : vec3(u.x, uLift - drop * u.y, o);
  }
  vTop = side < 0.5 ? 1.0 : 0.0;
  vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz; vP = w.xz - uCentre.xz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const DECAL = { ring: 0, warn: 1, pool: 2, cracks: 3, scorch: 4, sigil: 5 } as const;
export interface DecalOptions {
  kind: number; at: THREE.Vector3; radius: number; seconds: number; color: THREE.Color;
  /** Unit direction on the ground for cones and lines. */
  dir?: THREE.Vector3; angle?: number; length?: number; width?: number; strength?: number;
}

const FRAGMENT = /* glsl */ `
uniform float uClock, uBirth, uLife, uRadius, uSeed, uStrength; uniform int uKind; uniform vec3 uColor; uniform vec4 uShape;
varying vec2 vP; varying float vTop; varying vec3 vWorld;
${NOISE}
float line(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
vec4 warn(float t, float age) {
  // Signed distance to the outline, and how far the danger has filled.
  float d, along; float R = uRadius;
  vec2 f = uShape.xy, p = vec2(dot(vP, vec2(-f.y, f.x)), dot(vP, f));
  if (uShape.z < 0.0) { d = max(abs(p.x) - R, max(-p.y, p.y - uShape.w)); along = p.y / uShape.w; }
  else {
    float r = length(vP); d = r - R; along = r / R;
    if (uShape.z < 3.1) { float a = abs(atan(p.x, p.y)); d = max(d, (a - uShape.z) * r); }
  }
  if (d > 0.08) discard;
  float fill = smoothstep(0.0, 1.0, min(1.0, age / uLife)), hot = smoothstep(0.82, 1.0, fill), end = smoothstep(0.0, 0.16, age - uLife);
  float inside = step(d, 0.0), filled = smoothstep(fill + 0.02, fill - 0.01, along);
  float front = line(along - fill, 0.045) * inside;
  float hatch = smoothstep(0.42, 0.5, abs(fract((vP.x + vP.y) * 0.7 - age * 0.8) - 0.5) * 1.0 + 0.08);
  float brush = 0.75 + 0.5 * n2(vP * 2.3 + uSeed), grow = smoothstep(along * 0.25, along * 0.25 + 0.12, age);
  float border = smoothstep(0.2, 0.02, -d) * brush;
  float rim = smoothstep(1.4, 0.0, -d) * 0.35;
  float a = (0.16 + 0.34 * filled + 0.25 * hatch * (0.4 + filled) + rim) * inside;
  vec3 c = uColor * (a * (1.0 + hot * 1.5) + border * 2.0 + front * 1.8) + vec3(1.0) * (border * 0.35 + hot * hot * 0.5 * filled + front * 0.4);
  float on = grow * (1.0 - end);
  return vec4(c * on * uStrength, clamp(a * 0.9 + border * 0.6, 0.0, 0.85) * on);
}
void main() {
  float age = uClock - uBirth, t = clamp(age / uLife, 0.0, 1.0), r = length(vP), q = r / uRadius;
  vec4 o = vec4(0.0);
  if (uKind == 1) o = warn(t, age);
  else {
    if (q > 1.05) discard;
    float a = atan(vP.y, vP.x);
    if (uKind == 0) {
      float at = ease(t) * (1.0 + 0.0), w = uShape.w / uRadius, n = n2(vec2(a * 9.0 + uSeed, r * 0.5)), n1 = n2(vP * 1.6 + uSeed);
      float edge = at - (n - 0.5) * w * 1.3, off = 1.0 - t * t;
      float front = smoothstep(edge + 0.012, edge, q) * smoothstep(edge - w, edge, q);
      float wake = smoothstep(edge, edge - w * 0.4, q) * smoothstep(edge - w * 5.0, edge - w * 0.6, q) * smoothstep(0.35, 0.8, n1);
      float lip = line(q - edge + w * 0.12, w * 0.3);
      o.rgb = (uColor * (front * 1.7 + wake * 0.55) + mix(uColor, vec3(1.0), 0.8) * lip * 1.8) * off;
      o.a = wake * 0.35 * off;
    } else if (uKind == 2) {
      float f = pow(max(0.0, 1.0 - q), 2.0) * smoothstep(0.0, 0.04, t) * (1.0 - t) * (1.0 - t);
      o.rgb = uColor * f;
    } else if (uKind == 3) {
      float reach = ease(t * 7.0), c = cells(vP * (0.55 + 1.6 / uRadius) + uSeed) + (n2(vP * 3.0) - 0.5) * 0.12, w = 0.13 * (1.0 - q * 0.75);
      float crack = smoothstep(w, w * 0.25, c) * step(q, reach * (0.75 + 0.3 * n2(vec2(a * 4.0, uSeed)))), halo = smoothstep(w * 4.0, 0.0, c) * smoothstep(reach, reach * 0.4, q);
      float heat = pow(1.0 - t, 1.7) * (0.85 + 0.3 * sin(age * 7.0 + r));
      o.rgb = (mix(uColor, vec3(1.0), 0.65) * crack * 2.6 + uColor * halo * 0.5) * heat;
      o.a = crack * (1.0 - smoothstep(0.8, 1.0, t));
    } else if (uKind == 4) {
      float n = fbm2(vP * 1.1 + uSeed), k = smoothstep(1.0, 0.45, q + (n - 0.5) * 0.7) * (1.0 - smoothstep(0.6, 1.0, t + (n - 0.5) * 0.3));
      float ember = smoothstep(0.1, 0.0, abs(k - 0.25 - 0.3 * t)) * pow(1.0 - t, 2.0) * step(0.45, n2(vP * 5.0));
      o = vec4(uColor * ember * 1.6, k * 0.78);
    } else {
      float on = smoothstep(q - 0.12, q, t * 7.0) * (1.0 - smoothstep(0.8, 1.0, t + n2(vP * 2.0) * 0.12)), l = 0.0;
      float px = 0.07 / uRadius;
      l += line(q - 0.96, px) + line(q - 0.9, px * 0.6) + line(q - 0.66, px) + line(q - 0.3, px);
      float g = a / 6.2832 + 0.5, n = floor(uRadius * 3.0) + 6.0, gl = floor(g * n - age * 0.4); vec2 b = vec2(fract(g * n - age * 0.4) - 0.5, (q - 0.78) / 0.17);
      if (abs(b.x) < 0.34 && abs(b.y) < 0.5) l += step(0.5, h21(floor((b + 0.5) * vec2(5.0, 6.0)) + gl * 3.7 + uSeed));
      for (int i = 0; i < 2; i++) { float sa = a + age * (i == 0 ? 0.35 : -0.35), seg = 6.2832 / uShape.w; l += line(cos(floor(0.5 + sa / seg) * seg - sa) * q - 0.66 * cos(3.14159 / uShape.w), px); }
      o = vec4((uColor * 1.7 + 0.06) * l * on + uColor * 0.22 * on * (1.0 - q), min(0.75, 0.4 * on + l * on)) * mix(0.3, 1.0, vTop);
    }
    o *= uStrength;
  }
  gl_FragColor = o;
  ${OUTPUT}
}`;

/** Effects painted on the ground. Each has its own draped mesh, taken from a pool. */
export class Ground {
  private pool: { drape: Drape; until: number }[] = [];
  private shape = (fog: Clock) => new THREE.ShaderMaterial({
    ...PREMULTIPLIED, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: {
      uClock: fog, uBirth: { value: 0 }, uLife: { value: 1 }, uRadius: { value: 1 }, uSeed: { value: 0 }, uStrength: { value: 1 }, uKind: { value: 0 },
      uColor: { value: new THREE.Color() }, uShape: { value: new THREE.Vector4() }, uCentre: { value: new THREE.Vector3() }, uLift: { value: 0.025 },
    },
    vertexShader: DRAPE_VERTEX, fragmentShader: FRAGMENT,
  });

  constructor(private group: THREE.Object3D, private world: World, private clock: Clock) {
    for (let i = 0; i < 6; i++) this.grow();
  }

  private grow() {
    const item = { drape: new Drape(this.shape(this.clock)), until: 0 };
    this.pool.push(item);
    this.group.add(item.drape.mesh);
    return item;
  }

  /** Returns the share of the area with ground under it, so callers can fall back to an effect in the air. */
  paint(o: DecalOptions): number {
    let item = this.pool.find((p) => p.until <= this.clock.value);
    if (!item) item = this.pool.length < 48 ? this.grow() : this.pool.reduce((a, b) => (a.until < b.until ? a : b));
    const u = item.drape.mesh.material.uniforms, line = o.length !== undefined && o.dir, dir = o.dir;
    if (line) {
      const len = o.length!, d = dir!, w = o.radius + 0.8;
      const mid = o.at.clone().addScaledVector(d, len / 2);
      item.drape.build(this.world, mid, len / 2 + w, (x, z) => Math.abs(-d.z * x + d.x * z) < w);
    } else {
      const cos = Math.cos(Math.min(3.1, (o.angle ?? 9) + 0.3)), cone = dir && o.angle !== undefined && o.angle < 2.8;
      item.drape.build(this.world, o.at, o.radius, cone ? (x, z) => (x * dir.x + z * dir.z) >= Math.hypot(x, z) * cos - 1.2 : undefined);
    }
    item.until = this.clock.value + o.seconds + (o.kind === DECAL.warn ? 0.16 : 0);
    u.uBirth.value = this.clock.value; u.uLife.value = o.seconds; u.uRadius.value = o.radius; u.uKind.value = o.kind;
    u.uSeed.value = Math.random() * 40; u.uStrength.value = o.strength ?? 1;
    (u.uColor.value as THREE.Color).copy(o.color); (u.uCentre.value as THREE.Vector3).copy(o.at);
    (u.uShape.value as THREE.Vector4).set(dir?.x ?? 0, dir?.z ?? 1, line ? -1 : o.angle ?? 9, line ? o.length! : o.width ?? 5);
    return item.drape.cover;
  }

  get busy() { return this.pool.some((p) => p.until > this.clock.value); }
  sync(warm: boolean) { for (const p of this.pool) p.drape.mesh.visible = warm || p.until > this.clock.value; }
  reset() { for (const p of this.pool) p.until = 0; }
}
