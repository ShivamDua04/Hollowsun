import * as THREE from 'three';
import type { Bone, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';
import { features, hand, skull, torso } from '../kit/figure';

const SILK = 0xe6ecf6, SILK2 = 0x8fa3cc, NIGHT = 0x1a2350, NIGHT2 = 0x0b0f28, GOLD = 0xc9a04a, SKIN = 0xdfe4f2, BOLT = 0x4aa4ff, HAIR = 0x10142c, LACQUER = 0x1c1220;
type V3 = [number, number, number];

export interface RaijunaLook {
  hood: THREE.Mesh; horns: THREE.Mesh; eyes: THREE.Mesh; halo: THREE.Group; drums: THREE.Group[]; skins: THREE.Mesh[]; spear: THREE.Group; spearTip: THREE.Object3D; spearButt: THREE.Object3D;
}

/** Zigzag strip used for blades and ornaments. */
function bolt(s: Sculpt, from: V3, len: number, w: number, c: number, glow: number, rot: V3 = [0, 0, 0]) {
  s.plate([[-w * 0.5, 0], [w * 0.5, 0], [w * 0.2, len * 0.36], [w * 0.95, len * 0.32], [w * 0.1, len], [w * 0.05, len * 0.56], [-w * 0.75, len * 0.6]], w * 0.18, { c, glow, at: from, rot });
}

export function sculptSpear(): Sculpt {
  const s = new Sculpt().cone(0.017, 0.02, 2.1, { c: 0xf0ecff, c2: 0x7888c0, at: [0, 0, 0], sides: 6 });
  bolt(s, [0, 1.0, 0], 0.78, 0.13, BOLT, 1.1);
  s.cone(0.05, 0.02, 0.09, { c: GOLD, at: [0, 1.03, 0], sides: 6 }).ring(0.045, 0.012, { c: GOLD, at: [0, 0.94, 0], rot: [Math.PI / 2, 0, 0], sides: 8 })
    .cone(0.004, 0.028, 0.2, { c: BOLT, glow: 0.7, at: [0, -1.14, 0], sides: 4 });
  for (const k of [0, 1, 2]) s.tube([[0, 0.93, 0], [0.06 * Math.cos(k * 2.1), 0.82, 0.06 * Math.sin(k * 2.1)], [0.05 * Math.cos(k * 2.1 + 0.4), 0.62, 0.05 * Math.sin(k * 2.1 + 0.4)]], 0.01, 0.012, { c: 0xb03048, sides: 4 });
  return s;
}

export function sculptRaijuna(rig: Rig, wear: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): RaijunaLook {
  const b = rig.build, put = (bone: Bone, s: Sculpt) => wear(rig.bone[bone], s.build());

  // One long column of silk that thins out to nothing: she has no feet, and does not miss them.
  const skirt = new Sculpt().lathe([[0.004, -1.32], [0.05, -1.12], [0.11, -0.8], [0.18, -0.42], [0.185, -0.18], [0.135, 0.02], [0.115, 0.12]], { c: SILK, c2: 0x4a5fa8, scale: [1, 1, 0.84], sides: 14 });
  for (const [i, a] of [-0.6, -0.3, 0, 0.3, 0.6].entries()) skirt.tube([[Math.sin(a) * 0.17, -0.1, -Math.cos(a) * 0.15], [Math.sin(a) * 0.2, -0.45, -Math.cos(a) * 0.165], [Math.sin(a) * 0.09, -1.0, -Math.cos(a) * 0.075]], 0.006, 0.003, { c: i % 2 ? GOLD : SILK2, sides: 4 });
  put('hips', skirt);
  const obi = new Sculpt().cone(0.142, 0.135, 0.23, { c: NIGHT, c2: NIGHT2, at: [0, 0.13, 0], scale: [1, 1, 0.8], sides: 14 }).cone(0.146, 0.144, 0.035, { c: GOLD, at: [0, 0.13, 0], scale: [1, 1, 0.8], sides: 14 });
  obi.ball(0.032, { c: BOLT, glow: 0.9, at: [0, 0.13, -0.122], detail: 1 });
  // Great bow at the back, stiff as a pair of wings.
  obi.both((s) => obi.plate([[0, 0.02], [0.2, 0.17], [0.34, 0.12], [0.31, -0.1], [0.16, -0.14], [0, -0.03]], 0.05, { c: NIGHT, c2: NIGHT2, at: [0, 0.16, 0.16], rot: [0.1, s * -0.35, 0], scale: [s, 1, 1], bevel: 0.012 })
    .plate([[0, 0], [0.09, -0.04], [0.17, -0.46], [0.05, -0.42]], 0.03, { c: NIGHT, c2: 0x3d56b8, at: [0, 0.14, 0.17], rot: [0.12, 0, s * 0.1], scale: [s, 1, 1] })).ball(0.055, { c: NIGHT, at: [0, 0.16, 0.18], detail: 1 });
  put('spine', obi);
  const chest = new Sculpt(); torso(chest, b.chest, 0.14, 0.088, SILK, SILK2, 0.066);
  // Layered collars crossing at the breast, darker towards the skin.
  for (const [i, c] of [SILK, 0x6d86d8, NIGHT].entries()) chest.both((s) => chest.tube([[s * (0.115 - i * 0.02), b.chest * 0.98, 0.05], [s * (0.1 - i * 0.018), b.chest * 0.86, -0.07 - i * 0.002], [s * -0.025, 0.09 + i * 0.03, -0.128 + i * 0.006]], 0.03, 0.022, { c, flat: 0.45, sides: 6 }));
  put('chest', chest);
  put('neck', new Sculpt().cone(0.038, 0.034, 0.14, { c: SKIN, at: [0, 0.03, 0.01], sides: 10, smooth: true }));

  const head = new Sculpt(); skull(head, 1.1, SKIN);
  features(head, 1.1, { brow: HAIR, lash: HAIR, white: 0xf6f8ff, iris: BOLT, irisGlow: 1, mouth: 0xa0304a, slant: 0.1 });
  head.ball(0.118, { c: HAIR, at: [0, 0.165, 0.022], scale: [1, 0.96, 1.02] });
  head.both((s) => head.tube([[s * 0.05, 0.235, -0.08], [s * 0.1, 0.17, -0.1], [s * 0.098, 0.0, -0.085], [s * 0.08, -0.2, -0.1]], 0.024, 0.012, { c: HAIR, flat: 0.4, sides: 5 }));
  put('head', head);
  // The bridal hood: a deep white cowl that hides everything but the veil.
  const open = 0.78, cowl = { sides: 22, from: Math.PI + open, arc: Math.PI * 2 - open * 2 };
  const hood = wear(rig.bone.head, new Sculpt()
    .lathe([[0.004, 0.395], [0.09, 0.375], [0.165, 0.31], [0.205, 0.2], [0.212, 0.08], [0.225, -0.04], [0.275, -0.17]], { c: SILK, c2: SILK2, scale: [0.96, 1, 1.08], at: [0, 0, 0.02], ...cowl })
    .lathe([[0.27, -0.16], [0.288, -0.185], [0.272, -0.19]], { c: GOLD, scale: [0.96, 1, 1.08], at: [0, 0, 0.02], ...cowl })
    .tube([[-0.2, -0.17, -0.19], [-0.165, 0.0, -0.165], [-0.15, 0.2, -0.16], [-0.075, 0.345, -0.12], [0, 0.4, -0.05], [0.075, 0.345, -0.12], [0.15, 0.2, -0.16], [0.165, 0.0, -0.165], [0.2, -0.17, -0.19]], 0.024, 0.024, { c: SILK, c2: SILK2, sides: 6, steps: 30, flat: 0.7 }).build());
  const horns = wear(rig.bone.head, new Sculpt().tube([[-0.07, 0.25, -0.06], [-0.15, 0.4, -0.1], [-0.12, 0.6, -0.02]], 0.03, 0.003, { c: BOLT, c2: 0x27408c, glow: 0.7, sides: 5 }).tube([[0.07, 0.25, -0.06], [0.15, 0.4, -0.1], [0.12, 0.6, -0.02]], 0.03, 0.003, { c: BOLT, c2: 0x27408c, glow: 0.7, sides: 5 }).build());
  horns.visible = false;
  const eyes = wear(rig.bone.head, new Sculpt().ball(0.016, { c: 0x5ab0ff, glow: 1.5, at: [-0.044, 0.125, -0.2], scale: [1.5, 0.5, 0.5], rot: [0, 0, -0.18], detail: 1 }).ball(0.016, { c: 0x5ab0ff, glow: 1.5, at: [0.044, 0.125, -0.2], scale: [1.5, 0.5, 0.5], rot: [0, 0, 0.18], detail: 1 }).build());

  for (const [s, k] of [['L', -1], ['R', 1]] as const) {
    put(`arm${s}`, new Sculpt().cone(0.085, 0.066, b.arm + 0.04, { c: SILK, c2: SILK2, at: [0, -b.arm / 2 + 0.01, 0], sides: 8 }).ball(0.07, { c: SILK, detail: 1 }));
    put(`fore${s}`, new Sculpt().cone(0.12, 0.078, b.fore * 0.84, { c: SILK, c2: SILK2, at: [0, -b.fore * 0.38, 0.015], sides: 8, open: true }).cone(0.125, 0.122, 0.02, { c: NIGHT, at: [0, -b.fore * 0.8, 0.015], sides: 8, open: true }).cone(0.024, 0.03, b.fore, { c: SKIN, at: [0, -b.fore / 2, 0], sides: 8, smooth: true }));
    const h = new Sculpt(); hand(h, k, SKIN, { size: 0.86, open: true, c2: 0x6f8ad8 }); put(`hand${s}`, h);
  }

  // Halo of eight thunder drums on a ring of black lacquer.
  const halo = new THREE.Group();
  const frame = new Sculpt().ring(1.02, 0.026, { c: LACQUER, sides: 48 }).ring(0.93, 0.008, { c: GOLD, sides: 48 }).ring(1.11, 0.008, { c: GOLD, sides: 48 });
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; bolt(frame, [Math.sin(a) * 1.06, Math.cos(a) * 1.06, 0], 0.42, 0.1, BOLT, 0.7, [0, 0, -a]); frame.ball(0.045, { c: GOLD, at: [Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0], detail: 1 }); }
  wear(halo, frame.build());
  const drums: THREE.Group[] = [], skins: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, d = new THREE.Group(), s = new Sculpt().lathe([[0.15, -0.09], [0.185, -0.05], [0.195, 0], [0.185, 0.05], [0.15, 0.09]], { c: 0x7c1626, c2: 0x3b0a14, rot: [Math.PI / 2, 0, 0], sides: 14 });
    for (const z of [-0.085, 0.085]) s.ring(0.157, 0.016, { c: GOLD, at: [0, 0, z], sides: 14 });
    s.cone(0.15, 0.15, 0.17, { c: 0xe8e0cc, rot: [Math.PI / 2, 0, 0], sides: 14 });
    wear(d, s.build());
    const mark = new Sculpt();
    for (const z of [-0.092, 0.092]) for (let k = 0; k < 3; k++) { const q = (k / 3) * Math.PI * 2; mark.tube([[Math.cos(q) * 0.03, Math.sin(q) * 0.03, z], [Math.cos(q + 0.8) * 0.085, Math.sin(q + 0.8) * 0.085, z], [Math.cos(q + 1.9) * 0.115, Math.sin(q + 1.9) * 0.115, z]], 0.022, 0.003, { c: BOLT, glow: 0.9, sides: 4, flat: 0.4 }); }
    skins.push(wear(d, mark.build()));
    d.position.set(Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0); halo.add(d); drums.push(d);
  }

  const spear = new THREE.Group(); wear(spear, sculptSpear().build());
  const spearTip = new THREE.Object3D(); spearTip.position.y = 1.78; const spearButt = new THREE.Object3D(); spearButt.position.y = 0.5; spear.add(spearTip, spearButt);
  return { hood, horns, eyes, halo, drums, skins, spear, spearTip, spearButt };
}
