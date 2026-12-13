# Grand Theft Astra 6.3

An original desktop WebGL 2 game set in a condensed, fictionalized San Francisco. The game generates its geometry, textures, animation and sound effects locally. The game includes three instrumental radio tracks and an original film score. There are no missions. The bridge and distant skyline are scenery.

Use Node 22.12 or newer. Run `npm ci`, then `npm run dev` for live editing. For the production version run `npm run build`, then `npm run serve` and open [the local game](http://127.0.0.1:4173/). Use `npm test` for the simulation, graphics, recording, packaging and asset checks.

The production server delivers static files. All simulation, drawing, audio, saves and replay data stay on the computer running the browser. Once the pause menu says **Ready for offline play**, the district can reopen from the same browser profile without a network connection. See [offline storage and deployment](docs/offline.md).

For a copy you can open from disk, run `npm run portable`. Copy `dist/Grand Theft Astra 6.3.html` and the optional `dist/Astra Performance.html` to the same folder on either computer. Open the game directly in Chrome. This file includes the game, styles and dependency notice. It needs no server or prior online launch. File storage depends on browser permissions. Keep the file in the same place to retain local saves. The web version has its own separate saves.

## Quick Start

Open **Pause → Quick Start · After Hours** with **Esc** or **Menu**. The in-game card shows your current keys alongside the controller buttons. It walks you through the first drive, an optional lift from Russian Hill, a visit to Motorworks and saving your trip. **What’s new in After Hours** is in the same menu. Both are available offline.

## Free roam

Press **C** on foot or choose **Esc → Walking view → First person** to [walk down Hyde at sunset](http://127.0.0.1:4173/?camera=first&light=cycle&hour=17.45&rate=1). Swipe with two fingers on the trackpad or drag with the right mouse button to look around. Look down at the cable rails while you sidestep or back up. Press **E** beside the coupe to follow your hand through the door and settle into the driver's seat. You can swipe to look out of the side windows too.

Choosing the first-person walking view also selects the cockpit for your next drive. In a car, **C** changes only the driving view. Save game remembers both choices. **Reduced camera motion** keeps the walking view steady and shows the door sequence from outside. **P** still frames the whole character for a photo.

For the Russian Hill descent, [start above Lombard in afternoon light](http://127.0.0.1:4173/?light=afternoon&weather=clear). Hold **Q + W** for a few strides beside the gold coupe, tap **E** and wait for the door to close. Follow Hyde downhill past the gardens toward the pier. The opening camera widens over the first four metres on foot. Turning the view releases the opening angle immediately. Reduced camera motion also skips the sweep around the door.

Move or drive with WASD or the arrows. Hold **Q** to walk, release it to jog or hold **Shift** to sprint. Space jumps on foot and brakes while driving. E takes the nearest car. To get out, brake to a stop and press E. Once seated, press C to switch between the chase camera and the driver’s seat.

**Mouse look.** Click the game view once to capture the mouse and look around without dragging. The capture click only takes control of the mouse. Press Esc to release, then Esc again to pause. Opening a menu releases the cursor too. Click the game view when you want to recapture. If capture is unavailable, drag with the right mouse button or use Z and X to turn. Left click while captured or F fires, R reloads. H hides or restores the HUD.

Walk along the [wet cable car tracks](http://127.0.0.1:4173/?weather=rain) or cross to the sidewalk. Listen for changes in the footfalls on rails, stone, grass and the timber pier. On wet pavement, each planted shoe leaves a brief print and throws spray. Reduced camera motion disables the spray and keeps the camera closer to street level while jumping.

[Start beside the Cabrillo Roadster](http://127.0.0.1:4173/?view=roadster&light=afternoon) outside Paloma Cinema on Russian Hill. Press **E** to climb in, steer left around the parked coupe, then head straight down Hyde toward the pier. Use **C** for the cockpit. Listen for the rising six-cylinder engine note and wind over the open cabin.

In any car, press **L** to turn 97.3 FM on or off and **K** for the next track. The two radio buttons also work with a mouse. Use D-pad up and right on a controller. **Headlands**, **Glass Arcade** and **After Hours** play in order. Pause or step out to hold your place in the song. Adjust **Car radio** in the pause menu to balance music with the engine. The main volume controls both.

Lift off the accelerator on Hyde to coast. Each car carries more speed downhill than uphill, including in reverse. **Space** (controller **A**) overrides the accelerator and holds the car still. If you try to get out while moving, the game shows the brake control. Press **E** (controller **Y**) again after stopping. A door still needs room to open.

While driving, hold **Shift** as you steer to pull the handbrake. Release it and steer back toward the road to regain grip. Space remains the foot brake. The rear tires leave tracks on the street. Reduced camera motion also turns off tire smoke.

If you clip a wall at a shallow angle, the car slides along it. A harder hit can dent both cars and shift a parked car out of its bay. Bodywork damage is cosmetic. Pause with **Esc** in the car or beside it and choose **Repair bodywork**. The plate identifies the car you are repairing. Use **Save game** to keep dents or repairs when you reload. Reduced camera motion also suppresses impact debris and the extra suspension jolt.

Watch the same handbrake turn onto Chestnut Street in [afternoon sun](http://127.0.0.1:4173/?replay=slide&quality=max) or [rain at night](http://127.0.0.1:4173/?replay=slide&quality=air&weather=rain&light=night). Both views use ordinary driving inputs. After ten seconds, choose **Free roam** to play or **Download JSON** to inspect the [handling measurements](docs/benchmark.md#handbrake-turn).

Press **M** or click the minimap to pause and plan a route. Choose a destination under **Places**, **Hyde line**, **Sights** or **Cars**, select **Last car** after leaving a vehicle or click a street for a custom stop. Select **Set waypoint**. The minimap updates the line and distance as you move. A dashed line marks sections on foot. At the seawall, park and walk to the pier. **Clear** removes the waypoint. A waypoint lasts until arrival, restart or a new selection.

Some drivers signal and turn right, slowing for people in the crosswalk and traffic in the next street. You can watch one turn from Hyde onto Lombard near the starting point. When you take a car in traffic, its driver gets out and heads for the sidewalk. If only one door can open, your character waits by the fender for the driver to step clear. If both sides are blocked, try again when there's space.

On **Cars**, choose a model by paint, plate and route distance. The list includes the gold coupe, a sedan, the wharf wagon and the turquoise roadster when parked. Vehicles you leave behind appear first, most recent first. The marker follows the parking spot, even when you change cars. Taking that vehicle clears its waypoint. A save keeps the car list and your camera choice. Older saves with 55, 59, 60, 78, 79 or 83 cars keep the existing vehicle IDs and add the new ones in free bays.

Take Hyde Street south across Ridge Street to reach Juniper Ridge, or start nearby with `?view=south`. Choose **Juniper Waterworks** in **M → Places** and walk the final stretch across the forecourt. The [save compatibility guide](docs/offline.md#check-juniper-ridge-saves) covers returning to a version without this district.

For a return trip, start [beside the wood-paneled Marina Estate](http://127.0.0.1:4173/?view=wagon) or walk back through the market from the pier. Drive uphill and switch to the cockpit to see the signed road grade. The estate has slower steering, longer coasting and a different engine sound from the Alta Coupe and Pacific Sedan. Add `&camera=driver` to the wagon link to start in the driver's view after entry. Use `?view=traffic` to see a passing driver near Hyde.

Choose **Chinatown** on the **Places** map or [start above the Jade Gate on a rainy night](http://127.0.0.1:4173/?view=chinatown&light=night&weather=rain). Follow the lanterns down Taylor Street. Turn left before Chestnut to hear the music outside Pearl Garden. The twelve shops have window displays and closed doors. **Sights → Jade Gate** leads to the east sidewalk beside the stone lion.

[Start beside the seafoam Cabrillo at sunset](http://127.0.0.1:4173/?view=parade&light=sunset) and press **E** to drive. Use `?view=jade` for the gate from the sidewalk, `?view=tea` for Jade Dragon and `?view=lanterns` for the view down Taylor from inside the gate. These starts work in both graphics modes and in the local HTML game.

Under **Sights**, choose **Sunset Coffee** to find the café beside Paloma Cinema. You can also [start facing the door](http://127.0.0.1:4173/?view=cafe). Walk up the stone ramp and through the glass door. The view moves to eye height. Approach the counter to see the barista serve a latte. Turn with **Z** or **X** to see the travel posters and the street outside. Walk back through the doorway to return to the usual camera. Add `&weather=rain&quality=air` to try it in the rain on Air.

Select **Paloma Cinema** under **Sights** or [start facing the entrance](http://127.0.0.1:4173/?view=paloma&light=afternoon). Walk through the sliding doors and press **E** to watch *Last Ferry* from the beginning. The house lights dim for a 36-second animated crossing of the bay. Press **C** to switch among two aisle seats and a view from the projection booth. **E** or **Esc** returns you to where you stood. On a controller, use **Y** to sit or stand and **X** to change seats. The film and its stereo score loop locally. The main volume slider controls the score.

Use `?view=cinema` for the marquee from across Lombard, `?view=theater` for the center aisle or `?view=concessions` for the popcorn counter. **Sights** also lists two other shopfronts along Hyde, Rye & Laurel bakery and Tern Books. Start nearby with `?view=bakery` or `?view=books`. For a view of the sea lion dock or the fishing boat Gull 63, walk to the east or west rail of Hyde Street Pier. The shortcuts `?view=colony` and `?view=cutter` start beside the two outer viewers.

Press **E** by any of the four binocular stands. Drag or use the movement keys to pan. Use the wheel for 1–8× magnification or **C** to cycle magnification. Click **Photo** or press **Space** to save the current frame as a PNG without the interface. Press **E** or **Esc** to step back. On a standard controller use **Y** to enter or leave, the right stick to pan, **X** to change magnification and **A** to take a photo. The pier and its wildlife keep moving while you look around.

Open **M → Places** for three scenic drives to the railings at the edge of town. **Lombard Overlook** faces the office towers, **Greenwich Point** looks across the western inlet and **Hyde Ridge** looks south over the hills. Each destination also works on foot. Start nearby with `?view=overlook`, `?view=west` or `?view=ridge`.

Look for a red **H** at a Hyde Street stop. Press **T** beside the tracks to board. If the car is away, this queues your ride until it arrives. Press **T** again or walk away to cancel. The [cable car entrance](http://127.0.0.1:4173/?view=cable) starts beside a waiting car at Russian Hill.

On board, **C** switches between the open platform and the outside camera. **T** requests the next stop or steps off a stationary car. You can also press **M**, pick a station on **Hyde line** and select **Get off here**. The car serves seven stops between the Wharf and Union, then reverses. Press **T** to cancel a request. On foot, use the same map layer to find the car and set a waypoint to a stop. Saving mid-ride restores the passenger at the nearest clear station with the same view and destination.

There are 47 parked cars in free roam. Saves from earlier versions keep the cars you moved. If a car is already in a new parking spot, the new arrival uses a nearby vacancy.

Start at Russian Hill, take the gold coupe and drive over the crest. Turn left at Chestnut and follow the gold line on the map for the winding garden street. Return to Hyde for the fast descent. Leave the car at the seawall and walk under the Hyde Street Pier sign. The market faces inland and toward the bay. For a quick visit add `?view=garden`, `?view=curb`, `?view=bay`, `?view=turns`, `?view=market`, `?view=wharf`, `?view=pier`, `?view=hyde` or `?view=downtown` to the game address. Use `?light=noon` for midday light.

Press **Esc**, the pause button or **Menu** on a controller to save, load, restart, switch graphics, reduce camera motion, adjust sound and look sensitivity or remap keys. On a controller, move with the D-pad, select with **A** and go back with **B**. The next time you start at Russian Hill, a brief reminder points to **Load save** if a trip is available. You start on foot until you choose to load it. Loading restores your location, view, selected car and the district’s vehicle positions. Your vehicle resumes stopped and pedestrians restart their routines. Restarting on foot preserves the last manual save.

**After Hours** starts you with $120. Press **I**, click your balance or press the right stick to check local reputation. Select a place on the map to see its neighborhood. At **Sights → Sunset Coffee**, walk to the counter and press **E** or **Y** to cover a neighbor’s coffee for $5. It adds five reputation points in Russian Hill. You can do this once between paid fares. Local tips add $3 at +5 reputation or $6 at +20. Other neighborhoods keep their own scores.

Click your balance or press **I** / **R3** for the paused **After Hours** map. It shows the nearer pickup first, the nearest available marked car and the street entrance to Motorworks. The compass distances are straight lines. Choose a row with the mouse, arrows or D-pad to preview the street route. **Set waypoint**, **Enter** or **A** confirms it. **Esc** or **B** leaves your current waypoint alone. You can also open After Hours from **M** / **Select**.

At night, stop facing north on the east side of Hyde beside Moth. Any car works. The starting coupe is already alongside. If you miss the pickup, **J** explains the next step. Use **J** / **D-pad Down** once the passenger door clears. Wait for boarding, then drive downhill to Terrace gardens and brake. After Moth steps out you can offer another lift to Hyde Street Pier. Crumb waits near Filbert for a ride to Sunset Coffee. Completed trips pay once, after disembarking. Leaving the car or starting a pursuit interrupts an unfinished ride. Rider directions take priority until drop-off or interruption, then your personal route resumes. Choose **Set after ride** on the map to change that next destination.

**E** / **Y** keeps ordinary car access. **U** / **D-pad Left** on foot beside an unowned car offers a deliberate claim. Confirm with **Enter** / **A** or cancel with **Esc** / **B**. A claim or a hard parked-car alarm can start a [Tide pursuit](docs/pursuit.md). Use **M → Places → Lombard Motorworks** for the street approach. Pull into the striped bay and stop for [service](docs/motorworks.md). Pause still offers free bodywork recovery.

On foot, **O** / **D-pad Right** equips Pulse. If O already controls another action, use **]**. Line up a floating lantern and tap **F**, click with the mouse captured or press **RT** to link. Allow time to recharge. **R** or the selector stows it. A first demonstration is free. Starting another within 15 seconds can alert patrols. Pick **Coast** in weather to watch the marine layer roll over the bay.

**Saving and returning to an earlier build.** Only **Save game** writes the After Hours slot (`astra.after-hours.v1`). If that slot is absent, **Load save** can read the earlier `astra.free-roam` slot. Loading and upgrading leave the earlier slot untouched. An unreadable After Hours slot or a different traffic roster disables Load. After a fresh start, a restart or a change in another tab, **Save game** asks before replacing an existing After Hours trip. **Keep saved trip** is selected first. Choose it and then **Load save** to continue. Further saves of the same loaded trip update it directly. If storage is unavailable, saving stops. Opening the earlier edition uses its own last save. Returning to After Hours resumes its own last manual save when you choose Load.

The browser controls storage. Use the same profile and origin. Local HTML files may share storage even when renamed, or each file may have a separate slot. Changes of browser, filename, port or private session can make a save unavailable. Clearing site data deletes local progress. A hosted **Restart and update** uses a separate one-use copy in the same tab for up to three minutes. A quick return through the Juniper build can restore city memory if you continued that same trip. It cannot transfer progress across profiles or replace a manual save.

Finish the fare or step out before saving or updating. Completed passenger memories, car finishes, claims, a stored registration and pursuit timers are part of the city record. The city remembers the most recent Pulse release for its quiet interval. The lantern round and traffic reactions are transient. The older city has a solid building instead of the garage. During a same-tab rollback, collision recovery moves occupants to clear ground. If the stored vehicle leaves the bay, a quick return keeps its location and finishes and releases its storage space. The separate manual After Hours save stays intact.

On a standard gamepad use the left stick to move and steer, the right stick to look, right and left triggers to accelerate and reverse, LB to walk, A to jump or brake, B to sprint or pull the handbrake, Y to enter or exit, X to switch cameras, RB for the cable car and Menu to pause. Select opens the map. Left and right on the directional pad switch map layers. Move up or down on the directional pad to select a destination and press A to navigate or B to go back. Some browsers need a keyboard or mouse gesture to enable sound.

## Photo mode

Press **P** or choose **Photo mode** from the pause menu when on foot, in a car or partway through opening a car door. The city freezes while you compose the picture. The driver stays visible in exterior photos from the cockpit. **Esc** or the photo shortcut returns to the original camera and resumes the action. You can also [start in Photo Mode](http://127.0.0.1:4173/?photo).

Press **C** or click **Angle** to cycle through portrait, full-length, street, stride and overhead views on foot. Try **Stride** during a jump to see the runner in profile, or **Overhead** as a shoe touches a puddle. In a car, try the front wheel, driver, rear, rear wheel and front views. The Cabrillo adds an **Open top** view of the driver and interior. During entry or exit the first angle frames the open side of the car. The portrait and driver views focus on the face. The wheel views follow the left hubs, including changes in suspension height. In tight parking spaces or on steep slopes the camera moves closer or changes angle to avoid obstacles.

Drag or use the arrow keys to orbit. Shift-drag or use WASD to pan, scroll or press + and − to zoom, and press R to reset. On a touchscreen, use two fingers to pan and pinch. Toggle **Grid** for thirds and **Depth** to soften the background. The depth effect uses an additional rendering pass on stills in Air. It has no effect on the simulation.

**Space** or **Save PNG** downloads the rendered picture without controls or grid lines, at the current drawing resolution. If the browser blocks the automatic download, use **Download again**. The shortcut to start Photo Mode can be reassigned in the keyboard settings. The framing keys inside Photo Mode are fixed. If they overlap your shortcut, use Esc to exit.

## Record a gameplay clip

Press **B** in free roam or choose **Record clip** in the pause menu. Press **B** again or click **Stop**. Choose **Save clip** on the street or **Save last clip** in the pause menu. Download a take before recording another one or reloading the page. Only the latest successful clip is kept in the current tab.

The recording includes the game canvas and game sound when available. It leaves the HUD out of the picture and uses neither the microphone nor desktop capture. It stays on your device. The browser chooses a supported MP4 or WebM format. A browser without canvas recording support disables the button.

Clips run for up to 30 seconds. Pausing, opening the map or Photo Mode, hiding the tab, resizing the window or changing graphics finishes a take early. The recorder requests up to 30 frames per second. Actual frame delivery depends on the renderer and encoder. A failed recording leaves the previous clip available. You can remap B under **Keyboard and controller**.

## Time of day and weather

Press **N** or open **Esc → Time of day**. Day, Sunset and Night keep a fixed sky. **Cycle** starts a 24-hour clock. Watch the sun cross the street, apartment windows go dark at different hours and the moon move above the bay. Walk down Hyde at dawn to hear the birds and the six o’clock bell. Presets fade over up to four seconds of play.

Try [sunrise on Russian Hill](http://127.0.0.1:4173/?light=cycle&hour=5.75&rate=1) or [a full day in two minutes](http://127.0.0.1:4173/?light=cycle&hour=17&rate=12). The optional `hour` is a decimal from 0 up to 24, exclusive. For example, 5.75 is 5:45 AM.

For the sunset view, [start on Russian Hill](http://127.0.0.1:4173/?light=sunset), follow the cable tracks downhill, leave the car at the seawall and walk to the end of the pier. At the west rail, press **E** by the binoculars and pan right from the fishing boat to the bridge. You can record through the binoculars.

Try the [nighttime descent from Russian Hill](http://127.0.0.1:4173/?light=night), [Hyde in the rain](http://127.0.0.1:4173/?light=night&weather=rain&view=hyde) or [Sunset Coffee after dark](http://127.0.0.1:4173/?light=night&view=cafe). Use `?light=afternoon` for late sun or `?light=noon` for the alternative daytime sun direction. These links take precedence over saved settings.

Press **V** or open **Esc → Weather** for Clear, Fog, Rain or **Coast**. Coast follows a repeating forecast with bay fog, showers, a sunny break and sea mist. Clouds, visibility, pavement, pedestrians and sound change together. The road stays wet after the rain stops. Start [under a fog bank](http://127.0.0.1:4173/?weather=coast&front=60) or [in an evening shower](http://127.0.0.1:4173/?light=cycle&hour=18.4&weather=coast&front=180&rate=4). The optional `front` sets the starting point in seconds from 0 up to 720, exclusive.

Choose Cycle and Coast independently. In the pause menu drag **Local time** or **Forecast** to pick a starting point. **Sky speed** changes both timelines while driving, walking, music and traffic keep their usual pace.

| Sky speed | Full day | Full forecast |
| --- | --- | --- |
| Hold (`rate=0`) | Held | Held |
| 1× (`rate=1`) | 24 min | 12 min |
| 4× (`rate=4`) | 6 min | 3 min |
| 12× (`rate=12`) | 2 min | 1 min |

Pausing freezes both timelines. **Save game** stores the modes, speed and position on each active timeline. Loading a save from an older build leaves the current sky alone. The browser remembers mode and speed preferences when storage is available. A direct link takes precedence for that visit. You can remap N and V.

Start on [Lombard in rain](http://127.0.0.1:4173/?view=arcade&weather=rain), look across [the downtown park at noon](http://127.0.0.1:4173/?view=plaza&light=noon) or try the [estate in rain](http://127.0.0.1:4173/?view=wagon&weather=rain&camera=driver). Press **E** at the estate to look through the wet windshield. Wipers run automatically in the driver’s view. Reduced motion softens the falling rain and hides splashes and tire spray. Wet pavement extends a handbrake slide, dampens the tire squeal and washes away the tracks sooner.

## Graphics modes

Press **G** or click **Graphics** in the bottom right to switch while playing. The browser remembers your selection when local storage is available. A direct link overrides that preference for the visit.

- `/?quality=max` is the default. It renders up to 1920 pixels wide with a 2048 × 2048 shadow map, screen-space contact shading, sky glow and local reflections of the street on nearby cars. Wet streets also reflect moving traffic and nearby buildings.
- `/?quality=air` keeps the same city, traffic and controls. It fits the scene inside 1280 × 800, uses a 1024 × 1024 shadow map and limits detailed building trim to nearby, visible façades. Buildings still cast shadows. Rain uses half the particles and a filtered environment reflection on the street. The HUD stays at full size.

Both modes run locally in WebGL 2. They use the same download. The settings target different rendering budgets, and frame rates depend on the device and browser.

Max smooths high-contrast edges along overhead wires, rooflines and foliage. On Max the car mirrors building shells, foliage and sky in a small cubemap. Only one face updates per moving frame after the first full capture. Reflections blend between completed views and omit moving people. Wet street reflections use simplified geometry for nearby traffic and lights. Air uses the baked street environment. Both modes share the same close-up character, slopes, clothing, wheel animation and door transitions.

Near the shore Max projects the local boats, docks, animals and skyline onto the moving water. It refreshes the reflection at most 24 times per simulated second. Air keeps the same actors and uses the lighter sky and hull shading throughout.

The driver view follows the suspension. The left mirror shows the road and traffic behind the car in a second, horizontally flipped camera. Its refresh rate is limited to 20 Hz in Max and 10 Hz in Air. The instrument panel follows steering, speed and direction. RPM is estimated from speed. Add `?camera=driver` to use this view from the first time you get in.

## Repeatable play checks

For the local version open **Astra Performance.html**. Choose **Run Max** or **Run Air**, keep the new tab in front and let the automatic hill drive finish. Enter the full model and RAM (for example, MacBook Air M5 32 GB), display, power and system details. Download the JSON, return to the checker and select **Open reports** to compare files on the device. Stepped runs show route results only. A diagnostic, incomplete or mismatched release cannot pass as a reference result.

Open `/?replay=drive&quality=max&reference` or `/?replay=drive&quality=air&reference` to hold the internal resolution at 1920 × 1080 or 1280 × 720 in a Retina browser tab. Each run stays local and offers a JSON download at the pier. The game fits these reference pictures inside the window. Normal play fills the window.

Use `/?replay=drive&quality=max` or `/?replay=drive&quality=air` to run the same 60 seconds of walking, driving and stopping. **Download JSON** at the end and run `npm run check-drive -- path/to/report.json`. See [device measurements and acceptance targets](docs/benchmark.md) for the double-density, sustained, live-input and diagnostic runs. Desktop Chrome is the initial comparison target. Physical Mac performance and Safari compatibility need separate checks.

Choose [Wharf round trip](http://127.0.0.1:4173/?replay=wharf&quality=max&reference) for a two-minute automatic drive down to the pier, a walk to the wagon, the climb back up Hyde and a return to the starting point on foot. Both presets use the same controls. The script checks the route and transfers, and can cross red lights on the descent. Stepped runs are diagnostics only.

For the live city, open **Astra Performance.html → Diagnostics → After Hours** and choose **Air** or **Max**. Play normally, then choose **Esc or Menu → Stop measurement → Download JSON**. Open the file in the companion to review callback gaps. Only this opt-in session measures After Hours. Saving a trip is separate.

The checker also launches a [90-second loop](http://127.0.0.1:4173/?replay=corner&quality=max&reference) around the starting block, a 30-minute session with core controls and After Hours activities disabled, and [rendering diagnostics](docs/render-cost.md). Use the loop to inspect the walk around the coupe, door transfer, hill turn, parking and return to the sidewalk. Compare matching routes and builds separately.

Use **Startup and first input** to compare a cold launch with a warm one. **Wharf memory check** repeats the full route ten times without reloading. Download the JSON and open it in the checker to compare tracked WebGL storage, geometry, textures and programs after each return. Both checks run locally. See [startup and memory](docs/benchmark.md#check-startup-and-memory) for the procedure and measurement limits.

## Graphics comparisons

Open **Camera comparisons** in **Astra Performance.html** and choose Max or Air for each view. You can also append `&reference&quality=max` or `&reference&quality=air` to the URLs below for a fixed 1920 × 1080 or 1280 × 720 drawing buffer. Without `&reference`, the window size and graphics limits determine the resolution. Keep the tab in front and use the same display settings on repeat runs.

- `/?replay=hill` follows the downhill road.
- `/?replay=downtown` moves along a downtown sidewalk.
- `/?replay=waterfront` pans from the boardwalk.

Each camera run stops after 180 seconds. Enter the device details, choose **Download JSON** and open the reports in the local checker. The report includes the actual drawing buffer, camera samples and frame intervals, and remains available as `window.astraReport` in the console. Append `&stress=2` for twice the ambient vehicles and pedestrians. Append `&smoke` to preview a full path in eight seconds.

These camera paths are scripted. Traffic advances in 60 Hz simulation steps. Long stalls can leave it behind the camera clock. Browser callback intervals alone cannot establish display timing, input latency or GPU time. Record device, browser, cold-load time and memory separately. Compare the same settings and route on reference hardware before making performance claims.

## Cinematic tour

Open `/?tour` for a looping 24-second in-engine preview. It stages the player, coupe and camera in six shots. It uses the same city as free roam, with depth shading, lens falloff and a downhill shutter effect. The soundtrack, titles and edit are exclusive to the exported video.

For offline capture use `/?tour&step`. Call `document.querySelector('body > canvas').renderFrame(seconds)` in ascending time order, and read the canvas immediately in the same task. For a 24 fps export sample from 0 through 575 inclusive, dividing each frame number by 24. Capture speed does not measure gameplay performance.

## Production tools

Run `npm run release` to produce an offline ZIP, a static-host ZIP and `SHA256SUMS` in `dist/`. Run `npm run check-release` to check the existing files without replacing them. The [release instructions](docs/offline.md#release-packages) cover both formats and the separate browser and hardware checks.

The [art exchange](docs/art.md) exports a coupe, wagon, roadster and Victorian house for inspection with named pivots, source fingerprints and geometry budgets. Each car includes door and driving animation clips. The [experimental Unreal pilot](unreal/AstraPilot/README.md) is a separate C++ and WebGPU comparison. The pilot compiles the coupe and house into the Wasm build, with vertex colors, articulated doors and four rotating wheels. Its street, driver, lighting and materials remain simplified. No engine or SDK is bundled in the repository.
