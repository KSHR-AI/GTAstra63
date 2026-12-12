# Astra Pilot

A standalone Unreal Engine 5.9 C++ pilot for the Russian Hill drive. The gold coupe and Victorian house 825 come from the browser game's original geometry. The rest of the street is a graybox. The scene is assembled on the engine's Entry map when play starts.

## Build inputs

Use Node 22.12 or newer and run `npm ci` at the repository root. Use UE 5.9 with the Wasm platform, matching Emscripten SDK and bundled Procedural Mesh Component plugin. The game target is `AstraPilot`, the editor target is `AstraPilotEditor`, and the cook map is `/Engine/Maps/Entry`. Wasm uses mobile forward rendering. The engine supplies primitive shapes, materials and the daylight cubemap.

The Linux script below generates both models automatically. To compile the project directly in the editor instead, run these commands from the repository root before building, and again after editing either model.

```sh
art=$(mktemp -d)
node tools/export-art.mjs "$art"
node tools/ue-art.mjs "$art" unreal/AstraPilot/Source/AstraPilot/ArtData.inl
node --test test/art.test.js test/ue-art.test.js
```

The generated include is ignored by Git. Press **Play** in the editor to see the street.

## Package on Linux

Use an ordinary user account with write access to the installed build, SDK and output parent. Activate Emscripten 6.0.10. From the repository root, set `UE_ROOT` to the directory above `Engine` and `WASM_EMSDK_ROOT` to the emsdk checkout. Choose a fresh output directory for every build.

```sh
export UE_ROOT=/path/to/ue WASM_EMSDK_ROOT=/path/to/emsdk
out=$(mktemp -d)
bash unreal/build-web.sh "$out"
python3 "$out/stage/serve.py" --root "$out/stage/Wasm" --port 8986
```

The script copies sources and configuration to the empty output directory. It exports both GLBs into `$out/art`, verifies source fingerprints, bounds, pivots and budgets, and packs the meshes into the scratch project's `ArtData.inl`. It then checks the SDK with Turnkey, cooks using file-backed storage and checks the public stage. `ASTRA_BUILD_JOBS` sets parallel build actions. `ASTRA_ITERATE=1` uses a faster link and skips precompression for diagnostic builds. Only publish the contents of `stage/Wasm` on an isolated origin. Keep symbols, generated files and logs private.

Start at [the compatibility check](http://localhost:8986/?compat=1), then open [the pilot](http://localhost:8986/) in a top-level tab. Use HTTPS when off localhost. The host needs WebAssembly MIME handling, range requests and cross-origin isolation. The included server handles these locally. Verify a visible street, visible controls, input, steering and sound. The engine can emit `UE_RUN READY` even if the canvas stays black. `ASTRA SPAWN` records the required mesh and material availability. A completed B trial emits `ASTRA TRIAL 3600 steps` and the endpoint in the local browser console.

## Check the drive

1. Focus the game. Walk with WASD or the arrows. Hold Shift to sprint. Press Space to jump. Turn the view with Z and X or drag with the right mouse button.
2. Press R to restore the starting pose. Press E near the gold coupe to enter. Accelerate with W, steer with A and D, and use S to slow down and reverse. Press Space to brake.
3. Drive straight over the first crossing and down past the gardens. Brake before the seawall. Press E to exit and continue on foot through the pier gate. H hides or restores the controls and speed display.

## Check the shared models

The console marker `ASTRA ART coupe=24874 house825=6544 wheels=4 vertexpaint=1` gives assembled triangle counts, wheel count and house material availability for the current [art export](../../docs/art.md). The marker confirms construction. Check rendering in the actual viewport.

- Circle the coupe. The long axis points downhill. Its wheelbase is 276 cm, wheel centres sit 34.2 cm above level pavement, and the left and right rims face out. Check both door hinges with E. Hold A or D while driving to see front steering, reverse to check wheel rotation, then brake to check the red lamps.
- Walk downhill to the first crossing. The house on the left at browser `(-19.6, 40.4)` faces uphill. Check the bay, gable, trim and bottom step against the sidewalk. Its foundation extends 5 m below the stoop datum.
- The converter preserves vertex normals, linear tints, house UVs, wheel and door transforms. It stores millimetre positions and indexed triangles in the game module, sharing one wheel mesh across the four pivots. Unreal reconstructs the geometry through procedural mesh sections. The coupe uses lit color and roughness groups with opaque glazing. The house uses the stock lit vertex-color material. The browser's metallic response, transparent glass, painted canvas atlas and reflections are outside this comparison.

## Repeat the 60-second input trial

Press **B** to start or restart the trial from the original spawn. Press **R** to cancel and reset. H still toggles the display. The trial applies the same 3,600 input steps as the browser game's `?replay=drive` through the pilot's ordinary steering, movement, collision and interaction code. The simulation advances at 60 Hz. A stall longer than 150 ms extends elapsed wall time so inputs stay in order.

| Simulation time | Expected check |
| --- | --- |
| 0–5.7 s | Walk toward the coupe, enter at 0.5 s, reverse and steer into the lane. Listen for the idle and rising engine note. |
| 5.7–8.7 s | Accelerate uphill, cross the crest and brake. |
| 8.7–40.5 s | Alternate power and coasting, then stop near browser `z = -278.57`. |
| 40.5–60 s | Exit, check that the engine stops, run onto the pier, look uphill and turn back to the water. |

Free roam resumes at the end. For five seconds the HUD shows the final positions in browser metres. The Linux Chrome software WebGPU run ended at coupe `z = -278.57` and player `x = -1.80, z = -356.05`. Use these values to check the route independently of frame rate. The pilot generates its own one-second mono engine loop at 24 kHz and adjusts pitch and volume with speed. Focus the game and allow browser audio before testing.

## Comparison scope

The player starts at browser coordinates `(-1.6, 74)` and the coupe at `(1.1, 71.7)`. The mapping from browser metres to Unreal centimetres is `(x, height, z) → 100 × (-z, x, height)`. The camera uses a horizontal field of view of 91.49° to match a 60° vertical field at 16:9.

`Hill.h` holds the rounded centreline and ridge profiles from `src/street-surface.js`. `Street.cpp` constructs the roads from short sloped boxes, batches repeated shapes by material and assembles the pedestrian. `Exchange.cpp` places the two shared models. `AstraPilot.cpp` handles input, motion, the chase camera, HUD and four-point vehicle pose. Collision uses the analytic building footprints, road surface, pier bounds and a vehicle capsule. The street ends at the outer lanes of the adjoining blocks.

This pilot uses simplified curbs, opaque windows, instantaneous entry and exit, and one car. It omits ambient traffic, environmental audio and the rest of the city. The intended checks are local input, scale, camera, vehicle handling, collision, engine sound and rendering through the browser target. Source inspection alone cannot verify packaging, WebGPU startup or frame times.
