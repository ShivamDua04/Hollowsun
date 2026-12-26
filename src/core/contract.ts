import type * as THREE from 'three';
import type { World } from '../world';
import type { Player } from '../player';
import type { Quality, Settings } from '../settings';
import type { Difficulty, Stakes } from './stakes';

/**
 * The shared contract. Every system talks to the others only through `Ctx` and the types here,
 * so systems can be built and replaced independently.
 */

// --- Vocabulary -------------------------------------------------------------

/** The seven rites (schools of power). 'steel' is plain weapon damage. */
export type Element = 'steel' | 'cleave' | 'storm' | 'ember' | 'frost' | 'void' | 'blood';
export const ELEMENTS: Element[] = ['steel', 'cleave', 'storm', 'ember', 'frost', 'void', 'blood'];
/** Main colour per element, as sRGB hex. Use for effects, auras, UI and enchantment glows. */
export const ELEMENT_COLOR: Record<Element, number> = {
  steel: 0xe8e4da, cleave: 0xff2e3c, storm: 0x6fb7ff, ember: 0xff7a1f, frost: 0xa8f0ff, void: 0x9a4dff, blood: 0xc4002f,
};

export type SovereignId = 'kagerou' | 'raijuna' | 'goroth' | 'shiora' | 'nihil' | 'vey';
export const SOVEREIGNS: Record<SovereignId, { name: string; title: string; element: Element }> = {
  kagerou: { name: 'Kagerou', title: 'The Thousandth Cut', element: 'cleave' },
  raijuna: { name: 'Raijuna', title: 'Bride of the Storm', element: 'storm' },
  goroth: { name: 'Goroth', title: 'The Furnace Saint', element: 'ember' },
  shiora: { name: 'Shiora', title: 'Conductor of the Pale Choir', element: 'frost' },
  nihil: { name: 'Nihil', title: 'The King Who Is Not There', element: 'void' },
  vey: { name: 'Vey', title: 'The Sixth Mouth', element: 'blood' },
};

export type WeaponClass = 'katana' | 'greatsword' | 'twin' | 'spear' | 'scythe' | 'hammer' | 'rapier';
export type WeaponId =
  | 'gravebrand' | 'mournweight' | 'twinfangs' | 'widowpike' | 'lastharvest'      // forged or found
  | 'thousandcuts' | 'stormpiercer' | 'furnacemaul' | 'choirglass' | 'nullcrown'  // taken from Sovereigns
  | 'sixthmouth';
export const WEAPON_CLASS: Record<WeaponId, WeaponClass> = {
  gravebrand: 'katana', mournweight: 'greatsword', twinfangs: 'twin', widowpike: 'spear', lastharvest: 'scythe',
  thousandcuts: 'katana', stormpiercer: 'spear', furnacemaul: 'hammer', choirglass: 'rapier', nullcrown: 'greatsword',
  sixthmouth: 'katana',
};

/** What the hero wears. The first is what he was buried in, the last five are made from what Sovereigns leave. */
export type GarbId =
  | 'grave-coat' | 'wolf-pelt' | 'crow-mantle' | 'penitent-plate'
  | 'crimson-haori' | 'storm-train' | 'furnace-habit' | 'pale-tailcoat' | 'empty-robe';

// --- Actors and damage ------------------------------------------------------

export type Team = 'player' | 'hollow' | 'beast' | 'neutral';
/** `dazed` and `hobbled` come from fully charged heavy cuts: the next attack is late, or the legs will not lunge. */
export type StatusKind = 'burn' | 'shock' | 'chill' | 'frozen' | 'bleed' | 'stagger' | 'gravity' | 'marked' | 'blind' | 'dazed' | 'hobbled'
  /** Every heavy cut that lands while it lasts is a counter. */
  | 'bared';

export interface Damage {
  amount: number;
  element: Element;
  source: Actor | null;
  /** World-space push, in blocks per second. */
  knockback?: THREE.Vector3;
  /** Stagger damage. Light hits ~10, heavy ~35, rites 20-80. */
  poise?: number;
  crit?: boolean;
  /** A weapon blow with real weight behind it. */
  heavy?: boolean;
  kind?: 'melee' | 'rite' | 'projectile' | 'dot' | 'fall';
  /** Enemy attacks that a well-timed guard can deflect. Defaults to true for melee and projectiles. */
  parryable?: boolean;
  status?: { kind: StatusKind; seconds: number; power?: number };
  /** Where the hit landed, for effects. */
  point?: THREE.Vector3;
  /** Set by the target: the blow was turned aside, so it earns no Dread and carries no enchantment. */
  glanced?: boolean;
}

