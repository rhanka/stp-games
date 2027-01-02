# Paris street circuits

[Étoile field notes and references](ETOILE.md) · [Download the adapted database](etoile.json)

Étoile follows the col in the classic carousel. Street races keep lap times in memory for the current race only.

Étoile uses B by default (`TYPICAL_ETOILE`). B is **typical, not surveyed**. The repeated bays use the mapped span and floor count or a height estimate. There are no invented entrances, shop names or signs. Both treatments preserve documented façades. The Arc uses solid geometry throughout. The game reads no photographic data.

Map data © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See NOTICE for Copernicus. Keep the complete adapted database with any distribution. To reproduce the plain Étoile database from the shipped sections, run `node scripts/streets/etoile.mjs > scripts/streets/etoile.json`. The arrays in `road` give east, south, width, elevation and distance to the left edge in metres. `objects` lists additional furniture and race spectators. See [Records](#records).

## Data pipeline

Run from the game root with Node 24. D is the path to an individual private circuit folder. Use the shared trial wrapper on this checkout for every command, one at a time.

- `node scripts/streets/check.mjs "$D"` accepts one or more survey directories. It checks the route, its open driving area, the footprints and their shared edges, the elevation intervals, the photographic evidence, the portrait plan and the notes. It reads stored photos locally and checks their hashes and preview dimensions. The source pass checks credits, the combined input budget and OSM revisions against either the pinned map.json or OSM API extracts in osm/. For the projected JSON map it also checks the source coordinates. Keep each survey’s own checks for local corrections.
- The same command measures actual wall triangles and roof area, including courtyards. It checks the chase camera against asphalt triangles at both driving limits every metre, including the start and finish orbit. It checks selected road geometry and city budgets every five metres in both directions at all four detail levels. The build and kart tests cover transfer and full race budgets.
- `node scripts/streets/pack.mjs "$D"` writes the checked projection to `parts/streets/data`. Source data stay in the research folder. Quantisation is checked against walls and their holes at vertices and every 25 cm. The pinned snapshots also supply distant outlines across the circle and at the ends of avenues for Étoile and on the western tip of Île Saint-Louis for Les Îles. Surveyed parcels take precedence. The parser discards incomplete rings and logs conflicts. All additions pass the same provenance, collision and topology checks.
- `node scripts/streets/sites.mjs "$D"` reads the same pinned extracts and the supplemental records in `refs/third/REGISTER.json` where present. It writes the projected site data to `parts/streets/data` and the full evidence keys, revisions, estimates and sight lines to `proof/sites.json`. Run it before the audit. The audit regenerates both in memory and compares their contents. It includes the extra photos and map extracts in the original transfer allowance.
- Each street course asks the game registry for its road section, runs of neighbouring parcels and a sites section before the grid appears. Each section is a separate, budgeted part in the part inventory. Assembly recovers the entire checked packet, including the photographed elevations of compound monuments.
- `node scripts/streets/proof.mjs "$D"` renders labelled views at 150 m intervals and three same-place A/B pairs using the packed game data. It checks that the browser meshes differ only in ordinary wall UV coordinates. The regular stations and pairs are centred at a height of 1.4 m. Some river studies use the higher chase view at 3.15 m to see over the parapet. Optional extra studies take comma-separated metres from start, lateral offset and yaw in degrees.
- Landmark comparisons in `proof/source-*.jpg` pair a credited reference with a game capture on the road. The lens and aim can differ from the reference. The log includes the vertical field of view in radians. These comparison sheets stay with the research material.
- `node scripts/streets/page.mjs "$C"` takes the parent folder of all five surveys. It uses their supplied portrait plans and the proof sets to produce `page/index.html`. Chromium opens that file offline and exercises all views and controls at widths from 320 to 412 px. Set BROWSER to override the Chromium executable for either command.

## Records

See circuits/FORMAT.md in the research folder for full v1 fields and examples. Each spatial file uses the same local frame. The x axis goes east, z south, heights up. Footprint loops include a repeated last point. Clockwise outside loops and counterclockwise courtyards place the visible side to the left when walking the perimeter. Read the elevation from left to right facing the wall. For edge i that means going from vertex i + 1 to i. Doors address shop spans. All indices start at zero.

The compact JSON holds three streams of signed coordinate differences, a material palette, indexed elevations, monument parts, crossings, water and named turns. Closure rails are part of the street object stream. The streams retain all segment starts, shared parcel corners and observed edge endpoints. A scale field selects higher precision where rounding would change topology. A positive floor count is mapped, a negative count is estimated and zero calls for a height estimate. The original numbers and evidence keys live in the audit database. To decode a set of ordered sections, use `unpack(assemble(sections))` from `src/games/degringolade/parts/streets/layout.ts` with Node 24.

## Site data

The additional objects use [east, south, model, rotation in degrees]. A mapped point or a point inside an explicitly tagged polygon is eligible only when clear of the road, buildings and existing props. No terrace is inferred from a café. Model 14 represents temporary spectators behind the race closures. They are recorded separately. The skyline masks test rays at one-metre intervals against the map and the local survey. Roof heights where missing, hillside ground between samples, foliage occlusion and the elevation of the eye off the centre line remain uncertain. Each distant model uses the resulting open intervals along the lap.

The Seine surface follows the original mapped water polygons. Inverted silhouettes of actual long riverfront walls, the quays and the cathedral lie below it. This is an approximation of the reflection. The four deck outlines, arch intervals and the two types of solid parapet and two balustrades come from the bridge records.
