import * as THREE from 'three';
import type { Build, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';

const INK = 0x452232, INK2 = 0x160810, BONE = 0xe6dcc8, BONE2 = 0x8a7466, RED = 0xe0062c, DEEP = 0x5c0010, HOLE = 0x060002;
type V3 = [number, number, number];
type Wear = (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh;

/** Long arms, small waist, legs that end in points. */
export const VEY_BUILD: Build = { hip: 1.72, spine: 0.36, chest: 0.66, neck: 0.2, shoulder: 0.42, shoulderY: 0.52, arm: 0.72, fore: 0.78, hipWidth: 0.14, thigh: 0.84, shin: 0.84 };

export interface VeyLook { lips: [THREE.Mesh, THREE.Mesh]; jaws: [THREE.Mesh, THREE.Mesh]; halo: THREE.Group; claw: THREE.Object3D; wrist: THREE.Object3D }

/** The Sixth Mouth: a tall black flame that split open from forehead to belly. */
export function sculptVey(rig: Rig, wear: Wear, stage: THREE.Object3D): VeyLook {
  const b = rig.build, { bone } = rig;
  const chest = new Sculpt()
    .lathe([[0, -0.42], [0.17, -0.36], [0.19, -0.18], [0.27, 0.12], [0.4, 0.44], [0.36, 0.58], [0.12, 0.68], [0, 0.7]], { c: INK, c2: INK2, scale: [1, 1, 0.62], sides: 12 })
    // Throat of the great mouth.
    .ball(1, { c: RED, c2: DEEP, glow: 0.85, at: [0, 0.12, -0.13], scale: [0.13, 0.52, 0.12], detail: 3 })
    .ball(1, { c: HOLE, at: [0, 0.12, -0.21], scale: [0.065, 0.38, 0.065], detail: 2 });
  // Flames that never settled into shoulders.
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
    const y = 0.52 - i * 0.05, l = 0.62 - i * 0.13;
    chest.tube([[s * 0.24, y - 0.06, 0.03 + i * 0.05], [s * (0.44 + i * 0.04), y + 0.12, 0.09 + i * 0.07], [s * (0.5 + l * 0.32), y + 0.2 + l * 0.8, 0.2 + i * 0.09]], 0.13 - i * 0.015, 0.004, { c: INK, c2: INK2, sides: 6 });
  }
  wear(bone.chest, chest.build());

  // Lips of the great mouth, one mesh a side so they can part.
  const lips = ([1, -1] as const).map((s) => {
    const l = new Sculpt(), edge: V3[] = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; edge.push([s * 0.125 * Math.sin(Math.PI * t) ** 0.8, -0.42 + t * 1.08, -0.235 - 0.05 * Math.sin(Math.PI * t)]); }
    l.tube(edge, 0.032, 0.032, { c: INK, c2: 0x3a0a14, sides: 6, steps: 16 });
    for (let i = 1; i < 10; i++) { const t = i / 10, w = 0.125 * Math.sin(Math.PI * t) ** 0.8, h = 0.06 + 0.055 * Math.sin(Math.PI * t); l.cone(0.024, 0, h, { c: BONE, c2: BONE2, at: [s * (w - h * 0.4), -0.42 + t * 1.08, -0.27 - 0.03 * Math.sin(Math.PI * t)], rot: [0, 0, s * 1.57], sides: 5 }); }
    return wear(bone.chest, l.build());
  }) as [THREE.Mesh, THREE.Mesh];

  // The head is a second, smaller mouth: two halves of a mask with your brow line.
  wear(bone.head, new Sculpt().ball(0.12, { c: RED, c2: DEEP, glow: 0.95, at: [0, 0.2, -0.03], scale: [0.5, 1.5, 0.9], detail: 2 }).build());
  const jaws = ([1, -1] as const).map((s) => {
    const h = new Sculpt();
    h.ball(0.17, { c: INK, c2: INK2, at: [s * 0.075, 0.2, 0], scale: [0.55, 1.28, 0.95], detail: 2 }).cone(0.012, 0.07, 0.2, { c: INK, c2: INK2, at: [s * 0.055, -0.02, -0.06], scale: [0.7, 1, 1], sides: 6 });
    h.plate([[0.025, 0], [0.13, 0.055], [0.12, 0.025], [0.04, -0.018]].map(([x, y]) => [x * s, y] as [number, number]), 0.02, { c: RED, glow: 1.4, at: [s * 0.01, 0.22, -0.165], rot: [0, -s * 0.45, 0] });
    for (let i = 0; i < 6; i++) h.cone(0.014, 0, 0.055, { c: BONE, c2: BONE2, at: [s * 0.012, 0.03 + i * 0.062, -0.145 + Math.abs(i - 2.5) * 0.008], rot: [0, 0, s * 1.57], sides: 4 });
    // Hair and horns are the same black fire.
    for (let i = 0; i < 5; i++) { const k = i / 4; h.tube([[s * (0.05 + k * 0.08), 0.36 - k * 0.1, 0.02 + k * 0.06], [s * (0.09 + k * 0.17), 0.55 - k * 0.12, 0.09 + k * 0.08], [s * (0.06 + k * 0.26), 0.86 - k * 0.26, 0.16 + k * 0.16]], 0.062 - k * 0.012, 0.003, { c: i === 0 ? 0x4a0a18 : INK, c2: INK2, sides: 5 }); }
    return wear(bone.head, h.build());
  }) as [THREE.Mesh, THREE.Mesh];

  bone.head.scale.setScalar(1.45);

  wear(bone.hips, new Sculpt().cone(0.1, 0.17, 0.3, { c: INK, c2: INK2, at: [0, 0, 0], scale: [1, 1, 0.75], sides: 10 }).build());
  const claw = new THREE.Object3D(), wrist = new THREE.Object3D();
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    wear(bone[`arm${n}`], new Sculpt().ball(0.12, { c: INK, scale: [1, 1.2, 1], detail: 1 }).cone(0.055, 0.1, b.arm, { c: INK, c2: INK2, at: [0, -b.arm / 2, 0], sides: 8 }).build());
    const fore = new Sculpt().cone(0.045, 0.085, b.fore, { c: INK, c2: 0x3a0a14, at: [0, -b.fore / 2, 0], sides: 8 }).tube([[0, 0.02, 0.02], [0, 0.08, 0.16], [0, 0.26, 0.3]], 0.05, 0.004, { c: INK, sides: 5 });
    for (let i = 0; i < 3; i++) fore.tube([[s * 0.03, -0.2 - i * 0.16, 0.05], [s * 0.07, -0.12 - i * 0.16, 0.15], [s * 0.08, 0.04 - i * 0.16, 0.25 - i * 0.03]], 0.032, 0.003, { c: i === 1 ? DEEP : INK, sides: 4 });
    wear(bone[`fore${n}`], fore.build());
    const paw = new Sculpt().box(0.13, 0.15, 0.07, { c: 0x3a0a14, c2: DEEP, at: [0, -0.06, 0], taper: [0.7, 1] });
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.045, l = [0.34, 0.42, 0.4, 0.32][i]; paw.tube([[x, -0.12, 0], [x * 1.7, -0.12 - l * 0.45, 0.03], [x * 1.9, -0.12 - l, -0.07]], 0.024, 0.003, { c: DEEP, c2: RED, glow: 0.45, sides: 5 }); }
    paw.tube([[-s * 0.06, -0.05, 0], [-s * 0.14, -0.14, -0.04], [-s * 0.13, -0.27, -0.1]], 0.024, 0.003, { c: DEEP, c2: RED, glow: 0.45, sides: 5 });
    wear(bone[`hand${n}`], paw.build());
    wear(bone[`leg${n}`], new Sculpt().cone(0.075, 0.12, b.thigh, { c: INK, c2: INK2, at: [0, -b.thigh / 2, 0], sides: 8 }).build());
    wear(bone[`shin${n}`], new Sculpt().cone(0.035, 0.08, b.shin, { c: INK, c2: 0x3a0a14, at: [0, -b.shin / 2, 0], sides: 8 }).tube([[0, 0.02, -0.05], [0, 0.12, -0.12], [0, 0.28, -0.12]], 0.05, 0.004, { c: INK, sides: 5 }).build());
    wear(bone[`foot${n}`], new Sculpt().tube([[0, 0.03, 0.04], [0, -0.01, -0.1], [0, -0.05, -0.32]], 0.05, 0.006, { c: 0x3a0a14, c2: DEEP, sides: 6 }).build());
  }
  bone.handR.add(claw, wrist); claw.position.set(0, -0.55, -0.05);

  // The eclipse, worn like a saint's halo, with one bite missing.
  const halo = new THREE.Group(), crown = new Sculpt().ring(0.78, 0.03, { c: RED, glow: 0.9, sides: 48, arc: Math.PI * 1.72, rot: [0, 0, 1.1] }).ring(0.7, 0.05, { c: HOLE, sides: 48, arc: Math.PI * 1.72, rot: [0, 0, 1.1] });
  for (let i = 0; i < 26; i++) { const a = -1.1 - (i / 25) * Math.PI * 1.72 + Math.PI / 2, l = i % 3 === 0 ? 0.62 : i % 3 === 1 ? 0.24 : 0.36; crown.cone(0.035, 0, l, { c: RED, c2: 0xff3a20, glow: 0.8, at: [Math.sin(a) * (0.82 + l / 2), Math.cos(a) * (0.82 + l / 2), 0], rot: [0, 0, -a], sides: 4 }); }
  wear(halo, crown.build()); stage.add(halo);
  return { lips, jaws, halo, claw, wrist };
}

