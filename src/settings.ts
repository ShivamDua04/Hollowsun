export interface Settings {
  distance: number; fov: number; sensitivity: number; volume: number; music: number; effects: number; ambience: number;
  fancy: boolean; autoJump: boolean; bobbing: boolean;
  /** Parry and dodge warnings, and tips during play. */
  hints: boolean;
}
const DEFAULTS: Settings = { distance: 12, fov: 75, sensitivity: 50, volume: 80, music: 70, effects: 90, ambience: 70, fancy: true, autoJump: false, bobbing: true, hints: true };
const KEY = 'hollowsun-settings';

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULTS };
  }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)); }
