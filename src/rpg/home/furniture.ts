import * as B from '../../blocks';

export type FurnitureId = 'hearth' | 'strongbox' | 'trophy-stand' | 'bedroll' | 'workbench';
/** `block` is what stands in the cell, so that the pick, the light and the save all treat furniture like any other block. */
export const FURNITURE: readonly { id: FurnitureId; name: string; block: number; text: string }[] = [
  { id: 'hearth', name: 'Hearth', block: B.HEARTH, text: 'Rest here and you wake here. The dead keep a polite distance. One burns at a time.' },
  { id: 'strongbox', name: 'Strongbox', block: B.STRONGBOX, text: 'Holds 54 things you will need one day. Near your hearth, the forge can reach into it.' },
  { id: 'trophy-stand', name: 'Trophy Stand', block: B.TROPHY_STAND, text: 'For a weapon that has earned a rest, or one you want seen.' },
  { id: 'bedroll', name: 'Bedroll', block: B.BEDROLL, text: 'Straw, a blanket and a pillow. Everyone who lives at your hearth needs one of their own.' },
  { id: 'workbench', name: 'Workbench', block: B.WORKBENCH, text: 'A table that has been hit with hammers for years and has opinions about it. Smiths like one near the fire.' },
];
export const isFurnitureId = (id: string): id is FurnitureId => FURNITURE.some((f) => f.id === id);
