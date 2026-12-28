# Paris Grand Loop

**Grands Boulevards** is the recommended 1,748 m alignment for survey. Start westbound on Boulevard des Italiens and cross Place de l’Opéra onto Boulevard des Capucines. Rue Scribe and Rue Auber take the lap past Palais Garnier. Rue Halévy connects to Boulevard Haussmann, and the inner connector at Richelieu–Drouot returns to Italiens.

The debug road ID is `paris-grand-loop`. Select **Grand Loop** on the city tiles page or open `/debug/city-tiles.html?grandAt=40` for the chase view. The published Paris lap and its best times are unchanged. This pass used the existing 35 IGN tiles and downloaded no data. All 17 saved surface records for Rue de Rivoli are 3 m wide. [City tiles](CITY_TILES.md) · [Kart clearances](KART_ON_STREETS.md)

## Comparison

| Loop | Length | Full street width ≥12 m | Symmetric corridor width ≥12 m | Tightest radius | Landmarks and approaches | Three longest tangents |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **Grands Boulevards** | **1,748 m** | **69.8%** | **47.7%** | **17.0 m** | Palais Garnier, Galeries Lafayette and Opéra-Comique approaches, Richelieu–Drouot | Italiens–Capucines 560 m, Haussmann 362 m, Halévy 102 m |
| Richelieu–Drouot east | 1,790 m | 66.1% | 50.2% | 4.2 m | Same landmarks, via the east end of Richelieu–Drouot | Italiens–Capucines 613 m, Haussmann 432 m, Halévy 102 m |

The inner connector meets the 17 m radius floor. The east option reaches Rue de Richelieu and returns on a 7 m IGN carriageway for about 54 m. Both options follow the same streets through the Opéra district.

Survey station zero is on Boulevard des Italiens at 2.3375983° E, 48.8715666° N. The 560 m tangent across the square is the longest straight with at least 12 m of symmetric corridor width. The first 36 m have 15 m of recorded street width.

## Grands Boulevards misses

| Lap metres | Symmetric corridor width below 12 m | Minimum full street width | Minimum symmetric corridor width |
| --- | --- | ---: | ---: |
| 571.6–587.3 | Boulevard des Capucines into Rue Scribe | 12.0 m | 4.98 m |
| 590.1–640.6 | Rue Scribe | 12.0 m | 9.11 m |
| 661.2–735.1 | Rue Scribe | 12.0 m | 4.60 m |
| 739.4–747.8 | Rue Scribe into Rue Auber | 12.0 m | 4.05 m |
| 751.8–826.2 | Rue Auber | 12.0 m | 4.64 m |
| 843.7–859.6 | Rue Auber | 12.0 m | 9.03 m |
| 899.2–909.6 | Rue Halévy | 12.0 m | 11.26 m |
| 1,015.3–1,250.0 | Rue Halévy into Boulevard Haussmann | 9.0 m | 6.52 m |
| 1,254.0–1,584.7 | Boulevard Haussmann into Richelieu–Drouot | 10.5 m | 2.60 m |
| 1,602.2–1,636.9 | Richelieu–Drouot exit | 15.0 m | 3.50 m |
| 1,639.9–1,693.8 | Boulevard des Italiens | 15.0 m | 9.37 m |
| 1,696.8–1,707.5 | Boulevard des Italiens | 15.0 m | 11.48 m |

The full street width misses 12 m at 1,015.3–1,247.3 m and 1,286.5–1,582.5 m, about 528 m in all. The symmetric corridor misses 12 m over about 914 m. It falls below 8.55 m over 156.7 m, down from about 761 m. The full street width stays at or above 9 m. The audit gives each gap and screens the limited straight pinches against the 35 m length and 15 m approaches. [Audit JSON](../../debug/city-data/paris-grand-loop.json)

| Lap metres | Turn below 22 m | Minimum radius |
| --- | --- | ---: |
| 559.9–596.8 | Boulevard des Capucines into Rue Scribe | 17.0 m |
| 721.5–763.7 | Rue Scribe into Rue Auber | 19.4 m |
| 1,561.2–1,610.2 | Richelieu–Drouot return to Boulevard des Italiens | 17.0 m |

