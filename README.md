# Grand Theft Astra 6.3

An original desktop WebGL 2 game set in a condensed, fictionalized San Francisco. All geometry, textures, animation and sound are generated locally. There are no missions. The bridge and distant skyline are scenery.

Run `npm ci`, then `npm run dev`. Use `npm run build` for a static build and `npm test` for route and graphics checks.

## Free roam

Move or drive with WASD or the arrows. Shift sprints. Space jumps on foot and brakes while driving. E takes the nearest car or gets out. Drag the right mouse button to look around, or use Z and X to turn. Left click or F fires, R reloads. H hides or restores the HUD.

Start at Russian Hill, enter the gold coupe and head downhill. Stop at the seawall, exit and walk beneath the Hyde Street Pier sign. The winding brick paths in the hillside gardens are pedestrian paths. For a quick visit, open the game with `?view=wharf`, `?view=pier`, `?view=hyde` or `?view=downtown`.

## Graphics modes

Press **G** or click **Graphics** in the bottom right to switch while playing. The browser remembers your selection when local storage is available. A direct link overrides that preference for the visit.

- `/?quality=max` is the default. It renders up to 1920 pixels wide with a 2048 × 2048 shadow map.
- `/?quality=air` keeps the same city, traffic and controls. It fits the scene inside 1280 × 800, uses a 1024 × 1024 shadow map and limits detailed building trim to nearby, visible façades. Buildings still cast shadows. The HUD stays at full size.

Both modes run locally in WebGL 2. They use the same download. The settings target different rendering budgets, and frame rates depend on the device and browser.

## Graphics comparisons

Set the browser content area to 1920 × 1080, leave the tab in the foreground and open each URL from a fresh load. Replays and tours ignore saved graphics preferences. Replays hide the HUD and render one drawing-buffer pixel per CSS pixel by default. Append `&quality=air` to apply the lighter settings and resolution cap.

- `/?replay=hill` follows the downhill road.
- `/?replay=downtown` moves along a downtown sidewalk.
- `/?replay=waterfront` pans from the boardwalk.

Each run stops after 180 seconds. Read `window.astraReport` in the browser console for the graphics mode, actual buffer size, median frame rate, 95th and 99th percentile intervals and the longest frame. Append `&stress=2` for twice the ambient vehicles and pedestrians. Append `&smoke` for an 8-second functional check only.

The paths are scripted camera moves, not recorded player input. Actor timing depends on frame rate. Animation-frame intervals measure browser callbacks, not actual presentation, input latency or GPU time. Record device, browser, cold-load time and memory separately. Compare the same settings and route on reference hardware before making performance claims.

## Cinematic tour

Open `/?tour` for a looping 24-second in-engine preview. It stages the player, coupe and camera in six shots. It uses the same city as free roam, with additional depth shading, lens falloff and a downhill shutter effect. The soundtrack, titles and edit are exclusive to the exported video.

For offline capture use `/?tour&step`. Call `document.querySelector('body > canvas').renderFrame(seconds)` in ascending time order, and read the canvas immediately in the same task. For a 24 fps export sample from 0 through 575 inclusive, dividing each frame number by 24. Capture speed does not measure gameplay performance.
