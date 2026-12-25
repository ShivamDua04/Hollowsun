export interface Settings {
  distance: number; fov: number; sensitivity: number; volume: number;
  fancy: boolean; autoJump: boolean; bobbing: boolean;
}
const DEFAULTS: Settings = { distance: 12, fov: 75, sensitivity: 50, volume: 70, fancy: true, autoJump: false, bobbing: true };
const KEY = 'voxel-settings';

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULTS };
  }
}
export function saveSettings(s: Settings) { localStorage.setItem(KEY, JSON.stringify(s)); }