/** One of the five eaten kings: a mouth in the air, its colour behind the teeth. Speaks along -Z. */
export function sculptMouth(wear: Wear, color: number): { root: THREE.Group; upper: THREE.Mesh; lower: THREE.Mesh } {
  const root = new THREE.Group(), edge = (s: number): V3[] => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [(t - 0.5) * 0.8, s * 0.13 * Math.sin(Math.PI * t), -0.06 * Math.sin(Math.PI * t)]; });
  wear(root, new Sculpt().ball(1, { c: color, glow: 0.3, at: [0, 0, 0.03], scale: [0.32, 0.17, 0.05], detail: 2 }).build());
  const [upper, lower] = [1, -1].map((s) => {
    const l = new Sculpt().tube(edge(s), 0.045, 0.045, { c: INK, c2: 0x3a0a14, sides: 6, steps: 16 });
    for (let i = 1; i < 9; i++) { const t = i / 9, h = 0.06 + 0.07 * Math.sin(Math.PI * t) * (i % 2 ? 1 : 0.7); l.cone(0.028, 0, h, { c: BONE, c2: BONE2, at: [(t - 0.5) * 0.74, s * (0.12 * Math.sin(Math.PI * t) - h * 0.45), -0.07 * Math.sin(Math.PI * t)], rot: [s > 0 ? Math.PI : 0, 0, 0], sides: 5 }); }
    return wear(root, l.build());
  });
  return { root, upper, lower };
}
