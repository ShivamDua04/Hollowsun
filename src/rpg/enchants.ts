import type { EnchantDef, ItemId } from '../core/contract';
import type { PartialMods } from './mods';

export interface EnchantInfo extends EnchantDef {
  /** Material spent at the altar, twice the level being bought. */
  reagent: ItemId;
  /** Ash for the first level. */
  ash: number;
  /** Bonus per level while the weapon is held. Triggered effects are in procs.ts. */
  mods?: PartialMods;
}

/**
 * An enchantment's element tells the combat system which status its hits apply,
 * so purely numeric ones are 'steel' and leave the weapon's own element alone.
 */
export const ENCHANTS: EnchantInfo[] = [
  { id: 'emberbite', name: 'Emberbite', element: 'ember', maxLevel: 3, reagent: 'ember-core', ash: 90,
    description: 'Cuts keep burning. The burning burst when they die, and pass it on.' },
  { id: 'stormcall', name: 'Stormcall', element: 'storm', maxLevel: 3, reagent: 'storm-glass', ash: 90,
    description: 'Every third hit arcs to two more enemies, and one more per level.' },
  { id: 'rimeheart', name: 'Rimeheart', element: 'frost', maxLevel: 3, reagent: 'frost-tear', ash: 100,
    description: 'Hits chill. Every sixth hit freezes solid, sooner with each level.' },
  { id: 'gravewell', name: 'Gravewell', element: 'void', maxLevel: 3, reagent: 'void-silk', ash: 110,
    description: 'Every fifth hit opens a small grave in the air and drags everyone to it.' },
  { id: 'echo', name: 'Echo Cut', element: 'cleave', maxLevel: 3, reagent: 'spirit-thread', ash: 80,
    description: 'A second blade follows yours. 18% chance per level to cut again for half damage.' },
  { id: 'redthirst', name: 'Redthirst', element: 'blood', maxLevel: 3, reagent: 'blood-amber', ash: 100, mods: { lifesteal: 0.02 },
    description: 'The sword drinks first, then you. Heals 2% of damage per level.' },
  { id: 'requiem', name: 'Requiem', element: 'blood', maxLevel: 3, reagent: 'bone-shard', ash: 85,
    description: 'Kills under this blade feed it: +6% weapon damage per level for 6 seconds, up to three times.' },

  { id: 'keen', name: 'Keen', element: 'steel', maxLevel: 5, reagent: 'hollow-iron', ash: 45, mods: { critChance: 0.04 },
    description: 'It knows where the seams are. +4% critical chance per level.' },
  { id: 'cruelty', name: 'Cruelty', element: 'steel', maxLevel: 5, reagent: 'beast-sinew', ash: 45, mods: { critDamage: 0.12 },
    description: 'Takes the long way out. +12% critical damage per level.' },
  { id: 'burden', name: 'Burden', element: 'steel', maxLevel: 5, reagent: 'bone-shard', ash: 50, mods: { attack: 0.06 },
    description: 'Heavier for them than for you. +6% weapon damage per level.' },
  { id: 'psalm', name: 'Psalm', element: 'steel', maxLevel: 5, reagent: 'spirit-thread', ash: 50, mods: { rite: 0.06 },
    description: 'Verses down the fuller. +6% rite damage per level.' },
  { id: 'dreadfang', name: 'Dreadfang', element: 'steel', maxLevel: 3, reagent: 'void-silk', ash: 70, mods: { dreadGain: 0.12 },
    description: 'Vey likes this one. +12% Dread gained per level.' },
  { id: 'palisade', name: 'Palisade', element: 'steel', maxLevel: 3, reagent: 'hollow-iron', ash: 60, mods: { defense: 0.07 },
    description: 'A blade that would rather be a wall. +7% defence per level.' },
  { id: 'gravetax', name: 'Grave Tax', element: 'steel', maxLevel: 3, reagent: 'cinder', ash: 40, mods: { ash: 0.12, luck: 0.06 },
    description: 'The dead pay their way. +12% ash and slightly better drops per level.' },
];
export const ENCHANT_BY_ID: ReadonlyMap<string, EnchantInfo> = new Map(ENCHANTS.map((e) => [e.id, e]));
