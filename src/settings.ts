export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  distance: number; fov: number; sensitivity: number; volume: number; music: number; effects: number; ambience: number;
  /** Graphics preset. Null until the first run has picked one from the machine. */
  quality: Quality | null;
  autoJump: boolean; bobbing: boolean;
  /** Parry and dodge warnings, and tips during play. */
  hints: boolean;
  invertY: boolean;
  /** Slows a stick while the crosshair is on an enemy. Never turns the camera by itself. */
  aimAssist: boolean;
  showFps: boolean;
  /** Only bindings that differ from the defaults, by action id (see src/controls/actions.ts). */
  keys: Record<string, string[]>;
  pad: Record<string, string>;
}
const DEFAULTS: Settings = {
  distance: 12, fov: 75, sensitivity: 50, volume: 80, music: 70, effects: 90, ambience: 70, quality: null, autoJump: false, bobbing: true, hints: true,
  invertY: false, aimAssist: true, showFps: false, keys: {}, pad: {},
};
const KEY = 'hollowsun-settings';

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings> & { fancy?: boolean };
    const s: Settings & { fancy?: boolean } = { ...DEFAULTS, ...saved };
    // Before presets there was one switch. Turned off, it meant the middle preset.
    if (!s.quality && saved.fancy === false) s.quality = 'medium';
    delete s.fancy;
    return s;
  } catch {
    return { ...DEFAULTS };
  }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)); }
