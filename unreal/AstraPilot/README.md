# Astra Pilot

A standalone Unreal Engine 5.9 C++ graybox for the Russian Hill drive. The project contains source and configuration only. It starts on the engine's Entry map and constructs the playable scene when the pawn begins play. Press **Play** in the editor to see the street.

## Build inputs

Use a UE 5.9 installation with the Wasm platform and the matching Emscripten SDK. The game target is `AstraPilot`, the editor target is `AstraPilotEditor`, and the cook map is `/Engine/Maps/Entry`. The Wasm configuration requests mobile forward rendering. The meshes, material and daylight cubemap are stock engine resources referenced by path. No starter content or imported assets are required.

## Package on Linux

Use an ordinary user account with write access to the installed build, SDK and output parent. Activate Emscripten 6.0.10. From the repository root, set `UE_ROOT` to the directory above `Engine` and `WASM_EMSDK_ROOT` to the emsdk checkout. Choose a fresh output directory for every build.

```sh
export UE_ROOT=/path/to/ue WASM_EMSDK_ROOT=/path/to/emsdk
out=$(mktemp -d)
bash unreal/build-web.sh "$out"
python3 "$out/stage/serve.py" --root "$out/stage/Wasm" --port 8986
```

The script checks the SDK with Turnkey, copies just the sources and configuration, cooks using file-backed storage and checks the public stage. `ASTRA_BUILD_JOBS` sets parallel build actions. `ASTRA_ITERATE=1` uses a faster link and skips precompression for diagnostic builds. Only publish the contents of `stage/Wasm` on an isolated origin. Keep symbols and logs private. Engine binaries and project intermediates stay out of Git.

Start at [the compatibility check](http://localhost:8986/?compat=1), then open [the pilot](http://localhost:8986/) in a top-level tab. Use HTTPS when off localhost. The host needs WebAssembly MIME handling, range requests and cross-origin isolation. The included server handles these locally. Verify a visible street, visible controls, input, steering and sound. The engine can emit `UE_RUN READY` even if the canvas stays black. `ASTRA SPAWN` records the required mesh and material availability. A completed B trial emits `ASTRA TRIAL 3600 steps` and the endpoint in the local browser console.

## Check the drive

1. Focus the game. Walk with WASD or the arrows. Hold Shift to sprint. Press Space to jump. Turn the view with Z and X or drag with the right mouse button.
2. Press R to restore the starting pose. Press E near the gold coupe to enter. Accelerate with W, steer with A and D, and use S to slow down and reverse. Press Space to brake.
3. Drive straight over the first crossing and down past the gardens. Brake before the seawall. Press E to exit and continue on foot through the pier gate. H hides or restores the controls and speed display.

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

`Hill.h` holds the rounded centreline and ridge profiles from `src/street-surface.js`. `Street.cpp` constructs the roads from short sloped boxes, batches repeated static shapes by material and assembles the two movable models. `AstraPilot.cpp` handles input, motion, the chase camera, HUD and four-point vehicle pose. Collision uses the analytic building footprints, road surface, pier bounds and a vehicle capsule. The street ends at the outer lanes of the adjoining blocks.

This pilot uses simplified curbs, opaque windows, instantaneous entry and exit, and one car. It omits ambient traffic, environmental audio and the rest of the city. The intended checks are local input, scale, camera, vehicle handling, collision, engine sound and rendering through the browser target. Source inspection alone cannot verify packaging, WebGPU startup or frame times.