The model shows zero pavement cuts and zero footprint crossings. The closest IGN façade is 6.80 m away. The straight-steer kart envelope fits the sampled carriageway. The 3.29 m swept width fits through the Richelieu–Drouot exit and falls short on the Haussmann approach at 1,560.0–1,566.7 m, where the corridor reaches 2.60 m. The 4.49 m target adds 0.60 m on each side. The audit lists its four misses, including 1,609.2–1,612.9 m on the exit.

## Evidence and limits

- Tangents and circular arcs follow the saved connected IGN carriageways. The straights follow the recorded axes where possible. The radius search uses the full connected road envelope at junctions and tries rounder arcs before tighter alternatives.
- Every 10 m the audit records street, `cleabs`, recorded width, full street width, symmetric corridor width, radius, closest façade distance and ID, and pavement cut depth. A scan at steps of at most 0.25 m reports the width shares and gaps. Radius is `null` on tangents.
- Full street width is the contiguous width across the line’s normal, clipped at IGN footprints and capped at the nearest traversed axis’s recorded width. Symmetric corridor width is twice the smaller edge distance on that cross-section, with the same cap. The plan colours use symmetric corridor width.
- The saved IGN data carries no traffic islands. Kerb returns, physical islands, other street obstructions, survey elevations, grades, camber and eight-kart play require field or play checks. The preview excludes illustrative parked cars from all seven lap streets. [IGN BD TOPO®](https://geoservices.ign.fr/bdtopo) · [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)

## Pictures and reproduction

The 12 images in `tmp/city-tiles/grand-loop` give a district plan and five chase views in each look at 1280 × 720. Night uses the pilot’s cyberpunk palette. The camera is 6.8 m behind the released Lame kart with Nox and 2.5 m above its ground datum. The Garnier view turns across the square with a wider field of view to keep the façade and kart in frame. The manifest records each pose, lens and render cost.

The gutter follows the kerb normal at a width of up to 24 cm. The shopfronts on both sides carry their awnings, glazing and fascias into the base mesh, with lettering and projecting signs nearby. Window proportions and storey heights vary by building, and complete storeys stop below the eaves. Mansards follow the building perimeter and enclose open courtyards where the inset fits. The street details and the Garnier façade are illustrative.

Use the saved `tmp/city-tiles/working.json`. Regenerate it from the saved IGN pages with `scripts/cities/city-tiles.mjs`.

```sh
rtk mkdir -p tmp/city-tiles/grand-runtime
export TMPDIR="$PWD/tmp/city-tiles/grand-runtime" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2
rtk flock "$HOME/.cache/stp-games.lock" rtk nice -n 19 rtk node scripts/cities/paris-grand-loop.mjs
rtk flock "$HOME/.cache/stp-games.lock" rtk nice -n 19 rtk node scripts/cities/paris-grand-loop-review.mjs
```

## Driving trial

The debug race uses Normal handling, three laps, one keyboard seat and seven rivals. It starts 42 m along the surveyed centreline, which keeps all eight grid slots on Boulevard des Italiens. The rivals choose lanes and anticipate braking from the road geometry, then send ordinary steer and drift commands to the game. The trial uses a clear course with kerbs as the street hazard. The rough-ground slowdown starts when the kart centre is within 0.85 m of a kerb. The standard recovery handles stalled karts.

The audit’s `driving.metres` table gives centre coordinates, race edges on each side, and the corresponding offset and station on the earlier racing line. The surveyed cross-sections use the same IGN carriageway ribbons and footprint polygons as the city scene. The reference follows the middle of the through carriageway and eases onto the fitted 17 m arcs at the tight junctions. The driving centre is resampled at one-metre intervals.

In the first trial, the 1,750 m driving centre ran 24 seeds with eight rivals and no renderer. All 192 karts finished and completed 576 timed laps. Laps ranged from 43.65 to 52.13 seconds, with a 46.17 s median and 50.48 s p95. The last finisher took 156.38 s from green. A separate race with slot five steered by scripted player commands finished all eight karts. Slot five finished in 129.17 s.

The races recorded 5,172 pair contact episodes, with a new episode after 0.12 s apart. The game emitted zero bump events. No kart spent a full second below 7 m/s after launch or needed recovery. There were 1,453 runs into the kerb slowdown zone and four kart-centre exits at Richelieu–Drouot, reaching at most 0.137 m past the measured edge.

| Section | Races with two abreast | Lap numbers with two abreast, across 24 races |
| --- | ---: | ---: |
| Richelieu–Drouot, 17 m bend | 24 / 24 | 71 / 72 |
| Halévy, 9 m recorded | 24 / 24 | 70 / 72 |
| Haussmann, 10.5 m recorded | 24 / 24 | 72 / 72 |

Two abreast means within 3.1 m along the road, at least 2.14 m apart across it, and both kart centres at least 1.07 m inside their kerbs. Pair passes require a reversal of order by at least 2.6 m and exclude the first four seconds and finished karts. Italiens recorded 331 passes, Haussmann 305, Capucines 216, Scribe 169, Halévy 148, Auber 113 and Place de l’Opéra 47.

The 12 pack stills and two 24-second day and night WebM films are in `tmp/city-tiles/paris-drive`. The films follow slot five in the same seeded simulation at 1280×720 and 20 fps. Night uses the debug page’s cyberpunk look. In Chromium with SwiftShader, both films peaked at 59,974 triangles and 15 draws, with the near street present in every frame.

The 88-pose budget test reserves all eight karts and retains the detailed street under the player in both High and Light. The test checks the 60,000 and 25,000 triangle caps and 15 draws. The browser check also steers the player’s kart in Light. Kerb placement and elevations still require a field survey.

```sh
rtk mkdir -p tmp/city-tiles/drive-runtime
export TMPDIR="$PWD/tmp/city-tiles/drive-runtime" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2
rtk flock "$HOME/.cache/stp-games.lock" rtk nice -n 19 rtk bash -c '
  rtk node scripts/cities/paris-drive-sim.mjs &&
  rtk node scripts/cities/paris-drive-review.mjs pictures &&
  rtk node scripts/cities/paris-drive-review.mjs films
'
```

## Second driving trial

The second pass finished all 192 karts in 24 seeded races, with a 48.13 s median lap and a maximum lateral step of 0.565 m in the steering trials. The 88 settled poses kept the detailed street and visible buildings within 80 m. Stills and films are in `tmp/city-tiles/paris-drive-2`. The 35 baseline tiles and driving table occupied 354.5 kB gzipped as compact JSON.

## Third driving trial

The racing view adds nine adjacent IGN BD TOPO® tiles east and north of Richelieu–Drouot. The 28 December 2026 fetch supplied 1.16 MB of Licence Ouverte 2.0 data, and the encoded tiles occupy 251.7 kB. The race uses the measured carriageway for asphalt and marks unmeasured access strips as pavement. Junction rails reach the kerbs and the driving line eases through the Scribe, Auber and Drouot bends.

The rendered sweep checks 19 stations from 1,385 to 1,565 m in both High and Low. Low keeps the avenue in view by drawing complete, simplified IGN frontages and reserving geometry down the sightline. The stills and contact sheets show the results at 1280×720 and at review scale.

The chase camera fades a close obstruction over 0.2 s and retains at least 28% of the kart surface with its shadow. Nearby contacts use amber sparks and a short, distance-attenuated tap. Stills, paired views and 1280×720 day and night films are in `tmp/city-tiles/paris-drive-3`. Each film follows the grid and then the Drouot approach and turn.

All 800 karts completed three laps across 100 seeds without a jam or recovery. The largest lateral step in the seeded pack was 0.473 m. The film seed’s slowest player and rival speeds in the three reported sectors were 50.6 and 46.3 km/h respectively. Across all seeds the lowest readings were 40.7 km/h for the player at Auber and 34.8 km/h for a rival at Drouot. The camera recorded 2,701 player contact episodes with all rivals submitted for drawing.

Add `&pack=1` to the debug race URL to load the independent 83.8 kB gzip corridor chunk, decoder included. It stores each retained feature once within 100 m of the driving line, with monuments and the eastward view extension. The edge table uses signed centimetre deltas and takes 4.7 kB encoded. The centreline keeps millimetre positions. The pack is compared at 20 chase poses across both looks.

Run `scripts/cities/city-tiles-source.mjs --drouot` and `scripts/cities/city-tiles.mjs --drouot` to refresh the nine neighbours. After regenerating the alignment, run `scripts/cities/paris-corridor.mjs --check-build` for the isolated chunk size. The driving review accepts `pictures`, `horizon`, `compare` and `films` with the same shared lock and runtime settings as above.
