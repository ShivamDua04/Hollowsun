import type { SkyMood, SovereignId } from '../core/contract';

type C = [number, number, number];

/** Everything the sky, light, weather and mist need to know. Colours are linear and may go above 1. */
export interface Mood {
  zenith: C; horizon: C; glow: C;
  /** Light from the open sky, and direct light from the eclipse. */
  ambient: C; key: C;
  /** Eclipse: the burning rim, the filaments around it, and how far they reach. */
  limb: C; corona: C; reach: number;
  /** Ink clouds: their body, the light on their underside, how much of the sky they fill and how fast they run. */
  smoke: C; smokeLit: C; cover: number; rush: number;
  /** Veins of light across the night. */
  veil: C; stars: number;
  mist: C; mistiness: number;
  /** Colour on edges that face the eclipse. */
  rim: C;
  petal: C; petals: number; embers: number; ash: number; snow: number; souls: number;
  wind: C;
  /** Special weather: silent lightning, a sky turned inside out, blood running down it. */
  storm: number; invert: number; bleed: number;
  /** 0 eaten, 1 whole: fills the black disc with light again. */
  sun: number;
}

const DUSK: Mood = {
  zenith: [0.011, 0.004, 0.018], horizon: [0.17, 0.018, 0.034], glow: [0.62, 0.06, 0.035],
  ambient: [0.155, 0.11, 0.21], key: [2.35, 0.8, 0.5],
  limb: [9, 2.7, 1.0], corona: [3.2, 0.26, 0.12], reach: 1,
  smoke: [0.01, 0.005, 0.012], smokeLit: [0.95, 0.12, 0.055], cover: 0.62, rush: 1,
  veil: [0, 0, 0], stars: 0.12,
  mist: [0.17, 0.04, 0.062], mistiness: 0.8, rim: [1.5, 0.42, 0.2],
  petal: [0.75, 0.05, 0.07], petals: 0.25, embers: 0.4, ash: 0.8, snow: 0, souls: 0,
  wind: [1.1, 0, 0.5], storm: 0, invert: 0, bleed: 0, sun: 0,
};
const NIGHT: Mood = {
  ...DUSK,
  zenith: [0.004, 0.004, 0.02], horizon: [0.034, 0.017, 0.085], glow: [0.15, 0.014, 0.085],
  ambient: [0.1, 0.088, 0.24], key: [0.52, 0.34, 1.05],
  limb: [5, 1.1, 1.2], corona: [1.2, 0.09, 0.26], reach: 0.75,
  smoke: [0.008, 0.007, 0.025], smokeLit: [0.24, 0.035, 0.17], cover: 0.5, rush: 0.7,
  veil: [0.46, 0.05, 0.42], stars: 1,
  mist: [0.045, 0.032, 0.13], mistiness: 1.15, rim: [0.85, 0.2, 0.62],
  petals: 0.12, embers: 0.2, ash: 0.45, souls: 1,
};

/** The sanctuary: same broken world, but the wind drops and the light is kinder. */
const CALM: Mood = {
  ...DUSK,
  zenith: [0.012, 0.007, 0.032], horizon: [0.18, 0.05, 0.062], glow: [0.75, 0.24, 0.08],
  ambient: [0.175, 0.135, 0.25], key: [2.0, 0.98, 0.62], cover: 0.42, rush: 0.4, stars: 0.5, veil: [0.1, 0.03, 0.12],
  mist: [0.12, 0.05, 0.08], petals: 0.45, embers: 0.35, ash: 0.15, souls: 0.8, wind: [0.4, 0, 0.2],
};

