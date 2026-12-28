# Paris Grand Loop

**Grands Boulevards** is the recommended 1,748 m alignment for survey. Start westbound on Boulevard des Italiens and cross Place de l’Opéra onto Boulevard des Capucines. Rue Scribe and Rue Auber take the lap past Palais Garnier. Rue Halévy connects to Boulevard Haussmann, and the inner connector at Richelieu–Drouot returns to Italiens.

The debug road ID is `paris-grand-loop`. Select **Grand Loop** on the city tiles page or open `/debug/city-tiles.html?grandAt=40` for the chase view. The published Paris lap and its best times are unchanged. This pass used the existing 35 IGN tiles and downloaded no data. All 17 saved surface records for Rue de Rivoli are 3 m wide. [City tiles](CITY_TILES.md) · [Kart clearances](KART_ON_STREETS.md)

## Comparison

| Loop | Length | Full street width ≥12 m | Symmetric corridor width ≥12 m | Tightest radius | Landmarks and approaches | Three longest tangents |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| **Grands Boulevards** | **1,748 m** | **69.8%** | **47.7%** | **17.0 m** | Palais Garnier, Galeries Lafayette and Opéra-Comique approaches, Richelieu–Drouot | Italiens–Capucines 560 m, Haussmann 362 m, Halévy 102 m |
| Richelieu–Drouot east | 1,790 m | 66.1% | 50.2% | 4.2 m | Same landmarks, via the east end of Richelieu–Drouot | Italiens–Capucines 613 m, Haussmann 432 m, Halévy 102 m |

The inner connector meets the 17 m radius floor. The east option reaches Rue de Richelieu and returns on a 7 m IGN carriageway for about 54 m. Both options follow the same streets through the Opéra district.

Station zero is on Boulevard des Italiens at 2.3375983° E, 48.8715666° N. The 560 m tangent across the square is the longest straight with at least 12 m of symmetric corridor width. The first 36 m have 15 m of recorded street width.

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
