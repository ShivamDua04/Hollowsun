# HOLLOWSUN

A voxel action game for the Mac: dungeons, sword fights, anime powers and six Sovereigns who ate the sun.
Made with TypeScript and Three.js. Everything is generated in code, with no downloaded art or sound.

**To play:** double-click `Play.command`. Saves live in the browser that opens.

**To develop** (Node lives in `.tools`, nothing is installed system-wide):

    export PATH="$PWD/.tools/node/bin:$PATH"
    npm run dev      # live reload
    npm run build    # typecheck and build what Play.command runs
    npm test         # headless Chrome playtest of the build

## Controls

| Key | Does |
|---|---|
| W A S D, Space | Move, jump (again in the air for a double jump) |
| Shift | Tap to dodge, hold to sprint. C while sprinting slides |
| Left mouse | Attack. Hold for a heavy attack. S + attack launches |
| Right mouse | Guard. Just before a hit it parries |
| Middle mouse or T | Lock on |
| B, or a mouse side button | The grave chain. Tap to reel in, hold to swing, let go to fling. Hooks enemies too |
| Q R F G, X | Powers, and your Domain |
| Z | Drink a flask and heal, even mid-fight |
| E | Talk, open, use |
| V | First or third person |
| I J M K L | Bag, journal, map, powers, skills |
| 1-9 | Hotbar. Hold a block or the pick to build and dig |

New to the game? Press J and open **How to survive**: fighting, healing, what to gather, and how each Sovereign is beaten.

## Where things are

| Folder | Holds |
|---|---|
| `docs/BIBLE.md` | Story, art direction and shared names |
| `src/core/contract.ts` | How all the systems talk to each other |
| `src/main.ts`, `src/world.ts` | Game loop, controls, chunk streaming |
| `src/worldgen.ts`, `src/structures` | Terrain, village, arenas, dungeons |
| `src/look`, `sky.ts`, `post.ts` | Sky, textures, ink lines, glow |
| `src/hero`, `src/models` | Characters, weapons, animation |
| `src/combat`, `src/rites`, `src/fx` | Sword fighting, powers, effects |
| `src/actors` | Enemies, beasts, bosses |
| `src/rpg` | Items, crafting, enchantments, skills, loot |
| `src/story`, `src/ui` | Campaign, dialogue, menus |
| `src/audio` | Music and sound effects |
| `src/rpg/guide.ts` | What items are for, boss tells and suggested strength |
| `tools` | Automatic playtests: `smoke.mjs` for the basics, `lessons.mjs` for the opening, `chain.mjs` for the grave chain |
