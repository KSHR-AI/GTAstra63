# Local art exchange

Run `npm ci` once, then run these commands from the project root. Choose a scratch directory outside the repository. Export replaces files with the same names.

```sh
node tools/export-art.mjs /tmp/astra-art
node tools/validate-art.mjs /tmp/astra-art
node --test test/art.test.js
```

The exporter calls the game's own procedural generators and writes two standalone glTF 2.0 binaries plus `art.json`. Keep the three files together for review. The game and [Unreal pilot](../unreal/AstraPilot/README.md) continue to run from source. No binary assets need to be committed.

| File | Source | Triangle cap | Byte cap | Material cap |
| --- | --- | ---: | ---: | ---: |
| `coupe.glb` | Gold spawn coupe, near model from `src/car.js` and `src/car-model.js` | 25,000 | 1,500,000 | 24 |
| `victorian825.glb` | House 825, shell and close trim from `src/victorians.js` and atlas layout from `src/victorianPaint.js` | 7,000 | 800,000 | 1 |

These are review budgets for individual exports. Triangle counts include all four wheels. The exporter reloads each file with Three.js before writing it. Validation repeats the geometry, named pivot and budget checks, compares SHA-256 fingerprints against local generator sources and verifies the manifest including GLB hashes. Regenerate after editing the source. This check covers the local export format only.

## Check scale and pivots in Unreal

Use a scratch level. Preserve the node hierarchy and vertex colors. The GLBs use metres, Y up, with XYZ bounds and pivot positions in `art.json`. The pilot maps those positions to centimetres as `100 × (-z, x, y)`. Check the resulting axes and distances before applying any additional importer conversion.

- The coupe faces −Z. Place the origin on the road midway between the axles. Verify a 276 cm wheelbase, the four wheel centres 34.2 cm above pavement, and `Left_door` and `Right_door` rotating at their front hinges. The closed car measures about 455 cm from nose to tail.
- The house faces +Z. Place the plot centre at the sidewalk elevation sampled at the front stoop. The 5 m foundation skirt extends below this datum to accommodate sloped lots. Keep `Shell` and `Trim` aligned.
- Bounds describe visible geometry in the rest pose. Retain the pilot's analytic collision or author separate proxies. Neither file supplies collision, animation clips, driving logic or level placement.

## Material review

Read vertex color as linear base color. The coupe bakes the gold tint and groups triangles by roughness and metalness. Keep transparent glazing separate. Lamp animation, view-dependent glass, tire deformation, contact shadows and distant detail require engine-side work.

The house includes painted vertex tints and UVs for the 2048-square atlas. Node exports omit the browser canvas atlas. Window interiors, entry decoration, stone and siding therefore appear plain until the atlas is supplied. To match the browser, bake the canvas from `houseMaterial` as a top-left-origin sRGB texture and multiply its sampled color by the vertex tint. Check materials and lighting in the target engine before using either asset for visual comparisons.
