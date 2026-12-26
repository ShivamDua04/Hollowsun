# HOLLOWSUN: design bible

Dark-fantasy action game in a destructible voxel world. Anime swordplay and overwhelming powers, dungeons, six boss duels.
The first screenshot must read as *this* game: an eaten sun, ink-black land, crimson light, a lone swordsman with a burning aura. It must never read as Minecraft or a mod of it.

## Story
Ninety-nine days ago the sun was eaten. Five **Sovereigns** each swallowed a shard of it and built a court in the dark. Where the light went out, the dead stopped lying still: these are the **Hollow**.

You wake in a grave with your own name on it. Where your heart was there is a black flame, and a voice in it that calls itself **Vey**. Vey is witty, warm, hungry, and always a little too helpful. It teaches you **rites**, powers paid for with **Dread**. Kill the Sovereigns, it says, and we can put the sun back.

- **The Last Lantern**: the sanctuary at spawn, the only place that still has light. **Maren**, blunt old smith who dug your grave. **Tomo**, merchant in a fox mask who lies about everything except prices. **Brother Ash**, blind monk who tends the altar and is afraid of your chest. **Iori**, your sister, a ghost who appears at shrines and will not say how she died.
- **The Sovereigns** were people, and each regrets one thing:
  1. **Kagerou, The Thousandth Cut** (cleave). Duelist, cracked white mask, tattered crimson haori, six floating blades. Killed 999 to protect one person, and she was the thousandth. Arena: a field of swords.
  2. **Raijuna, Bride of the Storm** (storm). Veiled, floating, halo of thunder drums, lightning spears. Still waiting for a wedding. Arena: a broken thunder shrine on a spire.
  3. **Goroth, The Furnace Saint** (ember). Colossal armoured monk, molten core, chains, hammer. Burned his city to keep it warm. Arena: a caldera foundry.
  4. **Shiora, Conductor of the Pale Choir** (frost). Porcelain conductor in a black tailcoat dress, baton, choir of floating masks. Could not bear silence. Arena: a frozen cathedral.
  5. **Nihil, The King Who Is Not There** (void). Empty robes, crown of hands, many eyes, bends gravity. Gave up his own name for peace. Arena: an upturned throne hall.
