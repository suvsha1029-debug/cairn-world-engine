# Cairn · Procedural world engine 0.1

Explore a 512 × 512 metre mixed summer woodland. Seed 731 opens at eye level among 1,350 trees. Expand **Species in this stand** to see their names and counts. The Scene selector also opens the original Alpine basin with its 84 conifers. The C++ generator produces the land and vegetation placement. Babylon.js draws the indexed surface, instanced trees, shadows and sky.

[Open Cairn on GitHub Pages](https://suvsha1029-debug.github.io/cairn-world-engine/)

## GitHub Pages

GitHub Pages serves the committed build in `docs/` on the `main` branch. After editing the source, run `npm ci` and `npm run build:pages`, then commit the source and updated `docs/` together. Pushing that commit publishes the new version.

## Run the included build

From the project directory, run the following and open [the landscape](http://127.0.0.1:5176). This serves the compiled files in `docs` using Python 3. All browser assets are included.

```sh
python -m http.server 5176 --bind 127.0.0.1 --directory docs
```

## Develop and rebuild

Use Node.js 22.12 or later, npm and Python 3. The project was tested with Node 24.14. Use one server at a time on port 5176. For live reload, run these commands from the project directory.

```sh
npm ci
npm run dev
```

The compiled generator is included. To rebuild after editing C++, activate Emscripten 4.0.20 in your shell or set `EMSDK` to its directory. On this Windows machine the build script also detects the approved portable installation at `%LOCALAPPDATA%\world-engine-tools\emsdk`. With a fresh emsdk checkout, run `emsdk install 4.0.20`, then `emsdk activate 4.0.20` and load its environment script.

```sh
npm run wasm
node scripts/verify.mjs
npm run build
```

The last command type-checks TypeScript and produces `dist`. Vite copies the classic Babylon browser distribution from `public/vendor` as a standalone script. Serve the output at a site root over HTTPS or loopback HTTP. `npm run vendor` checks the bundled renderer, shader translators and TypeScript declarations against the recorded SHA-256 hashes and fetches missing files.

## Explore

- Click and drag the scene to look. Use WASD or arrow keys to travel. In free flight, Q descends and E climbs. Left Shift increases speed. First person follows the actual triangles beneath the camera.
- Set the seed, elevation, roughness, tree count or tree height, then select **Regenerate world**. Reusing the same settings reproduces the landscape.
- Sun direction, fog, shadows and rendering resolution update immediately. **Hide editor** clears the sidebar. Low uses 70% resolution and a 512-pixel shadow map. Medium uses 100% and 1024. High uses 125% and 2048.
- **Device check** runs a short local browser audit. The footer identifies the active backend. To compare manually, open [WebGPU preferred](http://127.0.0.1:5176/) or [WebGL 2](http://127.0.0.1:5176/?backend=webgl2).

## Mixed woodland

The default stand mixes Scots pine, silver birch, Norway spruce, oak, larch and Swiss stone pine. **Stand** also offers pure Scots pine. Switching stands preserves the seeded tree positions. **Foliage** changes the season in place. Birch, oak and larch colour up and shed foliage in autumn. Late autumn thins their canopies. Pine and spruce keep their needles.

**Sky blue** grades the sky and distant haze. **Painted grass** adjusts the strength of broad colour bands and moving tip highlights. **Windblown grass** toggles the blade layer. **Fell tree ahead** tips a nearby tree away from the camera until it meets the slope. Regenerate or switch stands to restore standing trees. Tree fall uses a terrain-slope approximation.

All six species are instanced 3D meshes with tapering trunks, forked limbs, folded leaves or needle sprays, and seasonal vertex colours. Walk around a tree to inspect its branches from different angles.

- **Edit species counts** opens one field per species. Choose **Zero counts** to start empty, enter the desired quantities, then choose **Apply mix**. The six counts may total up to 5,000 generated trees.
- To plant one tree, choose its species and height, press **Plant one tree**, then click the ground. Drag to look around or press Escape to cancel. **Undo planting** removes the most recent hand-planted tree.
- Hand-planted trees retain their locations during stand and terrain changes in the current session. The editor samples their new ground elevation when regenerating the landscape.

The ground colour and normal maps are Rob Tuytel’s CC0 [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01). The landscape is procedural, with Finnish dry pine woodland as the visual reference. [Tiilikkajärvi National Park](https://www.luontoon.fi/en/destinations/tiilikkajarvi-national-park/nature)

## Architecture and measurements

| Location | Responsibility |
|---|---|
| `native/world.cpp` | Seeded, warped fractal noise and peaks, slopes, normals, terrain colours, indices, tree transforms and triangle-based ground sampling |
| `src/world.ts` | Loads the standalone Wasm module and exposes typed views into its fixed 8 MiB memory |
| `src/pine.ts`, `src/main.ts` | Conifer mesh, spatial batches, GPU uploads, camera, lighting, atmosphere, graphics fallback and editor controls |
| `scripts/build_wasm.py`, `scripts/verify.mjs` | Rebuild both modules and check the smoke function, deterministic geometry, placement and ground heights |
| `public/diagnostics.html`, `scripts/benchmark.py` | Browser compatibility checks and short, repeatable landscape trials |

The mesh has 193 × 193 vertices. The renderer reuses the terrain topology and uploads changed attributes and placement matrices on regeneration. Trees share one material and a mesh per occupied spatial batch. Babylon culls the batches against the camera frustum. Flight stays inside the generated tile.

The footer shows a rolling mean frame time. Its triangle count combines terrain and active vegetation batches, including grass and excluding the sky and shadow pass. Draw calls come from Babylon scene instrumentation. Generation time covers the synchronous C++ call, with GPU upload excluded. The editor recommends Low after sustained slow rendering.

To repeat the landscape trials, start the dev server, install the optional Python `playwright` package in your own environment and run `python scripts/benchmark.py` with Google Chrome installed. This writes `benchmark.json` in the project directory.
