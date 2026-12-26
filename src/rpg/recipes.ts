import type { ItemId, Recipe, SovereignId } from '../core/contract';
import { blockId } from '../blocks';
import { SOVEREIGN_RELIC } from './items';
import { REMNANTS } from './garbs';
import { host } from './host';

/** `#key` is shorthand for a block. */
const item = (id: string): ItemId => (id.startsWith('#') ? `block:${blockId(id.slice(1))}` : id);
type Needs = Record<string, number>;
const make = (station: Recipe['station'], out: string, count: number, needs: Needs, o: { id?: string; unlocked?: Recipe['unlocked'] } = {}): Recipe => ({
  id: o.id ?? out.replace('#', ''), station, out: { id: item(out), count },
  needs: Object.entries(needs).map(([id, n]) => ({ id: item(id), count: n })), unlocked: o.unlocked,
});
const hand = make.bind(null, 'hand'), forge = make.bind(null, 'forge'), altar = make.bind(null, 'altar');

/** Sovereign charms appear once you hold what they left behind. */
const relicFound = (s: SovereignId): Recipe['unlocked'] => (ctx) => ctx.mode === 'builder' || ctx.rpg.stock(SOVEREIGN_RELIC[s]!) > 0;
const remnantFound = (s: SovereignId): Recipe['unlocked'] => (ctx) => ctx.mode === 'builder' || ctx.rpg.stock(REMNANTS[s]!.id) > 0;
const heraldFallen = (kind: string): Recipe['unlocked'] => (ctx) => ctx.mode === 'builder' || ctx.flags.has(`known:${kind}`);
/** Some work is beyond Maren until the first Sovereign falls. */
const afterFirstSovereign: Recipe['unlocked'] = (ctx) => ctx.mode === 'builder' || host(ctx).slain > 0;

