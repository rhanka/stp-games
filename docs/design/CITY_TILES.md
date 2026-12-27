# Paris by tiles

## Debug view

Open `http://127.0.0.1:4186/debug/city-tiles.html` after starting the standalone Vite server from this worktree.

```sh
mkdir -p tmp/city-tiles
nice -n 19 env TMPDIR="$PWD/tmp/city-tiles" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2 \
  npm run dev -- --config debug/vite.config.mjs --configLoader runner
```

Use WASD or the arrow keys to walk or drive, drag to look, and hold Shift to move faster. The walk camera is 1.70 m from the pilot datum. The three looks use the same street geometry. The Kart line checkbox adds the published route, coloured coral where it leaves the carriageway by more than 1 m. Each entry in the audit opens a street-level view near the excursion. Camera links accept `lon`, `lat`, `bearing`, `pitch`, `quality`, `look` and `kart=1`.

The production Vite entry has no reference to the debug page, imagery or payloads. The debug server uses the existing WebGL renderer and batches the scenery into one model per visible tile.

## Survey and rendering

The pilot covers 1.417 km² in 35 tiles at z17, from x66383 through x66387 and y45083 through y45089. The IGN BD TOPO® WFS supplied footprints and heights, road axes with width and level, water polygons and vegetation polygons on 27 December 2026. The requests used the pilot bounds plus a 30 projected metre collar for edge features and an explicit field list. The raw pages and normalized working data are under `tmp/city-tiles`. Their IGN `cleabs` and source dates, including null dates, are retained verbatim. Licence Ouverte 2.0. [IGN BD TOPO®](https://geoservices.ign.fr/bdtopo) · [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)

Each v1 JSON payload has an XYZ address, longitude and latitude of the northwest corner, and two local scale factors. At the pilot origin, one projected metre measures 0.65905 m east or 0.65713 m south on WGS84. EPSG:3857 therefore enlarges lengths by about 51.7% east and 52.2% north–south. The encoder computes the pair at each tile centre and stores millimetre-rounded local metres. The renderer puts all tiles in one east/south metric frame so adjacent ground edges coincide. Tile-local scale variation over the district is below 0.02%.

The street surface uses the recorded IGN carriageway width, including 18 m on Avenue de l’Opéra and 10.5 m on Rue de la Paix. The pavement is derived from a wider buffer and joined at intersections. The 13.5 cm kerb follows the union of carriageway surfaces. Zebra crossings are inferred from the surface road graph and checked against the carriageway before drawing. Footpaths have their own surface. Below-ground road records are kept in the payload and omitted from the surface. Where IGN omits widths, the model uses 5 m for a carriageway and 1.8 m for a footpath.

Buildings remain on the IGN footprints, including courtyard holes. Each footprint has one owner tile, and the visibility calculation makes allowance for overhang into neighbours. Shared storey heights and continuous stone bands align the cornices and balconies. Window bays, zinc roof slopes, lamps and the architectural treatment of the Palais Garnier are modelled approximations. The pilot uses flat terrain with buildings seated into it. Exact kerb surveys, road gradients, underground geometry and individual tree positions are outside its coverage. Walking and driving are free camera modes without collision or traffic.

The streamer fetches at most two tiles at once. It prioritizes the view and warms nearby addresses outside it. It draws footprints and street surfaces first, then spends the remaining triangle budget on the nearest façades. It drops decoded data and meshes as they leave the working radius and bounds the GPU model slots. Once a tile body has been read, the open page can revisit it offline. The dev page and its modules still need to load on a new visit.

## PMTiles handoff

The plain files are test payloads on the same XYZ grid as the geo PMTiles service. A PMTiles archive can carry the JSON as a custom tile payload. The archive metadata should name the schema and licence. A range-backed tile source can then return the same bytes to the tile reader. The IGN ID is preserved as supplied while geo decides on a stable building identifier.

Serve an archive with byte-range support and stable object versioning. Range requests should return 206 with `Content-Range`, and the browser should see `Accept-Ranges` and the object ETag. For a separate origin, allow the debug or game origin and expose those headers with CORS. Allow `Range` and any conditional request header the chosen client adds when preflight applies. Avoid HTTP recompression of the archive, since offsets refer to its stored bytes.

For reloadable offline play, cache an area archive or persist decoded tile bodies by archive version and XYZ address along with the page assets. The Cache API rejects raw 206 responses. Pin a district before going offline if it must be available beyond previously visited streets.

## Weight and budgets

| Measure | Minimum per tile | Median per tile | Maximum per tile | Pilot total |
| --- | ---: | ---: | ---: | ---: |
| JSON | 16.7 kB | 29.0 kB | 50.3 kB | 1,043.7 kB |
| gzip level 9 | 5.46 kB | 9.11 kB | 19.07 kB | 346.8 kB |

At the same coverage density, the 105.4 km² of Paris extrapolate to about 2,603 tile equivalents, 25.8 MB gzipped or 77.6 MB of JSON. That uses the Opéra district's per-area weights. Citywide density, parks, edge tiles and archive overhead will change the result.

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

The next geo step is to validate the carriageway and pavement extents in the Opéra forecourt and Rivoli first, then publish this payload in one versioned PMTiles district archive.

## Reproduce

```sh
mkdir -p tmp/city-tiles
export TMPDIR="$PWD/tmp/city-tiles" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2
nice -n 19 node scripts/cities/city-tiles-source.mjs
nice -n 19 node scripts/cities/city-tiles.mjs
nice -n 19 node scripts/cities/city-tiles-audit.mjs
nice -n 19 npm run types
nice -n 19 npm run test -- --configLoader runner --no-cache --maxWorkers=2 src/cities
nice -n 19 npm run build -- --configLoader runner
nice -n 19 node scripts/cities/city-tiles-review.mjs --final
```

Source dates and licence notice should be refreshed together if regenerating from a later IGN snapshot. Review creates screenshots and writes the measurement report under `tmp/city-tiles`. The main build enforces the existing download budgets.
