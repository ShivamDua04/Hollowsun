# Blockhaven

A voxel sandbox game for the Mac, made with TypeScript and Three.js.

**To play:** double-click `Play.command`. Saves live in the browser that opens.

**To develop** (Node lives in `.tools`, nothing is installed system-wide):

    export PATH="$PWD/.tools/node/bin:$PATH"
    npm run dev      # live reload
    npm run build    # typecheck and build what Play.command runs
    npm test         # headless Chrome playtest of the build

| File | Role |
|---|---|
| `src/main.ts` | Game loop, controls, building |
| `src/world.ts`, `worker.ts` | Chunk streaming and background threads |
| `src/worldgen.ts` | Terrain, biomes, caves, trees |
| `src/mesher.ts` | Light and geometry |
| `src/materials.ts`, `sky.ts` | Shaders, day and night |
| `src/player.ts`, `avatar.ts` | Movement and character |
| `src/sim.ts` | Water, falling sand |
| `src/blocks.ts`, `textures.ts` | Block list and painted textures |
