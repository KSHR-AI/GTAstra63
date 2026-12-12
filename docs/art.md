# Local art exchange

The launch image in `src/russian-hill.webp` is an original 1600 × 900 frame from the playable Russian Hill opening in Chrome. To reproduce it, open `/?record&quality=max&light=afternoon&weather=clear&step&capture` at that viewport. After tick 1 hold Q. After tick 2 hold W as well. Capture tick 26. For each tick `n` call `document.querySelector('body > canvas').renderFrame((n - .5) / 60)`. Encode the unmodified screenshot with FFmpeg using `-c:v libwebp -compression_level 6 -q:v 74`. The title and loading status are live HTML. Vite embeds the frame in the stylesheet for both releases.

## Export the vehicles and house

Run `npm ci` once, then run these commands from the project root. Choose a scratch directory outside the repository. Export replaces files with the same names.

```sh
node tools/export-art.mjs /tmp/astra-art
node tools/validate-art.mjs /tmp/astra-art
node --test test/art.test.js
```

The exporter calls the game's own procedural generators and writes four standalone glTF 2.0 binaries plus `art.json`. Keep the five files together for review. The game and [Unreal pilot](../unreal/AstraPilot/README.md) continue to run from source. No binary assets need to be committed.

| File | Source | Triangle cap | Byte cap | Material cap |
| --- | --- | ---: | ---: | ---: |
| `coupe.glb` | Gold spawn coupe, near model from `src/car.js` and `src/car-model.js` | 25,000 | 1,500,000 | 24 |
| `estate.glb` | Marina Estate, near model with wood panels from `src/wagon-detail.js` | 25,000 | 1,500,000 | 24 |
| `cabrillo.glb` | Cabrillo Roadster, near model with the exposed cabin, rear deck and bronze wheels | 27,000 | 1,500,000 | 24 |
| `victorian825.glb` | House 825, shell and close trim from `src/victorians.js` and atlas layout from `src/victorianPaint.js` | 7,000 | 800,000 | 1 |

These are review budgets for individual exports. Triangle counts include all four wheels. The exporter reloads each file with Three.js before writing it. Validation repeats the geometry, named pivot and budget checks, compares SHA-256 fingerprints against local generator sources and verifies the manifest including GLB hashes. Regenerate after editing the source. This check covers the local export format only.

## Check scale and pivots in Unreal

Use a scratch level. Preserve the node hierarchy and vertex colors. The GLBs use metres, Y up, with XYZ bounds and pivot positions in `art.json`. The pilot maps those positions to centimetres as `100 × (-z, x, y)`. Check the resulting axes and distances before applying any additional importer conversion.

- All three cars face −Z. Place the origin on the road midway between the axles. Verify a 276 cm wheelbase, the four wheel centres 34.2 cm above pavement, and `Left_door` and `Right_door` rotating at their front hinges. The closed coupe measures about 455 cm from nose to tail.
- The house faces +Z. Place the plot centre at the sidewalk elevation sampled at the front stoop. The 5 m foundation skirt extends below this datum to accommodate sloped lots. Keep `Shell` and `Trim` aligned.
- Bounds describe visible geometry in the rest pose. Retain the pilot's analytic collision or author separate proxies. The files omit collision, driving logic and level placement.

## Vehicle motion

Each car has three independent clips. Preview them one at a time with looping off. The `Left_door` and `Right_door` clips follow the 1.35-second entry action at the hinge, including the earlier close on the passenger side. They omit the approach and human character. `Pull_away` accelerates, steers and brakes over four seconds on flat ground. Allow room ahead of the model for root motion. All clips sample the live vehicle code at 60 Hz. The playback test compares distance travelled against rear wheel rotation.

The Unreal pilot reads only the coupe and house rest geometry. The C++ code controls the coupe during play. The wagon, roadster and baked clips are for independent asset review.

## Material review

Read vertex color as linear base color. The cars bake the paint tint and group triangles by roughness and metalness. The wagon has the mean timber colors. Its varnish, grain and number plate lettering use browser shaders. Keep transparent glazing separate. Lamp animation, view-dependent glass, tire deformation, contact shadows and distant detail require engine-side work.

The house includes painted vertex tints and UVs for the 2048-square atlas. Node exports omit the browser canvas atlas. Window interiors, entry decoration, stone and siding therefore appear plain until the atlas is supplied. To match the browser, bake the canvas from `houseMaterial` as a top-left-origin sRGB texture and multiply its sampled color by the vertex tint. Check materials and lighting in the target engine before using the assets for visual comparisons.
