import type * as THREE from 'three';
import type { Ctx } from '../../core/contract';
import type { Creature, SpawnOpts } from '../mobs/creature';
import { registerActor } from '../system';
import { Borrowed } from './borrowed';
import { Enso } from './enso';
import { Chorister, Suzu } from './suzu';
import { Tetsubin } from './tetsubin';
import { Ukon } from './ukon';

const KINDS: Record<string, new (ctx: Ctx, at: THREE.Vector3, o: SpawnOpts) => Creature> = {
  'herald-ukon': Ukon, 'herald-tetsubin': Tetsubin, 'herald-suzu': Suzu, 'herald-suzu-copy': Chorister, 'herald-enso': Enso, 'herald-borrowed': Borrowed,
};
for (const [kind, Kind] of Object.entries(KINDS)) registerActor(kind, (ctx, at, o) => new Kind(ctx, at, o));
