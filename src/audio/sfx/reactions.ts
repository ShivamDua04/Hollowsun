import type { SfxName } from '../../core/contract';
import type { Lab } from '../lab';
import { impact } from './combat';
import { arc, rumble } from './powers';
import { BELL, recipe, type Recipe } from './recipe';

/**
 * One signature per elemental reaction, so each is known by ear before the glyph is read.
 * Every one opens with the same struck "ting" a fifth above the score's D, then speaks in its own elements.
 * Times inside match the choreography in combat/reactions/effects.ts.
 */
function sign(l: Lab, volume: number) {
  l.strike(0, 1760, [1, 2.01, 3.98], 0.5, 0.12 * volume, l.pan(-0.2), 1.2);
  l.strike(0.004, 2637, [1, 2.01], 0.35, 0.08 * volume, l.pan(0.2), 1.2);
}
/** Glass and ice breaking into many small rings. */
function glass(l: Lab, t: number, span: number, count: number, volume: number) {
  l.scatter(t, span, count, 2.4, (at, k) => l.strike(at, l.range(1900, 8200), [1, 1.58, 2.71], l.range(0.03, 0.26), l.range(0.08, 0.26) * (1 - k * 0.6) * volume, l.pan(l.range(-1, 1)), 0.8));
}
/** Steam forced out under pressure. */
function hiss(l: Lab, t: number, len: number, volume: number) {
  for (const p of [-0.6, 0.6]) l.noise(t, len, [[0, 0], [0.04, volume], [len * 0.3, volume * 0.7], [len, 0]], l.filter('highpass', [[0, 1800], [len, 4200]], 0.6, l.pan(p), t), 'white');
}

const rx = (seconds: number, level: number, make: (l: Lab) => void) =>
  recipe({ seconds, takes: 2, level, stereo: true, wet: 0.34, reach: 1.8, cap: 2, gap: 0.1, spread: 0.015, duck: [0.45, 0.35], make });

