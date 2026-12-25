import * as THREE from 'three';
import type { Bone, Rig } from '../kit/rig';
import { Sculpt } from '../kit/sculpt';
import { features, hand, skull, torso } from '../kit/figure';

const INK = 0x15121a, INK2 = 0x0a080d, BONE = 0xe9e2d2, WRAP = 0xcfc4ae, RED = 0xff2e3c, CORD = 0x9c1426, STEEL = 0xb9bcc8, SKIN = 0xc9b8ae;

const maskHalf = (side: 1 | -1, broken: boolean) => {
  const s = new Sculpt();
  // A smooth, narrow face with no mouth.
  const shell: [number, number][] = [[0, -0.135], [0.03, -0.12], [0.068, -0.05], [0.088, 0.03], [0.09, 0.09], [0.07, 0.15], [0, 0.175]];
  const pts = broken ? [[0, -0.05], [0.04, -0.02], [0.05, 0.03], [0.09, 0.06], [0.09, 0.09], [0.07, 0.15], [0, 0.175]] as [number, number][] : shell;
  s.plate(pts.map(([x, y]) => [x * side, y]), 0.012, { c: BONE, c2: 0xbdb3a4, bevel: 0.008, rot: [0, -side * 0.34, 0], at: [0, 0, 0] });
  return s;
};

export interface KagerouLook { maskL: THREE.Mesh; maskR: THREE.Mesh; eyes: THREE.Mesh; grip: THREE.Object3D; tip: THREE.Object3D; sheath: THREE.Mesh; blades: THREE.Mesh[] }

