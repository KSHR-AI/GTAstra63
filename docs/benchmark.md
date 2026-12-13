# Compare the hill drive on two Macs

Open the same production build in a foreground tab on both machines. Add one of the following query strings to the game address. Ordinary free roam does not collect performance reports. The B shortcut records a local video in free roam and is disabled during performance measurements. The drive feeds fixed controls to the player, vehicle and traffic simulation. Walking, door transitions, steering, braking and camera follow all run in the game.

| Query | What to check |
| --- | --- |
| `?replay=drive&quality=max&reference` | 60 seconds with a fixed 1920 × 1080 drawing buffer |
| `?replay=drive&quality=air&reference` | The same route with a fixed 1280 × 720 drawing buffer |
| `?replay=drive&quality=max` | 60 seconds from Russian Hill to the pier |
| `?replay=drive&quality=air` | The same controls with the lighter renderer |
| `?replay=corner&quality=max&reference` | 90 seconds around the starting block, with a return to Russian Hill |
| `?replay=corner&quality=air&reference` | The same walk, entry, turn, parking and exit on Air |
| `?replay=wharf&reference&quality=max` | 2 minutes to the wharf in the coupe and back uphill in the wagon |
| `?replay=wharf&reference&quality=air` | The same round trip at 1280 × 720 |
| `?replay=wharf&reference&quality=max&weather=rain` | Rainy wharf round trip at 1920 × 1080 |
| `?replay=wharf&reference&quality=air&weather=rain` | Rainy wharf round trip at 1280 × 720 |
| `?replay=drive&reference&quality=max&light=sunset` | Low sun, long shadows and the reflected sky in Max |
| `?replay=drive&reference&quality=air&light=sunset` | Compare the pier lights and reflected sun in Air |
| `?replay=drive&reference&quality=max&light=night` | Repeat the descent at night in Max |
| `?replay=drive&reference&quality=air&light=night` | Repeat the descent at night in Air |
| `?replay=drive&reference&quality=max&light=cycle&hour=17&rate=4` | Follow the hill drive through sunset and the first streetlights |
| `?replay=drive&reference&quality=air&light=cycle&hour=5.5&weather=coast&front=60&rate=4` | Compare moving dawn light, lifting fog and showers on the same route |
| `?replay=downtown&reference&quality=max` | 3 minutes following a downtown sidewalk |
| `?replay=hill&reference&quality=max` | 3 minutes descending Russian Hill toward the wharf |
| `?replay=waterfront&reference&quality=max` | 3 minutes panning across the bay from the boardwalk |
| `?replay=drive&quality=max&reference&profile` | [Render pass counts, optional GPU timing and estimated storage](render-cost.md) |
| `?record&quality=air&startup=cold` | One minute with live controls after clearing site data |
| `?record&quality=air&startup=warm` | Repeat without clearing the cache |
| `?replay=wharf&reference&quality=air&loops=10&profile` | Ten complete round trips in the same tab, about 20 minutes |
| `?record&quality=air` | 60 seconds of your own play. Substitute `max` as needed. |
| `?record&long&quality=max` | 30 minutes of core play with After Hours activities disabled |
| `?measure=after-hours&quality=max` | Live After Hours callback timing, diagnostic only |
| `?measure=after-hours&quality=air` | The same diagnostic with Air graphics |
| `?replay=drive&smoke` | Eight seconds through entry, reverse, steering and braking |
| `?replay=drive&step` | Accelerated simulation for checking the route |

Append `&stress=2` for a separate run with a second layer of ambient traffic and walkers. The regular district has 83 vehicles and 98 pedestrians. The stress district has 137 vehicles and 170 pedestrians. The `&smoke` option also works with live recording and all three camera paths. Keep profiled, smoke and accelerated runs out of performance comparisons. The cinematic tour stages its own scene.

Performance recordings and replays start on a clear afternoon and ignore your saved free-roam weather and time of day. Add `&weather=fog` or `&weather=rain` to hold that weather for the whole run. Add `&light=noon` for midday lighting, `&light=sunset` for the low sun or `&light=night` for moonlight and streetlamps. Only the clear afternoon hill drive can earn a reference grade, even when other runs use the same fixed buffer.

