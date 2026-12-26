import type { GarbId } from '../../core/contract';
import type { HeroLook, Tailor } from '../parts';
import { bridal } from './bridal';
import { crow } from './crow';
import { empty } from './empty';
import { furnace } from './furnace';
import { haori } from './haori';
import { penitent } from './penitent';
import { tailcoat } from './tailcoat';
import { wolf } from './wolf';

export interface GarbModel {
  /** Everything below the neck. */
  body(t: Tailor): void;
  /** One arm, which is also all that first person shows. */
  sleeve(t: Tailor, side: number): void;
}
interface GarbLook {
  /** Missing for the coat, which every eclipse-touched figure shares. */
  model?: GarbModel;
  colors: Pick<HeroLook, 'primary' | 'secondary' | 'accent'>;
  /** What its lights burn in. */
  light: number;
}

const colors = (primary: number, secondary: number, accent: number) => ({ primary, secondary, accent });
export const GARB_LOOKS: Record<GarbId, GarbLook> = {
  'grave-coat': { colors: colors(0x352d30, 0x3e3639, 0xa01424), light: 0xff3a30 },
  'wolf-pelt': { model: wolf, colors: colors(0x4a382e, 0x2d2726, 0x8a8a92), light: 0xffa23c },
  'crow-mantle': { model: crow, colors: colors(0x191922, 0x22222c, 0x343d5e), light: 0x7f93ff },
  'penitent-plate': { model: penitent, colors: colors(0x6b6670, 0x40362f, 0x7d3f28), light: 0xffd08a },
  'crimson-haori': { model: haori, colors: colors(0x84101f, 0x19151b, 0xefe6da), light: 0xff2e3c },
  'storm-train': { model: bridal, colors: colors(0xe9e7f0, 0x232c52, 0xd0a650), light: 0x7cc4ff },
  'furnace-habit': { model: furnace, colors: colors(0x37303a, 0x4a2c20, 0x9a6a34), light: 0xff7a1f },
  'pale-tailcoat': { model: tailcoat, colors: colors(0x15151d, 0xd9e2ea, 0x9ccfe2), light: 0xa8f0ff },
  'empty-robe': { model: empty, colors: colors(0x1d1530, 0x382456, 0x7a3ad0), light: 0x9a4dff },
};
export const garbModel = (id: GarbId | undefined) => (id ? GARB_LOOKS[id].model : undefined);
/** The same person in different clothes. */
export const dressed = (look: HeroLook, id: GarbId): HeroLook => ({ ...look, ...GARB_LOOKS[id].colors, garb: id });
