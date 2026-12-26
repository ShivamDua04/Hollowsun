import type * as THREE from 'three';
import { Rig } from './skeleton';
import { Tailor, type HeroLook } from './parts';
import { hair, head, mask } from './head';
import { garbModel } from './garbs';
import { armor, cape, coat, coatSleeve, dress, kimono, rags, robe, scarf } from './outfits';

const OUTFITS = { coat, robe, armor, kimono, rags, dress };
export interface BodyModel { rig: Rig; geometry: THREE.BufferGeometry }

/** Models are built once per look and shared by everyone who wears it. */
const cache = new Map<string, BodyModel>();
export function bodyModel(look: HeroLook, armsOnly = false): BodyModel {
  const key = JSON.stringify(look, Object.keys(look).sort()) + armsOnly;
  const hit = cache.get(key);
  if (hit) return hit;
  const rig = new Rig(), t = new Tailor(rig, look);
  const garb = garbModel(look.garb);
  if (armsOnly) for (const side of [1, -1]) (garb?.sleeve ?? coatSleeve)(t, side);
  else {
    head(t); mask(t); hair(t);
    (garb?.body ?? OUTFITS[look.outfit])(t);
    if (look.cape) cape(t);
    if (look.scarf) scarf(t);
  }
  const model = { rig, geometry: t.s.build(true) };
  cache.set(key, model);
  return model;
}
