# HOLLOWSUN

![The HOLLOWSUN title screen](docs/media/title.jpg)

### [Play it now in your browser](https://shivamdua04.github.io/Hollowsun/)

Free, nothing to install. You need a computer with a keyboard and mouse or a controller, and a recent Chrome, Edge or Firefox.

A dark anime sword-fighting game in a world you can cut apart: dungeons, powers, homes, and six Sovereigns who ate the sun.
Made with TypeScript and Three.js. Everything is generated in code, with no downloaded art or sound. For the story and features, read [SUMMARY.md](SUMMARY.md).

| Goroth, the Furnace Saint | Raijuna, Bride of the Storm | Kagerou, the Thousandth Cut |
|---|---|---|
| ![Fighting Goroth in his furnace](docs/media/goroth.jpg) | ![Raijuna's storm closing in](docs/media/raijuna.jpg) | ![Kagerou's cut crossing her arena](docs/media/kagerou.jpg) |

**Played it?** Choose **Send feedback** in the pause menu, or [open an issue](https://github.com/ShivamDua04/Hollowsun/issues/new/choose). One honest line about where you got stuck or bored helps more than a star.

## Run it on your own computer

You need a computer with a keyboard and mouse (Mac, Windows or Linux), Google Chrome, Edge or Firefox, and **Node.js 22 or newer** (free, the LTS version from [nodejs.org](https://nodejs.org)).

1. **Get the game.** On GitHub, press the green **Code** button.
   - Easiest: **Download ZIP**, then unzip it anywhere.
   - Or, with Git: `git clone https://github.com/ShivamDua04/Hollowsun.git hollowsun`
2. **Start it.**
   - **Mac:** double-click `Play.command`. The first time, macOS may refuse to open it: right-click it, choose **Open**, then **Open** again.
   - **Windows:** double-click `Play.bat`. If Windows warns you, choose **More info**, then **Run anyway**.
   - **Linux, or any terminal:** run `npm install` once, then `npm run play` in the game folder.
3. The first start takes a minute while it fetches its libraries. Then the game opens in your browser at `http://localhost:5280`.
4. **Keep the black window open while you play.** Close it to stop the game.

Saves live in your browser, tied to that address: use the same browser each time, and do not clear its site data. To keep a copy, or move a world to another computer, press Esc and choose **Download save**; **Load save** brings it back.

**Updating:** with Git, run `git pull` and start the game again. With a ZIP, download the new one, unzip it over the old folder (your saves are in the browser, so they stay). The launcher rebuilds the game each time it starts.

**Something wrong?**

| Problem | Fix |
|---|---|
| "needs Node.js" | Install the LTS version from nodejs.org, restart the computer, start again |
| "Port 5280 is in use" | The game is already running in another window. Use that one, or close it |
| Blank or black page | Use a recent Chrome or Edge, and turn on hardware acceleration in its settings |
| Slow | Press Esc, open Settings and lower the view distance or quality |

## Reporting a problem

Press **F8** (on a Mac laptop, **fn + F8**) the moment something looks or feels wrong, anywhere: in a fight, in a menu, on the death screen. The game pauses and asks for one line ("the Goroth fight felt unfair"). Enter saves the report, Esc saves it without a line. Your browser downloads one file, `hollowsun-report-<date>.json`. Then choose **Send feedback** in the pause menu: it opens a GitHub issue that starts from your line, and you drag the file in. You need a free GitHub account to post it, and issues are public.

It holds a picture of the screen, your whole save, your settings, which build you play, your browser and graphics chip, the frame rate, where you stand and what is around you, the last minute of what happened, and any errors. Nothing is sent anywhere by itself.

For developers: `npm run build && node tools/replay.mjs hollowsun-report-<date>.json` prints what the report says and opens the game at that save, place and camera in headless Chrome, writing `.shots/replay.png`. The report file is also a save: **Load save** in the menu accepts it, to play from that moment.

## Work on it with us

Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to set up, branch and send changes.

    npm install      # once
    npm run dev      # live reload while you edit, at the address it prints
    npm run build    # typecheck and build
    npm test         # automatic playtests in headless Chrome, about five minutes

## Controls

| Key | Does |
|---|---|
| W A S D, Space | Move, jump (again in the air for a double jump) |
| Shift | Tap to dodge, hold to sprint. C while sprinting slides |
| Left mouse | Attack. Hold for a heavy attack. S + attack launches |
| Right mouse | Guard. Just before a hit it parries |
| Right + left mouse, or H | Weapon art: each weapon's own special move, learned by fighting with it |
| Middle mouse or T | Lock on |
| B, or a mouse side button | The grave chain. Tap to reel in, hold to swing, let go to fling. Hooks enemies too |
| Q R F G, X | Powers, and your Domain |
| Z | Drink a flask and heal, even mid-fight |
| E | Talk, open, use |
| V | First or third person |
| I J M K L | Bag, journal, map, powers, skills |
| 1-9 | Hotbar. Hold a block or the pick to build and dig |
| F8 | Report a problem (on a Mac laptop, fn + F8) |

These are the defaults. **Every key can be changed** in Esc > Controls: click a key, press the new one (Esc cancels, Backspace clears a second key). A key that another action used is swapped over, and the page says so; Reset to defaults puts everything back. Invert look and aim help are on the same page. Every hint and lesson in the game names your keys, not these.

**Controller:** plug in any standard gamepad and press a button; hints switch to its buttons. Left stick moves, right stick looks. RT cut (hold for heavy), LT guard, LT + RT weapon art. A jump, B dodge (hold to sprint), X talk and use, Y the chain. LB and RB the first two powers, LT + LB and LT + RB the other two, d-pad down the Domain, d-pad up a flask, d-pad left and right the hotbar. L3 sneak, R3 lock on, View the bag, Menu pauses. In menus the d-pad or stick moves, A presses, B backs out. The Controller tab of Esc > Controls remaps it (hold LT first for a pair). Tested with a simulated pad only so far: tell us if yours misbehaves.

**Graphics:** Esc > Settings > Graphics has Low, Medium and High. The first run picks one from your graphics chip and a few seconds of play, and says so if it steps down. Low turns off shadows and smoothing, renders smaller and draws fewer particles and less distance, for older laptops. Frame rate can be shown there too.

New to the game? Press J and open **How to survive**: fighting, healing, what to gather, and how each Sovereign is beaten.

## Where things are

| Folder | Holds |
|---|---|
| `docs/COMPENDIUM.md` | Everything in the game: every item, recipe, weapon, charm, enchantment, garb, skill, power, reaction, enemy and resident, and how each is got and used |
| `docs/BIBLE.md` | Story, art direction and shared names |
| `src/core/contract.ts` | How all the systems talk to each other |
| `src/main.ts`, `src/world.ts` | Game loop, chunk streaming |
| `src/controls` | Actions and their keys, the rebinding page, gamepad, graphics presets |
| `src/worldgen.ts`, `src/structures` | Terrain, village, arenas, dungeons |
| `src/look`, `sky.ts`, `post.ts` | Sky, textures, ink lines, glow |
| `src/hero`, `src/models` | Characters, weapons, animation |
| `src/combat`, `src/rites`, `src/fx` | Sword fighting, powers, effects |
| `src/actors` | Enemies, beasts, bosses |
| `src/rpg` | Items, crafting, enchantments, skills, loot |
| `src/story`, `src/ui` | Campaign, dialogue, menus |
| `src/audio` | Music and sound effects |
| `src/rpg/guide.ts` | What items are for, boss tells and suggested strength |
| `src/report` | F8 bug reports, the event journal behind them, and save files |
| `tools` | Automatic playtests: `smoke.mjs` for the basics, `lessons.mjs` for the opening, `chain.mjs` for the grave chain, `report.mjs` for bug reports and save files, `controls.mjs` for key rebinding, the gamepad, graphics presets and sound loading; `replay.mjs` opens a bug report |