export const REACTIONS = {
  rxShatter: rx(1.6, -10.5, (l) => {
    sign(l, 1);
    // Frozen flesh cut through: one deep crack, then the whole body raining down in pieces.
    l.snap(0, 1.4, 1800, 0.016); l.thump(0, 230, 60, 0.16, 1, l.drive(2));
    l.noise(0, 0.05, [[0, 1], [0.045, 0]], l.filter('bandpass', 1100, 1.2, l.drive(4)), 'pink');
    glass(l, 0.01, 1.3, 64, 1.1);
  }),
  rxGrave: rx(2.1, -10, (l) => {
    sign(l, 0.8);
    // The weight pulls everything in for 0.13 s, then the cut falls through it into the ground.
    l.air(0, 0.14, [[0, 200], [0.13, 2600]], 1.2, [[0, 0], [0.125, 1], [0.135, 0]], l.out, 'pink');
    l.osc(0, 0.14, [[0, 110], [0.13, 330]], [[0, 0], [0.13, 0.3], [0.14, 0]], l.out, 'sawtooth');
    l.origin += 0.13; impact(l, 1.8); l.origin -= 0.13;
    l.thump(0.13, 80, 22, 1.4, 1.2, l.drive(3));
    l.strike(0.15, 55, BELL, 1.8, 0.3, l.out, 0.3);
    rumble(l, 0.13, 1.8, 0.6, [700, 60]);
  }),
  rxColdwire: rx(1.4, -12, (l) => {
    sign(l, 1);
    // Lightning running down a wire of frost: a buzz that freezes into a high, held chord.
    arc(l, 0, 0.45, 0.9);
    l.osc(0, 0.6, 120, [[0, 0], [0.01, 0.25], [0.55, 0]], l.filter('bandpass', 1200, 2, l.drive(6)), 'square');
    for (const [f, p] of [[2637, -0.6], [3520, 0.6], [5274, 0]]) l.osc(0.05, 1.25, l.around(f, 0.005), [[0, 0], [0.1, 0.09], [1.2, 0]], l.pan(p));
    l.scatter(0.04, 0.6, 18, 0.8, (t) => l.strike(t, l.range(3000, 6500), [1, 2.4], 0.05, 0.12, l.pan(l.range(-0.9, 0.9))));
  }),
  rxBackdraft: rx(1.8, -9.5, (l) => {
    sign(l, 0.8);
    // The fire breathes in through the spark for 0.15 s, then comes back out as a wall.
    l.air(0, 0.16, [[0, 3000], [0.15, 400]], 1.2, [[0, 0], [0.14, 0.9], [0.16, 0]], l.out, 'pink');
    l.snap(0.15, 1.4, 900, 0.012);
    l.thump(0.15, 120, 30, 0.9, 1.2, l.drive(3));
    l.noise(0.15, 1.4, [[0, 0], [0.03, 1.2], [0.4, 0.5], [1.35, 0]], l.filter('lowpass', [[0, 3200], [0.5, 900], [1.3, 200]], 0.8, l.drive(2), 0.15), 'pink');
    arc(l, 0.17, 0.5, 0.5);
    l.scatter(0.2, 1.2, 26, 1.5, (t, k) => l.snap(t, l.range(0.1, 0.5) * (1 - k * 0.6), l.range(1800, 5000), 0.006, l.pan(l.range(-0.8, 0.8))));
  }),
  rxWhiteout: rx(2.6, -12, (l) => {
    sign(l, 1);
    // Fire on frost: a white roar of steam that fills the place and hides everything in it.
    l.thump(0, 100, 38, 0.6, 0.9);
    hiss(l, 0, 2.4, 0.7);
    l.air(0, 2.2, [[0, 600], [0.3, 1400], [2.1, 500]], 0.7, [[0, 0], [0.2, 0.6], [2.1, 0]], l.out, 'pink');
    glass(l, 0.02, 0.4, 14, 0.6);
  }),
  rxEatensun: rx(2.6, -8.5, (l) => {
    sign(l, 0.8);
    // A small sun swallowed: it pulls light in for 0.8 s, choking, then bursts.
    const choke = l.gain(0.7);
    l.wobble(choke.gain, 0, 0.8, [[0, 4], [0.78, 22]], 0.35);
    l.noise(0, 0.81, [[0, 0], [0.78, 1], [0.81, 0]], l.filter('lowpass', [[0, 300], [0.8, 2400]], 1.2, l.drive(2, choke)), 'brown');
    l.osc(0, 0.81, [[0, 73.4], [0.8, 146.8]], [[0, 0], [0.78, 0.35], [0.81, 0]], l.filter('lowpass', 900, 1, choke), 'sawtooth');
    l.snap(0.81, 1.5, 700, 0.014);
    l.thump(0.81, 110, 24, 1.3, 1.3, l.drive(3));
    l.noise(0.81, 1.6, [[0, 0], [0.02, 1.1], [0.5, 0.4], [1.55, 0]], l.filter('lowpass', [[0, 4200], [1.5, 160]], 0.8, l.out, 0.81), 'pink');
    l.strike(0.83, 73.4, BELL, 1.6, 0.28, l.out, 0.3);
  }),
  rxCauterise: rx(1.8, -13, (l) => {
    sign(l, 1);
    // The wound closes in fire: frying, then something warm and gold coming back to you.
    l.scatter(0, 0.9, 70, 1.1, (t, k) => l.snap(t, l.range(0.05, 0.25) * (1 - k * 0.5), l.range(3000, 7000), l.range(0.002, 0.005), l.pan(l.range(-0.7, 0.7))));
    hiss(l, 0, 0.9, 0.25);
    [587.3, 740, 880].forEach((f, i) => l.strike(0.3 + i * 0.09, f, [1, 2.005, 3.98], 0.9, 0.16, l.pan(i * 0.5 - 0.5), 1.4));
    l.thump(0.3, 75, 52, 0.22, 0.6);
  }),
  rxRedcircuit: rx(1.8, -11.5, (l) => {
    sign(l, 1);
    // Blood made into a circuit: the heart kicks, and current runs round it twice.
    l.thump(0, 74, 41, 0.24, 1.1); l.thump(0.25, 66, 38, 0.26, 0.8);
    const loop = l.pan(0);
    loop.pan.setValueAtTime(-0.8, l.origin); loop.pan.linearRampToValueAtTime(0.8, l.origin + 0.3); loop.pan.linearRampToValueAtTime(-0.8, l.origin + 0.6); loop.pan.linearRampToValueAtTime(0.6, l.origin + 0.9);
    arc(l, 0, 0.9, 0.55, loop);
    l.air(0.02, 0.25, [[0, 900], [0.2, 300]], 2.5, [[0, 0.8], [0.22, 0]], l.drive(3), 'pink');
    l.osc(0, 1.4, [[0, 233], [1.3, 220]], [[0, 0], [0.05, 0.12], [1.3, 0]], l.filter('lowpass', 1200, 1), 'sawtooth');
  }),
  phaseTurn: recipe({
    seconds: 4, takes: 1, level: -8, stereo: true, wet: 0.5, reach: 4, cap: 1, gap: 1, spread: 0, duck: [0.1, 1.3], make(l) {
      // A Sovereign changing: the ground drops out, a gong, and a crowd of voices shouting once.
      l.thump(0, 70, 22, 2, 1.4, l.drive(3));
      l.strike(0, 55, BELL, 3.6, 0.36, l.pan(-0.25), 0.2); l.strike(0.004, 55.4, BELL, 3.2, 0.3, l.pan(0.25), 0.2);
      l.noise(0, 0.3, [[0, 1.4], [0.28, 0]], l.filter('lowpass', [[0, 5000], [0.25, 400]], 0.8), 'pink');
      for (const [f, p] of [[146.8, 0], [220, -0.6], [293.7, 0.6], [311.1, -0.2]]) l.throat(0.02, 1.4, { pitch: [[0, f * 1.04], [0.3, f], [1.3, f * 0.97]], volume: [[0, 0], [0.04, 0.6], [1.3, 0]], from: 'a', into: 'O', breath: 0.2, growl: [31, 0.3] }, l.pan(p));
      rumble(l, 0, 3.6, 0.7, [900, 50]);
    },
  }),
} satisfies Partial<Record<SfxName, Recipe>>;