export interface Actor {
  readonly id: number;
  readonly kind: string;
  readonly team: Team;
  /** Feet position. */
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly radius: number;
  readonly height: number;
  hp: number;
  maxHp: number;
  readonly alive: boolean;
  readonly isBoss: boolean;
  /** Applies damage and returns what was actually dealt (0 if blocked, dodged or immune). */
  takeDamage(d: Damage): number;
  applyStatus(kind: StatusKind, seconds: number, power?: number): void;
  hasStatus(kind: StatusKind): boolean;
}

export interface Projectile {
  pos: THREE.Vector3; vel: THREE.Vector3; radius: number; life: number;
  team: Team; damage: Damage;
  /** Blocks/s^2 downwards. */
  gravity?: number;
  /** Turn rate towards a target, radians per second. */
  homing?: { target: Actor; rate: number };
  /** Keeps flying through actors, hitting each one once. */
  pierce?: boolean;
  mesh?: THREE.Object3D;
  onHit?: (p: Projectile, target: Actor | null) => void;
  onUpdate?: (p: Projectile, dt: number) => void;
}

export interface ActorsApi {
  readonly list: readonly Actor[];
  readonly player: Actor;
  /** Creates a registered actor kind. Returns null if the kind is unknown. */
  spawn(kind: string, pos: THREE.Vector3, opts?: { tier?: number; site?: string; marker?: string }): Actor | null;
  remove(a: Actor): void;
  kinds(): string[];
  /** Living actors hostile to `team` near a point. */
  hostiles(team: Team, at: THREE.Vector3, radius: number): Actor[];
  /** Hits everything hostile to the source team in a sphere. Returns the victims. */
  damageArea(team: Team, at: THREE.Vector3, radius: number, d: Damage, falloff?: boolean): Actor[];
  /** Hits everything in a cone from `at` along `dir`. `angle` is the half-angle in radians. */
  damageCone(team: Team, at: THREE.Vector3, dir: THREE.Vector3, range: number, angle: number, d: Damage): Actor[];
  /** Hits everything within `radius` of a segment (beams, thrusts, slashes). */
  damageLine(team: Team, a: THREE.Vector3, b: THREE.Vector3, radius: number, d: Damage): Actor[];
  shoot(p: Projectile): void;
}

// --- Hero, humanoid models --------------------------------------------------

export type HeroAnim =
  | 'slash1' | 'slash2' | 'slash3' | 'slash4' | 'heavyCharge' | 'heavy' | 'airSlash' | 'plunge'
  | 'guard' | 'parry' | 'dash' | 'dashSlash' | 'execute'
  /** Casting poses: point finger, open palm, raise to the sky, slam the ground, sweep, hand sign, draw. */
  | 'castPoint' | 'castPalm' | 'castRaise' | 'castSlam' | 'castSweep' | 'castSign' | 'castDraw'
  | 'drink' | 'hurt' | 'death' | 'rise' | 'interact';

export interface HeroMotion {
  pos: THREE.Vector3; yaw: number; pitch: number;
  /** Local movement: +z forward, +x right, blocks per second. */
  move: THREE.Vector2; speed: number; vy: number;
  onGround: boolean; sneaking: boolean; sprinting: boolean; swimming: boolean; flying: boolean;
  stride: number; walk: number;
  /** Light where the hero stands, linear RGB. */
  light: THREE.Color;
  time: number;
}

