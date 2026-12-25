import * as THREE from 'three';
import type { Bone, Build, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';

const ROBE = 0x1c1230, ROBE2 = 0x07040f, GOLD = 0xb8954a, GOLD2 = 0x5a4320, PALE = 0xd9d2e2, PALE2 = 0x4a3a6c, VOID = 0x8a3cff, NOTHING = 0x010003;
type V3 = [number, number, number];

export const NIHIL_BUILD: Build = { hip: 1.55, spine: 0.3, chest: 0.62, neck: 0.16, shoulder: 0.42, shoulderY: 0.52, arm: 0.55, fore: 0.55, hipWidth: 0.16, thigh: 0.7, shin: 0.7 };

export interface NihilLook { eyes: THREE.Mesh[]; crown: THREE.Group; crownHands: THREE.Mesh[] }

export type Grip = 'open' | 'fist' | 'point';
/**
 * A severed hand, about a block long, fingers along -Z and palm down. There is an eye in the palm.
 */
export function sculptHand(side: 1 | -1, grip: Grip): THREE.BufferGeometry {
  const s = new Sculpt();
  s.box(0.5, 0.17, 0.52, { c: PALE, c2: 0xa89cc0, at: [0, 0, 0], taper: [0.86, 0.94] }).ball(0.17, { c: PALE, at: [0, 0.02, 0.24], scale: [1.15, 0.62, 0.9], detail: 1 });
  s.tube([[0, 0.0, 0.3], [0, 0.01, 0.5], [0.03, 0.05, 0.86]], 0.135, 0.02, { c: PALE, c2: PALE2, sides: 7 }).ring(0.16, 0.035, { c: GOLD, c2: GOLD2, at: [0, 0.0, 0.42], sides: 14 }).ring(0.145, 0.016, { c: GOLD, at: [0, 0.01, 0.5], sides: 14 });
  const lengths = [0.5, 0.62, 0.68, 0.6];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.125 * side, l = lengths[3 - i], curl = grip === 'fist' || (grip === 'point' && i !== 2 && i !== 3), z = -0.25;
    const pts: V3[] = curl
      ? [[x, 0.02, z], [x, 0.02, z - 0.17], [x, -0.17, z - 0.2], [x * 0.95, -0.22, z - 0.02]]
      : [[x, 0.02, z], [x * 1.12, 0.07, z - l * 0.34], [x * 1.22, 0.04, z - l * 0.7], [x * 1.26, -0.05, z - l]];
    s.tube(pts, 0.062, 0.03, { c: PALE, sides: 6, steps: 9 });
    const tip = pts[pts.length - 1], before = pts[pts.length - 2];
    // Black nails.
    s.tube([[(tip[0] + before[0]) / 2, (tip[1] + before[1]) / 2 + 0.02, (tip[2] + before[2]) / 2], [tip[0], tip[1] + 0.012, tip[2]], [tip[0], tip[1] - 0.03, tip[2] + (curl ? 0.06 : -0.1)]], 0.034, 0.004, { c: 0x120a1c, sides: 5, steps: 4 });
    s.ball(0.066, { c: PALE, c2: 0xa89cc0, at: [x, 0.045, z], detail: 1 });
  }
  s.tube(grip === 'open' ? [[-side * 0.22, 0, 0.1], [-side * 0.38, -0.01, -0.06], [-side * 0.46, -0.06, -0.26]] : [[-side * 0.2, 0, 0.08], [-side * 0.26, -0.12, -0.1], [-side * 0.06, -0.2, -0.26]], 0.07, 0.03, { c: PALE, sides: 6 });
  if (grip === 'open') s.ball(0.11, { c: 0xf4eeff, at: [0, -0.075, -0.02], scale: [1.35, 0.35, 0.8], detail: 2 }).ball(0.055, { c: VOID, glow: 1.2, at: [0, -0.108, -0.02], scale: [1, 0.35, 1], detail: 1 }).ball(0.022, { c: 0x050008, at: [0, -0.125, -0.02], scale: [1, 0.4, 1], detail: 1 });
  return s.build();
}

