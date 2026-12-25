import * as THREE from 'three';
import type { Bone, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';
import { hand } from '../kit/figure';

const PORCELAIN = 0xf2f4f8, PORCELAIN2 = 0xb9c8dc, BLACK = 0x14141c, BLACK2 = 0x08080e, WHITE = 0xe9edf4, SILVER = 0xcdd9ea, SILVER2 = 0x7c8dad, ICE = 0x7fe4ff, GILT = 0xb8a676;

export interface ShioraLook { eyes: THREE.Mesh; lids: THREE.Mesh; pipes: THREE.Mesh; grip: THREE.Object3D; tip: THREE.Object3D; masks: { mesh: THREE.Group; mouth: THREE.Mesh }[]; cracks: THREE.Mesh }

/** One face of the choir. Each has a different brow, and a mouth that shows whether it is singing. */
export function sculptMask(kind: number): { shell: THREE.BufferGeometry; mouth: THREE.BufferGeometry } {
  const s = new Sculpt(), brow = [0.3, -0.25, 0.1, -0.45, 0.45, 0][kind % 6];
  s.lathe([[0, 0.23], [0.09, 0.21], [0.155, 0.13], [0.172, 0.02], [0.15, -0.11], [0.09, -0.21], [0, -0.25]], { c: PORCELAIN, c2: PORCELAIN2, sides: 12, from: Math.PI / 2, arc: Math.PI, scale: [1, 1, 0.55], smooth: true });
  s.tube([[-0.012, 0.09, -0.098], [0, -0.01, -0.125], [0.02, -0.03, -0.1]], 0.016, 0.013, { c: PORCELAIN, sides: 5 });
  s.both((k) => s.plate([[-0.045, 0], [0, -0.02], [0.05, 0.004], [0, 0.018]], 0.02, { c: 0x05060a, at: [k * 0.068, 0.045, -0.088], rot: [0, -k * 0.4, k * brow], scale: [k, 1, 1] })
    .tube([[k * 0.03, 0.1 + brow * -0.03, -0.1], [k * 0.075, 0.115 + brow * 0.05, -0.092], [k * 0.125, 0.1 + brow * 0.14, -0.06]], 0.008, 0.003, { c: 0x2a2c3a, sides: 4 }));
  if (kind % 3 === 0) s.tube([[0.07, 0.03, -0.095], [0.074, -0.05, -0.095], [0.066, -0.11, -0.08]], 0.007, 0.002, { c: ICE, glow: 0.6, sides: 4 });
  if (kind % 3 === 1) s.tube([[-0.09, 0.19, -0.05], [-0.05, 0.12, -0.092], [-0.08, 0.06, -0.09], [-0.05, -0.02, -0.102]], 0.005, 0.002, { c: 0x3c4458, sides: 4 });
  const m = new Sculpt().ball(0.045, { c: ICE, glow: 1.1, at: [0, -0.115, -0.082], scale: [0.8, 1.15, 0.4], detail: 1 });
  return { shell: s.build(), mouth: m.build() };
}

export function sculptShiora(rig: Rig, wear: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): ShioraLook {
  const b = rig.build, put = (bone: Bone, s: Sculpt) => wear(rig.bone[bone], s.build());

  // Short bell of white ruffles under the tailcoat; doll legs in black stockings.
  const skirt = new Sculpt();
  for (const [i, [r, y]] of ([[0.3, -0.27], [0.275, -0.19], [0.24, -0.11]] as const).entries()) {
    for (let k = 0; k < 22; k++) { const m = ((k + 0.5) / 22) * Math.PI * 2; skirt.box(0.095 + r * 0.03, 0.13, 0.02, { c: WHITE, c2: i === 0 ? 0x9fb8d8 : 0xb9c6da, at: [Math.sin(m) * r, y, Math.cos(m) * r * 0.9], rot: [0.42 * Math.cos(m), m + (k % 2 ? 0.34 : -0.34), -0.42 * Math.sin(m)], taper: [0.72, 1] }); }
  }
  skirt.lathe([[0.27, -0.2], [0.2, -0.07], [0.115, 0.04], [0.1, 0.12]], { c: BLACK, c2: BLACK2, sides: 16, scale: [1, 1, 0.88] });
  put('hips', skirt);
  for (const s of ['L', 'R'] as const) {
    put(`leg${s}`, new Sculpt().cone(0.052, 0.075, b.thigh, { c: BLACK, at: [0, -b.thigh / 2, 0], sides: 10, smooth: true }).cone(0.066, 0.068, 0.025, { c: WHITE, at: [0, -b.thigh * 0.52, 0], sides: 10 }));
    put(`shin${s}`, new Sculpt().ball(0.052, { c: PORCELAIN2, detail: 1 }).cone(0.034, 0.052, b.shin, { c: BLACK, at: [0, -b.shin / 2, 0], sides: 10, smooth: true }));
    put(`foot${s}`, new Sculpt().tube([[0, 0.03, 0.02], [0, 0.0, -0.07], [0, -0.028, -0.16]], 0.038, 0.014, { c: BLACK2, sides: 6 }).cone(0.007, 0.02, 0.085, { c: SILVER, at: [0, -0.02, 0.045], sides: 5 }).ring(0.036, 0.006, { c: ICE, glow: 0.4, at: [0, 0.05, 0.005], rot: [Math.PI / 2, 0, 0], sides: 10 }));
  }
  put('spine', new Sculpt().cone(0.098, 0.115, b.spine + 0.06, { c: BLACK, at: [0, b.spine / 2, 0], scale: [1, 1, 0.8], sides: 12 }).box(0.075, 0.2, 0.02, { c: WHITE, c2: SILVER2, at: [0, 0.1, -0.09] }));
  const chest = new Sculpt().box(0.215, b.chest * 0.82, 0.15, { c: BLACK, c2: BLACK2, at: [0, b.chest * 0.41, 0], taper: [1.24, 0.94] }).ball(0.095, { c: BLACK, at: [0, b.chest * 0.52, -0.045], scale: [1.25, 0.82, 0.75], smooth: true });
  // Lapels like folded wings, double row of ice buttons, a waterfall of white lace.
  chest.both((s) => chest.plate([[0.0, 0.0], [0.115, 0.17], [0.155, 0.3], [0.07, 0.345], [0.03, 0.25]], 0.018, { c: 0x24242f, c2: BLACK, at: [s * 0.012, 0.04, -0.122], rot: [-0.08, -s * 0.25, 0], scale: [s, 1, 1], bevel: 0.004 }));
  for (let i = 0; i < 3; i++) chest.both((s) => chest.ball(0.011, { c: ICE, glow: 0.6, at: [s * (0.055 + i * 0.008), 0.03 + i * 0.055, -0.115], detail: 0 }));
  for (let i = 0; i < 4; i++) chest.box(0.105 - i * 0.016, 0.06, 0.024, { c: WHITE, c2: 0xaebfd8, at: [0, b.chest * 0.86 - i * 0.05, -0.128 - i * 0.004], rot: [0.35, 0, i % 2 ? 0.12 : -0.12], taper: [0.7, 1] });
  chest.ball(0.02, { c: ICE, glow: 0.9, at: [0, b.chest * 0.88, -0.14], detail: 0 });
  put('chest', chest);
  put('neck', new Sculpt().cone(0.032, 0.03, 0.14, { c: PORCELAIN, at: [0, 0.03, 0.01], sides: 10, smooth: true })
    .lathe([[0.062, -0.03], [0.075, 0.03], [0.095, 0.085]], { c: BLACK, c2: 0x24242f, sides: 12, from: 0.75 + Math.PI, arc: Math.PI * 2 - 1.5 }));

  const head = new Sculpt()
    .ball(0.112, { c: PORCELAIN, at: [0, 0.15, 0.005], scale: [0.92, 1.05, 1.02], smooth: true, detail: 3 }).cone(0.028, 0.088, 0.115, { c: PORCELAIN, at: [0, 0.07, -0.024], scale: [1, 1, 0.94], sides: 12, smooth: true })
    .plate([[-0.014, 0], [0, -0.007], [0.014, 0], [0, 0.006]], 0.004, { c: 0x5b7fae, at: [0, 0.055, -0.115] }).tube([[0, 0.12, -0.112], [0, 0.092, -0.124], [0, 0.086, -0.112]], 0.007, 0.007, { c: PORCELAIN, sides: 5 });
  // Silver bob cut on a slant, like a dropped note.
  head.ball(0.128, { c: SILVER, c2: SILVER2, at: [0, 0.175, 0.026], scale: [1.02, 0.94, 1.02], detail: 2 });
  for (let i = 0; i < 17; i++) {
    const a = -2.05 + (i / 16) * 4.1, x = Math.sin(a), z = Math.cos(a), len = 0.2 + (x + 1) * 0.085;
    head.tube([[x * 0.1, 0.22, z * 0.1 + 0.02], [x * 0.142, 0.15, z * 0.135 + 0.018], [x * 0.128, 0.2 - len, z * 0.12 + 0.01], [x * 0.1, 0.17 - len, z * 0.1 - 0.01]], 0.034, 0.005, { c: SILVER, c2: SILVER2, sides: 5, steps: 8, flat: 0.45 });
  }
  for (const [x, dx, len] of [[-0.06, -0.05, 0.13], [-0.02, -0.035, 0.115], [0.02, -0.02, 0.085], [0.055, 0.04, 0.1], [0.08, 0.05, 0.17]]) head.tube([[x * 0.6, 0.272, -0.05], [x + dx * 0.4, 0.262, -0.122], [x + dx, 0.262 - len, -0.128]], 0.03, 0.003, { c: SILVER, c2: SILVER2, sides: 4, steps: 6, flat: 0.4 });
  // A small tilted hat with a black ribbon and one ice feather.
  head.cone(0.1, 0.1, 0.012, { c: BLACK, at: [0.055, 0.29, 0.0], rot: [0.12, 0, -0.32], sides: 14 }).cone(0.058, 0.066, 0.1, { c: BLACK, at: [0.074, 0.342, 0.004], rot: [0.12, 0, -0.32], sides: 12 }).cone(0.061, 0.061, 0.022, { c: ICE, glow: 0.35, at: [0.063, 0.305, 0.001], rot: [0.12, 0, -0.32], sides: 12 })
    .tube([[0.1, 0.32, 0.05], [0.19, 0.44, 0.1], [0.3, 0.45, 0.2]], 0.018, 0.002, { c: ICE, c2: 0x4a78b0, glow: 0.4, sides: 4, flat: 0.3 });
  put('head', head);
  const lids = put('head', new Sculpt().tube([[-0.066, 0.142, -0.1], [-0.044, 0.133, -0.112], [-0.022, 0.139, -0.116]], 0.004, 0.003, { c: 0x2a3348, sides: 4 }).tube([[0.066, 0.142, -0.1], [0.044, 0.133, -0.112], [0.022, 0.139, -0.116]], 0.004, 0.003, { c: 0x2a3348, sides: 4 }));
  const eyes = put('head', new Sculpt().ball(0.015, { c: ICE, glow: 1.3, at: [-0.044, 0.14, -0.108], scale: [1.3, 0.8, 0.5], detail: 1 }).ball(0.015, { c: ICE, glow: 1.3, at: [0.044, 0.14, -0.108], scale: [1.3, 0.8, 0.5], detail: 1 }));
  eyes.visible = false;
  // Cracks that let the cold out, from phase two.
  const cracks = put('head', new Sculpt().tube([[0.05, 0.12, -0.112], [0.062, 0.09, -0.104], [0.05, 0.06, -0.1], [0.058, 0.035, -0.085]], 0.004, 0.002, { c: ICE, glow: 1.2, sides: 4 }).tube([[0.062, 0.09, -0.105], [0.082, 0.082, -0.085]], 0.003, 0.001, { c: ICE, glow: 1.2, sides: 4 }).tube([[-0.03, 0.21, -0.1], [-0.05, 0.17, -0.106], [-0.035, 0.15, -0.113]], 0.004, 0.002, { c: ICE, glow: 1.2, sides: 4 }));
  cracks.visible = false;

  // Organ pipes stand behind her shoulders like a collar of ice.
  const organ = new Sculpt();
  for (let i = 0; i < 13; i++) {
    const t = (i - 6) / 6, h = 0.62 + (1 - Math.abs(t)) * 0.12 + Math.abs(t) * 0.55, a = t * 0.95, r = 0.027 - Math.abs(t) * 0.003, x = Math.sin(a) * 0.28, y = 0.12 + Math.cos(a) * 0.06, m = h / 2;
    organ.cone(r * 0.6, r, h, { c: SILVER, c2: 0x5a7fb2, at: [x + Math.sin(a) * m, y + Math.cos(a) * m, 0.2], rot: [-0.1, 0, -a], sides: 7 }).cone(r * 0.8, r * 0.8, 0.012, { c: ICE, glow: 1, at: [x + Math.sin(a) * h, y + Math.cos(a) * h, 0.2 - h * 0.05], rot: [-0.1, 0, -a], sides: 7 });
  }
  organ.tube([[-0.36, 0.2, 0.17], [-0.2, 0.12, 0.17], [0, 0.1, 0.165], [0.2, 0.12, 0.17], [0.36, 0.2, 0.17]], 0.02, 0.02, { c: GILT, sides: 5 });
  const pipes = wear(rig.bone.chest, organ.build());

  for (const [s, k] of [['L', -1], ['R', 1]] as const) {
    put(`arm${s}`, new Sculpt().cone(0.042, 0.05, b.arm, { c: BLACK, at: [0, -b.arm / 2, 0], sides: 9 }).ball(0.072, { c: BLACK, at: [0, 0.005, 0], scale: [1, 0.9, 1], detail: 1 }).ring(0.062, 0.009, { c: GILT, at: [0, -0.04, 0], rot: [Math.PI / 2, 0, 0], sides: 10 }));
    put(`fore${s}`, new Sculpt().ball(0.043, { c: BLACK2, detail: 1 }).cone(0.05, 0.04, b.fore * 0.8, { c: BLACK, at: [0, -b.fore * 0.4, 0], sides: 9 }).cone(0.066, 0.05, 0.06, { c: WHITE, c2: 0xaebfd8, at: [0, -b.fore * 0.82, 0], sides: 9 }));
    const h = new Sculpt(); hand(h, k, WHITE, { size: 0.84, open: k < 0 }); put(`hand${s}`, h);
  }
  const grip = new THREE.Group(); grip.position.set(0, -0.07, -0.01); rig.bone.handR.add(grip);
  wear(grip, new Sculpt().cone(0.014, 0.002, 1.15, { c: ICE, c2: 0xd8f6ff, glow: 0.6, at: [0, 0, -0.66], rot: [-Math.PI / 2, 0, 0], sides: 5 }).ball(0.026, { c: GILT, at: [0, 0, 0.07], detail: 1 }).cone(0.012, 0.015, 0.16, { c: BLACK2, at: [0, 0, -0.01], rot: [-Math.PI / 2, 0, 0], sides: 6 })
    .ring(0.042, 0.005, { c: GILT, at: [0, 0, -0.085], sides: 12 }).tube([[0.04, 0, -0.085], [0.055, -0.045, -0.02], [0.01, -0.04, 0.06]], 0.005, 0.004, { c: GILT, sides: 4 }).build());
  const tip = new THREE.Object3D(); tip.position.set(0, 0, -1.22); grip.add(tip);

  const masks = Array.from({ length: 6 }, (_, i) => { const { shell, mouth } = sculptMask(i), g = new THREE.Group(); wear(g, shell); return { mesh: g, mouth: wear(g, mouth) }; });
  return { eyes, lids, pipes, grip, tip, masks, cracks };
}