export interface HeroApi {
  readonly root: THREE.Object3D;
  /** Starts an animation, returns its length in seconds. `onHit` fires on the impact frame. Works in both cameras. */
  play(anim: HeroAnim, o?: { speed?: number; onHit?: () => void }): number;
  stop(anim?: HeroAnim): void;
  readonly current: HeroAnim | null;
  /** `level` is how far it has been forged, which changes how it looks. */
  setWeapon(id: WeaponId | null, enchant: Element | null, level?: number): void;
  setGarb(id: GarbId): void;
  /** How brightly the garb's lights burn, 0..1. Shows what its effect has stored. */
  setGarbGlow(v: number): void;
  /** Lets the held weapon and the garb blaze up for a moment. */
  flare(): void;
  /** Shows a block (or nothing) in the hand instead of a weapon. */
  setBlock(id: number | null): void;
  /** Flaming aura around the body. 0 is off, 1 is full power. */
  setAura(color: number, intensity: number): void;
  setView(firstPerson: boolean): void;
  /** World position of a hand, valid in both cameras. */
  hand(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3;
  /** World-space weapon segment, for trails and hit effects. */
  blade(base: THREE.Vector3, tip: THREE.Vector3): void;
  update(dt: number, m: HeroMotion): void;
  /** Draws first-person arms and weapon on top of the finished scene. */
  renderView(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void;
}

/** Look of an anime-proportioned humanoid, shared by the hero, NPCs, enemies and some bosses. */
export interface HumanoidLook {
  /** Height in blocks. */
  height: number;
  skin: number; hair: number;
  hairStyle: 'spiky' | 'long' | 'ponytail' | 'bob' | 'hood' | 'bald' | 'wild';
  eyes: number; eyeGlow?: number;
  outfit: 'coat' | 'robe' | 'armor' | 'kimono' | 'rags' | 'dress';
  primary: number; secondary: number; accent: number;
  mask?: 'none' | 'half' | 'fox' | 'blank' | 'oni' | 'veil';
  cape?: boolean; scarf?: boolean;
  /** The eyes never open. */
  blind?: boolean;
}
export type HumanoidAnim = HeroAnim | 'idle' | 'talk' | 'sit' | 'kneel' | 'hover' | 'taunt' | 'spin' | 'stagger';
export interface Humanoid {
  readonly root: THREE.Object3D;
  play(anim: HumanoidAnim, o?: { speed?: number; loop?: boolean; onHit?: () => void }): number;
  setWeapon(id: WeaponId | null, enchant?: Element | null): void;
  hand(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3;
  blade(base: THREE.Vector3, tip: THREE.Vector3): void;
  /** `speed` is ground speed in blocks/s and drives the walk cycle. */
  update(dt: number, s: { speed: number; onGround: boolean; light: THREE.Color; time: number }): void;
  /** White flash when hit, 0..1. */
  setFlash(v: number): void;
  dispose(): void;
}

// --- Effects ----------------------------------------------------------------

export interface FxApi {
  /** Crescent slash. `dir` is where it faces, `roll` tilts it, `size` is its radius in blocks. */
  slash(at: THREE.Vector3, dir: THREE.Vector3, o: { color: number; size: number; roll?: number; seconds?: number; thickness?: number }): void;
  /** Jagged bolt between two points. */
  lightning(a: THREE.Vector3, b: THREE.Vector3, o: { color: number; width?: number; seconds?: number; branches?: number }): void;
  /** Sparks or motes flying outwards. */
  burst(at: THREE.Vector3, o: { color: number; count?: number; speed?: number; size?: number; seconds?: number; gravity?: number; dir?: THREE.Vector3; spread?: number }): void;
  /** Expanding ground shockwave. */
  ring(at: THREE.Vector3, o: { color: number; radius: number; seconds?: number; width?: number }): void;
  beam(a: THREE.Vector3, b: THREE.Vector3, o: { color: number; width: number; seconds?: number }): void;
  explosion(at: THREE.Vector3, o: { color: number; radius: number; seconds?: number }): void;
  /** Warning shape on the ground before an enemy attack lands. */
  telegraph(at: THREE.Vector3, o: { color: number; radius: number; seconds: number; dir?: THREE.Vector3; angle?: number; length?: number }): void;
  /** Ribbon that follows two moving points until `alive` returns false. */
  trail(sample: (base: THREE.Vector3, tip: THREE.Vector3) => void, o: { color: number; seconds?: number; alive: () => boolean; boost?: number }): void;
  /** Short-lived glow. There is no per-block light cost. */
  light(at: THREE.Vector3, o: { color: number; intensity: number; radius: number; seconds: number }): void;
  smoke(at: THREE.Vector3, o: { color: number; count?: number; size?: number; seconds?: number; rise?: number }): void;
  update(dt: number): void;
}

export interface PostApi {
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, overlay: () => void): void;
  setSize(w: number, h: number, pixelRatio: number): void;
  /** Graphics preset: low drops smoothing, light shafts and part of the glow. */
  setQuality(level: Quality): void;
  /** Full-screen flash of colour. */
  flash(color: number, strength: number, seconds: number): void;
  /** Lens punch on heavy hits: 0..1. */
  impact(strength: number): void;
  /** Recolours the world while a Domain is open. Pass null to return to normal. */
  domain(color: number | null, seconds?: number): void;
  /** 0..1, how close the player is to dying. */
  danger(v: number): void;
  update(dt: number): void;
}

/** 'dawn' is the morning after the good ending. */
export type SkyMood = SovereignId | 'calm' | 'dawn';
export interface SkyApi {
  /** 0 = dusk begins, 0.66 = deep night, wraps at 1. There is no ordinary daylight in this world. */
  time: number;
  /** Shards returned, 0..5. The eclipse cracks and brightens with each one. */
  shards: number;
  readonly light: THREE.DirectionalLight;
  readonly isNight: boolean;
  /** Temporary override used by boss arenas and Domains, or null. */
  setMood(mood: SkyMood | null): void;
  /** The same, for a rite in progress: it covers the mood above, which returns when this is null again. */
  setCastMood(mood: SovereignId | null): void;
  /** Shadow map size in texels, or 0 for no shadows. */
  setShadowQuality(size: number): void;
  update(dt: number, eye: THREE.Vector3): void;
  dispose(): void;
}

// --- Sound ------------------------------------------------------------------

export type SfxName =
  | 'swing' | 'swingHeavy' | 'hit' | 'hitHeavy' | 'crit' | 'guard' | 'parry' | 'dash' | 'jump' | 'hurt' | 'heal' | 'death'
  | 'cleave' | 'thunder' | 'zap' | 'fire' | 'explosion' | 'nuke' | 'ice' | 'shatter' | 'void' | 'blood' | 'domain' | 'charge' | 'ready'
  | 'enemyHurt' | 'enemyDie' | 'enemyAlert' | 'roar' | 'bossDown' | 'telegraph'
  | 'click' | 'open' | 'close' | 'equip' | 'craft' | 'enchant' | 'loot' | 'coin' | 'levelUp' | 'quest' | 'shrine' | 'whisper' | 'talk' | 'denied' | 'bell'
  // The grave chain
  | 'chainThrow' | 'chainWhistle' | 'chainBiteStone' | 'chainBiteFlesh' | 'chainTaut' | 'chainReel' | 'chainYank' | 'chainCreak' | 'chainRelease' | 'chainArrive' | 'chainMiss' | 'chainRetract'
  // The blade: heavy and light cuts, and what they leave behind
  | 'heavyCharge' | 'heavyFull' | 'heavyImpact' | 'daze' | 'hobble' | 'lightTick' | 'bleedTear' | 'execute' | 'executeReady'
  // Home, graves and raids
  | 'graveAppear' | 'graveRecover' | 'raidBell' | 'raidApproach' | 'hearthLight' | 'strongbox' | 'forge' | 'forge3' | 'forge6' | 'forge10'
  // One readable signature per elemental reaction, and a Sovereign changing phase
  | 'rxShatter' | 'rxGrave' | 'rxColdwire' | 'rxBackdraft' | 'rxWhiteout' | 'rxEatensun' | 'rxCauterise' | 'rxRedcircuit' | 'phaseTurn';
export type MusicMood = 'title' | 'explore' | 'night' | 'sanctuary' | 'dungeon' | 'combat' | 'dialogue' | 'victory' | 'death' | 'dawn' | 'eclipse' | SovereignId;
export type BlockSound = 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'glass' | 'cloth';

export interface AudioApi {
  /** Must be called from a click or key press. */
  start(): void;
  /** Master volume. Each is 0..1. */
  setVolume(v: number): void;
  setMusicVolume(v: number): void;
  setEffectsVolume(v: number): void;
  setAmbienceVolume(v: number): void;
  sfx(name: SfxName, o?: { at?: THREE.Vector3; volume?: number; pitch?: number }): void;
  /** Sovereign fights, victories and endings hold the music; exploring moods hand it back to the world. */
  music(mood: MusicMood): void;
  /** Boss phase or danger, 0..1, adds layers to the current track. */
  intensity(v: number): void;
  step(k: BlockSound): void; dig(k: BlockSound): void; break(k: BlockSound): void; place(k: BlockSound): void;
  land(k: BlockSound, speed: number): void; splash(speed: number): void;
  update(dt: number, listener: THREE.Vector3, yaw: number): void;
}

// --- Rites (powers) ---------------------------------------------------------

export type RiteSlot = 0 | 1 | 2 | 3 | 'domain';
export interface RiteDef {
  id: string; name: string; school: Element;
  /** One vivid sentence for the menu. */
  description: string;
  /** Dread spent. */
  cost: number; cooldown: number;
  /** 'hold' rites charge while the key is down and fire on release. */
  input: 'tap' | 'hold';
  domain?: boolean;
  /** How it is learned. */
  unlock: { level?: number; sovereign?: SovereignId };
}
export interface RitesApi {
  readonly defs: readonly RiteDef[];
  readonly known: ReadonlySet<string>;
  readonly equipped: (string | null)[]; // 4 slots
  domainRite: string | null;
  /** The domain currently open, if any. */
  readonly activeDomain: { school: Element; left: number } | null;
  learn(id: string): void;
  equip(id: string, slot: RiteSlot): void;
  /** Key pressed or released. */
  press(slot: RiteSlot): void;
  release(slot: RiteSlot): void;
  /** Seconds of cooldown left. */
  cooldown(id: string): number;
  /** 0..1 while a hold rite is charging. */
  readonly charge: number;
  update(dt: number): void;
  serialize(): unknown; restore(data: unknown): void;
}

// --- Combat (player side) ---------------------------------------------------

/** What happens when one element meets the mark another has left. */
export interface ReactionsApi {
  /** The player's blow lands on an enemy, and has not left its own status yet. */
  struck(target: Actor, d: Damage): void;
  /** A status is about to settle on an enemy. */
  touched(target: Actor, kind: StatusKind): void;
}

export interface CombatApi {
  /** The player as an actor that enemies can target. */
  readonly actor: Actor;
  hp: number; readonly maxHp: number;
  /** Dread: the energy that pays for rites. Rises when you hit and are hit. */
  dread: number; readonly maxDread: number;
  stamina: number; readonly maxStamina: number;
  readonly combo: number;
  readonly reactions: ReactionsApi;
  readonly dead: boolean;
  readonly invulnerable: boolean;
  /** In the middle of a dodge. */
  readonly dodging: boolean;
  /** True while a weapon attack, dodge or cast prevents building. */
  readonly busy: boolean;
  /** 0..1 while a heavy cut is charging. */
  readonly charge: number;
  /** A heavy cut has the body: no dodge, no guard until it lands. */
  readonly locked: boolean;
  lockOn: Actor | null;
  /** True when enemies are engaged, for music and regen. */
  readonly inCombat: boolean;
  attack(down: boolean): void;
  guard(down: boolean): void;
  dodge(): void;
  toggleLock(): void;
  heal(amount: number): void;
  spendDread(amount: number): boolean;
  /** Direction the player is aiming, corrected for lock-on and the third-person camera. */
  aim(origin: THREE.Vector3, dir: THREE.Vector3): void;
  /** Prevents acting for a while (cutscenes, big casts). */
  freeze(seconds: number): void;
  /** For `seconds`, the first blow meant for the player goes to `struck` instead of landing. Stance rites use it. */
  brace(seconds: number, struck: (d: Damage) => void): void;
  revive(): void;
  update(dt: number): void;
  serialize(): unknown; restore(data: unknown): void;
}

export interface CameraApi {
  first: boolean;
  shake(strength: number, seconds?: number): void;
  /** Brief field-of-view kick, in degrees. */
  punch(degrees: number): void;
  /** Takes over the camera for a cutscene. Pass null to give it back. */
  cinematic(shot: { from: THREE.Vector3; to: THREE.Vector3; look: THREE.Vector3 | (() => THREE.Vector3); seconds: number; fov?: number } | null): void;
  readonly inCinematic: boolean;
  update(dt: number): void;
}

// --- Items, crafting, enchantments, progression -----------------------------

export type ItemId = string; // weapons use WeaponId, blocks use `block:<number>`
export type Rarity = 'common' | 'rare' | 'cursed' | 'sovereign';
export interface EnchantDef { id: string; name: string; element: Element; description: string; maxLevel: number }
export interface ItemDef {
  id: ItemId; name: string; kind: 'weapon' | 'tool' | 'block' | 'consumable' | 'material' | 'charm' | 'garb' | 'key' | 'furniture';
  rarity: Rarity; description: string; stack: number;
  weapon?: { class: WeaponClass; damage: number; speed: number; poise: number; element: Element };
  use?: (ctx: Ctx) => boolean;
}
export interface ItemStack { id: ItemId; count: number; level?: number; enchants?: { id: string; level: number }[] }
export interface Recipe { id: string; out: ItemStack; needs: { id: ItemId; count: number }[]; station: 'hand' | 'forge' | 'altar'; unlocked?: (ctx: Ctx) => boolean }
export interface PlayerStats {
  maxHp: number; maxDread: number; maxStamina: number;
  /** Multipliers around 1. */
  attack: number; rite: number; defense: number; speed: number;
  critChance: number; critDamage: number; dreadGain: number; lifesteal: number;
}
export interface SkillDef { id: string; name: string; description: string; max: number; cost: (rank: number) => number; needs?: string; branch?: string; tier?: number }

/** How well hidden and how well built a hearth is, as the dead see it. */
export interface Safety {
  /** 0..100. */
  score: number;
  word: 'Hidden' | 'Quiet' | 'Exposed' | 'Hunted';
  /** The changes that would help most, best first, as short phrases. */
  fixes: string[];
}

/** The player's own place: a hearth to wake at, strongboxes to fill and weapons on show. */
export interface HomesteadApi {
  /** True while a raid is coming or under way; set by the director. */
  besieged: () => boolean;
  /** The burning hearth, or null. `stand` is where a traveller arrives. */
  readonly hearth: { readonly x: number; readonly y: number; readonly z: number; readonly stand: THREE.Vector3 } | null;
  nearHearth(x: number, z: number, radius: number): boolean;
  /** Last judgement of the burning hearth, or null before there is one. Raids come more often to a poor one. */
  readonly safety: Safety | null;
  /** The strongbox being looked into. `linked` ones can be used from any forge or altar. */
  readonly box: { readonly slots: readonly (ItemStack | null)[]; readonly linked: boolean } | null;
  /** Sets down the furniture in hand. Says why when it cannot. */
  place(x: number, y: number, z: number): boolean;
  /** Whether the furniture in a cell may be taken up. Says why when it may not. */
  mayBreak(x: number, y: number, z: number): boolean;
  /** Moves one stack from the bag into the open strongbox, or back. */
  stash(slot: number): boolean;
  unstash(index: number): boolean;
  stashMaterials(): void;
  unstashAll(): void;
}

export interface RpgApi {
  readonly items: ReadonlyMap<ItemId, ItemDef>;
  readonly recipes: readonly Recipe[];
  readonly enchants: readonly EnchantDef[];
  readonly skills: readonly SkillDef[];
  /** 9 hotbar slots followed by 27 bag slots. */
  readonly slots: (ItemStack | null)[];
  selected: number;
  readonly held: ItemStack | null;
  readonly heldDef: ItemDef | null;
  /** Equipped charms, up to 3. */
  readonly charms: (ItemStack | null)[];
  /** Ash and materials left where the player died, oldest first. Walking into one takes it all back. */
  readonly graves: readonly { readonly pos: THREE.Vector3; readonly ash: number; readonly items: readonly ItemStack[] }[];
  /** What is worn over it all, and everything in the wardrobe, which takes no room in the bag. */
  readonly garb: GarbId;
  readonly garbs: ReadonlySet<GarbId>;
  readonly level: number; readonly xp: number; readonly xpNext: number;
  /** Ash: dropped by the Hollow, spent on forging, enchanting and skills. */
  ash: number;
  readonly skillPoints: number;
  readonly stats: PlayerStats;
  give(id: ItemId, count?: number, silent?: boolean): void;
  take(id: ItemId, count?: number): boolean;
  count(id: ItemId): number;
  /** What there is to craft with: the bag, and the strongboxes near the hearth. */
  stock(id: ItemId): number;
  readonly homestead: HomesteadApi;
  select(slot: number): void;
  move(from: number, to: number): void;
  equipCharm(slot: number, index: number): void;
  /** Puts on a garb you own. */
  equipGarb(id: GarbId): boolean;
  /** True while a charm or garb is worn. */
  wears(id: ItemId): boolean;
  /** The garb's chance to make a blow miss. True if it did. */
  wardOff(d: Damage): boolean;
  /** Uses a consumable in a slot. */
  use(slot: number): boolean;
  canCraft(r: Recipe): boolean;
  craft(id: string): boolean;
  /** Adds or upgrades an enchantment on a weapon slot. */
  enchant(slot: number, enchantId: string): boolean;
  enchantCost(slot: number, enchantId: string): number;
  /** Materials for the next level of an enchantment. */
  enchantNeeds(slot: number, enchantId: string): { id: ItemId; count: number }[];
  /** How many different enchantments the weapon in a slot can hold. */
  enchantSlots(slot: number): number;
  /** Damage of the weapon in a slot, at its own level or another one for previews. */
  weaponDamage(slot: number, level?: number): number;
  /** Turns the stack in a slot into ash. */
  salvage(slot: number): boolean;
  salvageValue(slot: number): number;
  /** Tidies the bag. */
  sort(): void;
  /** Drinks the best flask at hand, or as soon as the hands are free. */
  quickFlask(): boolean;
  upgradeWeapon(slot: number): boolean;
  upgradeCost(slot: number): { ash: number; needs: { id: ItemId; count: number }[] };
  rank(skill: string): number;
  learnSkill(id: string): boolean;
  addXp(n: number): void;
  /** New Game+: Sovereigns may be fought and rewarded again, and any graves come home. */
  newCycle(): void;
  /** Data-URL icon, at least 64px. */
  icon(id: ItemId): string;
  update(dt: number): void;
  serialize(): unknown; restore(data: unknown): void;
}

// --- Story, quests, UI ------------------------------------------------------

export interface Line { who: string; text: string; choices?: string[] }
export interface QuestView { id: string; title: string; detail: string; chapter: string; done: boolean; active: boolean; target?: THREE.Vector3 }
export interface StoryApi {
  readonly chapter: number;
  readonly quests: readonly QuestView[];
  readonly slain: ReadonlySet<SovereignId>;
  /** Called once when a story world is first entered, and on every load. */
  begin(fresh: boolean): void;
  /** New Game+: the story, quests and Sovereigns start over. Maps, lanterns and lore stay. */
  newCycle(): void;
  update(dt: number): void;
  serialize(): unknown; restore(data: unknown): void;
}

export type Screen = 'title' | 'pause' | 'play' | 'panel' | 'dialogue' | 'dead';
export type PanelId = 'inventory' | 'forge' | 'altar' | 'rites' | 'skills' | 'journal' | 'map' | 'strongbox';
export interface UiApi {
  readonly screen: Screen;
  show(s: Screen): void;
  open(panel: PanelId): void;
  closePanel(): void;
  /** Big dramatic text. */
  banner(o: { title: string; subtitle?: string; kind: 'sovereign' | 'place' | 'victory' | 'death' | 'chapter'; seconds?: number }): void;
  /** Dialogue box that pauses the action. `done` gets the last choice index. */
  dialogue(lines: Line[], done?: (choice: number) => void): void;
  /** Spoken line that does not interrupt play, such as Vey's whispers. */
  subtitle(who: string, text: string, seconds?: number): void;
  toast(text: string): void;
  /** `stagger` is 0..1, how close it is to breaking. `broken` while it can be finished. */
  boss(b: { name: string; title: string; hp: number; phase: number; phases: number; color: number; stagger?: number; broken?: boolean } | null): void;
  /** A blow is about to land on the player, and this is the answer to it. */
  cue(kind: 'parry' | 'dodge'): void;
  damage(at: THREE.Vector3, amount: number, o?: { crit?: boolean; element?: Element; toPlayer?: boolean; text?: string }): void;
  prompt(text: string | null): void;
  /** Fraction 0..1 of the world being ready. */
  setReady(progress: number, hasSave: boolean): void;
  update(dt: number): void;
}

/** What the game does when UI buttons are pressed. Provided by main.ts. */
export interface UiHooks {
  play(): void; quit(): void; newWorld(o: { seed: string; mode: GameMode; difficulty: Difficulty }): void;
  settingsChanged(): void; respawn(): void;
  /** New Game+, once an ending has been reached. */
  again(): void;
  /** Writes this world to a file the player keeps. */
  download(): void;
  /** Reads a save file: what it holds, in a line, or why it cannot be used. */
  read(file: File): Promise<{ about: string } | { why: string }>;
  /** Puts the world read last in place of this one, for good. */
  replace(): void;
  /** The Long Night, a boss rush that never touches the save. */
  night(o: { heralds: boolean }): void;
}

// --- World places -----------------------------------------------------------

export interface Site {
  id: string;
  kind: 'sanctuary' | 'arena' | 'dungeon' | 'shrine' | 'landmark';
  name: string;
  /** Ground centre. */
  x: number; y: number; z: number;
  radius: number;
  sovereign?: SovereignId;
  /** Difficulty 1..6. */
  tier: number;
}
/** A spot placed by the world generator for another system to bring to life. */
export interface Marker {
  id: string;
  kind: 'enemy' | 'elite' | 'dungeonBoss' | 'chest' | 'npc' | 'shrine' | 'forge' | 'altar' | 'bossSpawn' | 'lore';
  /** Enemy kind, NPC id, chest quality or lore id. */
  type?: string;
  x: number; y: number; z: number; yaw?: number;
  tier: number; site: string;
}

export interface Interactable { id: string; pos: THREE.Vector3; radius: number; prompt: string; use(): void }

// --- Events -----------------------------------------------------------------

export interface GameEvents {
  damage: { target: Actor; info: Damage; dealt: number };
  kill: { actor: Actor; byPlayer: boolean; info: Damage };
  parry: { attacker: Actor | null };
  reaction: { id: string; target: Actor };
  /** A blow was stopped by the guard, but not parried. */
  blocked: { attacker: Actor | null };
  /** A jump taken off nothing but air. */
  airJump: Record<string, never>;
  perfectDodge: { attacker: Actor | null };
  /** The player's weapon came down. `victims` are those it hurt or was stopped by. */
  swung: { kind: 'light' | 'heavy' | 'sprint' | 'launcher' | 'air' | 'charge' | 'plunge'; from: THREE.Vector3; dir: THREE.Vector3; range: number; landed: number; victims: readonly Actor[] };
  playerDeath: Record<string, never>;
  respawn: Record<string, never>;
  cast: { rite: RiteDef; charge: number };
  siteEntered: { site: Site };
  /** `gate` is where the player stood before stepping in. */
  sovereignEngaged: { id: SovereignId; gate?: THREE.Vector3 };
  sovereignPhase: { id: SovereignId; phase: number };
  sovereignSlain: { id: SovereignId };
  dungeonCleared: { site: Site };
  chestOpened: { marker: Marker };
  itemGained: { id: ItemId; count: number };
  crafted: { recipe: Recipe };
  /** A weapon was tempered to a new level. */
  forged: { stack: ItemStack };
  enchanted: { stack: ItemStack; enchant: string };
  levelUp: { level: number };
  riteLearned: { rite: RiteDef };
  /** Any rest, at a road lantern or at the player's own hearth. */
  rested: Record<string, never>;
  /** Rest at a road lantern. Comes after `rested`. */
  shrineRest: { id: string };
  npcTalk: { id: string };
  loreRead: { id: string };
  blockBroken: { id: number; x: number; y: number; z: number };
  blockPlaced: { id: number; x: number; y: number; z: number };
}
export interface EventBus {
  on<K extends keyof GameEvents>(name: K, fn: (e: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(name: K, e: GameEvents[K]): void;
}

// --- The context ------------------------------------------------------------

export type GameMode = 'story' | 'builder';
export interface Ctx {
  readonly mode: GameMode;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly settings: Settings;
  /** Difficulty and New Game+ cycle. Read the rules live: Hard can be eased to Normal mid-game. */
  readonly stakes: Stakes;
  readonly events: EventBus;
  world: World; player: Player;
  sky: SkyApi; post: PostApi; fx: FxApi; audio: AudioApi; ui: UiApi;
  actors: ActorsApi; hero: HeroApi; cam: CameraApi;
  combat: CombatApi; rites: RitesApi; rpg: RpgApi; story: StoryApi;
  /** Seconds of game time, affected by hitstop and slow motion. */
  time: number;
  /** Things the player can use with E. Add and remove freely. */
  readonly interactables: Map<string, Interactable>;
  /** Persistent flags shared by all systems, e.g. opened chests and slain bosses. */
  readonly flags: Set<string>;
  /** Freezes the action for a few frames so hits land hard. */
  hitstop(seconds: number): void;
  slowmo(scale: number, seconds: number): void;
  /** Linear RGB light at a position, for shading models that are not blocks. */
  lightAt(p: THREE.Vector3, out: THREE.Color): THREE.Color;
  /** Colour of a block's debris. */
  debris(x: number, y: number, z: number, id: number): void;
  /** Blows a crater. Protected places are not damaged. */
  crater(at: THREE.Vector3, radius: number, o?: { scorch?: number; debris?: boolean }): void;
  /** Sites near a point, closest first. */
  sites(x: number, z: number, radius: number): Site[];
  save(): void;
  /** Moves the place the player wakes up at. Returns where it was before. */
  respawnAt(p: THREE.Vector3): THREE.Vector3;
}
