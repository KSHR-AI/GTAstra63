# Compare the hill drive on two Macs

Open the same production build in a foreground tab on both machines. Add one of the following query strings to the game address. Ordinary free roam has no recorder. The drive feeds fixed controls to the player, vehicle and traffic simulation. Walking, door transitions, steering, braking and camera follow all run in the game.

| Query | What to check |
| --- | --- |
| `?replay=drive&quality=max&reference` | 60 seconds with a fixed 1920 × 1080 drawing buffer |
| `?replay=drive&quality=air&reference` | The same route with a fixed 1280 × 720 drawing buffer |
| `?replay=drive&quality=max` | 60 seconds from Russian Hill to the pier |
| `?replay=drive&quality=air` | The same controls with the lighter renderer |
| `?replay=corner&quality=max&reference` | 90 seconds around the starting block, with a return to Russian Hill |
| `?replay=corner&quality=air&reference` | The same walk, entry, turn, parking and exit on Air |
| `?replay=drive&quality=max&reference&profile` | [Render pass counts, optional GPU timing and estimated storage](render-cost.md) |
| `?record&quality=air` | 60 seconds of your own play. Substitute `max` as needed. |
| `?record&long&quality=max` | 30 minutes of live play for a sustained test |
| `?replay=drive&smoke` | Eight seconds through entry, reverse, steering and braking |
| `?replay=drive&step` | Accelerated simulation for checking the route |

Append `&stress=2` for a separate run with twice the ambient actors. The `&smoke` option also works with live recording. Keep profiled, smoke and accelerated runs out of performance comparisons. The older `hill`, `downtown` and `waterfront` replays move a camera and retain their original console reports. The cinematic tour stages its own scene.

## Run a comparison

1. Record the exact chip, RAM, OS, browser version, power source, power mode, display and refresh rate. Use the same settings on repeats. Start in Chrome and keep separate records for Safari. Check the top-level tab and any embedded preview separately.
2. Use the `&reference` links for repeatable drawing resolutions. The browser fits each picture into the tab without cropping or stretching. Use the same display and window size on repeats and verify the drawing buffer in the result. Keep runs without this flag as a separate comparison. Do not resize, change quality, pause or hide the tab mid-run.
3. Watch the coupe back up to line up with the hill, climb the crest, descend, stop near the wharf and let the driver out. The driver continues on foot and turns to look uphill from the pier. A slow machine may take longer than a minute to finish 3,600 simulation updates.
4. At the end fill in the optional device fields and choose **Download JSON**. The recorder keeps its data in the tab and never uploads it. Opening another page discards the in-memory result. If the preview blocks downloads, run in a top-level tab. The same data is available as `window.astraReport`.
5. Save cold and warm runs separately and note the cache state. For a cold run use a fresh browser profile. For a warm run repeat in the same profile after the [offline pack](offline.md) is ready. Reproduce one defect, change one thing and rerun with matching conditions.
6. For the long test, drive and walk around the map, change cars and return to the same area for the final five minutes. Capture an uninterrupted screen recording and a platform frame trace alongside the JSON. Disconnect after the pack is ready to check local control, movement, audio and recovery.

## Read the measurements

These are proposed targets for displayed frames on physical hardware. The browser samples time between animation callbacks. It cannot establish display timing, input latency, GPU time or thermal throttling. Confirm any claim about those with platform tools.

| Profile | Drawing buffer | Target | 95th percentile | 99th percentile |
| --- | --- | --- | --- | --- |
| M5 Max | 1920 × 1080 | 60 fps | ≤20 ms | ≤33.3 ms |
| M5 Air | 1280 × 720 | 30 fps | ≤37 ms | ≤66.7 ms |

- Check `warnings`, `build`, `device`, `actors`, `settings`, `width` and `height` before comparing. Inspect `collisions` and verify that both runs followed the route. A clean warning list alone cannot certify a run.
- `frames` counts callback intervals. Percentiles use nearest rank. `medianFps` is 1,000 divided by the median interval in milliseconds. Use `worstStep`, `stallsOver100ms`, and parallel arrays `intervalsMs` and `frameSteps` to locate hitches. Each step marks the simulation state when the interval ended.
- The long run's `sustained` summary skips the first minute and compares the next five minutes with the last five by elapsed time. Investigate repeated stalls above 100 ms and changes beyond 10% in median interval. A slowdown can have many causes. Measure temperature and power externally.
- `firstRenderMs` and `firstInputMs` are times since navigation for the first render submission and first observed live game button press. A missing press stays null. `resources` summarizes available same-origin navigation and resource timing entries. Cached requests may report zero transferred bytes. These entries can omit service worker downloads.
- `draws` contains peak draw calls and submitted triangles, with a sample each simulation second. Counters include the shadow pass and postprocessing. These counts include geometry outside the visible pixels.
- `memory` gives peak Three.js geometry and texture counts, plus a sampled JS heap peak where the browser exposes it. Record process and GPU allocations separately. This Three.js run has no Unreal Wasm heap.