export const RECIPES: Recipe[] = [
  // A place of your own, by hand
  hand('hearth', 1, { '#stone': 12, '#dark_planks': 4, cinder: 2 }),
  hand('hearth', 1, { '#blackstone': 12, '#dark_planks': 4, cinder: 2 }, { id: 'hearth-blackstone' }),
  hand('strongbox', 1, { '#dark_planks': 8, 'hollow-iron': 1 }),
  hand('trophy-stand', 1, { '#dark_planks': 4, 'bone-shard': 3 }),
  hand('bedroll', 1, { 'spirit-thread': 2, '#dark_planks': 1 }),
  hand('workbench', 1, { '#dark_planks': 6, 'hollow-iron': 2 }),

  // Building, by hand
  hand('#dark_planks', 4, { '#crimson_log': 1 }),
  hand('#dark_planks', 4, { '#pale_log': 1 }, { id: 'dark_planks-pale' }),
  hand('#oak_planks', 4, { '#oak_log': 1 }),
  hand('#birch_planks', 4, { '#birch_log': 1 }),
  hand('#spruce_planks', 4, { '#spruce_log': 1 }),
  hand('#torch', 6, { cinder: 1, '#dark_planks': 1 }),
  hand('#soul_lantern', 2, { 'hollow-iron': 1, 'spirit-thread': 1, cinder: 1 }),
  hand('#paper_screen', 3, { '#dark_planks': 1, '#pale_reed': 2 }),
  hand('#paper_screen', 3, { '#dark_planks': 1, 'spirit-thread': 1 }, { id: 'paper_screen-thread' }),
  hand('#blackstone_bricks', 4, { '#blackstone': 4 }),
  hand('#cracked_bricks', 4, { '#blackstone_bricks': 4 }),
  hand('#moss_brick', 4, { '#blackstone_bricks': 4, '#pale_reed': 1 }),
  hand('#stone_bricks', 4, { '#stone': 4 }),
  hand('#cobble', 2, { '#stone': 2 }),
  hand('#sandstone', 1, { '#sand': 3 }),
  hand('#bone', 1, { 'bone-shard': 4 }),
  hand('bone-shard', 3, { '#bone': 1 }),
  hand('#cursed_cloth', 2, { 'spirit-thread': 2 }),
  hand('spirit-thread', 1, { '#cursed_cloth': 2 }, { id: 'unpick-cloth' }),
  hand('#wool_white', 2, { 'spirit-thread': 1, '#pale_leaves': 1 }),
  hand('#wool_red', 2, { '#wool_white': 2, '#spider_lily': 1 }),
  hand('#wool_black', 2, { '#wool_white': 2, cinder: 1 }),
  hand('#bookshelf', 1, { '#dark_planks': 3, '#paper_screen': 1 }),

  // Supplies, by hand
  hand('crimson-tonic', 1, { '#spider_lily': 2, 'beast-sinew': 1 }),
  hand('gravesalt', 1, { 'bone-shard': 2, '#ash': 2 }),
  hand('storm-tea', 1, { '#pale_reed': 2, 'beast-sinew': 1 }),
  hand('cinder-pot', 2, { cinder: 2, 'hollow-iron': 1 }),
  hand('homeward-candle', 1, { 'spirit-thread': 1, cinder: 1 }),

  // Building, at the forge
  forge('#glass', 4, { '#ash': 4, cinder: 1 }),
  forge('#glass', 4, { '#sand': 4, cinder: 1 }, { id: 'glass-sand' }),
  forge('#bricks', 4, { '#dirt': 4, cinder: 1 }),
  forge('#roof_tile', 6, { '#grave_soil': 4, cinder: 1 }),
  forge('#roof_tile', 6, { '#dirt': 4, cinder: 1 }, { id: 'roof_tile-dirt' }),
  forge('#iron_grate', 4, { 'hollow-iron': 1 }),
  forge('#stone', 4, { '#cobble': 4, cinder: 1 }),
  forge('#lamp', 2, { '#glass': 1, 'storm-glass': 1 }),
  forge('#gilded_brick', 4, { '#blackstone_bricks': 4, 'blood-amber': 1 }),
  forge('#marble', 4, { '#bone': 2, '#stone': 2 }),
  forge('#frost_brick', 4, { '#stone_bricks': 4, 'frost-tear': 1 }),

  // Arms
  forge('gravepick', 1, { 'hollow-iron': 3, 'bone-shard': 2 }),
  forge('twinfangs', 1, { 'hollow-iron': 7, 'beast-sinew': 4, 'bone-shard': 6 }),
  forge('widowpike', 1, { 'hollow-iron': 9, 'spirit-thread': 7, 'bone-shard': 4 }),
  forge('mournweight', 1, { 'hollow-iron': 16, 'bone-shard': 10, 'storm-glass': 2 }),
  forge('lastharvest', 1, { 'hollow-iron': 14, 'blood-amber': 6, 'void-silk': 4 }, { unlocked: afterFirstSovereign }),

  // Garbs
  forge('wolf-pelt', 1, { 'beast-sinew': 7, 'spirit-thread': 4, 'bone-shard': 6 }, { unlocked: (ctx) => !ctx.rpg.garbs.has('wolf-pelt') }),
  forge('crimson-haori', 1, { 'haori-scrap': 1, 'spirit-thread': 8, 'bone-shard': 12, 'blood-amber': 3 }, { unlocked: remnantFound('kagerou') }),
  forge('storm-train', 1, { 'veil-train': 1, 'storm-glass': 5, 'spirit-thread': 10, 'beast-sinew': 8 }, { unlocked: remnantFound('raijuna') }),
  forge('furnace-habit', 1, { 'saints-plate': 1, 'ember-core': 4, 'hollow-iron': 14, cinder: 20 }, { unlocked: remnantFound('goroth') }),
  forge('pale-tailcoat', 1, { 'choir-button': 1, 'frost-tear': 4, 'spirit-thread': 12, 'bone-shard': 14 }, { unlocked: remnantFound('shiora') }),
  forge('empty-robe', 1, { 'empty-sleeve': 1, 'void-silk': 4, 'spirit-thread': 12, 'sun-splinter': 1 }, { unlocked: remnantFound('nihil') }),

  // Charms, at the forge
  forge('paper-heart', 1, { 'spirit-thread': 5, '#paper_screen': 2 }),
  forge('fox-coin', 1, { 'hollow-iron': 5, 'blood-amber': 1 }),
  forge('bone-abacus', 1, { 'bone-shard': 12, 'hollow-iron': 2 }),
  forge('mawling-tooth', 1, { 'bone-shard': 9, 'beast-sinew': 3 }),
  forge('diggers-lamp', 1, { '#soul_lantern': 2, 'hollow-iron': 4 }),
  forge('storm-anklet', 1, { 'storm-glass': 11, 'beast-sinew': 11 }),
  forge('mirror-shard', 1, { '#glass': 7, 'storm-glass': 5, 'frost-tear': 5 }),
  forge('sun-shard', 1, { 'sun-splinter': 4, 'ember-core': 2 }),

  // The altar
  altar('#rune_stone', 4, { '#blackstone': 4, 'spirit-thread': 1 }),
  altar('#storm_crystal', 1, { 'storm-glass': 2 }),
  altar('#blood_crystal', 1, { 'blood-amber': 2 }),
  altar('#void_glass', 4, { '#glass': 4, 'void-silk': 1 }),
  altar('dread-vial', 1, { 'spirit-thread': 2, '#spider_lily': 2 }),
  altar('frost-bell', 1, { 'frost-tear': 1, 'hollow-iron': 1 }),
  altar('seers-ink', 1, { 'void-silk': 1, cinder: 1 }),
  altar('ash-urn', 1, { 'ember-core': 1, 'bone-shard': 3 }),
  altar('black-candle', 1, { cinder: 8, 'spirit-thread': 4 }),
  altar('crow-feather', 1, { 'beast-sinew': 14, 'spirit-thread': 11, 'storm-glass': 4 }),
  altar('hollow-tongue', 1, { 'blood-amber': 5, 'spirit-thread': 14 }),
  altar('monks-knot', 1, { 'spirit-thread': 22, 'ember-core': 5 }),
  altar('hunger-beads', 1, { 'blood-amber': 11, 'bone-shard': 22 }),
  altar('glass-oath', 1, { '#glass': 11, 'blood-amber': 14, 'sun-splinter': 2 }, { unlocked: afterFirstSovereign }),
  altar('nail-of-spite', 1, { 'hollow-iron': 22, 'blood-amber': 11, 'sun-splinter': 2 }, { unlocked: afterFirstSovereign }),
  altar('drowned-bell', 1, { 'void-silk': 9, 'frost-tear': 7, 'sun-splinter': 2 }, { unlocked: afterFirstSovereign }),
  altar('thousandth-petal', 1, { 'cracked-mask': 1, '#spider_lily': 16, 'spirit-thread': 11 }, { unlocked: relicFound('kagerou') }),
  altar('storm-vow', 1, { 'wedding-veil': 1, 'storm-glass': 14 }, { unlocked: relicFound('raijuna') }),
  altar('saints-cinder', 1, { 'saints-rosary': 1, 'ember-core': 11 }, { unlocked: relicFound('goroth') }),
  altar('choir-mask', 1, { 'silent-score': 1, 'frost-tear': 11 }, { unlocked: relicFound('shiora') }),
  altar('nameless-crown', 1, { 'scratched-name': 1, 'void-silk': 11 }, { unlocked: relicFound('nihil') }),
  // A Herald's charm can be made again, once it has been taken from them.
  altar('drummers-knot', 1, { 'storm-glass': 9, 'spirit-thread': 12 }, { unlocked: heraldFallen('herald-ukon') }),
  altar('kettle-lid', 1, { 'ember-core': 9, 'hollow-iron': 16 }, { unlocked: heraldFallen('herald-tetsubin') }),
  altar('second-voice', 1, { 'frost-tear': 9, 'spirit-thread': 14 }, { unlocked: heraldFallen('herald-suzu') }),
  altar('falling-circle', 1, { 'void-silk': 9, 'beast-sinew': 14 }, { unlocked: heraldFallen('herald-enso') }),
  altar('borrowed-button', 1, { 'blood-amber': 12, 'sun-splinter': 2 }, { unlocked: heraldFallen('herald-borrowed') }),
];
