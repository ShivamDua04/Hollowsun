import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type V3 = [number, number, number];
interface Place { at?: V3; turn?: V3; glow?: number }

/** Builds one faceted, vertex-coloured geometry out of many small parts, so a whole model is a single draw. */
export class Sculpt {
  private parts: THREE.BufferGeometry[] = [];
  private m = new THREE.Matrix4();

  add(g: THREE.BufferGeometry, color: number, o: Place = {}): this {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    const [x, y, z] = o.at ?? [0, 0, 0], [rx, ry, rz] = o.turn ?? [0, 0, 0];
    flat.applyMatrix4(this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z));
    flat.deleteAttribute('uv');
    flat.computeVertexNormals();
    const n = flat.getAttribute('position').count, c = new THREE.Color(color), rgb = new Float32Array(n * 3), glow = new Float32Array(n).fill(o.glow ?? 0);
    // A little variation per facet keeps large faces from looking like plastic.
    for (let i = 0; i < n; i++) { const k = 0.9 + ((Math.floor(i / 3) * 7919) % 13) / 65; rgb.set([c.r * k, c.g * k, c.b * k], i * 3); }
    flat.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    flat.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
    this.parts.push(flat);
    return this;
  }
  box(w: number, h: number, d: number, color: number, o?: Place) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  /** Tapered prism. `sides` 4 gives a square post turned 45 degrees back to face the front. */
  post(top: number, bottom: number, h: number, sides: number, color: number, o?: Place) {
    const g = new THREE.CylinderGeometry(top, bottom, h, sides);
    if (sides === 4) g.rotateY(Math.PI / 4);
    return this.add(g, color, o);
  }
  gem(r: number, color: number, o?: Place, stretch = 1) { return this.add(new THREE.OctahedronGeometry(r).scale(1, stretch, 1), color, o); }
  rock(r: number, color: number, o?: Place, squash = 0.7) { return this.add(new THREE.DodecahedronGeometry(r).scale(1, squash, 1), color, o); }
  ring(r: number, thick: number, color: number, o?: Place, segments = 20) { return this.add(new THREE.TorusGeometry(r, thick, 4, segments).rotateX(Math.PI / 2), color, o); }
  /** Bent rod through points. */
  rod(points: V3[], r: number, color: number, o?: Place, sides = 5) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.add(new THREE.TubeGeometry(curve, points.length * 5, r, sides), color, o);
  }
  /** Flat shape drawn in the XY plane and given thickness along Z. */
  slab(points: [number, number][], depth: number, color: number, o?: Place) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
    return this.add(g.translate(0, 0, -depth / 2), color, o);
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts);
    for (const p of this.parts) p.dispose();
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Shading for item-world models. Light comes in as one colour from `ctx.lightAt`, so models match
 * the blocks around them in caves and dungeons without needing scene lights.
 */
export function propMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLight: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uRim: { value: new THREE.Color(0.5, 0.05, 0.08) } },
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute float glow;
      varying vec3 vColor; varying float vGlow; varying vec3 vNormalW; varying vec3 vEye;
      void main() {
        vColor = color; vGlow = glow;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vEye = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLight, uRim; uniform float uGlow;
      varying vec3 vColor; varying float vGlow; varying vec3 vNormalW; varying vec3 vEye;
      void main() {
        vec3 n = normalize(vNormalW), e = normalize(vEye);
        // Two clear steps of light, like cel shading, softened at the edge.
        float d = dot(n, normalize(vec3(0.45, 0.8, 0.35)));
        float shade = mix(0.34, 0.68, smoothstep(-0.35, -0.2, d)) + 0.42 * smoothstep(0.3, 0.42, d);
        float rim = pow(1.0 - max(dot(n, e), 0.0), 4.0) * 0.6;
        // Lamps and embers that are out should look out.
        vec3 base = vColor * mix(1.0, 0.28, vGlow * (1.0 - min(1.0, uGlow)));
        vec3 c = base * uLight * shade + uRim * rim * (0.25 + dot(uLight, vec3(0.2)));
        c = mix(c, vColor * uGlow * 2.6, vGlow * min(1.0, uGlow));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