const ARENAS: Record<SovereignId, Mood> = {
  kagerou: {
    ...DUSK,
    zenith: [0.03, 0.001, 0.007], horizon: [0.3, 0.02, 0.04], glow: [1.0, 0.05, 0.04],
    ambient: [0.19, 0.17, 0.27], key: [2.9, 1.35, 1.1], limb: [12, 2.6, 1.6], corona: [5, 0.26, 0.2], reach: 1.35,
    smoke: [0.016, 0.001, 0.005], smokeLit: [1.5, 0.05, 0.06], cover: 0.68, rush: 3.4,
    mist: [0.16, 0.02, 0.045], mistiness: 0.7, rim: [2.4, 0.9, 0.75], petals: 1, embers: 0.2, ash: 0.3, wind: [6.5, 0.3, 2],
  },
  raijuna: {
    ...NIGHT,
    zenith: [0.007, 0.01, 0.03], horizon: [0.07, 0.1, 0.2], glow: [0.2, 0.3, 0.62],
    ambient: [0.15, 0.18, 0.32], key: [0.85, 1.05, 1.9], limb: [3, 5.5, 10], corona: [0.35, 0.85, 2.7], reach: 0.9,
    smoke: [0.011, 0.014, 0.028], smokeLit: [0.12, 0.2, 0.46], cover: 0.82, rush: 2.2, veil: [0, 0, 0], stars: 0,
    mist: [0.08, 0.11, 0.21], mistiness: 1, rim: [0.45, 0.85, 1.9], petals: 0, embers: 0, ash: 1, souls: 0, wind: [4, -1.5, -2], storm: 1,
  },
  goroth: {
    ...DUSK,
    zenith: [0.007, 0.002, 0.003], horizon: [0.5, 0.062, 0.008], glow: [0.95, 0.15, 0.015],
    ambient: [0.2, 0.115, 0.13], key: [3.1, 0.95, 0.3], limb: [14, 4.4, 1.0], corona: [4.4, 0.62, 0.06], reach: 1.1,
    smoke: [0.009, 0.005, 0.006], smokeLit: [1.7, 0.24, 0.02], cover: 0.86, rush: 1.4, stars: 0,
    mist: [0.34, 0.055, 0.012], mistiness: 0.9, rim: [2.7, 0.95, 0.2], petals: 0, embers: 1, ash: 0.8, wind: [0.8, 2.2, 0.3],
  },
  shiora: {
    ...NIGHT,
    zenith: [0.05, 0.075, 0.16], horizon: [0.34, 0.44, 0.62], glow: [0.4, 0.58, 0.8],
    ambient: [0.3, 0.36, 0.5], key: [1.25, 1.5, 1.9], limb: [7, 10, 13], corona: [0.75, 1.5, 2.3], reach: 0.75,
    smoke: [0.17, 0.22, 0.34], smokeLit: [0.65, 0.85, 1.05], cover: 0.5, rush: 0.9, veil: [0.1, 0.3, 0.4], stars: 0,
    mist: [0.33, 0.43, 0.6], mistiness: 1.4, rim: [0.8, 1.35, 1.8], petals: 0, embers: 0, ash: 0, snow: 1, souls: 0, wind: [2.6, -0.6, 1.2],
  },
  nihil: {
    ...NIGHT,
    zenith: [0.022, 0.012, 0.05], horizon: [0.44, 0.39, 0.56], glow: [0.32, 0.22, 0.5],
    ambient: [0.27, 0.23, 0.38], key: [1.2, 1.02, 1.75], limb: [9, 8, 13], corona: [1, 1, 1], reach: 1.5,
    smoke: [0.006, 0.003, 0.014], smokeLit: [0.05, 0.03, 0.09], cover: 0.4, rush: -0.8, veil: [0, 0, 0], stars: 0,
    mist: [0.34, 0.29, 0.45], mistiness: 0.7, rim: [1.1, 0.8, 1.9], petals: 0, embers: 0, ash: 0.9, souls: 0, wind: [0, 1.6, 0], invert: 1,
  },
  vey: {
    ...DUSK,
    zenith: [0.0015, 0.0002, 0.0015], horizon: [0.085, 0.0015, 0.008], glow: [0.32, 0.006, 0.014],
    ambient: [0.18, 0.085, 0.135], key: [2.7, 0.42, 0.42], limb: [12, 1.6, 1.4], corona: [2.6, 0.03, 0.06], reach: 1.5,
    smoke: [0.012, 0.001, 0.004], smokeLit: [0.9, 0.012, 0.03], cover: 0.4, rush: 1.6, stars: 0,
    mist: [0.1, 0.003, 0.012], mistiness: 1.2, rim: [2.6, 0.12, 0.16], petals: 0.35, embers: 0.6, ash: 0.6, wind: [0.4, 1.2, 0.2], bleed: 1,
  },
};

/** The sun is back. Low, clean and warm, with the last of the night draining out overhead. */
const DAWN: Mood = {
  ...DUSK,
  zenith: [0.1, 0.17, 0.4], horizon: [0.95, 0.5, 0.27], glow: [1.5, 0.72, 0.24],
  ambient: [0.36, 0.34, 0.46], key: [3.0, 1.95, 1.1],
  limb: [26, 19, 11], corona: [7, 3.6, 1.3], reach: 1.6,
  smoke: [0.3, 0.22, 0.3], smokeLit: [1.5, 0.75, 0.42], cover: 0.3, rush: 0.35,
  veil: [0, 0, 0], stars: 0.1,
  mist: [0.68, 0.42, 0.3], mistiness: 0.75, rim: [1.9, 1.15, 0.55],
  petal: [0.95, 0.7, 0.72], petals: 0.5, embers: 0, ash: 0, snow: 0, souls: 0.4, wind: [0.7, 0, 0.3], sun: 1,
};

/** An eclipse night: the corona bleeds, the sky goes black and red, and the land burns at the edges. Blended over the night. */
export const BLOOD: Mood = {
  ...NIGHT,
  zenith: [0.003, 0, 0.001], horizon: [0.15, 0.004, 0.008], glow: [0.62, 0.012, 0.014],
  ambient: [0.13, 0.045, 0.065], key: [2.0, 0.2, 0.17],
  limb: [18, 1.4, 1.0], corona: [7, 0.16, 0.12], reach: 1.8,
  smoke: [0.006, 0.0004, 0.001], smokeLit: [0.85, 0.03, 0.03], cover: 0.55, rush: 1.6,
  veil: [0, 0, 0], stars: 0,
  mist: [0.07, 0.006, 0.011], mistiness: 0.95, rim: [2.3, 0.2, 0.18],
  petal: [0.9, 0.04, 0.05], petals: 0.5, embers: 0.8, ash: 0.8, souls: 0, wind: [2.4, 0.4, 1.2], bleed: 0.35,
};

const KEYS = Object.keys(DUSK) as (keyof Mood)[];

/** out = a + (b - a) * t for every value. `out` may be `a`. */
export function blendMood(out: Mood, a: Mood, b: Mood, t: number) {
  for (const k of KEYS) {
    const x = a[k], y = b[k];
    if (typeof x === 'number') (out[k] as number) = x + ((y as number) - x) * t;
    else for (let i = 0; i < 3; i++) (out[k] as C)[i] = x[i] + ((y as C)[i] - x[i]) * t;
  }
}
export const newMood = (): Mood => structuredClone(DUSK);

export function moodFor(id: SkyMood | null, night: number, out: Mood) {
  if (id === 'dawn') return blendMood(out, DAWN, DAWN, 0);
  if (id && id !== 'calm') return blendMood(out, ARENAS[id], ARENAS[id], 0);
  blendMood(out, DUSK, NIGHT, night);
  if (id === 'calm') blendMood(out, out, CALM, 0.75);
}
