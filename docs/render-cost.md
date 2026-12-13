# Profile rendering costs

Append `&profile` to a recorded run. Use the same camera and settings for a comparison. Download the local JSON at the end and inspect `renderProfile`. The profiler instruments the renderer and WebGL calls, so use a separate run without this flag for the [reference drive](benchmark.md).

| Query | What it exercises |
| --- | --- |
| `?replay=drive&quality=max&reference&profile` | The hill, street reflections, waterfront and postprocessing |
| `?replay=drive&quality=air&reference&profile` | The same route with Air settings |
| `?replay=drive&quality=max&reference&profile&light=night` | Lit shopfronts, visible street lamps, projected headlights and light on the bay |
| `?replay=wharf&quality=max&weather=rain&reference&profile` | Rain, wet roads and traffic on both legs of the wharf drive |
| `?replay=corner&quality=max&profile` | Corner replay |
| `?record&quality=max&camera=driver&profile` | Live driving with the rear-view mirror |
| `?replay=wharf&quality=air&reference&loops=10` | Ten two-minute returns with profiling enabled automatically |

## Compare the same view

For matched stills use `?replay=drive&step&capture&profile&quality=air` and repeat with Max. The canvas starts at time zero. Call `document.querySelector('body > canvas').renderFrame(t)` once at each later time, for example 1, 3, 9, 15, 21, 34, 44 and 55 seconds. Read `renderProfile()` on the same canvas after every draw. Subtract successive cumulative pass counts to obtain calls and triangles for a single view. Match the sample order because offscreen reflections refresh as the car moves. Keep comparisons separate from normal device timing.

At the crest, compare the player silhouette, parked cars, shadow edges and window reflections. At the wharf, inspect the rigging, hanging lamp shadows, moving flags and the view back up Hyde. The main camera, shadow map and reflections select their own visible geometry. Check a camera turn as well as the forward drive, especially near the café windows and when returning to land from the pier.

The street reflection uses a single plane aligned to the local grade. Near a sharp crest the reflection fades into the filtered environment. The pass runs at most 24 times per simulation second during steady movement. Air and dry roads release the reflection target. Distant building shadows use a static float depth texture generated from the building footprints at startup. The 1536 × 1152 texture holds the afternoon and low sun projections in 6.75 MiB. With noon selected it uses 1536 × 1920 and 11.25 MiB. Both graphics presets use this technique without an extra scene pass.

Juniper Ridge uses one static batch of 44 building boxes and 26 simplified trees in the existing directional shadow map. When the sunlight frustum overlaps its bounds, the batch submits 1,984 triangles. It never draws in the camera view. The Waterworks keeps its own near shadow. For distant shadows and reflected light, the bake includes the apartment shells, pump hall and tower. Tree shadows fade with the near map.

For a matched walk at 1280 × 720, use `?record&step&capture&profile&view=south&camera=first&light=afternoon&weather=clear&quality=air`. After the initial draw hold D through `renderFrame(1.95)`, release D and hold W through `renderFrame(13)` and `renderFrame(13.49)`. At tick 810 the right sidewalk should lie in shade even though the building is behind the camera. Compare the 9 × 9 pixels around (1002, 375) with the sunlit sidewalk at (139, 371). Repeat on Max and at `light=cycle&hour=8&rate=0` when the right sidewalk clears.

At street level a 640 × 1040 RGBA8 texture stores terrain elevation and approximate sky occlusion at three heights. The first 832 rows cover z from −320 to 512 metres. Its last 208 rows hold four panels of bounced light sampled every four metres, at 1.15 and 9 metres above the road for each sun position. The bake estimates how much sunlight the pavement and nearby walls return, along with the direction it arrives from. A midpoint test limits light leaks through buildings. Narrow openings and moving objects are approximations. Changing the light blends the panels in the material shader. A separate 136 × 136 grid stores up to five nearby lights per four-metre cell. Together those two textures use about 3.95 MiB per scene.

Cycle uses two extra levels of the sky texture, a 320 × 520 roof field and a 160 × 260 grid of wall directions. Together these add 812.5 KiB on both profiles. Outside the near shadow map the shader checks up to 13 points along the light direction, reaching about 121 m. Roof coverage is sampled every two metres, so narrow features and very long shadows can fade. The second level estimates how much light nearby walls return as the sun moves. Both levels are prepared at startup. Compare `&light=cycle&hour=17&rate=0` against the fixed afternoon for the moving shadow cost at the same angle.

