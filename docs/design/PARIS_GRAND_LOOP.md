# Paris Grand Loop

**Grands Boulevards** is the preferred alignment for further survey. The 1,840 m loop starts on Avenue de l’Opéra, crosses Place de l’Opéra, follows Boulevard des Capucines west, then takes Rue Scribe around Palais Garnier. It returns east on Boulevard Haussmann via Place Diaghilev and Rue Gluck, then west on Boulevard des Italiens via Rue Le Peletier. Capucines, Place de l’Opéra, Rue du Quatre Septembre and Rue Louis Le Grand close the loop.

The debug road ID is `paris-grand-loop`. Select **Grand Loop** on the city tiles page or open `/debug/city-tiles.html?grandAt=40` for the chase view. The released Paris lap and its best times are unchanged. The build uses the existing **35 tiles**, with zero additions and zero downloads. All 17 surface records for Rue de Rivoli in the saved IGN pilot are 3 m, so the candidates bypass it. [City tiles](CITY_TILES.md) · [Kart clearances](KART_ON_STREETS.md)

## Comparison

| Loop | Length | At least 12 m clear | Tightest radius | Landmarks and approaches | Three longest tangents |
| --- | ---: | ---: | ---: | --- | --- |
| **Grands Boulevards** | **1,840 m** | **71.1%** | **10.0 m** | Palais Garnier, Galeries Lafayette, Opéra-Comique approaches | Italiens and Capucines 384 m, Haussmann 266 m, Scribe 263 m |
| Haussmann east | 2,026 m | 71.8% | 4.1 m | Palais Garnier, Galeries Lafayette, Opéra-Comique approaches, Richelieu–Drouot | Haussmann 497 m, Italiens and Capucines 374 m, Scribe 270 m |
| Vendôme and Échelle | 2,351 m | 60.9% | 7.0 m | Palais Garnier, Place Vendôme, Comédie-Française approaches | Avenue de l’Opéra 641 m, Place de l’Opéra and Rue de la Paix 315 m, Saint-Honoré 189 m |

Grands Boulevards trades 0.7 percentage points of 12 m width for a wider turning radius than the Haussmann east loop. The proposed first 36 m on Avenue de l’Opéra lie on a tangent with an 18 m IGN carriageway. The recommendation is for survey and design review. The 10 m turn and the narrow return prevent eight-kart sign-off.

## Grands Boulevards misses

| Lap metres | Below 12 m clear | Below the 8.55 m floor |
| --- | --- | --- |
| 588.9–620.0 | Place Diaghilev, 7 m | Entire section |
| 763.4–911.4 | Haussmann, 10.5 m | None. The section is 148 m long. |
| 950.7–1,203.5 | Haussmann at 10.5 m into Le Peletier at 7 m, with a brief zero at the cut | 1,138.1–1,203.5 |
| 1,730.5–1,830.5 | Louis Le Grand, 4 m on its own carriageway and zero at the cut | Entire section |

None of the sub-12 m sections qualify as a short straight pinch. The comparison uses at most 35 m of constriction and 15 m of tangent approach on each end as explicit screening assumptions.

| Lap metres | Radius below 22 m | Below 17 m |
| --- | --- | --- |
| 278.3–316.8 | Capucines to Scribe, 18.0 m | |
| 612.1–649.5 | Diaghilev via Gluck to Haussmann, 12.7 m across two arcs | Yes |
| 1,124.3–1,152.3 | Haussmann into Le Peletier, 17.0 m | |
| 1,713.5–1,743.9 | Quatre Septembre into Louis Le Grand, 16.0 m | Yes |
| 1,817.3–1,840.0 | Louis Le Grand into Avenue de l’Opéra, 10.0 m | Yes |

| Lap metres | Modelled pavement cut | Maximum depth past the carriageway |
| --- | --- | ---: |
| 1,138.1–1,141.1 | Haussmann into Le Peletier | 0.99 m |
| 1,732.2–1,734.5 | Quatre Septembre into Louis Le Grand | 0.78 m |

The closest IGN façade is 4.28 m from the recommended centreline, and the scanned line stays clear of building footprints. The other two routes have their own complete miss ranges in the audit. [Audit JSON](../../debug/city-data/paris-grand-loop.json)

## Evidence and limits

- The road graph joins exact shared vertices on named and unnamed surface carriageways from the saved IGN BD TOPO® snapshot. Tangents and circular fillets make a closed racing line. At junctions, a few control points shift the line within or across the modelled road edge. Carriageway widths and tile meshes retain the saved geometry.
- Every 10 m the audit gives the street, `cleabs`, recorded width, estimated clear width, turning radius, nearest façade distance and `cleabs`, and pavement cut depth. Radius is `null` on a straight. A scan at intervals of at most 0.25 m captures short misses between stations and gives the length-weighted width share. Table endpoints are rounded.
- Clear width is the contiguous carriageway across the normal to the proposed centreline, clipped at IGN footprints and capped at the recorded width of the nearest traversed axis. The JSON also reports width available symmetrically about the line. Pavement depth measures the centreline past the estimated edge. The source buffers approximate kerbs, and the field width may be smaller where islands, parking, bollards or other obstructions occupy the road.
- Kerb returns, clear widths on the ground, barriers, elevations, grades, camber and eight-kart play are unverified. The two cuts and the acute return onto Avenue de l’Opéra require particular attention. Credit and source date are in the audit. [IGN BD TOPO®](https://geoservices.ign.fr/bdtopo) · [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)

## Pictures and reproduction

The 12 images in `tmp/city-tiles/grand-loop` include a district plan and five chase views in each look, all at 1280 × 720. The driver views reuse the released Lame kart with Nox at camera offsets of 6.8 m back and 2.5 m above the kart’s ground datum. Night uses the pilot’s cyberpunk palette. The manifest records the camera and image for each numbered spot.

Use the already saved `tmp/city-tiles/working.json`. If needed, rebuild it from the saved IGN pages with `scripts/cities/city-tiles.mjs`.

```sh
rtk mkdir -p tmp/city-tiles/grand-runtime
export TMPDIR="$PWD/tmp/city-tiles/grand-runtime" RAYON_NUM_THREADS=2 UV_THREADPOOL_SIZE=2
rtk flock /home/antoinefa/.cache/stp-games.lock rtk nice -n 19 rtk node scripts/cities/paris-grand-loop.mjs
rtk flock /home/antoinefa/.cache/stp-games.lock rtk nice -n 19 rtk node scripts/cities/paris-grand-loop-review.mjs
```