Compare runs with matching weather and lighting. The offline companion groups reports by these conditions. Both the JSON and command-line results include `weather` and `light`. For older reports the checker uses `capabilities.light` when available and assumes clear weather and afternoon lighting for missing fields. Conflicting values make a report incomplete.

Moving skies are diagnostics. For `light=cycle` and `weather=coast`, the JSON includes a `sky` object with the initial `hour` (decimal hours) or `front` (seconds), or both, and the common `rate` (0, 1, 4 or 12). The offline checker groups runs by all three values. Missing or out-of-range settings make a dynamic report incomplete. Recordings use the simulation clock, so compare locations at matching steps. Hold with `rate=0` to examine a single sky during motion. In stepped capture mode, `canvas.reviewSky()` returns the conditions at the current frame.

## Check After Hours in live play

Open **Diagnostics → After Hours** in the offline companion or use a measurement link above. For a pickup, choose Night, enter the gold coupe and offer a lift when the passenger door clears. Pause with **Esc** or **Menu**, select **Stop measurement**, then **Download JSON**. Open the file in the companion. The summary stays local and contains no route trace, inputs or save data.

The diagnostic measures gaps between active animation callbacks. It skips loading, pause and unfocused time. Resize, a graphics profile change, graphics context loss or 262,144 intervals stops collection. Download before closing the tab. Activity rows can overlap. Night and Coast refer to the selected presets. The summary has no reference grade and cannot establish display frame rates.

## Run a comparison

1. Record the exact chip, RAM, OS, browser version, power source, power mode, display and refresh rate. Use the same settings on repeats. Start in Chrome and keep separate records for Safari. Check the top-level tab and any embedded preview separately.
2. Use the `&reference` links for repeatable drawing resolutions. The browser fits each picture into the tab without cropping or stretching. Use the same display and window size on repeats and verify the drawing buffer in the result. Keep runs without this flag as a separate comparison. Do not resize, change quality, pause or hide the tab mid-run.
3. Watch the coupe back up to line up with the hill, climb the crest, descend, stop near the wharf and let the driver out. The driver continues on foot and turns to look uphill from the pier. A slow machine may take longer than a minute to finish 3,600 simulation updates.
4. At the end fill all four device fields for reference grading and choose **Download JSON**. Run notes are optional. The recorder keeps data in the tab until you download it and never uploads it. Before sharing, review the JSON for private details, including any text you entered, device identifiers and run timestamps. Opening another page discards the in-memory result. If the preview blocks downloads, run in a top-level tab. The same data is available as `window.astraReport`.
5. Save cold and warm runs separately and note the cache state. For a cold run use a fresh browser profile. For a warm run repeat in the same profile after the [offline pack](offline.md) is ready. Reproduce one defect, change one thing and rerun with matching conditions.
6. For the long test, drive and walk around the map, change cars and return to the same area for the final five minutes. Capture an uninterrupted screen recording and a platform frame trace alongside the JSON. Disconnect after the pack is ready to check local control, movement, audio and recovery.

## Check the wharf round trip

Choose **Wharf round trip** or **Rainy wharf** in the offline companion. The trip starts beside the coupe on Russian Hill. Watch the driver park at the wharf, walk to the pier and back, take the wagon uphill, park and walk back to the starting point. On the rainy run, inspect wet pavement on the descent and visibility on the climb. Save separate results for each Mac. For a manual visit starting at the waterfront, use `?view=wharf`.

After 7,200 simulation steps, download the JSON and open it in the companion. The four door actions start at 0.5, 40.5, 71.3 and 96.6 seconds of simulation time. The coupe is vehicle 0. The original wagon keeps ID 59 at normal density or 113 with `&stress=2`. The checker verifies the controls, vehicle changes, stops, pier walk, uphill return, visible driver and sampled tire contact. The round trip is diagnostic at both densities. Only the 60-second reference drive can earn a pass.