export function sculptNihil(rig: Rig, wear: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): NihilLook {
  const b = rig.build, put = (bone: Bone, s: Sculpt) => wear(rig.bone[bone], s.build());
  // Mantle: heavy, embroidered, and standing up around nobody.
  put('chest', new Sculpt()
    .lathe([[0.3, 0.72], [0.52, 0.58], [0.68, 0.36], [0.64, 0.2], [0.5, 0.34]], { c: ROBE, c2: ROBE2, scale: [1, 1, 0.72], sides: 18 })
    .lathe([[0.69, 0.35], [0.7, 0.3], [0.655, 0.18]], { c: GOLD, c2: GOLD2, scale: [1, 1, 0.725], sides: 18 })
    // Tall open collar.
    .lathe([[0.27, 0.62], [0.32, 0.86], [0.46, 1.32], [0.44, 1.33], [0.28, 0.88]], { c: ROBE, c2: 0x35205c, scale: [1, 1, 0.85], sides: 20, from: Math.PI + 0.72, arc: Math.PI * 2 - 1.44 })
    .lathe([[0.458, 1.3], [0.476, 1.36], [0.44, 1.36]], { c: GOLD, scale: [1, 1, 0.85], sides: 20, from: Math.PI + 0.72, arc: Math.PI * 2 - 1.44 })
    .plate([[-0.09, 0], [0, -0.13], [0.09, 0], [0, 0.13]], 0.05, { c: GOLD, c2: GOLD2, at: [0, 0.42, -0.5], bevel: 0.015 }).ball(0.05, { c: VOID, glow: 1, at: [0, 0.42, -0.535], detail: 1 }));
  // Where a head should be there is a hole.
  put('neck', new Sculpt().ball(0.27, { c: NOTHING, at: [0, 0.18, 0.05], scale: [1, 1.3, 0.8], detail: 2 }));
  for (const [s, k] of [['L', -1], ['R', 1]] as const) {
    put(`arm${s}`, new Sculpt().cone(0.2, 0.17, b.arm + 0.1, { c: ROBE, c2: 0x120a22, at: [0, -b.arm / 2, 0], sides: 10 }).cone(0.24, 0.2, 0.14, { c: GOLD, c2: GOLD2, at: [k * 0.03, -0.1, 0], rot: [0, 0, k * 0.25], sides: 10 }));
    // Wide sleeves with nothing in them.
    put(`fore${s}`, new Sculpt().cone(0.34, 0.18, b.fore * 1.15, { c: ROBE, c2: 0x35205c, at: [0, -b.fore * 0.5, 0], sides: 14, open: true }).cone(0.33, 0.17, b.fore * 1.12, { c: NOTHING, at: [0, -b.fore * 0.5, 0], sides: 14, open: true, scale: [0.97, 1, 0.97] }).lathe([[0.335, -0.03], [0.352, 0], [0.335, 0.05]], { c: GOLD, c2: GOLD2, at: [0, -b.fore * 1.06, 0], sides: 14 }));
  }

  const eyes: THREE.Mesh[] = [];
  for (const [x, y, r] of [[0, 0.22, 0.075], [-0.12, 0.31, 0.045], [0.12, 0.31, 0.045], [-0.13, 0.15, 0.036], [0.13, 0.15, 0.036], [-0.05, 0.4, 0.03], [0.06, 0.41, 0.026], [0, 0.05, 0.03]]) {
    const e = wear(rig.bone.neck, new Sculpt().ball(r, { c: 0xe9dcff, glow: 0.55, scale: [1.45, 0.72, 0.4], detail: 2 }).ball(r * 0.5, { c: VOID, glow: 1.5, at: [0, 0, -r * 0.32], scale: [1, 1, 0.4], detail: 1 }).ball(r * 0.2, { c: NOTHING, at: [0, 0, -r * 0.5], scale: [1, 1.5, 0.3], detail: 1 }).build());
    e.position.set(x, y, -0.19 - Math.max(0, 0.02 - Math.abs(x) * 0.2)); eyes.push(e);
  }

  // Seven hands hold up a crown that has no head to rest on.
  const crown = new THREE.Group(), crownHands: THREE.Mesh[] = [];
  wear(crown, new Sculpt().ring(0.36, 0.034, { c: GOLD, c2: GOLD2, rot: [Math.PI / 2, 0, 0], sides: 28 }).ring(0.38, 0.012, { c: VOID, glow: 0.8, at: [0, 0.045, 0], rot: [Math.PI / 2, 0, 0], sides: 28 }).build());
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, s = new Sculpt(), l = i === 0 ? 1.25 : 1;
    s.tube([[0, 0, 0], [0, 0.12, 0.01], [0, 0.2, 0]], 0.036, 0.045, { c: PALE, c2: PALE2, sides: 6 }).box(0.11, 0.11, 0.04, { c: PALE, at: [0, 0.24 * l, 0], taper: [1.1, 1] });
    for (let f = 0; f < 4; f++) { const x = (f - 1.5) * 0.03, h = [0.13, 0.17, 0.18, 0.14][f] * l; s.tube([[x, 0.28 * l, 0], [x * 1.4, 0.28 * l + h * 0.55, 0.025], [x * 1.5, 0.28 * l + h, -0.015], [x * 1.4, 0.28 * l + h * 1.05, -0.06]], 0.015, 0.006, { c: PALE, sides: 5, steps: 6 }); }
    s.tube([[0.05, 0.22 * l, 0], [0.1, 0.27 * l, 0.01], [0.11, 0.34 * l, -0.03]], 0.017, 0.007, { c: PALE, sides: 5 });
    const h = wear(crown, s.build()); h.position.set(Math.sin(a) * 0.36, 0.02, -Math.cos(a) * 0.36); h.rotation.set(0, -a, 0, 'YXZ'); crownHands.push(h);
  }
  return { eyes, crown, crownHands };
}
