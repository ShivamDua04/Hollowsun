import * as THREE from 'three';

type V3 = [number, number, number];
export interface Form {
  /** Colour as sRGB hex, and an optional second colour blended in towards the bottom of the shape. */
  c: number; c2?: number;
  at?: V3; rot?: V3; scale?: V3 | number;
  /** 0 is lit by the world, 1 and above shines by itself. */
  glow?: number;
  /** Rounded shading. The default is faceted, which suits a world made of blocks. */
  smooth?: boolean;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c = new THREE.Color();

/** Builds one mesh out of many small coloured shapes, so a detailed body part is a single draw call. */
export class Sculpt {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glow: number[] = [];

  add(src: THREE.BufferGeometry, f: Form): this {
    let g = src.index ? src.toNonIndexed() : src;
    if (!f.smooth) { if (g === src) g = src.clone(); g.deleteAttribute('normal'); g.computeVertexNormals(); }
    const s = f.scale ?? 1;
    if (typeof s === 'number') _s.setScalar(s); else _s.set(...s);
    _m.compose(_p.set(...(f.at ?? [0, 0, 0])), _q.setFromEuler(_e.set(...(f.rot ?? [0, 0, 0]))), _s);
    _n3.getNormalMatrix(_m);
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    g.computeBoundingBox();
    const y0 = g.boundingBox!.min.y, span = Math.max(1e-5, g.boundingBox!.max.y - y0);
    _c1.set(f.c); _c2.set(f.c2 ?? f.c);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i);
      _c.lerpColors(_c2, _c1, (_v.y - y0) / span);
      _v.applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n3).normalize(); this.nor.push(_v.x, _v.y, _v.z);
      this.col.push(_c.r, _c.g, _c.b); this.glow.push(f.glow ?? 0);
    }
    if (g !== src) g.dispose();
    src.dispose();
    return this;
  }

  /** `taper` scales the top (y+) face in x and z. */
  box(w: number, h: number, d: number, f: Form & { taper?: [number, number] }): this {
    const g = new THREE.BoxGeometry(w, h, d);
    if (f.taper) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * f.taper[0], p.getY(i), p.getZ(i) * f.taper[1]);
    }
    return this.add(g, f);
  }
  ball(r: number, f: Form & { detail?: number }): this { return this.add(new THREE.IcosahedronGeometry(r, f.detail ?? 2), f); }
  /** Cylinder or cone from radius `r0` at the bottom to `r1` at the top. */
  cone(r0: number, r1: number, h: number, f: Form & { sides?: number; open?: boolean }): this { return this.add(new THREE.CylinderGeometry(r1, r0, h, f.sides ?? 8, 1, f.open), f); }
  ring(r: number, tube: number, f: Form & { sides?: number; arc?: number }): this { return this.add(new THREE.TorusGeometry(r, tube, 6, f.sides ?? 24, f.arc ?? Math.PI * 2), f); }
  /** Shape spun around the y axis. Points are [radius, height]. */
  lathe(points: [number, number][], f: Form & { sides?: number; arc?: number; from?: number }): this {
    return this.add(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), f.sides ?? 16, f.from ?? 0, f.arc ?? Math.PI * 2), f);
  }
  /** Flat polygon with thickness, in the xy plane. */
  plate(points: [number, number][], depth: number, f: Form & { bevel?: number }): this {
    const bevel = f.bevel ?? 0;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -depth / 2);
    return this.add(g, f);
  }
  /** Tapered tube through points: horns, hair, fingers, tendrils. */
  tube(points: V3[], r0: number, r1: number, f: Form & { sides?: number; steps?: number; flat?: number }): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const steps = f.steps ?? points.length * 3, sides = f.sides ?? 5;
    const frames = curve.computeFrenetFrames(steps, false), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const c = curve.getPointAt(i / steps), r = THREE.MathUtils.lerp(r0, r1, i / steps);
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r * (f.flat ?? 1);
        pos.push(c.x + frames.normals[i].x * x + frames.binormals[i].x * y, c.y + frames.normals[i].y * x + frames.binormals[i].y * y, c.z + frames.normals[i].z * x + frames.binormals[i].z * y);
        if (i < steps) { const a0 = i * sides + k, b0 = i * sides + ((k + 1) % sides), a1 = a0 + sides, b1 = b0 + sides; idx.push(a0, a1, b0, b0, a1, b1); }
      }
    }
    for (let k = 1; k < sides - 1; k++) idx.push(0, k, k + 1, steps * sides, steps * sides + k + 1, steps * sides + k);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return this.add(g, f);
  }
  /**
   * Curved single-edged blade along -Z from the origin, edge facing -Y. The edge is a separate
   * strip so it can shine.
   */
  blade(length: number, width: number, f: Form & { curve?: number; edge?: number; edgeGlow?: number; thick?: number }): this {
    const n = 10, t = f.thick ?? width * 0.22, curve = f.curve ?? 0, spine: V3[] = [], mid: V3[] = [], edge: V3[] = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, w = width * (k > 0.86 ? Math.max(0, (1 - k) / 0.14) : 1), y = curve * k * k;
      spine.push([0, y + width * 0.5, -k * length]); mid.push([0, y + width * 0.5 - w * 0.62, -k * length]); edge.push([0, y + width * 0.5 - w, -k * length]);
    }
    const strip = (a: V3[], b: V3[], ta: number, tb: number, part: Form) => {
      const pos: number[] = [];
      for (const s of [1, -1]) for (let i = 0; i < n; i++) {
        const p = [[a[i], ta], [a[i + 1], ta], [b[i + 1], tb], [b[i], tb]].map(([q, th]) => [(th as number) * s * 0.5, (q as V3)[1], (q as V3)[2]]);
        for (const j of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) pos.push(...p[j]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.add(g, part);
    };
    strip(spine, mid, t, t, f);
    strip(mid, edge, t, 0, { ...f, c: f.edge ?? f.c, c2: undefined, glow: f.edgeGlow ?? f.glow });
    return this;
  }
  /** Runs `fn` for the right (+1) and left (-1) side. */
  both(fn: (side: 1 | -1) => void): this { fn(1); fn(-1); return this; }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.computeBoundingSphere();
    return g;
  }
}