Use `&smoke` for the first eight seconds through coupe entry and steering. Use `&step` for a faster route check, or `&step&capture` for [frame review](#frame-review) at times from 0 up to but excluding 120 seconds. Keep these modes out of hardware timing comparisons.

## Check startup and memory

Choose **Startup and first input** for Air or Max in the companion, or use the startup links above with the appropriate quality. Keep the build, power settings and window size fixed. For a hosted cold test use a fresh browser profile or clear the HTTP cache and site storage, including service workers. Use a controlled 100 Mbps connection. Tap **W** as soon as the first scene appears. Save the report and repeat with the same browser profile and cached game. For a local file, record the disk launch separately. The cold and warm labels describe what you did. They cannot clear or inspect the cache. Leave the label off with `&startup` when unsure.

Compare these fields in the exported `startup` block. Times are in milliseconds from navigation.

- `readyMs` is when the controls and frame loop are ready. `firstDrawMs` marks the initial draw submission. `firstFrameMs` marks entry into the next animation callback. This gives a display opportunity. For a visible live run, `inputOpportunityMs` records that same time.
- `firstInputMs` is the first observed live gameplay key or mouse button press. It includes reaction time. It cannot measure when a pixel changed on screen. For the controlled test, investigate cold launches over 30 seconds and warm launches over 8 seconds.
- `resources` covers reported same-origin requests completed by that callback. Transferred bytes include request accounting overhead. Encoded body bytes can include cached content. A service worker may load files outside this list. Verify the 200 MB first-pack budget separately from the compressed release files. Local file network counts are unavailable.

For the memory check choose **Wharf memory check** or use the ten-trip link. Simulation time, actors and the camera reset at each departure. The tab, renderer and loaded district stay alive. Each return samples the same point after the final draw. The file retains all 72,000 simulation steps in a single timeline with 40 vehicle transfers. The checker verifies each trip. Compare `startup.loops` after the first warm-up lap and investigate any continued rise in tracked storage, geometry, texture or program counts. A partial GL estimate omits some allocations. The optional JS heap includes the growing recording and can fluctuate with garbage collection. Record process and driver memory independently.

**Matching footfalls per trip** counts the shoe contacts on one round trip when all ten trips agree. The checker compares the planted foot, the simulation tick within the trip and the contact position to within 1 mm. A mismatch flags a change in the walk, even when the cars stop at the same places. Older recordings without shoe contacts omit this measurement.

For a functional check only, append `&step` to the ten-trip link. This still runs every simulation tick but draws once per five simulation seconds. It can miss short-lived rendering problems. Both startup and repeated trips are diagnostic runs.

## Compare camera paths

In **Astra Performance.html**, choose **Max** or **Air** under **Camera comparisons**. Each path uses a fixed drawing buffer at its profile's reference size. For a hosted copy, use the URLs above and substitute `quality=air` to run at 1280 × 720. A URL without `&reference` uses the window and the selected profile’s resolution limits. The eight-second check `?replay=hill&reference&quality=air&smoke` covers the entire camera path at a faster pace.

The camera moves automatically with a clear view of the scene. When it stops, fill in the Mac details and select **Download JSON**. Choose **Repeat** to rerun the same settings. Open the saved files together in the companion and compare the same path, profile and build. The **Hill descent** camera and the 60-second **Hill drive** use different routes and clocks. Only the drive can earn a reference pass.

Camera exports have `type: "camera"` and a `route` of `downtown`, `hill` or `waterfront`. They retain the console summary and `window.astraReport`. The path advances by elapsed animation callback time. Traffic advances in simulation steps, so a stall can leave traffic behind the camera. A hidden tab can skip part of the path. Repeat any run flagged for a hidden tab, WebGL context loss, a resize or a change of graphics settings.

- `intervalsMs` contains the observed callback intervals in order. `elapsedMs` includes the last interval, so a run can end slightly after the requested duration.
- `cameraSamples` records the start, the first callback in each observed second and the final view. Each sample identifies a callback by `frame`, starting at zero, and records the position, look target, vertical field of view and aspect ratio. The checker rebuilds the sample schedule from the intervals, checks the horizontal path and verifies the full waterfront pan. Skipped seconds have no invented samples.
- `settings` tracks actual drawing-buffer and viewport sizes, quality and the fixed-buffer flag. Camera reports have no player inputs, simulation step trace or tire measurements.

## Read the measurements

These are proposed targets for displayed frames on physical hardware. The browser samples time between animation callbacks. It cannot establish display timing, input latency, GPU time or thermal throttling. Confirm any claim about those with platform tools.

| Profile | Drawing buffer | Target | 95th percentile | 99th percentile |
| --- | --- | --- | --- | --- |
| M5 Max | 1920 × 1080 | 60 fps | ≤20 ms | ≤33.3 ms |
| M5 Air | 1280 × 720 | 30 fps | ≤37 ms | ≤66.7 ms |

- Check `warnings`, `build`, `device`, `actors`, `settings`, `width` and `height` before comparing. Inspect `collisions` and verify that both runs followed the route. A clean warning list alone cannot certify a run.
- `frames` counts callback intervals. Percentiles use nearest rank. `medianFps` is 1,000 divided by the median interval in milliseconds. For gameplay recordings use `worstStep`, `stallsOver100ms`, and parallel arrays `intervalsMs` and `frameSteps` to locate hitches. Each step marks the simulation state when the interval ended.
- The long run's `sustained` summary skips the first minute and compares the next five minutes with the last five by elapsed time. Investigate repeated stalls above 100 ms and changes beyond 10% in median interval. A slowdown can have many causes. Measure temperature and power externally.
- `firstRenderMs` and `firstInputMs` are times since navigation for the first render submission and first observed live game button press. A missing press stays null. `resources` summarizes available same-origin navigation and resource timing entries. Cached requests may report zero transferred bytes. These entries can omit service worker downloads.
- `draws` contains peak draw calls and submitted triangles, with a sample each simulation second. Counters include the shadow pass and postprocessing. These counts include geometry outside the visible pixels.
- `memory` gives peak Three.js geometry and texture counts, plus a sampled JS heap peak where the browser exposes it. Record process and GPU allocations separately. This Three.js run has no Unreal Wasm heap.

### Verify displayed frames on M5 hardware

Run the same production build on both 32 GB MacBooks. Test Chrome and Safari on each machine. Use the Max reference drive on the M5 Max and the Air reference drive on the M5 Air. Use a fixed 60 Hz display mode, AC power, the normal power mode and a foreground top-level tab. Record the settings and exact browser and macOS versions. Wait for the offline pack before taking warm measurements.

1. Run three warm hill drives per device and browser with `?replay=drive&reference&quality=max` or `?replay=drive&reference&quality=air`. Let the game run on its normal animation callbacks. Download each JSON with the existing **Download JSON** control and run `npm run check-drive -- path/to/report.json`. Match the route, completed updates, vehicle transfers and collision results across presets. This checks the identical scripted gameplay and provides callback timing alongside the display measurement.
2. Film the physical display at 240 fps or faster with a fixed frame rate and locked exposure. Keep the entire canvas in view. Align the video to visible route events and inspect the moving street and vehicle region frame by frame. Count each new displayed game image once, including images held for more than one refresh. On a 60 Hz display a steady 60 fps changes about every four video frames at 240 fps, and 30 fps about every eight. Use the video timestamps for the intervals between changes. Omit stationary segments where repeated content cannot be distinguished by the footage and record which intervals were measured. A platform trace may substitute when it identifies actual display presentations of the game's changing content.
3. For each run, report displayed median fps, p95 and p99 frame intervals, and holds over 100 ms in the sampled motion. Apply the table above to the physical display measurements and retain the JSON as separate evidence. If either browser misses the target, save the trace or footage with the exact route location, profile and display settings. The built-in export measures callback cadence and can miss compositor or display repeats.
4. Repeat the rainy Wharf round trip in each browser, then run the 30-minute live soak to check sustained pacing. Compare the first and last measured intervals on the same part of the route, review memory samples separately, and check that controls, rendering and audio still work after disconnecting with the offline pack ready.

## Trace conventions

**Handling revision 2** adds grade response, gives the foot brake priority and requires a stop before leaving the car. The hill, wharf and corner scripts retime pedal inputs and the corner turn. The slide starts accelerating at step 176 instead of 162. The slide sampling window, door steps, trip lengths and reference buffers are unchanged. Both presets replay the same controls through the ordinary drivetrain.

Driving JSON keeps schema 1 and adds `handlingRevision: 2`. Compare runs from the same build, revision, route and conditions. The current checker compares untagged recordings and those marked revision 1 against the original key changes and ticks. These runs remain diagnostic even when every input matches. Use their original checker for historical grading. Revision 2 requires the retimed controls. Changing or removing the revision tag cannot make a different input sequence pass.

The simulation advances at 60 Hz with traffic seed 630. `inputs` lists held control changes before each zero-based step. Carry the previous state until the next change. `events` captures live edges, look deltas and controller changes. Up to 240,000 events are retained, with overflow counted by `droppedEvents`. The built-in hill, corner and wharf drives replay inputs. Live exports are diagnostic data.

`poses` records the first update, movement mode changes, sampled collisions and regular snapshots at 10 Hz during all three drives and short live runs or 2 Hz during 30-minute live runs. Pose step numbers count completed updates. For a collision at zero-based step 120, inspect the pose at step 121. `collisions` counts blocked motion reports and retains the first 512 samples.

For scripted walks, the checker compares the player's world-space forward axis from `playerRotation` with the displacement between samples. It flags three consecutive 100 ms intervals with more than 10 cm of travel each and a normalized forward component below −0.8. This catches a reversed stride after leaving a car. Inspect the individual foot positions for sliding near turns and stops. Live play permits intentional backward movement.

Positions are metres in world XYZ, Y up and negative Z toward the bay. Quaternions use XYZW. Angles are radians except the vertical camera field of view in degrees. Vehicle IDs index the initial `vehicles` list. Wheel arrays use front left, front right, rear left, rear right. `wheelHeights` are local offsets. `gaps` and `soles[].gap` compare rig points against the ground. Review footage to check visible mesh contact, foot sliding and airborne poses.

## Check downloaded reports

The optional **Astra Performance.html** beside the offline game starts the Max and Air drives and reviews their JSON downloads locally. Its checks use the same implementation as the command line and flag reports from another game version. Keep the two HTML files together when moving the game.

From the project directory run `node tools/check-drive.mjs max.json air.json` with one or more downloaded gameplay or camera files. For a reference check fill all four device fields before downloading. Include the model, chip and RAM together, for example `MacBook Air M5 32 GB`. Compare matching production build IDs.

Each JSON line reports one file. `PASS` means the recorded controls, route, sampled tire gaps (≤3 cm), rounded median callback rate, percentiles and stall count met the checks. `FAIL` identifies missed targets. `INCOMPLETE` flags missing or inconsistent data. `DIAGNOSTIC` covers smoke, accelerated, synthetic, software-rendered and other non-reference runs. Read `failures` separately from `timing` for these runs. The command exits 0 for all passes, 1 for failures and 2 if any file lacks reference evidence. Browser and device details are self-reported. Verify physical hardware and displayed frames separately.

## Handbrake turn

Open **Handbrake turn** in the offline companion, or use `?replay=slide&reference&quality=air` and repeat with `quality=max`. Repeat each setting with `&weather=rain&light=night`. The ten-second run takes the coupe at Russian Hill, accelerates down Hyde, pulls the handbrake into the right turn at Chestnut and brakes to a stop. The driver applies the same controls on both surfaces. The result is diagnostic only.

The recording stores every 60 Hz simulation step from 344 through 450. Peak slip is the largest absolute angle between the car and its travel direction, reported in degrees. Grip recovery counts from handbrake release after step 388 to the first step when the wheels are unlocked and the slip angle stays within 0.05 radians (about 2.9 degrees) for the rest of the measured turn. It measures simulation time. Compare that with the shape of the tire tracks and the point when the chase camera comes back behind the car. The saved JSON includes `vehicle.slide` values for rear lock, slip in radians, yaw rate in radians per second and grip loss.

## Frame review

For a reproducible visual inspection open `/?replay=drive&quality=max&step&capture`. This starts the driving trial paused with no report panel. Call `document.querySelector('body > canvas').renderFrame(seconds)` in ascending order with values from 0 up to but excluding 60. It advances the actual gameplay simulation at 60 Hz and draws the requested frame with the ordinary camera. Reload to rewind. This mode has no wall-clock measurement and cannot establish gameplay speed or device performance.

To inspect the view over the steering wheel, add `&camera=driver` to the capture URL. Add `&camera=first` instead to follow the walker through the door into the cockpit and back out on foot. On the hill drive, inspect the handle at tick 57, the opening mirror at tick 88, the road at tick 648 and the pier on foot at tick 2660. These camera overrides mark scripted drives as diagnostic. Keep the default chase view for comparisons with older reference runs.

To supply your own inputs frame by frame use `?record&step&capture`. Press the normal keys while the game has focus, then call `renderFrame` on the canvas to advance. The canvas method `review()` returns the last sampled pose, which may precede the current simulation tick. For a scripted capture, `reviewTrace()` returns a copy of the full trace up to that step. To check parity, use `&reference&step&capture` on both presets, advance to the same step and compare `JSON.stringify(canvas.reviewTrace())`. These methods exist only in capture mode.

Use the optional second argument of `renderFrame` to inspect a Photo Mode angle with depth blur disabled. This draws one view and restores the gameplay camera before the next simulation step. During the hill drive try `renderFrame(.9, 'Door')`, `renderFrame(2.45, 'Driver')` and `renderFrame(11.4, 'Front wheel')`. Call `renderFrame(11.4)` again for the chase view on the same tick. For the handbrake turn open `?replay=slide&step&capture` and compare `renderFrame(6.39, 'Rear wheel')` with `renderFrame(6.39, 'Rear')`. On foot choose `Portrait`, `Full length` or `Street`. During a transfer use `Door`, `Front wheel` or `Rear`. Keep these close views separate from standard comparison frames.

## Blind visual review

Run `node tools/visual-review.mjs captures study d8e0cd81ef0f130a` with your own 16-character game build ID and a new output directory. Under `captures/air` and `captures/max`, put one unlabelled PNG for each view. Match the camera, weather, traffic seed, lighting and buffer size across each pair. Check for identifying text in the pixels and metadata. For the 1280 × 720 daylight study use the following samples with `&step&capture` and the appropriate `&quality=` parameter.

| Image | Route | Seconds |
| --- | --- | ---: |
| `curb.png` | `?replay=corner` | 1.7 |
| `driver.png` | `?replay=drive&camera=driver` | 15 |
| `hill.png` | `?replay=drive` | 15 |
| `pier.png` | `?replay=drive` | 44 |

For a full study, include matching licensed photographs with the same four filenames in `captures/reference` and add four corresponding MP4s in each preset folder. Capture the clips during ordinary play. A stills-only study omits motion ratings. Without the photographs, the organizer sees a preliminary review notice.

Give each reviewer a unique code and the **Review** folder containing **Start.html** and its media. Keep **Results.html** private. Each session shuffles the views. Reviewers open the file locally, rate each view from 1 to 5 and return their downloaded JSON. Open **Results.html** locally and select all the returned files together. The page accepts one complete scorecard per code for that study. It displays the per-view medians and each preset’s median of individual reviewers’ medians. Nothing uploads automatically.

Check independence separately. The art target is at least five independent reviewers and a median of 4 or better in every category for each preset. Inspect weak individual views even when the overall median looks good. Keep motion, stills and device performance evidence distinct.

## District simulation

Run `node --expose-gc tools/soak.mjs` for a 30-minute simulation at each actor density. Each JSON line reports the 60 Hz traffic run at one density, with platform visits, junction coverage, separations, parked-car drift checks and sampled Node memory. The player stands at Russian Hill. The script exercises the same generators and traffic rules as free roam with drawing disabled. It exits unsuccessfully on a detected problem. Use `--density 2` to run just the denser case. Shorten a debugging run with `--seconds 120`. Runs shorter than ten minutes skip the coverage requirements.

For a visual check, open `?view=cable` and board at Russian Hill. Compare both camera views going downhill. Request Lombard Gardens on the map, save on the way, restart and load. Verify that the stop request remains visible and the passenger gets off at the requested platform. For a 60-second input trace with car position, signed speed and stop names, add `&record` and use T to request the next stop. Recording runs on the regular schedule with the map and pause menu disabled.
