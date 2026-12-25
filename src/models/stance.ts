import type { WeaponClass } from '../core/contract';
import { at, Clip, type Key } from './clip';

export type Style = WeaponClass | 'unarmed' | 'block';

/** How each weapon is carried: relaxed, ready to fight, running and sprinting. Only the arms are listed. */
export interface Stance { idle: Clip; ready: Clip; run: Clip; sprint: Clip; twoHanded: boolean }
const arms = (k: Omit<Key, 't'>) => new Clip({ dur: 1, keys: [{ t: 0, elR: 0, elL: 0, grip: 0, gripAt: 0.2, slide: 0, fR: 'grip', fL: 'relax', ...k }] });

const DOWN_L = at(-0.27, -0.545, -0.045, [0.12, -0.1, -1], [0.1, -1, 0.05]), DOWN_R = at(0.27, -0.545, -0.045, [-0.12, -0.1, -1], [-0.1, -1, 0.05]);
/** Arms swept back, the way fast people run in ink drawings. */
const BACK_L = at(-0.36, -0.36, 0.33, [-0.2, -0.75, 0.3], [-0.25, -0.25, 1]), BACK_R = at(0.36, -0.36, 0.33, [0.2, -0.75, 0.3], [0.25, -0.25, 1]);
const PUMP_L = at(-0.25, -0.33, -0.16, [0.25, 0.9, -0.3], [0.2, 0.2, -1]), PUMP_R = at(0.25, -0.33, -0.16, [-0.25, 0.9, -0.3], [-0.2, 0.2, -1]);
const TRAIL = at(0.37, -0.42, 0.25, [0.28, -0.12, 0.95], [0.1, -1, -0.1]);

const make = (idle: Omit<Key, 't'>, ready: Omit<Key, 't'>, run: Omit<Key, 't'>, sprint: Omit<Key, 't'>, twoHanded = false): Stance => ({ idle: arms(idle), ready: arms(ready), run: arms(run), sprint: arms(sprint), twoHanded });