The selected vehicle projects its beams onto nearby surfaces. Its soft shadow uses the player and the closest blocking vehicle. Other cars share a ground mesh for light on the road. The street lamps light surfaces without separate shadow maps. Max captures nearby lit buildings in the vehicle reflections and adds glow in the postprocessing pass. A stationary car also refreshes the reflection when the sun moves about two degrees. Air retains the light pools, emissive glass and lamps. Compare the same drive in clear daylight, clear night and rainy night to separate the added workload of wet reflections.

## CPU and draw counts

At Russian Hill the roof trim and curb fittings share a material. Their batches leave the scene beyond 96 m and 44 m from their bounds on Max, or 66 m and 30 m on Air. Only Max casts their small shadows. Fallen leaves remain near the camera and settle when wet or when reduced camera motion is on.

The Max finishing pass uses the current camera projection to measure contact shading. It estimates the surface normal from four adjacent depth samples and tests six opposing pairs of points. At 65 m the effect drops out. Test the junction from a low, wide camera as well as the chase view. Check the tyres, shoes, and rails for dark edges on the road that move with the camera. Air skips these samples.

`frames` counts wrapped draws. The recorder has one fewer callback interval because the first draw starts its clock. The top-level `cpuMs` measures elapsed time inside the draw function, including target setup and profiling overhead. It excludes simulation, input and HUD updates outside that function. Each entry under `passes` measures time spent inside the outermost Three.js `renderer.render()` call. CPU times can include driver stalls, shader compilation and scheduling delays.

| Pass | Included work |
| --- | --- |
| `scene` | Main camera, including the sun shadow map when updated |
| `reflections` | Each captured cube face |
| `water` | Mirrored skyline geometry, vessels and wildlife near the waterfront on Max |
| `mirror` | Rear camera when refreshed |
| `pavement` | Max only, local street and traffic reflected in wet pavement |
| `glow` | Highlight extraction and each blur pass |
| `finish` | Final screen composite |
| `other` | Any unclassified outer render |

Passes appear only when rendered. Nested work, including first-use environment conversion, counts once under its enclosing pass. `renders` counts invocations, while pass `frames` counts draws containing at least one invocation. `calls`, `triangles`, `lines` and `points` are cumulative Three.js counter deltas. `peakCalls` and `peakTriangles` are the highest sums for that pass in a single frame. The counters include geometry outside visible pixels. Divide total pass cost by top-level `frames` to compare average CPU cost per frame, including frames when a pass was skipped.

## Optional GPU timing

Timing summaries give `samples`, `total`, `mean` and `peak` in milliseconds, with the sample count unitless. Pass means are per measured invocation. The profiler requests `EXT_disjoint_timer_query_webgl2` and samples the first invocation of each pass and every 17th invocation thereafter. It reads available results on subsequent frames without waiting or forcing GPU completion. Results cover the GPU commands between query boundaries, which omit target switches made outside the render call. They do not measure presentation latency.

`gpuMs` is null when no valid value was returned. Check `gpu.supported` first. `issued` counts started timers, and `skipped` counts sampling attempts omitted because a query was already active, allocation failed or 32 results were still outstanding. `disjointEvents` counts observed timing discontinuities. `discarded` includes invalidated measurements and `pending` counts unresolved results at report time. Pending queries are released on completion. Context loss clears outstanding measurements and disables subsequent GPU timing for that run. Sampling is sparse and includes cold starts, so avoid summing pass means into a GPU frame time.

## Estimated graphics storage

`memory.current` is the final observed storage estimate. `memory.peak` is the breakdown at the highest simultaneous total. Both use bytes. The profiler watches storage requests, replacements and explicit deletions by WebGL handle. Reusing a texture in several materials or drawing shared geometry from several cameras leaves the total unchanged.

- `bufferBytes` includes allocated vertex, index, instance and other buffer storage, including unused reserved capacity.
- `textureBytes` includes ordinary textures. Mip sizes use each level's integer dimensions. Cubes have six faces, array layers stay constant and 3D depth shrinks.
- `targetTextureBytes` counts textures observed as framebuffer attachments, including sampled depth textures. They move out of the ordinary texture bucket on attachment.
- `renderbufferBytes` includes explicit color, depth and stencil renderbuffers multiplied by requested sample count.

Check `unknownAllocations`, `blockedHooks`, `implicitMultisampling` and `contextLost` before comparing estimates. Unknown storage formats contribute no bytes. Implicit multisample storage used by render-to-texture extensions is opaque. The estimate assumes successful allocation calls and the game's normal Three.js binding sequence. It does not observe allocations before instrumentation, the default canvas buffers, driver padding or compression, shader programs, transient tiles, delayed deletion or reclamation through garbage collection. For example, a 24-bit depth attachment counts as three logical bytes per pixel even when hardware uses four. Use a device profiler to measure resident memory.
