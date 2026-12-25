import type * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import { registerActor } from '../system';
import type { Creature, SpawnOpts } from './creature';
import { Ashdeer } from './ashdeer';
import { Boneknight } from './boneknight';
import { Dirgebearer } from './dirgebearer';
import { Emberfox } from './emberfox';
import { Gravecrow } from './gravecrow';
import { Gravewarden } from './gravewarden';
import { Husk } from './husk';
import { Ironpilgrim } from './ironpilgrim';
import { Manyhands } from './manyhands';
import { Mawling } from './mawling';
import { Mournwolf } from './mournwolf';
import { Paperwitch } from './paperwitch';
import { Stalker } from './stalker';
import { Wailer } from './wailer';

const KINDS: Record<string, new (ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) => Creature> = {
  husk: Husk, mawling: Mawling, wailer: Wailer, stalker: Stalker, paperwitch: Paperwitch, gravewarden: Gravewarden, boneknight: Boneknight,
  dirgebearer: Dirgebearer, ironpilgrim: Ironpilgrim, manyhands: Manyhands,
  ashdeer: Ashdeer, mournwolf: Mournwolf, gravecrow: Gravecrow, emberfox: Emberfox,
};
for (const [kind, Kind] of Object.entries(KINDS)) registerActor(kind, (ctx, at, o) => new Kind(ctx, at, o));