export const STANCES: Record<Style, Stance> = {
  unarmed: make(
    { R: DOWN_R, L: DOWN_L, fR: 'relax' },
    { R: at(0.21, -0.2, -0.32, [-0.35, 0.9, 0.1], [-0.1, 0.3, -1]), L: at(-0.17, -0.14, -0.4, [0.35, 0.9, 0.1], [0.1, 0.3, -1]), fR: 'claw', fL: 'claw' },
    { R: PUMP_R, L: PUMP_L, fR: 'relax' },
    { R: BACK_R, L: BACK_L, fR: 'claw', fL: 'claw' }),
  block: make(
    { R: at(0.23, -0.28, -0.29, [-0.95, 0.15, -0.1], [0, 0.35, -1]), L: DOWN_L, fR: 'open', elR: 0.1 },
    { R: at(0.23, -0.28, -0.29, [-0.95, 0.15, -0.1], [0, 0.35, -1]), L: DOWN_L, fR: 'open' },
    { R: at(0.25, -0.29, -0.27, [-0.95, 0.15, -0.1], [0, 0.35, -1]), L: PUMP_L, fR: 'open' },
    { R: at(0.27, -0.3, -0.24, [-0.95, 0.15, -0.1], [0, 0.35, -1]), L: BACK_L, fR: 'open' }),
  katana: make(
    { R: at(0.29, -0.52, -0.09, [0.2, -0.42, -0.88], [0, -0.9, 0.42]), L: DOWN_L },
    { R: at(0.13, -0.33, -0.33, [-0.13, 0.66, -0.74], [0, -0.74, -0.66]), L: DOWN_L, grip: 1, gripAt: 0.2, fL: 'grip' },
    { R: at(0.33, -0.44, 0.08, [0.3, -0.18, 0.93], [0.1, -1, -0.1]), L: PUMP_L },
    { R: TRAIL, L: BACK_L }),
  greatsword: make(
    { R: at(0.2, -0.16, -0.22, [0.16, 0.5, 0.86], [0, 0.86, -0.5]), L: DOWN_L, elR: 0.25 },
    { R: at(0.26, -0.14, -0.14, [0.1, 0.84, 0.52], [-0.1, 0.52, -0.84]), L: DOWN_L, grip: 1, gripAt: 0.28, fL: 'grip', elR: 0.4 },
    { R: at(0.22, -0.13, -0.2, [0.2, 0.42, 0.9], [0, 0.9, -0.42]), L: PUMP_L, elR: 0.3 },
    { R: at(0.36, -0.44, 0.16, [0.3, -0.2, 0.93], [0.1, -1, -0.15]), L: BACK_L }, true),
  twin: make(
    { R: at(0.29, -0.52, -0.09, [0.3, -0.35, -0.88], [0, -0.9, 0.42]), L: at(-0.29, -0.52, -0.09, [-0.3, -0.35, -0.88], [0, -0.9, 0.42]), fL: 'grip' },
    { R: at(0.24, -0.33, -0.2, [-0.3, 0.42, -0.86], [0, -0.9, -0.42]), L: at(-0.17, -0.1, -0.4, [0.8, 0.5, -0.25], [0.3, 0.2, -0.95]), fL: 'grip' },
    { R: at(0.33, -0.42, 0.12, [0.3, -0.2, 0.92], [0, -1, -0.1]), L: at(-0.33, -0.42, 0.12, [-0.3, -0.2, 0.92], [0, -1, -0.1]), fL: 'grip' },
    { R: at(0.4, -0.34, 0.28, [0.5, -0.05, 0.86], [0, -1, 0]), L: at(-0.4, -0.34, 0.28, [-0.5, -0.05, 0.86], [0, -1, 0]), fL: 'grip' }),
  spear: make(
    { R: at(0.32, -0.26, -0.13, [0.05, 1, 0.06], [-0.3, 0, -1]), L: DOWN_L },
    { R: at(0.26, -0.36, 0.05, [-0.24, 0.12, -0.96], [0, -1, -0.12]), L: DOWN_L, grip: 1, gripAt: -0.5, fL: 'grip', elR: 0.2 },
    { R: at(0.34, -0.44, 0.02, [0.1, 0.16, -0.98], [0, -1, -0.16]), L: PUMP_L },
    { R: at(0.34, -0.36, 0.2, [0.22, 0.3, 0.92], [0.1, -0.95, 0.3]), L: BACK_L }, true),
  scythe: make(
    { R: at(0.22, -0.14, -0.2, [0.32, 0.6, 0.74], [-0.95, 0.1, 0.3]), L: DOWN_L, elR: 0.3 },
    { R: at(0.24, -0.3, -0.02, [0.62, 0.72, 0.3], [-0.5, 0.1, -0.85]), L: DOWN_L, grip: 1, gripAt: 0.46, fL: 'grip', elR: 0.3 },
    { R: at(0.24, -0.14, -0.16, [0.36, 0.5, 0.78], [-0.95, 0.1, 0.3]), L: PUMP_L, elR: 0.3 },
    { R: at(0.38, -0.4, 0.18, [0.42, 0.1, 0.9], [0.3, -0.9, 0]), L: BACK_L }, true),
  hammer: make(
    { R: at(0.2, -0.15, -0.21, [0.18, 0.5, 0.85], [0, 0.85, -0.5]), L: DOWN_L, elR: 0.25 },
    { R: at(0.27, -0.24, 0.0, [0.34, 0.74, 0.58], [-0.2, 0.58, -0.8]), L: DOWN_L, grip: 1, gripAt: 0.34, fL: 'grip', elR: 0.4 },
    { R: at(0.22, -0.13, -0.18, [0.22, 0.42, 0.88], [0, 0.9, -0.42]), L: PUMP_L, elR: 0.3 },
    { R: at(0.36, -0.44, 0.16, [0.3, -0.16, 0.93], [0.1, -1, -0.15]), L: BACK_L }, true),
  rapier: make(
    { R: at(0.28, -0.5, -0.12, [-0.25, -0.5, -0.83], [0, -0.85, 0.5]), L: at(-0.13, -0.42, 0.17, [0.9, 0.2, 0], [0.6, -0.4, 0.2]) },
    { R: at(0.2, -0.17, -0.4, [-0.12, 0.2, -0.97], [0, -0.97, -0.2]), L: at(-0.17, -0.4, 0.17, [0.8, 0.3, 0.1], [0.7, -0.3, 0.2]), fL: 'fist' },
    { R: at(0.31, -0.42, 0.02, [0.14, -0.35, 0.92], [0.1, -0.95, -0.3]), L: PUMP_L },
    { R: TRAIL, L: BACK_L }),
};
