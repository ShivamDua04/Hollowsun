import * as B from '../../blocks';

export type FurnitureId = 'hearth' | 'strongbox' | 'trophy-stand';
/** `block` is what stands in the cell, so that the pick, the light and the save all treat furniture like any other block. */
export const FURNITURE: readonly { id: FurnitureId; name: string; block: number; text: string }[] = [
  { id: 'hearth', name: 'Hearth', block: B.HEARTH, text: 'Rest here and you wake here. The dead keep a polite distance. One burns at a time.' },
  { id: 'strongbox', name: 'Strongbox', block: B.STRONGBOX, text: 'Holds 54 things you will need one day. Near your hearth, the forge can reach into it.' },
  { id: 'trophy-stand', name: 'Trophy Stand', block: B.TROPHY_STAND, text: 'For a weapon that has earned a rest, or one you want seen.' },
];
export const isFurnitureId = (id: string): id is FurnitureId => FURNITURE.some((f) => f.id === id);