## Trace conventions

The simulation advances at 60 Hz with traffic seed 630. `inputs` lists held control changes before each zero-based step. Carry the previous state until the next change. `events` captures live edges, look deltas and controller changes. Up to 240,000 events are retained, with overflow counted by `droppedEvents`. Only the built-in drive is playable as an input replay. Live exports are diagnostic data.

`poses` records the first update, movement mode changes, sampled collisions and regular snapshots at 10 Hz during short runs or 2 Hz during long runs. Pose step numbers count completed updates. For a collision at zero-based step 120, inspect the pose at step 121. `collisions` counts blocked motion reports and retains the first 512 samples.

Positions are metres in world XYZ, Y up and negative Z toward the bay. Quaternions use XYZW. Angles are radians except the vertical camera field of view in degrees. Vehicle IDs index the initial `vehicles` list. Wheel arrays use front left, front right, rear left, rear right. `wheelHeights` are local offsets. `gaps` and `soles[].gap` compare rig points against the ground. Review footage to check visible mesh contact, foot sliding and airborne poses.

## Check downloaded drives

The optional **Astra Performance.html** beside the offline game starts the Max and Air drives and reviews their JSON downloads locally. Its checks use the same implementation as the command line and flag reports from another game version. Keep the two HTML files together when moving the game.

From the project directory run `node tools/check-drive.mjs max.json air.json` with one or more downloaded drive files. For a reference check fill all four device fields before downloading. Include the model, chip and RAM together, for example `MacBook Air M5 32 GB`. Compare matching production build IDs.

Each JSON line reports one file. `PASS` means the recorded controls, route, sampled tire gaps (≤3 cm), rounded median callback rate, percentiles and stall count met the checks. `FAIL` identifies missed targets. `INCOMPLETE` flags missing or inconsistent data. `DIAGNOSTIC` covers smoke, accelerated, synthetic, software-rendered and other non-reference runs. Read `failures` separately from `timing` for these runs. The command exits 0 for all passes, 1 for failures and 2 if any file lacks reference evidence. Browser and device details are self-reported. Verify physical hardware and displayed frames separately.

## Frame review

For a reproducible visual inspection open `/?replay=drive&quality=max&step&capture`. This starts the driving trial paused with no report panel. Call `document.querySelector('body > canvas').renderFrame(seconds)` in ascending order with values from 0 up to but excluding 60. It advances the actual gameplay simulation at 60 Hz and draws the requested frame with the ordinary camera. Reload to rewind. This mode has no wall-clock measurement and cannot establish gameplay speed or device performance.

To inspect the view over the steering wheel, add `&camera=driver` to the capture URL. Keep the default chase view for comparisons with older reference runs. To supply your own inputs frame by frame use `?record&step&capture`. Press the normal keys while the game has focus, then call `renderFrame` on the canvas to advance. The canvas method `review()` returns the last sampled pose, which may precede the current simulation tick. Both methods exist only in capture mode.

## District simulation

Run `node --expose-gc tools/soak.mjs` for a 30-minute simulation at each actor density. Each JSON line reports the 60 Hz traffic run at one density, with platform visits, junction coverage, separations, parked-car drift checks and sampled Node memory. The player stands at Russian Hill. The script exercises the same generators and traffic rules as free roam with drawing disabled. It exits unsuccessfully on a detected problem. Use `--density 2` to run just the denser case. Shorten a debugging run with `--seconds 120`. Runs shorter than ten minutes skip the coverage requirements.

For a visual check, open `?view=cable` and board at Russian Hill. Compare both camera views going downhill. Request Lombard Gardens on the map, save on the way, restart and load. Verify that the stop request remains visible and the passenger gets off at the requested platform. For a 60-second input trace with car position, signed speed and stop names, add `&record` and use T to request the next stop. Recording runs on the regular schedule with the map and pause menu disabled.