export function sculptKagerou(rig: Rig, wear: (parent: THREE.Object3D, g: THREE.BufferGeometry) => THREE.Mesh): KagerouLook {
  const b = rig.build, put = (bone: Bone, s: Sculpt) => wear(rig.bone[bone], s.build());

  put('hips', new Sculpt()
    .lathe([[0.155, -0.2], [0.15, -0.1], [0.115, 0.02], [0.1, 0.1]], { c: INK, c2: INK2, scale: [1, 1, 0.8], sides: 12 })
    .cone(0.122, 0.112, 0.1, { c: CORD, c2: 0x5e0c18, at: [0, 0.05, 0], scale: [1, 1, 0.82], sides: 12 })
    .ring(0.12, 0.012, { c: BONE, at: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.84, 1] })
    .tube([[0.03, 0.05, -0.1], [0.07, -0.04, -0.14], [0.06, -0.2, -0.13]], 0.014, 0.006, { c: BONE })
    .tube([[0.02, 0.05, -0.1], [-0.02, -0.06, -0.14], [0, -0.26, -0.13]], 0.014, 0.006, { c: BONE })
    .ball(0.032, { c: CORD, at: [0.03, 0.05, -0.108], detail: 1 }));
  for (const s of ['L', 'R'] as const) {
    // Wide hakama legs give the lower half its weight.
    put(`leg${s}`, new Sculpt().cone(0.165, 0.1, b.thigh + 0.06, { c: INK, c2: 0x1d1822, at: [0, -b.thigh / 2, 0], scale: [1, 1, 0.92], sides: 7 })
      .box(0.012, b.thigh * 0.95, 0.012, { c: CORD, at: [0, -b.thigh / 2, -0.142], rot: [-0.13, 0, 0] }));
    put(`shin${s}`, new Sculpt().cone(0.2, 0.15, b.shin * 0.78, { c: 0x1d1822, c2: INK2, at: [0, -b.shin * 0.37, 0.02], sides: 7 })
      .cone(0.05, 0.06, b.shin * 0.4, { c: WRAP, at: [0, -b.shin * 0.8, 0], sides: 6 }));
    put(`foot${s}`, new Sculpt().box(0.085, 0.05, 0.2, { c: WRAP, at: [0, 0.0, -0.05], taper: [0.8, 0.7] }).box(0.1, 0.025, 0.24, { c: 0x3a2418, at: [0, -0.03, -0.05] })
      .tube([[-0.04, 0.02, 0], [0, 0.035, -0.08], [0.04, 0.02, 0]], 0.01, 0.01, { c: CORD, sides: 4 }));
  }
  const wraps = new Sculpt().cone(0.112, 0.127, b.spine + 0.08, { c: WRAP, c2: 0xa99d88, at: [0, b.spine / 2, 0], scale: [1, 1, 0.68], sides: 16, smooth: true });
  for (let i = 0; i < 4; i++) wraps.ring(0.118 + i * 0.003, 0.007, { c: 0x8d8270, at: [0, 0.01 + i * 0.055, 0], rot: [Math.PI / 2, (i % 2 ? 1 : -1) * 0.1, 0], scale: [1, 0.69, 1.4] });
  put('spine', wraps);

  const chest = new Sculpt();
  torso(chest, b.chest, 0.168, 0.1, SKIN, WRAP);
  chest
    // Prayer cord across the chest, one bead for every name he can still remember.
    .tube([[0.17, b.chest * 0.8, -0.06], [0.05, 0.16, -0.115], [-0.13, 0.02, -0.085]], 0.012, 0.012, { c: CORD });
  for (let i = 0; i < 5; i++) chest.ring(0.147 + i * 0.006, 0.007, { c: 0x9d917d, at: [0, 0.02 + i * 0.045, 0], rot: [Math.PI / 2, (i % 2 ? 1 : -1) * 0.14, 0], scale: [1, 0.62, 1.4] });
  // Haori collar: heavy crimson bands, one slipping from the shoulder.
  chest.tube([[-0.18, b.chest * 0.9, 0.05], [-0.15, b.chest * 0.82, -0.1], [-0.1, 0.12, -0.125], [-0.13, -0.08, -0.12]], 0.03, 0.026, { c: CORD, c2: 0x570a16, flat: 0.5, sides: 6 })
    .tube([[0.24, b.chest * 0.62, 0.05], [0.24, b.chest * 0.5, -0.09], [0.17, 0.06, -0.115], [0.15, -0.08, -0.12]], 0.03, 0.026, { c: CORD, c2: 0x570a16, flat: 0.5, sides: 6 });
  put('chest', chest);
  put('neck', new Sculpt().cone(0.05, 0.045, 0.14, { c: SKIN, at: [0, 0.03, 0.01], sides: 8, smooth: true }).cone(0.056, 0.054, 0.035, { c: WRAP, at: [0, 0.02, 0.01], sides: 8 }));

  const head = new Sculpt();
  skull(head, 1.12, 0xcdb5aa);
  // Under the mask: a tired young face, and a burn where the mask was welded on.
  features(head, 1.12, { brow: 0x1b161f, lash: 0x120d14, white: 0x1a0a10, iris: 0xff1524, irisGlow: 0.9, mouth: 0x6a2430 });
  head.tube([[0.02, 0.24, -0.115], [0.048, 0.18, -0.12], [0.036, 0.13, -0.124], [0.062, 0.08, -0.108], [0.05, 0.02, -0.092]], 0.006, 0.003, { c: 0x7a1020, glow: 0.4, sides: 4, flat: 0.5 });
  // A wild black mane swept back, with one white lock.
  const R = (i: number, k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  for (let i = 0; i < 40; i++) {
    const row = i % 4, a = -1.5 + (Math.floor(i / 4) / 9) * 3 + row * 0.08, x = Math.sin(a), z = Math.cos(a), h = 0.12 + row * 0.045, r = 0.1 - row * 0.016, l = 0.24 + R(i, 2) * 0.2;
    head.tube([[x * r, h, z * r], [x * (r + 0.035) + (R(i, 5) - 0.5) * 0.03, h + 0.05 + row * 0.02, z * (r + 0.03) + l * 0.35], [x * (r + 0.07), h - 0.02 + row * 0.035 - R(i, 4) * 0.06, z * r + l]], 0.046, 0.002, { c: i === 14 || i === 15 ? BONE : 0x1b161f, c2: 0x0b090e, sides: 4, steps: 5, flat: 0.55 });
  }
  // Heavy fringe swept to one side, leaving the burning eye bare.
  for (const [x, dx, len, w] of [[-0.075, -0.05, 0.2, 0.034], [-0.05, -0.035, 0.17, 0.038], [-0.02, -0.03, 0.13, 0.036], [0.015, 0.035, 0.075, 0.034], [0.055, 0.06, 0.1, 0.034], [0.085, 0.05, 0.2, 0.03]]) {
    head.tube([[x * 0.75, 0.25, -0.05], [x + dx * 0.5, 0.262, -0.13], [x + dx, 0.25 - len, -0.142]], w, 0.002, { c: 0x1b161f, c2: 0x0b090e, sides: 4, steps: 6, flat: 0.4 });
  }
  head.ring(0.04, 0.014, { c: CORD, at: [0, 0.23, 0.13], rot: [0.5, 0, 0], sides: 8 });
  put('head', head);

  const face = new THREE.Group(); face.position.set(0, 0.135, -0.122); rig.bone.head.add(face);
  const left = maskHalf(-1, false), right = maskHalf(1, false);
  for (const [s, side] of [[left, -1], [right, 1]] as const) {
    s.plate([[-0.032, 0.004], [0.028, -0.008], [0.034, 0.008], [-0.01, 0.018]], 0.004, { c: 0x050308, at: [0.044 * side, 0.032, -0.014], rot: [0, -side * 0.34, side * 0.2], scale: [side, 1, 1] });
    s.box(0.007, 0.1, 0.004, { c: CORD, at: [0.047 * side, -0.035, -0.012], rot: [0.05, -side * 0.34, side * 0.08], taper: [1, 1] });
  }
  // The crack burns.
  const crack: [number, number, number][] = [[0.05, 0.04, -0.02], [0.036, 0.075, -0.022], [0.056, 0.105, -0.012], [0.04, 0.15, -0.006]];
  right.tube(crack, 0.0035, 0.002, { c: 0xff1a2a, glow: 1.2, sides: 4, steps: 8 }).tube([[0.036, 0.075, -0.022], [0.012, 0.09, -0.026], [0.004, 0.12, -0.02]], 0.0026, 0.0014, { c: 0xff1a2a, glow: 1.2, sides: 4 })
    .tube([[0.05, 0.02, -0.022], [0.06, -0.02, -0.016], [0.045, -0.06, -0.02]], 0.0028, 0.0014, { c: 0xff1a2a, glow: 1.2, sides: 4 });
  const maskL = wear(face, left.build()), maskR = wear(face, right.build());
  const eyes = wear(face, new Sculpt().ball(0.0105, { c: 0xff1524, glow: 1.6, at: [0.042, 0.033, -0.022], scale: [1.5, 0.8, 0.6], detail: 1 }).ball(0.0085, { c: 0xff1524, glow: 1.0, at: [-0.042, 0.033, -0.022], scale: [1.3, 0.6, 0.6], detail: 1 }).build());

  // Left arm in a wide sleeve, right arm bare and bandaged.
  put('armL', new Sculpt().cone(0.1, 0.062, b.arm + 0.05, { c: CORD, c2: 0x570a16, at: [0, -b.arm / 2 + 0.02, 0], sides: 7 }).ball(0.075, { c: CORD, at: [0, 0.0, 0], detail: 1 }));
  put('foreL', new Sculpt().cone(0.165, 0.095, b.fore * 0.86, { c: 0x7a1020, c2: 0x2c060d, at: [0.015, -b.fore * 0.38, 0.03], sides: 7, open: true }).cone(0.03, 0.036, b.fore, { c: WRAP, at: [0, -b.fore / 2, 0], sides: 6 }));
  put('armR', new Sculpt().cone(0.043, 0.055, b.arm, { c: SKIN, at: [0, -b.arm / 2, 0], sides: 8, smooth: true }).ball(0.058, { c: SKIN, at: [0, 0, 0], smooth: true }).ring(0.05, 0.01, { c: CORD, at: [0, -0.1, 0], rot: [Math.PI / 2, 0, 0], sides: 10 }));
  const fore = new Sculpt().cone(0.034, 0.044, b.fore, { c: WRAP, at: [0, -b.fore / 2, 0], sides: 8 });
  for (let i = 0; i < 5; i++) fore.ring(0.042 - i * 0.002, 0.007, { c: 0x9d917d, at: [0, -0.04 - i * 0.05, 0], rot: [Math.PI / 2 + 0.25, 0, 0], sides: 8 });
  put('foreR', fore.tube([[0.02, -b.fore * 0.6, 0.03], [0.05, -b.fore * 0.85, 0.1], [0.03, -b.fore * 1.15, 0.13]], 0.012, 0.003, { c: WRAP, sides: 4 }));
  const hl = new Sculpt(), hr = new Sculpt();
  hand(hl, -1, SKIN); hand(hr, 1, WRAP); put('handL', hl); put('handR', hr);

  const grip = new THREE.Group(); grip.position.set(0, -0.075, -0.012); rig.bone.handR.add(grip);
  wear(grip, new Sculpt()
    .blade(1.42, 0.062, { c: STEEL, c2: 0x6d7080, curve: 0.17, edge: 0xffe9e6, edgeGlow: 0.55, at: [0, -0.012, -0.05] })
    .cone(0.055, 0.055, 0.014, { c: 0x2a2024, at: [0, 0, -0.045], rot: [Math.PI / 2, 0, 0], sides: 6 }).ring(0.05, 0.006, { c: RED, glow: 0.8, at: [0, 0, -0.045], sides: 6 })
    .cone(0.018, 0.018, 0.34, { c: INK, at: [0, 0, 0.13], rot: [Math.PI / 2, 0, 0], sides: 6 })
    .tube([[0, 0, 0.3], [0.03, -0.08, 0.34], [0.0, -0.2, 0.33]], 0.009, 0.004, { c: CORD, sides: 4 }).build());
  const tip = new THREE.Object3D(); tip.position.set(0, 0.17, -1.46); grip.add(tip);
  const sheath = wear(rig.bone.hips, new Sculpt().tube([[-0.13, 0.06, -0.24], [-0.17, 0, 0.3], [-0.2, 0.05, 1.0]], 0.03, 0.022, { c: 0x2b0a10, c2: INK2, flat: 0.6, sides: 6 }).ring(0.03, 0.008, { c: BONE, at: [-0.143, 0.045, -0.14], sides: 8 }).build());

  // Six swords taken from six masters. No two are the same length.
  const blades = [1.12, 1.3, 0.98, 1.22, 1.06, 1.36].map((l, i) => {
    const s = new Sculpt().blade(l, 0.075 + (i % 3) * 0.012, { c: 0x8f93a6, c2: 0x3b3d4c, curve: i % 2 ? 0.12 : 0.03, edge: RED, edgeGlow: 0.8, at: [0, -0.01, 0] })
      .cone(0.022, 0.016, 0.16, { c: 0x2a2024, at: [0, 0, 0.09], rot: [Math.PI / 2, 0, 0], sides: 5 }).box(0.1, 0.03, 0.018, { c: 0x4a3038, at: [0, 0.01, 0.01] });
    if (i % 2) s.tube([[0, 0, 0.16], [0.04, -0.06, 0.24], [-0.02, -0.1, 0.36]], 0.01, 0.003, { c: CORD, sides: 4 });
    const m = wear(new THREE.Group(), s.build());
    m.removeFromParent();
    return m;
  });
  return { maskL, maskR, eyes, grip, tip, sheath, blades };
}
