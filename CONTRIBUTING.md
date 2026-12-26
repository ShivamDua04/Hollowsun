# Working on HOLLOWSUN together

Thanks for helping. This page is everything you need to make a change and get it into the game.

## 1. Set up once

1. Ask the owner to add you to the repository (you need a free GitHub account), and accept the email invite.
2. Install [Git](https://git-scm.com), [Node.js 22 or newer](https://nodejs.org) (LTS) and Google Chrome. [VS Code](https://code.visualstudio.com) is a good editor; its Source Control panel can do every Git step below with buttons.
3. Get the code and its libraries:

        git clone https://github.com/ShivamDua04/Project.git hollowsun
        cd hollowsun
        npm install
        npm run dev

   Open the address it prints. The game reloads by itself while you edit.

## 2. Make a change

**Never work on `main` directly.** `main` is always the version people play. Every change happens on its own branch and arrives through a pull request.

    git switch main
    git pull                          # start from the newest version
    git switch -c feature/short-name  # your own branch

Branch names: `feature/...` for something new, `fix/...` for a bug, `art/...`, `audio/...`, `story/...` for content. Keep one idea per branch: small branches are easy to review and rarely clash.

Then edit, play and commit as often as you like:

    git add -A
    git commit -m "Say what changed, in plain words"
    git push -u origin feature/short-name

## 3. Before you ask for review

    npm run build     # must finish without errors
    npm test          # every line must say PASS; about five minutes

Play what you changed yourself, from a new world (Esc, New world) as well as an old save.

## 4. Pull request

On GitHub, open your branch and press **Compare & pull request**. Write:

- what you changed and why;
- how you checked it, and a screenshot or short clip if it can be seen;
- anything unfinished.

The owner reviews and merges it. If `main` moved on meanwhile, update your branch first:

    git switch main && git pull
    git switch feature/short-name && git merge main

Fix any conflicts, run the checks again, and push.

## Rules of the house

- **Read [docs/BIBLE.md](docs/BIBLE.md) first.** It holds the story, the look and the shared names. New things must fit it.
- **One system per folder**, as listed in the README. Systems talk to each other through `src/core/contract.ts`, not by reaching into each other's files. Changing the contract is a big deal: say so in the pull request.
- **Drive everything by `dt` or `ctx.time`**, never by `setTimeout`, so pausing and slow motion work.
- **Keep it fast:** 60 frames a second. Share geometry and materials, create nothing in per-frame loops, dispose what you make.
- **No downloaded assets, fonts or network calls.** Art and sound are made in code.
- **Saves must keep loading.** If you add saved data, old saves without it must still work.
- **Text in the game:** short, plain, dry lines. No lore dumps. Original characters and names only: inspired by anime and soulslikes, never copied.
- **Changed an item, recipe, weapon, skill or power?** Run `node tools/compendium.mjs` so `docs/COMPENDIUM.md` stays true. The prose parts live in `docs/compendium-*.md`.
- **New behaviour gets a test** in `tools/` (see `tools/lessons.mjs` for the style), and it is added to `npm test`.
- **Never commit** `dist`, `node_modules`, zip files, passwords or personal details. `.gitignore` already keeps most of them out.

## Where to ask

Open an **Issue** on GitHub for bugs and ideas, so everyone can see them. Put steps to reproduce bugs, and attach the file the game saves when you press F8 at the moment it goes wrong (it holds your computer, browser and save). `node tools/replay.mjs <file>` opens the game at that moment.
