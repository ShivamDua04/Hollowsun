import * as THREE from 'three';
import type { Bone, Build, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';

const IRON = 0x55505a, IRON2 = 0x242028, RUST = 0x5a3526, BRASS = 0x9a6a2c, MOLTEN = 0xff3c06, HOT = 0xff7a18, SLAG = 0x3a1c14, STONE = 0x6c6460;
type V3 = [number, number, number];

export const GOROTH_BUILD: Build = { hip: 1.62, spine: 0.55, chest: 1.35, neck: 0.1, shoulder: 1.12, shoulderY: 0.98, arm: 1.1, fore: 1.15, hipWidth: 0.52, thigh: 0.78, shin: 0.78 };

export interface GorothLook { door: THREE.Group; plates: THREE.Mesh[]; hammer: THREE.Group; hammerTop: THREE.Object3D; hammerBase: THREE.Object3D; vents: THREE.Object3D[]; core: THREE.Object3D; faceL: THREE.Mesh; halo: THREE.Mesh }

/** Glowing cracks scattered over a rough round body. */
function cracks(s: Sculpt, r: number, y0: number, y1: number, n: number, seed: number, squash = 1) {
  const R = (i: number) => ((Math.sin(i * 91.7 + seed * 13.1) * 43758.5) % 1 + 1) % 1;
  for (let i = 0; i < n; i++) {
    const a = R(i) * Math.PI * 2, y = y0 + (y1 - y0) * R(i + 50), pts: V3[] = [];
    let aa = a, yy = y;
    for (let k = 0; k < 4; k++) { pts.push([Math.sin(aa) * r * 1.01, yy, Math.cos(aa) * r * squash * 1.01]); aa += (R(i * 7 + k) - 0.5) * 0.6; yy -= 0.05 + R(i * 3 + k) * 0.12; }
    s.tube(pts, 0.022, 0.008, { c: HOT, c2: MOLTEN, glow: 0.9, sides: 4, steps: 6 });
  }
}
const rivets = (s: Sculpt, r: number, y: number, n: number, squash = 1, from = 0, to = Math.PI * 2, size = 0.035) => { for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n; s.ball(size, { c: BRASS, at: [Math.sin(a) * r, y, Math.cos(a) * r * squash], detail: 0 }); } };

export function sculptChain(points: V3[], link = 0.1): Sculpt {
  const s = new Sculpt(), curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = Math.max(2, Math.round(curve.getLength() / (link * 1.5)));
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n), t = curve.getTangentAt((i + 0.5) / n), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), t), e = new THREE.Euler().setFromQuaternion(q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), i % 2 ? Math.PI / 2 : 0)));
    s.ring(link * 0.62, link * 0.2, { c: IRON, c2: RUST, at: [p.x, p.y, p.z], rot: [e.x, e.y, e.z], scale: [1.35, 1, 1], sides: 7 });
  }
  return s;
}

