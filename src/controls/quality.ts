import type * as THREE from 'three';
import type { Quality, Settings } from '../settings';

export interface Preset {
  name: string; blurb: string;
  /** Resolution scale: the automatic scaler moves between these. Above 1 only on sharp screens. */
  sharpMin: number; sharpMax: number;
  /** Shadow map size, or 0 for none. */
  shadows: number;
  /** Share of particles each effect makes. */
  particles: number;
  /** View distance, in chunks, set when the preset is chosen. The slider can still move it. */
  distance: number;
}

export const QUALITIES: Quality[] = ['low', 'medium', 'high'];
export const PRESETS: Record<Quality, Preset> = {
  low: { name: 'Low', blurb: 'For older laptops. No shadows, softer picture, nearer fog', sharpMin: 0.5, sharpMax: 0.75, shadows: 0, particles: 0.5, distance: 7 },
  medium: { name: 'Medium', blurb: 'Shadows and glow, lighter on the graphics chip', sharpMin: 0.75, sharpMax: 1, shadows: 2048, particles: 0.75, distance: 10 },
  high: { name: 'High', blurb: 'Sharp shadows, smooth edges, every effect', sharpMin: 1, sharpMax: 1.5, shadows: 4096, particles: 1, distance: 12 },
};

/** Sets a preset and the view distance that goes with it. */
export function choose(s: Settings, q: Quality) { s.quality = q; s.distance = PRESETS[q].distance; }

/** Graphics chips that are known to struggle, and ones known to cope, by the name the browser gives. */
const WEAK = /swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|intel\(r\) (hd|uhd)|intel hd|intel uhd|gma/i;
const STRONG = /geforce|nvidia|radeon rx|radeon pro|arc a|apple m\d/i;

/** The graphics chip's name, if the browser tells it. */
export function gpuName(r: THREE.WebGLRenderer): string {
  const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}

/** A first guess from the chip's name alone. The frame probe corrects it. */
export function guessQuality(gpu: string): Quality {
  if (WEAK.test(gpu)) return 'low';
  if (STRONG.test(gpu)) return 'high';
  return 'medium';
}

/** Frames measured, after skipping the first ones while shaders compile. */
const SKIP = 40, SAMPLES = 120;
/** Median frame time in milliseconds above which the probe steps down a preset. */
const SLOW = 21;

/**
 * Picks a preset on the first run: the chip's name first, then a short look at real frame times during play,
 * stepping down while they are slow. Afterwards only the player changes it.
 */
export class QualityProbe {
  private times = new Float32Array(SAMPLES);
  private n = -SKIP;
  /** Whether the probe is still deciding. */
  running: boolean;

  constructor(first: boolean, private step: (q: Quality) => void, private level: Quality) { this.running = first; }

  /** Real seconds of one frame of play. */
  frame(real: number) {
    if (!this.running) return;
    if (this.n++ < 0) return;
    this.times[this.n - 1] = real * 1000;
    if (this.n < SAMPLES) return;
    const median = this.times.sort()[SAMPLES >> 1];
    this.n = -SKIP;
    if (median > SLOW && this.level !== 'low') { this.level = this.level === 'high' ? 'medium' : 'low'; this.step(this.level); }
    else this.running = false;
  }
}

/** Frames a second in a corner, when the setting asks for it. */
export class FpsMeter {
  private el = document.createElement('div');
  constructor() { this.el.id = 'fps'; this.el.hidden = true; document.body.append(this.el); }
  show(on: boolean) { this.el.hidden = !on; }
  set(fps: number) { if (!this.el.hidden) this.el.textContent = `${fps} fps`; }
}
