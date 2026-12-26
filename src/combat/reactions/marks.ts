import * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Enemy } from '../../actors/enemy';
import { OUTPUT } from '../../fx/glsl';
import { GLYPHS } from './glyphs';

const MOST = 96, REACH = 34, CELL = 64;

/** Small signs over the heads of enemies, one per status, each with a rim that runs out as it does. One draw call. */
export class Marks {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private anchor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private look = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
  private carried = new Float32Array(GLYPHS.length);

  constructor(private ctx: Ctx) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.anchor.setUsage(THREE.DynamicDrawUsage); this.look.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iAnchor', this.anchor); g.setAttribute('iLook', this.look);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uAtlas: { value: atlas() }, uColors: { value: GLYPHS.map((x) => new THREE.Color(x.color)) } },
      // iAnchor = point above the head, sideways place in the row. iLook = glyph, share of time left.
      vertexShader: /* glsl */ `
        attribute vec4 iAnchor; attribute vec2 iLook;
        varying vec2 vP; varying float vLeft; flat varying int vGlyph;
        void main() {
          vP = position.xy; vLeft = iLook.y; vGlyph = int(iLook.x + 0.5);
          vec4 mv = viewMatrix * vec4(iAnchor.xyz, 1.0);
          // Nearly the same size on screen at any distance, so it can be read across a fight.
          float size = clamp(-mv.z * 0.03, 0.15, 0.62);
          mv.xy += vec2(position.x + iAnchor.w * 2.25, position.y + 1.0) * size;
          mv.z += 0.4;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas; uniform vec3 uColors[${GLYPHS.length}];
        varying vec2 vP; varying float vLeft; flat varying int vGlyph;
        void main() {
          float d = abs(vP.x) + abs(vP.y);
          if (d > 1.0) discard;
          vec3 c = uColors[vGlyph];
          vec2 q = vP * 0.86 * 0.5 + 0.5;
          float ink = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture2D(uAtlas, vec2((float(vGlyph) + clamp((q.x - 0.5) * 1.62 + 0.5, 0.0, 1.0)) / ${GLYPHS.length}.0, clamp((q.y - 0.5) * 1.62 + 0.5, 0.0, 1.0))).r : 0.0;
          float turn = fract(atan(vP.x, vP.y) / 6.2831853 + 1.0), rim = step(0.82, d);
          float on = rim * step(turn, vLeft) + (1.0 - rim) * ink;
          gl_FragColor = vec4(mix(vec3(0.012, 0.008, 0.016), c * 1.25, on), max(on, 0.82));
          ${OUTPUT}
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    ctx.scene.add(this.mesh);
  }

  update() {
    const { ctx } = this, p = ctx.player.pos, a = this.anchor.array, l = this.look.array;
    let n = 0;
    for (const e of ctx.actors.list as readonly Enemy[]) {
      // A boss carries its marks under its health bar instead.
      if (!e.alive || e.isBoss || !e.statuses.size || e.pos.distanceToSquared(p) > REACH * REACH) continue;
      let count = 0;
      for (let i = 0; i < GLYPHS.length; i++) {
        const s = e.statuses.get(GLYPHS[i].kind);
        // Ice says everything that cold would.
        this.carried[i] = s && !(GLYPHS[i].kind === 'chill' && e.statuses.has('frozen')) ? Math.max(0.02, s.left / s.total) : 0;
        if (this.carried[i]) count++;
      }
      let place = -(count - 1) / 2;
      for (let i = 0; i < GLYPHS.length && n < MOST; i++) {
        if (!this.carried[i]) continue;
        a[n * 4] = e.pos.x; a[n * 4 + 1] = e.pos.y + e.height + 0.22; a[n * 4 + 2] = e.pos.z; a[n * 4 + 3] = place++;
        l[n * 2] = i; l[n * 2 + 1] = this.carried[i];
        n++;
      }
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.anchor.needsUpdate = this.look.needsUpdate = true;
  }
}

/** White drawings side by side, coloured in the shader. */
function atlas() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = CELL * GLYPHS.length; c.height = CELL;
  g.fillStyle = '#fff';
  GLYPHS.forEach((x, i) => { g.save(); g.translate(i * CELL + 4, 4); g.scale((CELL - 8) / 64, (CELL - 8) / 64); g.fill(new Path2D(x.path), x.kind === 'marked' || x.kind === 'blind' ? 'evenodd' : 'nonzero'); g.restore(); });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