export function sculptGoroth(rig: Rig, wear: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): GorothLook {
  const b = rig.build, put = (bone: Bone, s: Sculpt) => wear(rig.bone[bone], s.build()), plates: THREE.Mesh[] = [];

  const hips = new Sculpt().cone(0.62, 0.72, 0.62, { c: IRON, c2: IRON2, at: [0, 0.05, 0], scale: [1, 1, 0.8], sides: 12 }).cone(0.76, 0.76, 0.16, { c: BRASS, c2: RUST, at: [0, 0.3, 0], scale: [1, 1, 0.82], sides: 12 });
  // Skirt of iron tiles.
  for (let i = 0; i < 9; i++) { const a = -2.2 + (i / 8) * 4.4 + Math.PI; if (Math.abs(i - 4) < 1) continue; hips.box(0.36, 0.82, 0.07, { c: IRON, c2: RUST, at: [Math.sin(a) * 0.76, -0.24, Math.cos(a) * 0.63], rot: [0.16 * Math.cos(a) * -1, a, 0], taper: [0.86, 1] }); }
  rivets(hips, 0.77, 0.3, 14, 0.82);
  put('hips', hips);
  for (const [s, k] of [['L', -1], ['R', 1]] as const) {
    const thigh = new Sculpt().cone(0.3, 0.36, b.thigh, { c: SLAG, c2: 0x120a0a, at: [0, -b.thigh / 2, 0], sides: 9 }); cracks(thigh, 0.34, -0.1, -0.5, 3, k + 3);
    put(`leg${s}`, thigh.box(0.5, 0.42, 0.14, { c: IRON, c2: IRON2, at: [k * 0.06, -0.38, -0.3], rot: [0.1, k * -0.2, 0], taper: [1, 0.7] }));
    put(`shin${s}`, new Sculpt().cone(0.42, 0.3, b.shin, { c: IRON, c2: IRON2, at: [0, -b.shin / 2, 0], sides: 8 }).ball(0.27, { c: BRASS, c2: RUST, at: [0, -0.02, -0.18], scale: [1, 0.9, 0.7], detail: 1 }).cone(0.45, 0.45, 0.1, { c: BRASS, c2: RUST, at: [0, -b.shin * 0.86, 0], sides: 8 }));
    put(`foot${s}`, new Sculpt().box(0.66, 0.26, 0.95, { c: IRON, c2: IRON2, at: [0, 0.07, -0.16], taper: [0.72, 0.72] }).box(0.6, 0.14, 0.2, { c: BRASS, c2: RUST, at: [0, 0.03, -0.6] }));
  }
  put('spine', new Sculpt().cone(0.66, 0.86, 0.7, { c: SLAG, c2: 0x140a08, at: [0, 0.3, 0], scale: [1, 1, 0.84], sides: 12 }));

  // The furnace: a barrel chest around an open fire.
  const chest = new Sculpt().lathe([[0.74, -0.12], [0.95, 0.12], [1.06, 0.5], [1.04, 0.86], [0.84, 1.2], [0.46, 1.38], [0, 1.42]], { c: IRON, c2: IRON2, scale: [1, 1, 0.86], sides: 14 });
  for (const y of [0.1, 0.92]) chest.lathe([[y > 0.5 ? 1.05 : 0.96, y - 0.05], [y > 0.5 ? 1.06 : 1.0, y + 0.06]], { c: BRASS, c2: RUST, scale: [1.01, 1, 0.87], sides: 14 });
  rivets(chest, 1.07, 0.93, 18, 0.87); rivets(chest, 0.98, 0.1, 18, 0.87);
  // Mouth of the furnace.
  chest.ball(0.5, { c: HOT, c2: MOLTEN, glow: 0.9, at: [0, 0.5, -0.56], scale: [0.95, 1.0, 0.72], detail: 2 });
  chest.plate([[-0.6, 0], [-0.6, 0.62], [-0.42, 0.95], [0, 1.1], [0.42, 0.95], [0.6, 0.62], [0.6, 0], [0.46, 0], [0.46, 0.58], [0.3, 0.82], [0, 0.94], [-0.3, 0.82], [-0.46, 0.58], [-0.46, 0]], 0.2, { c: BRASS, c2: RUST, at: [0, 0.0, -0.86], bevel: 0.02 }).box(1.2, 0.14, 0.26, { c: BRASS, c2: RUST, at: [0, 0.0, -0.86] });
  // Three chimneys.
  const vents: THREE.Object3D[] = [];
  for (const [x, h, r] of [[-0.42, 1.1, 0.17], [0.05, 1.45, 0.21], [0.46, 0.9, 0.15]]) {
    chest.cone(r, r * 0.86, h, { c: IRON, c2: IRON2, at: [x, 0.95 + h / 2, 0.66], rot: [0.16, 0, -x * 0.25], sides: 9 }).ring(r * 0.95, 0.045, { c: BRASS, at: [x + x * 0.12 * h, 0.95 + h, 0.66 + h * 0.075], rot: [Math.PI / 2 + 0.16, 0, 0], sides: 9 })
      .cone(r * 0.72, r * 0.72, 0.02, { c: HOT, glow: 1, at: [x + x * 0.12 * h, 0.965 + h, 0.66 + h * 0.077], rot: [0.16, 0, 0], sides: 9 });
    const v = new THREE.Object3D(); v.position.set(x + x * 0.12 * h, 1 + h, 0.66 + h * 0.08); rig.bone.chest.add(v); vents.push(v);
  }
  put('chest', chest);
  const core = new THREE.Object3D(); core.position.set(0, 0.5, -0.95); rig.bone.chest.add(core);
  const door = new THREE.Group(); door.position.set(-0.46, 0.06, -0.98); rig.bone.chest.add(door);
  const grate = new Sculpt();
  for (let i = 0; i < 5; i++) grate.box(0.055, 0.68 + (2 - Math.abs(i - 2)) * 0.13, 0.055, { c: IRON, c2: IRON2, at: [0.1 + i * 0.18, 0.38 + (2 - Math.abs(i - 2)) * 0.055, 0] });
  for (const y of [0.14, 0.46]) grate.box(0.92, 0.06, 0.07, { c: IRON, at: [0.46, y, -0.01] });
  wear(door, grate.build());

  // Prayer beads the size of heads.
  const beads = new Sculpt();
  for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2, front = Math.max(0, -Math.cos(a)); beads.ball(i % 5 === 0 ? 0.17 : 0.135, { c: i % 5 === 0 ? BRASS : STONE, c2: 0x3a3230, at: [Math.sin(a) * 0.74, 1.24 - front * 0.3, Math.cos(a) * 0.62 - front * 0.36], detail: 1 }); }
  put('neck', new Sculpt().cone(0.3, 0.24, 0.3, { c: SLAG, at: [0, 0.02, -0.1], sides: 9 }));
  wear(rig.bone.chest, beads.build());

  // The saint's face: calm, iron, eyes shut, weeping metal.
  const helm = new Sculpt().ball(0.36, { c: IRON, c2: IRON2, at: [0, 0.3, -0.08], scale: [0.9, 1.1, 1], detail: 2 });
  for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - (i / 26) * 1.05, r = Math.sqrt(Math.max(0, 1 - y * y)); if (Math.cos(a) * r < -0.62) continue; helm.ball(0.066, { c: IRON, c2: IRON2, at: [Math.sin(a) * r * 0.33, 0.32 + y * 0.39, Math.cos(a) * r * 0.35 - 0.06], detail: 1 }); }
  helm.ball(0.11, { c: IRON, c2: IRON2, at: [0, 0.75, -0.03], detail: 1 });
  helm.both((s) => helm.plate([[0, 0.12], [0.06, 0.05], [0.055, -0.18], [0.02, -0.22], [0, -0.05]], 0.07, { c: IRON, at: [s * 0.33, 0.24, 0], rot: [0, s * 1.3, 0], scale: [s, 1, 1] }));
  put('head', helm);
  put('head', new Sculpt().ball(0.27, { c: HOT, c2: MOLTEN, glow: 0.9, at: [0, 0.3, -0.24], scale: [0.85, 1, 0.75], detail: 2 }).ball(0.055, { c: 0x140604, at: [-0.11, 0.34, -0.43], detail: 1 }).box(0.1, 0.03, 0.05, { c: 0x140604, at: [-0.08, 0.16, -0.42] }));
  const halfFace = (s: 1 | -1) => new Sculpt()
    .plate([[0, -0.2], [0.13, -0.15], [0.24, 0], [0.26, 0.16], [0.2, 0.3], [0, 0.35]], 0.06, { c: 0x8c8078, c2: 0x514842, at: [0, 0.24, -0.4], rot: [0, -s * 0.3, 0], scale: [s, 1, 1], bevel: 0.025 })
    .tube([[s * 0.045, 0.37, -0.475], [s * 0.115, 0.335, -0.475], [s * 0.2, 0.365, -0.42]], 0.016, 0.01, { c: 0x1a1210, sides: 4 })
    .tube([[s * 0.035, 0.44, -0.47], [s * 0.12, 0.475, -0.465], [s * 0.22, 0.435, -0.41]], 0.014, 0.008, { c: 0x4a403a, sides: 4 })
    .tube([[s * 0.13, 0.33, -0.482], [s * 0.128, 0.22, -0.488], [s * 0.11, 0.08, -0.48], [s * 0.115, -0.04, -0.46]], 0.018, 0.012, { c: HOT, c2: MOLTEN, glow: 1, sides: 4 })
    .tube([[s * 0.002, 0.36, -0.49], [s * 0.026, 0.23, -0.525], [0, 0.215, -0.52]], 0.022, 0.018, { c: 0x8c8078, sides: 5 }).tube([[0, 0.13, -0.5], [s * 0.035, 0.137, -0.495], [s * 0.075, 0.13, -0.475]], 0.018, 0.006, { c: 0x5a4640, sides: 4 });
  const faceL = put('head', halfFace(-1)); put('head', halfFace(1));
  // Broken sun behind his head.
  const sun = new Sculpt().ring(0.78, 0.045, { c: BRASS, c2: RUST, sides: 40, arc: Math.PI * 1.72, rot: [0, 0, 1.0] });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; if (a > 0.55 && a < 1.25) continue; sun.cone(0.07, 0.004, i % 2 ? 0.26 : 0.44, { c: BRASS, c2: RUST, at: [Math.sin(a) * (i % 2 ? 0.93 : 1.02), Math.cos(a) * (i % 2 ? 0.93 : 1.02), 0], rot: [0, 0, -a], sides: 4 }); }
  const halo = wear(rig.bone.head, sun.build()); halo.position.set(0, 0.34, 0.3);

  for (const [s, k] of [['L', -1], ['R', 1]] as const) {
    const arm = new Sculpt().cone(0.27, 0.33, b.arm, { c: SLAG, c2: 0x120a0a, at: [0, -b.arm / 2, 0], sides: 9 }).ball(0.4, { c: SLAG, detail: 1 }); cracks(arm, 0.31, -0.2, -0.7, 4, k + 7); cracks(arm, 0.4, 0.2, 0, 4, k + 9);
    put(`arm${s}`, arm);
    // Shoulder guards cast from temple bells.
    plates.push(put(`arm${s}`, new Sculpt().lathe([[0, 0.5], [0.2, 0.49], [0.38, 0.38], [0.46, 0.14], [0.52, -0.2], [0.64, -0.42], [0.6, -0.44], [0.44, -0.2]], { c: 0x4a4a40, c2: 0x2b2620, at: [k * 0.12, 0.12, 0], rot: [0, 0, k * -0.5], sides: 14 })
      .ring(0.55, 0.035, { c: BRASS, at: [k * 0.0, -0.12, 0], rot: [Math.PI / 2, k * 0.5, 0], sides: 18 }).ring(0.15, 0.045, { c: BRASS, at: [k * 0.36, 0.62, 0], rot: [0, 0, 0], sides: 10 })));
    const fore = new Sculpt().cone(0.36, 0.3, b.fore * 0.86, { c: IRON, c2: IRON2, at: [0, -b.fore * 0.52, 0], sides: 8 }).cone(0.4, 0.4, 0.12, { c: BRASS, c2: RUST, at: [0, -b.fore * 0.9, 0], sides: 8 }).cone(0.36, 0.36, 0.1, { c: BRASS, c2: RUST, at: [0, -b.fore * 0.16, 0], sides: 8 });
    put(`fore${s}`, fore);
    const wrap: V3[] = []; for (let i = 0; i <= 14; i++) { const a = i * 1.25; wrap.push([Math.sin(a) * 0.42, -0.22 - i * 0.052, Math.cos(a) * 0.42]); }
    wrap.push([0.25 * k, -1.25, 0.35], [0.3 * k, -1.65, 0.4]);
    put(`fore${s}`, sculptChain(wrap, 0.085));
    // Fists.
    const fist = new Sculpt().box(0.46, 0.4, 0.42, { c: IRON, c2: IRON2, at: [0, -0.2, 0], taper: [0.85, 0.9] });
    for (let i = 0; i < 4; i++) fist.box(0.105, 0.17, 0.3, { c: RUST, c2: IRON2, at: [-0.165 + i * 0.11, -0.36, -0.13] });
    put(`hand${s}`, fist.box(0.13, 0.28, 0.16, { c: RUST, at: [-k * 0.26, -0.24, -0.16], rot: [0.5, 0, 0] }));
  }
  // Chest and thigh armour over the fire, third to break.
  plates.push(put('chest', new Sculpt().plate([[-0.98, 0.1], [-0.66, 0.1], [-0.66, 0.7], [-0.44, 1.08], [-0.86, 0.96], [-1.05, 0.6]], 0.16, { c: 0x5a5048, c2: RUST, at: [0, 0, -0.7], rot: [0.02, 0.3, 0], bevel: 0.03 })
    .plate([[0.98, 0.1], [0.66, 0.1], [0.66, 0.7], [0.44, 1.08], [0.86, 0.96], [1.05, 0.6]], 0.16, { c: 0x5a5048, c2: RUST, at: [0, 0, -0.7], rot: [0.02, -0.3, 0], bevel: 0.03 })));

  // The hammer is the great bell of his own city.
  const hammer = new THREE.Group();
  const head = new Sculpt().cone(0.06, 0.07, 3.1, { c: 0x2a1a14, c2: 0x120b08, at: [0, 0.2, 0], sides: 7 });
  for (let i = 0; i < 5; i++) head.ring(0.075, 0.025, { c: BRASS, at: [0, -0.9 + i * 0.36, 0], rot: [Math.PI / 2, 0, 0], sides: 8 });
  head.lathe([[0, -0.72], [0.18, -0.7], [0.42, -0.56], [0.5, -0.2], [0.54, 0.25], [0.66, 0.6], [0.62, 0.66], [0.5, 0.6], [0.44, 0.3], [0, 0.26]], { c: 0x54503f, c2: 0x2c271d, at: [0, 1.62, 0], rot: [Math.PI / 2, 0, 0], sides: 16 });
  for (const z of [-0.42, 0.1, 0.46]) head.ring(z < 0 ? 0.5 : z < 0.3 ? 0.55 : 0.63, 0.035, { c: BRASS, at: [0, 1.62, z], sides: 20 });
  head.ball(0.42, { c: HOT, c2: MOLTEN, glow: 0.9, at: [0, 1.62, 0.34], scale: [1, 1, 0.4], detail: 1 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; head.ball(0.06, { c: BRASS, at: [Math.sin(a) * 0.53, 1.62 + Math.cos(a) * 0.53, -0.2], detail: 0 }); }
  wear(hammer, head.build());
  const hammerTop = new THREE.Object3D(); hammerTop.position.set(0, 1.62, 0); const hammerBase = new THREE.Object3D(); hammerBase.position.set(0, 0.6, 0); hammer.add(hammerTop, hammerBase);
  return { door, plates, hammer, hammerTop, hammerBase, vents, core, faceL, halo };
}