- **The Heralds** wait beside the road to each court, one per gap, and fight with a small, forgiving copy of that court's trick: **Ukon** (Raijuna's drummer, drums and the spear to shelter by), **Tetsubin** (Goroth's kettle-monk, kiln-brick plates only heavies crack), **Suzu** (Shiora's understudy, the copy who hums), **Ensō** (Nihil's geometer, down goes away, land on the pale islands) and **The Borrowed** (the shape Vey tried on you first, guard and dodge-behind). Each leaves one charm. Like the Sovereigns they count your cuts: four in a row and they flare.
- **The Long Night**: after an ending, every Sovereign back to back on your build, timed. It never touches the save; only the best times are kept.
- **The turn** (after the fifth): the sun was not stolen. *You* opened the sky, 99 days ago, to bring Iori back. Vey answered. Vey is the Sixth Mouth, the one that bit first, and you have been feeding it.
- **Finale**: the Black Meridian. **Vey** wears your face and uses everything you learned. Then a choice: **Dawn** (give the sun back and lie down again) or **Eclipse** (swallow it and rule the dark).

Tone: short lines, dry humour, real sadness. No lore dumps. Original characters only: be inspired by shonen anime and soulslikes, never copy names, designs or lines from them.

## Art direction
- Palette: ink black, bruise violet, bone, with **crimson** as the signature and one element colour at a time as the accent. Light is scarce and always coloured. Ground is ash, grave soil and black grass, with red spider lilies, crimson maples and pale blossom trees.
- The sky always holds the eclipse: a black disc with a burning, cracked corona. "Day" is a long red dusk, "night" is deep indigo. Every shard returned makes it crack and burn brighter.
- Manga energy: inked edges, strong silhouettes, rim light, bloom on powers, hard hit flashes. Characters have anime proportions (about 6.5 heads tall, spiky hair, coats, glowing eyes), built from many small shaped parts. **Not** Minecraft box people.
- UI: ink-brush and bone-white on black, sharp angles, crimson accents. No rounded friendly boxes.

## Controls
Mouse: light attack (hold for heavy), right button guard (tap just before a hit to parry). Shift tap dodge, hold sprint. Space jump, again in the air to double jump. C sneak. B grave chain (tap to reel in, hold to swing). Guard + click or H weapon art. Q R F G rites, X Domain. E interact. T or middle click lock on. V first/third person. 1-9 hotbar, Z use item. Tab bag and crafting, K rites, L skills, J journal, M map. Holding a weapon means combat; holding a block or tool means mining and building.

## Shared names
- Enemies: `husk` (sword fodder), `mawling` (rolling jaws, swarms), `wailer` (floating, ranged), `stalker` (fast ambusher that blinks), `paperwitch` (talisman caster), `gravewarden` (heavy armoured elite), `boneknight` (parrying elite duelist). Dungeon bosses: `dirgebearer`, `ironpilgrim`, `manyhands`. Beasts: `ashdeer` (peaceful), `mournwolf` (packs), `gravecrow`, `emberfox` (peaceful, rare).
- Boss actor kinds are the SovereignId values. Boss arenas are sites `arena-<id>` with a `bossSpawn` marker, including `arena-vey`, "The Black Meridian".
- NPC marker types: `maren`, `tomo`, `brother-ash`, `iori`. Chest types: `common`, `rare`, `cursed`.
- Materials: `hollow-iron`, `spirit-thread`, `bone-shard`, `ember-core`, `storm-glass`, `frost-tear`, `void-silk`, `blood-amber`, `sun-shard`. Consumables: `ember-flask` (healing, refilled at shrines), `dread-vial`. Tool: `gravepick`. Currency: `ash` (a number on RpgApi, not an item).
- Who reacts to `sovereignSlain`: rpg gives the Sovereign's weapon and a sun-shard, rites unlock that school's top techniques, story plays the scene and sets `sky.shards`.

## Ownership (edit only your own files)
| Agent | Files |
|---|---|
| look | `src/sky.ts` `materials.ts` `textures.ts` `post.ts` `ambience.ts` |
| world | `src/worldgen.ts` `structures/*` `blocks.ts` `mesher.ts` |
| hero | `src/hero/*` `src/models/*` |
| rites | `src/rites/*` `src/fx/*` |
| combat | `src/combat/*` `src/player.ts` |
| items | `src/rpg/*` |
| creatures | `src/actors/mobs/*` `src/actors/director.ts` |
| bosses | `src/actors/bosses/*` |
| story | `src/story/*` `src/ui/*` `index.html` `src/style.css` |
| audio | `src/audio/*` |

`src/core/*`, `main.ts`, `world.ts`, `actors/enemy.ts`, `actors/system.ts`, `input.ts`, `save.ts`, `sim.ts`, `debris.ts`, `tools/*` and `package.json` belong to the lead. If you need a change there, work around it locally and describe the exact change in your final report.

## Rules
1. You are in your own git worktree. First run: `ln -s /Users/shivam/Documents/Project/node_modules node_modules; ln -s /Users/shivam/Documents/Project/.tools .tools`, then `export PATH="$PWD/.tools/node/bin:$PATH"` in every shell call. Never install packages.
2. Read `docs/BIBLE.md`, `src/core/contract.ts`, `src/main.ts` and the stub you are replacing before you write. Keep the exported class names and constructor signatures. Implement the whole interface. Other systems are stubs in your tree and will be real after the merge, so rely on the contract and never on a stub's internals.
3. Constructors may read `ctx.mode`, `ctx.scene`, `ctx.events`, `ctx.flags`, `ctx.settings`, `ctx.world`, `ctx.player`. Everything else on `ctx` may not exist yet: use it from methods only.
4. `dt` is 0 while the game is paused. Everything must be driven by `dt` or `ctx.time`, never by `setTimeout`, so hitstop, slow motion and pausing work.
5. Performance matters: 60 fps at Retina resolution. Share geometries and materials, pool effects, allocate nothing per frame in hot loops, dispose what you create. Do not add real THREE lights: the shaders support exactly the sky's one directional and one hemisphere light.
6. No external assets, fonts, network calls or new dependencies. All art and sound is made in code.
7. Models face -Z at yaw 0. One block is one metre. Three.js r188: shadow types are PCF only, geometry without a `normal` attribute is flat-shaded.
8. Clean TypeScript: small files by responsibility, comments only where the reason is not obvious, no dead code, no `any`.
9. **Look at your work.** Build, then use `tools/harness.mjs` from a script in `.shots/` (git-ignored) to play it and take screenshots, open them with the Read tool, and be a harsh critic. Iterate until it looks and plays like something people would share. Run at most one browser at a time, always close it, and keep each run under a minute: several agents share this Mac, so ignore its frame rate.
10. When done: `npm run build` passes and `node tools/smoke.mjs` passes. Commit everything on your branch with a message ending in `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push, never touch other branches or the main checkout.
11. Final report, under 250 words: what you built, public things others should know (ids, events, helpers), changes you need from the lead, and known problems. Be honest about anything unfinished or untested.
