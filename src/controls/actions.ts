/**
 * Every action a player can bind. To add one: give it a row here, then handle it where the game reads actions
 * (main.ts for play, ui.ts for panels). The controls page, prompts and saved settings pick it up by themselves.
 *
 * Codes: keyboard `KeyboardEvent.code` ("KeyW"), mouse buttons "Mouse0".."Mouse4", gamepad buttons "Pad0".."Pad15"
 * in the standard layout, and a gamepad chord as "Pad6+Pad4" (hold the first, press the second).
 */
export const ACTIONS = [
  { id: 'forward', group: 'Move', name: 'Walk forward', keys: ['KeyW', 'ArrowUp'], pad: 'Stick' },
  { id: 'back', group: 'Move', name: 'Walk back', keys: ['KeyS', 'ArrowDown'], pad: 'Stick' },
  { id: 'left', group: 'Move', name: 'Walk left', keys: ['KeyA', 'ArrowLeft'], pad: 'Stick' },
  { id: 'right', group: 'Move', name: 'Walk right', keys: ['KeyD', 'ArrowRight'], pad: 'Stick' },
  { id: 'jump', group: 'Move', name: 'Jump', keys: ['Space'], pad: 'Pad0' },
  { id: 'sprint', group: 'Move', name: 'Sprint, tap to dodge', keys: ['ShiftLeft'], pad: 'Pad1' },
  { id: 'sneak', group: 'Move', name: 'Sneak, or slide', keys: ['KeyC'], pad: 'Pad10' },
  { id: 'use', group: 'Move', name: 'Talk, open, rest, execute', keys: ['KeyE'], pad: 'Pad2' },
  { id: 'camera', group: 'Move', name: 'First or third person', keys: ['KeyV'], pad: '' },
  { id: 'attack', group: 'Fight', name: 'Cut, hold for heavy', keys: ['Mouse0'], pad: 'Pad7' },
  { id: 'guard', group: 'Fight', name: 'Guard and parry', keys: ['Mouse2'], pad: 'Pad6' },
  { id: 'lock', group: 'Fight', name: 'Lock on', keys: ['KeyT', 'Mouse1'], pad: 'Pad11' },
  { id: 'chain', group: 'Fight', name: 'Grave chain', keys: ['KeyB', 'Mouse3', 'Mouse4'], pad: 'Pad3' },
  { id: 'art', group: 'Fight', name: 'Weapon art', keys: ['KeyH'], pad: 'Pad6+Pad7' },
  { id: 'flask', group: 'Fight', name: 'Drink a flask', keys: ['KeyZ'], pad: 'Pad12' },
  { id: 'rite1', group: 'Rites', name: 'First rite', keys: ['KeyQ'], pad: 'Pad4' },
  { id: 'rite2', group: 'Rites', name: 'Second rite', keys: ['KeyR'], pad: 'Pad5' },
  { id: 'rite3', group: 'Rites', name: 'Third rite', keys: ['KeyF'], pad: 'Pad6+Pad4' },
  { id: 'rite4', group: 'Rites', name: 'Fourth rite', keys: ['KeyG'], pad: 'Pad6+Pad5' },
  { id: 'domain', group: 'Rites', name: 'Domain', keys: ['KeyX'], pad: 'Pad13' },
  { id: 'bag', group: 'Panels', name: 'Bag and crafting', keys: ['Tab', 'KeyI'], pad: 'Pad8' },
  { id: 'rites', group: 'Panels', name: 'Choose rites', keys: ['KeyK'], pad: '' },
  { id: 'skills', group: 'Panels', name: 'Skills', keys: ['KeyL'], pad: '' },
  { id: 'journal', group: 'Panels', name: 'Journal', keys: ['KeyJ'], pad: '' },
  { id: 'map', group: 'Panels', name: 'Map', keys: ['KeyM'], pad: '' },
  { id: 'report', group: 'Panels', name: 'Report a problem', keys: ['F8'], pad: '' },
  { id: 'prev', group: 'Hotbar', name: 'Previous slot', keys: [], pad: 'Pad14' },
  { id: 'next', group: 'Hotbar', name: 'Next slot', keys: [], pad: 'Pad15' },
  ...([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((n) => ({ id: `slot${n}` as const, group: 'Hotbar' as const, name: `Slot ${n}`, keys: [`Digit${n}`], pad: '' })),
] as const satisfies readonly { id: string; group: string; name: string; keys: readonly string[]; pad: string }[];

export type ActionId = (typeof ACTIONS)[number]['id'];
export type Group = (typeof ACTIONS)[number]['group'];
export const GROUPS: Group[] = ['Move', 'Fight', 'Rites', 'Panels', 'Hotbar'];
export const ACTION = Object.fromEntries(ACTIONS.map((a) => [a.id, a])) as Record<ActionId, (typeof ACTIONS)[number]>;
export const isAction = (s: string): s is ActionId => s in ACTION;

/** Keys a player cannot take: Escape always pauses and backs out, F3 and ` show the debug lines, Meta is the system's. */
export const RESERVED = new Set(['Escape', 'F3', 'Backquote', 'MetaLeft', 'MetaRight', 'Pad9']);
/** Keyboard and mouse bindings an action can have at most. */
export const SLOTS = 3;

/** Old key names in lessons and tips, written before keys could be changed, and the action each one means. */
export const LEGACY: Record<string, ActionId> = {
  W: 'forward', A: 'left', S: 'back', D: 'right', Space: 'jump', Shift: 'sprint', C: 'sneak', E: 'use', V: 'camera',
  Click: 'attack', 'Right click': 'guard', T: 'lock', B: 'chain', H: 'art', Z: 'flask',
  Q: 'rite1', R: 'rite2', F: 'rite3', G: 'rite4', X: 'domain', Tab: 'bag', I: 'bag', K: 'rites', L: 'skills', J: 'journal', M: 'map', F8: 'report',
};
