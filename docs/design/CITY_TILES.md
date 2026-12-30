# Paris by tiles

## Debug view

Open `http://127.0.0.1:4186/debug/city-tiles.html` after starting the standalone Vite server from this worktree.

```sh
rtk mkdir -p tmp/city-tiles
rtk env TMPDIR="$PWD/tmp/city-tiles" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2 \
  rtk nice -n 19 rtk npm run dev -- --config debug/vite.config.mjs --configLoader runner
```

Use WASD or the arrow keys to walk or drive, drag to look, and hold Shift to move faster. The walk camera is 1.70 m above the pilot datum. The drive camera is at 1.18 m and its normal top speed is 60 km/h. The three looks use the same street geometry. The Kart line checkbox adds the published route, coloured coral where it leaves the carriageway by more than 1 m. Each entry in the audit opens a street-level view near the excursion. Camera links accept `lon`, `lat`, `bearing`, `pitch`, `quality`, `look` and `kart=1`.

Choose **Race Grands Boulevards** or open `/debug/city-tiles.html?race=1` for the three-lap trial. The kart accelerates automatically. Steer with A/D or the arrow keys, drift with Shift or Space, use power with E and return to the street camera with Escape. The Look and Quality controls work during a race. [Driving trial and results](PARIS_GRAND_LOOP.md#driving-trial)

The debug page uses the existing WebGL renderer with a debug-only façade shader. The production build audit checks input modules and emitted files for the pilot page, code and payloads.

## Survey and rendering

The pilot covers 1.417 km² in 35 tiles at z17, from x66383 through x66387 and y45083 through y45089. The IGN BD TOPO® WFS supplied footprints and heights, road axes with width and level, water polygons and vegetation polygons on 27 December 2026. The requests used the pilot bounds plus a 30 projected metre collar for edge features and an explicit field list. The raw pages and normalized working data under `tmp/city-tiles` occupy 9.90 MB together. Their IGN `cleabs` and source dates, including null dates, are retained verbatim. Licence Ouverte 2.0. [IGN BD TOPO®](https://geoservices.ign.fr/bdtopo) · [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)

Each v1 JSON payload has an XYZ address, longitude and latitude of the northwest corner, and two local scale factors. At the pilot origin, one projected metre measures 0.65905 m east or 0.65713 m south on WGS84. EPSG:3857 therefore enlarges lengths by about 51.7% east and 52.2% north–south. The encoder computes the pair at each tile centre and stores millimetre-rounded local metres. The renderer puts all tiles in one east/south metric frame so adjacent ground edges coincide. Tile-local scale variation over the district is below 0.02%.

The street surface uses recorded IGN carriageway widths, including 18 m on Avenue de l’Opéra and 10.5 m on Rue de la Paix. Pavements use a wider buffer joined at intersections. Close streets use a 13.5 cm kerb and a gutter up to 24 cm wide along the kerb normal. The gutter is clipped inside the carriageway union. Distant roads keep their traced widths and use flat pavement ribbons. Zebra crossings are inferred from the surface road graph and checked against the carriageway before drawing. Footpaths have their own surface. Below-ground records stay in the payload. The surface model uses 5 m when a carriageway width is missing and 1.8 m for a footpath.

Each building has its own rhythm and limestone tone. The detailed fronts use recessed glazing, railings on the second and fifth floors where the height allows, and shopfronts with awnings and double-sided projecting signs with invented names. The day palette uses warm pale limestone. Glazing, fascias and awnings stay in the base mesh on both sides of the Grand Loop and Avenue de l’Opéra. Close shops add lettering and projecting signs. The window pattern varies by building and fits complete storeys below the eaves. Continuous zinc mansards follow the outside and courtyard edges where the inset fits. Close roofs add dormers and chimney pots. Other roofs have a zinc cap and continuous trim. Courtyards stay open. Near detail follows the IGN footprint. The base mesh simplifies small footprint jogs. The Palais Garnier remains a hand-modelled approximation fitted to two IGN volumes. Its landmark material carries farther into the distance fade so the dome and the front remain visible down the avenue.

Street trees are inferred where a named avenue or boulevard and its recorded width allow a wide pavement. Candidates are checked against nearby carriageways, crossings and the footprints in their tile. Avenue de l’Opéra’s central vista is kept open. Individual tree positions, species, kerbs, gutters, storefronts and roof forms still need survey evidence. The street mesh also carries two invented parked-car shapes, bollards, benches, advertising columns with fictional posters and a few standing figures. Grand Loop streets carry no parked cars. Elsewhere, cars use recorded carriageway width and leave at least 6 m for moving traffic in the rendered layout. Placement avoids nearby crossings, other carriageway axes, building footprints and known lamps and trees in the tile. These are illustrative placements. Parking legality, neighbouring overhangs and usable pavement widths require field checks. The 1900 look uses the current IGN plan and skips modern cars. Historic parcels, terrain, camber, moving traffic, pedestrian animation and tunnels are outside this pass.

The streamer fetches at most two tiles at once. It warms the wider view ahead and a 155 m radius around the camera. Mesh cells carry bounds that include whole triangles and footprint overhangs. The renderer culls the cells horizontally and fades the distance limit into the backdrop. The detailed street surface in the tile under the kart and its nearby lamps, trees and shop signs get first claim on the triangle budget. Building detail spends the remaining budget. If the base meshes reach the cap, the renderer drops the farthest unreserved cells first. The budget includes the sky, ground, line overlays and every kart, wheel and contact shadow. Visible tiles share draw calls through batching. The pilot shades materials locally and uses no shadow-map passes. Tile bodies that have loaded can be revisited offline while the page remains open. A new visit still needs the page and its modules.

## PMTiles handoff

The plain files are test payloads on the same XYZ grid as the geo PMTiles service. A PMTiles archive can carry the JSON as a custom tile payload. The archive metadata should name the schema and licence. A range-backed tile source can then return the same bytes to the tile reader. The IGN identifier stays as supplied. Geo’s provisional design keeps linkage to `rnb_id` separate and places detailed GLB models in a separate OGC 3D Tiles 1.1 layer.

Serve an archive with byte-range support and stable object versioning. Range requests should return 206 with `Content-Range`, and the browser should see `Accept-Ranges` and the object ETag. For a separate origin, allow the debug or game origin and expose those headers with CORS. Allow `Range` and any conditional request header the chosen client adds when preflight applies. Avoid HTTP recompression of the archive, since offsets refer to its stored bytes.

For reloadable offline play, cache an area archive or persist decoded tile bodies by archive version and XYZ address along with the page assets. The Cache API rejects raw 206 responses. Pin a district before going offline if it must be available beyond previously visited streets.

## Weight and budgets

| Measure | Minimum per tile | Median per tile | Maximum per tile | Pilot total |
| --- | ---: | ---: | ---: | ---: |
| JSON | 16.7 kB | 29.0 kB | 50.3 kB | 1,043.7 kB |
| gzip level 9 | 5.46 kB | 9.11 kB | 19.07 kB | 346.8 kB |

At the same coverage density, the 105.4 km² of Paris extrapolate to about 2,603 tile equivalents, 25.8 MB gzipped or 77.6 MB of JSON. That uses the Opéra district's per-area weights. Citywide density, parks, edge tiles and archive overhead will change the result.

### Chromium, street-height view

Chromium 161.0.8219.4 used ANGLE in both runs. The earlier Radeon 8060S measurements used Vulkan and RADV during the second city tiles review. The Grand Loop pass used SwiftShader software rendering. Both sampled the day look on Avenue de l’Opéra at 1120×700 CSS pixels and device scale 1 after 30 warm-up frames. Frame interval is measured between animation callbacks. The WebGL timer measures the draw. CPU submission time includes stream updates and draw submission. Times are median and 95th percentile in milliseconds.

| Renderer | Quality | Render buffer | Triangles / calls | Frame interval | CPU submission | WebGL timer | Retained mesh arrays |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Radeon 8060S | High | 1120×700 | 44,882 / 12 | 16.7 / 16.8 | 0.7 / 1.5 | 0.55 / 0.56 | 22.46 MB |
| SwiftShader | High | 1120×700 | 54,399 / 12 | 199.9 / 233.3 | 0.7 / 1.4 | 192.84 / 226.03 | 28.12 MB |
| Radeon 8060S | Medium | 1120×700 | 32,059 / 10 | 16.7 / 16.7 | 0.6 / 1.7 | 0.53 / 0.54 | 15.74 MB |
| SwiftShader | Medium | 1120×700 | 27,313 / 10 | 233.3 / 283.4 | 0.7 / 1.5 | 231.27 / 275.87 | 19.32 MB |
| Radeon 8060S | Light | 840×525 | 22,932 / 9 | 16.7 / 16.7 | 0.6 / 1.4 | 0.44 / 0.47 | 14.53 MB |
| SwiftShader | Light | 840×525 | 22,452 / 9 | 133.3 / 166.7 | 0.7 / 1.7 | 132.29 / 159.00 | 17.95 MB |

Each quality recorded 119 frame intervals and retained 23 decoded tiles. Radeon has 118 WebGL timer samples per quality and SwiftShader has 86–87. Mesh memory is the byte count of retained CPU vertex and index arrays, including merged batches.

| Renderer | Quality | Tile load median / p95 | Mesh bake median / p95 |
| --- | --- | ---: | ---: |
| Radeon 8060S | High | 50 / 238 ms | 17 / 75 ms |
| SwiftShader | High | 22 / 1,029 ms | 17 / 54 ms |
| Radeon 8060S | Medium | 36 / 258 ms | 20 / 110 ms |
| SwiftShader | Medium | 16 / 103 ms | 16 / 73 ms |
| Radeon 8060S | Light | 31 / 198 ms | 18 / 77 ms |
| SwiftShader | Light | 45 / 450 ms | 19 / 150 ms |

Tile load runs from scheduling the local Vite fetch to validating the body, including time the browser spends baking. Mesh bake includes construction and packing into cells. These shared-host samples used one Chromium window at nice level 19. Hardware timing for the driving trial, browser heap, GPU allocation, WAN, mobile and offline reload performance remain unverified.

### Streaming at 60 km/h

A scripted 1.18 m drive camera followed 746 m of rounded IGN road-axis vertices, from Avenue de l’Opéra through the Opéra turn onto Boulevard des Capucines and Boulevard des Italiens. It advanced at 60 km/h against elapsed wall time with a smoothed heading, after the starting view settled.
Each run used the same Chromium and renderer as its corresponding street-height sample.

| Renderer | Quality | Frames sampled | Frames missing a visible tile | Triangles p95 / max | Calls max | Frame interval p95 / max |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Radeon 8060S | High | 2,500 | 0 | 53,158 / 56,473 | 14 | 16.8 / 133.4 ms |
| SwiftShader | High | 221 | 0 | 59,885 / 59,995 | 14 | 416.7 / 566.6 ms |
| Radeon 8060S | Light | 2,641 | 0 | 24,774 / 24,978 | 11 | 16.8 / 66.7 ms |
| SwiftShader | Light | 409 | 0 | 24,819 / 24,985 | 11 | 233.3 / 300.1 ms |

The coverage counter checks whether tiles in range and in view already have a base mesh. It does not measure visual differences when a façade or a pavement changes detail level. The drive did not exercise cold teleports, packet loss, or every route within the district.

### Production build

Vite’s existing transfer budgets passed. The French core was 107.7 kB against 130 kB, shared 3D was 19.7 kB against 20 kB, cities was 10.3 kB against 12 kB, and the kart base pack was 40.7 kB against its 41 kB limit. The audit checked the chunk module lists and 557 output files for the pilot modules, debug page and tile payloads. It found zero pilot files or references. The built site was 21.80 MB on disk before cleanup.

### Grand Loop chase pictures

The 1280×720 day and cyberpunk captures used the released Lame kart with Nox. The ten street frames submitted **49,135–59,673 triangles and 10–14 draws** in High. With both line overlays enabled, the same poses submitted **45,567–55,512 triangles and 11–15 draws**. The caps are 60,000 triangles and 15 draws. The checks ran in Chromium 161.0.8219.4 with ANGLE and SwiftShader. The plans, street pictures and per-pose manifest are in `tmp/city-tiles/grand-loop`. [Paris Grand Loop](PARIS_GRAND_LOOP.md)

### Street-height pictures

The 10 JPEGs in `tmp/city-tiles/review3` reuse the five review poses at 1.70 m and 1120×700. Each has day and cyberpunk views. The places are Avenue de l’Opéra, Palais Garnier, Rue de la Paix, Rue Gomboust and Rivoli at Rue de l’Échelle. High submitted 45,485–57,824 triangles and 8–12 calls, with matching counts across the two looks. The picture manifest in `tmp/city-tiles/review3.json` records each pose and its counts.

## Published kart line

All 1,998 points from the released Paris line are inverse-projected from its rotated Lambert-93 frame. The overlay carries the unchanged horizontal line at the debug pavement height. Each sample is compared with the union of surface carriageways using distance from the IGN centreline minus half the recorded width. The lap measures 1,998.5 m in the pilot frame. The 12 excursions total 434.1 m. The labels below give the nearest IGN carriageway at the largest excursion in each run. Listed widths, especially the 3 m carriageway record on Rivoli, can differ from everything a pedestrian sees as roadway.

| Lap sample (approximately m) | Nearest IGN carriageway at peak | Peak beyond edge |
| --- | --- | ---: |
| 526–544 | Boulevard des Capucines | 3.13 m |
| 570–578 | Boulevard des Capucines | 3.94 m |
| 597–611 | Place de l’Opéra | 6.64 m |
| 630–682 | Boulevard des Capucines | 20.13 m |
| 894–999 | Rue de la Paix | 7.85 m |
| 1038–1045 | Rue Danielle Casanova | 3.61 m |
| 1074–1077 | Place du Marché Saint-Honoré | 1.89 m |
| 1090–1103 | Place du Marché Saint-Honoré | 4.38 m |
| 1109–1159 | Rue Gomboust | 9.09 m |
| 1165–1184 | Rue Gomboust | 7.98 m |
| 1231–1242 | Rue d’Argenteuil | 2.56 m |
| 1577–1699 | Rivoli to Rue de l’Échelle | 8.05 m |

The geo handoff records the current kart envelope, sampled speeds and turning radii, proposed tolerances and width judgments for all 12 excursions. Survey the connected carriageway and pavement extents at Opéra and Rivoli first. The archive stays local while the owner’s choices and tile validation are pending. [Kart on surveyed streets](KART_ON_STREETS.md)

## Reproduce from the saved IGN data

```sh
export TMPDIR="$PWD/tmp/city-tiles" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2
rtk flock "$HOME/.cache/stp-games.lock" rtk nice -n 19 rtk bash -c '
  rtk node scripts/cities/city-tiles.mjs &&
  rtk node scripts/cities/city-tiles-audit.mjs &&
  rtk npm run types &&
  rtk npm run test -- --configLoader runner --no-cache --maxWorkers=2 src/cities &&
  rtk node scripts/cities/city-tiles-drive.mjs &&
  rtk node scripts/cities/city-tiles-perf.mjs &&
  rtk node scripts/cities/city-tiles-build.mjs &&
  rtk node scripts/cities/city-tiles-review.mjs
'
```

The browser scripts write `drive3.json`, `measurements3.json` and `review3.json` under `tmp/city-tiles` and close Chromium before returning. The build script runs the unchanged site budgets and audits the result in `dist`.
