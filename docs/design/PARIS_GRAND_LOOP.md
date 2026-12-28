# Paris Grand Loop

**Grands Boulevards** is the recommended 1,752 m alignment for survey. Start westbound on Boulevard des Italiens and continue straight across Place de l’Opéra onto Boulevard des Capucines. Rue Scribe and Rue Auber take the lap past the front of Palais Garnier. Rue Halévy connects to Boulevard Haussmann, and the inner connector at Richelieu–Drouot returns to Italiens.

The debug road ID is `paris-grand-loop`. Select **Grand Loop** on the city tiles page or open `/debug/city-tiles.html?grandAt=40` for the chase view. The published Paris lap and its best times are unchanged. The second pass used the existing 35 IGN tiles and downloaded no data. All 17 saved surface records for Rue de Rivoli are 3 m wide. [City tiles](CITY_TILES.md) · [Kart clearances](KART_ON_STREETS.md)

## Comparison

| Loop | Length | At least 12 m clear | Tightest radius | Landmarks and approaches | Three longest tangents |
| --- | ---: | ---: | ---: | --- | --- |
| **Grands Boulevards** | **1,752 m** | **69.8%** | **16.0 m** | Palais Garnier, Galeries Lafayette and Opéra-Comique approaches, Richelieu–Drouot | Italiens–Capucines 550 m, Haussmann 361 m, Halévy 107 m |
| Richelieu–Drouot east | 1,793 m | 66.1% | 4.2 m | Same landmarks, via the east end of Richelieu–Drouot | Italiens–Capucines 612 m, Haussmann 430 m, Halévy 107 m |

The preferred line uses the 15 m IGN connector at Richelieu–Drouot and fits a single 16 m arc inside the modelled carriageway. The east option reaches Rue de Richelieu and returns on a 7 m record for about 54 m. Both options use Scribe, Auber and Halévy to reach Haussmann. They replace the first-pass route through Place Diaghilev and Rue Le Peletier and omit the Quatre Septembre, Louis Le Grand and Avenue de l’Opéra spur.

Station zero is on Boulevard des Italiens at 2.3374767° E, 48.8715443° N. The 550 m tangent across the square is the longest stretch with at least 12 m estimated symmetrically about the proposed line. Its first 36 m have a 15 m IGN carriageway.

## Grands Boulevards misses

| Lap metres | Below 12 m of estimated clear width | Minimum in the run |
| --- | --- | ---: |
| 1,007.1–1,240.8 | Rue Halévy into Boulevard Haussmann | 9.0 m |
| 1,280.1–1,575.3 | Boulevard Haussmann into Richelieu–Drouot | 10.5 m |

The two width misses total about 529 m. Each exceeds the 35 m screen for a short straight pinch. The narrowest cross-section is 9.0 m, above the 8.55 m floor for a short straight pinch.

| Lap metres | Turn below 22 m | Minimum radius | Below 17 m |
| --- | --- | ---: | --- |
| 550.1–590.0 | Boulevard des Capucines into Rue Scribe | 18.5 m | |
| 716.4–753.5 | Rue Scribe into Rue Auber | 18.5 m | |
| 1,559.3–1,602.2 | Richelieu–Drouot return to Boulevard des Italiens | 16.0 m | Entire turn |

| Lap metres | Symmetric width below 4.49 m for a centred swept kart | Minimum in the run |
| --- | --- | ---: |
| 716.4–717.4 | Rue Scribe | 4.47 m |
| 1,535.6–1,538.1 | Boulevard Haussmann | 4.26 m |
| 1,542.1–1,543.1 | Boulevard Haussmann | 4.43 m |
| 1,603.4–1,609.2 | Boulevard des Italiens, exiting Richelieu–Drouot | 3.09 m |

There are zero modelled pavement cuts and zero footprint crossings. The closest IGN façade is 6.31 m from the proposed centreline. The audit lists all miss ranges for both candidates. [Audit JSON](../../debug/city-data/paris-grand-loop.json)

## Evidence and limits

- Tangents and circular fillets follow a closed chain of connected surface carriageway records. Junction controls move the racing line within the model. The source road widths and building footprints retain the saved IGN data.
- Every 10 m the audit records the street, `cleabs`, recorded width, estimated clear width, turning radius, closest façade distance and ID, and pavement cut depth. A scan at intervals of at most 0.25 m measures the width share and miss ranges between stations. Radius is `null` on tangents. Table endpoints are rounded.
- The clear-width estimate measures the contiguous modelled carriageway across the line’s normal, clips it at IGN footprints and caps it at the matched axis’s recorded width. The audit also gives the symmetric width about the line. A 3.29 m swept kart with 0.60 m of room on each side requires 4.49 m of symmetric width.
- The buffers approximate the kerbs. Kerb returns, islands, parking, other obstructions, survey elevations, grades, camber and eight-kart play remain unverified. Illustrative street furniture and parked cars are outside the width calculation. [IGN BD TOPO®](https://geoservices.ign.fr/bdtopo) · [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)

## Pictures and reproduction

The 12 images in `tmp/city-tiles/grand-loop` give a district plan and five chase views in each look at 1280 × 720. Night uses the pilot’s cyberpunk palette. The camera is 6.8 m behind the released Lame kart with Nox and 2.5 m above its ground datum. The Garnier view turns across the square with a wider field of view to keep the façade and kart in frame. The manifest records each pose and lens.

The renderer carries windows around short corner faces, adds zinc bays and cornices on the wide streets, and uses low fixtures for small non-monument footprints with missing heights. Trees have forked trunks and clustered crowns. The parked cars have tapered bodywork, separate glazing and lamps, and the shopfronts have fascia and projecting signs. These details and the hand-modelled Garnier façade are illustrative.

Use the saved `tmp/city-tiles/working.json`. It can be regenerated from the saved IGN pages with `scripts/cities/city-tiles.mjs`.

```sh
rtk mkdir -p tmp/city-tiles/grand-runtime
rtk env TMPDIR="$PWD/tmp/city-tiles/grand-runtime" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2 \
  rtk flock /home/antoinefa/.cache/stp-games.lock rtk nice -n 19 rtk node scripts/cities/paris-grand-loop.mjs
rtk env TMPDIR="$PWD/tmp/city-tiles/grand-runtime" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2 \
  rtk flock /home/antoinefa/.cache/stp-games.lock rtk nice -n 19 rtk node scripts/cities/paris-grand-loop-review.mjs
```
