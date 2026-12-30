# Kart clearances for surveyed streets

The reference is Dégringolade’s released Paris lap at `4b592d44`. The track, handling, grid and line are unchanged. Distances below are in game metres, which are the metres used to build the Paris track. The street checks use the pilot’s existing IGN carriageway records.

## Measured on the current game

| Measure | Result |
| --- | ---: |
| Kart at neutral steer, largest width × length | 2.14 × 3.06 m |
| Swept kart relative to its direction of travel, largest width × length | 3.29 × 3.46 m |
| Published Paris asphalt width | 13.99–17.01 m |
| Asphalt width under every starting position | 17.00 m |
| Tightest smoothed curvature of the Paris centreline | 21.38 m radius |
| Tightest driven arc in the sampled races | 16.17 m radius at 25.78 m/s, in Nuit |
| Tightest driven arc in Normal | 17.12 m radius at 36.97 m/s |

The mesh check projects the body vertices and the tyre profile for all four kart models. The Lame determines the largest dimensions. The sweep samples body yaw through ±0.78 rad and includes the front-wheel steering limits. The two maxima can occur at different poses. This is a planar envelope for grounded driving, including slides. Suspension, aerial tricks, contact spins, carried equipment and effects are outside the envelope. For gameplay contact, the current rules compare centre separations of 1.9 m across and 2.6 m along, with a 1.2 m vertical gate. Use the mesh envelope for physical obstacles. [Kart models](../../src/games/degringolade/karts3d.ts) · [Steering and pose](../../src/games/degringolade/show.ts) · [Kart contacts](../../src/games/degringolade/things.ts)

| Level | Flat-road unboosted top setpoints by model | Usual sampled race speed, median (p10–p90) | Highest speed observed |
| --- | ---: | ---: | ---: |
| Nuit | 33.49–35.02 m/s | 37.77 m/s (32.02–43.73) | 47.70 m/s |
| Normal | 38.42–40.17 m/s | 42.15 m/s (35.55–48.72) | 53.48 m/s |
| Fou | 47.28–49.44 m/s | 54.87 m/s (45.80–64.06) | 70.22 m/s |

The setpoints come from level top speed times the kart multiplier on flat, dry asphalt, with zero steer and no items or bonuses. For the measured speeds, the current seeded simulation ran one Paris lap per level at seeds 1, 7 and 27. Eight computer drivers used the four models in order, twice. Samples cover each driver from the finish-line crossing at the start of their lap through the next crossing. Speed is `hypot(vs, vd)` every 1/60 s. The medians include racing effects and native ramps. Normal's median was 38.06 m/s when also excluding active boost, draft and ride, plus airborne, wall and stun states and samples below 12 m/s. Observed peaks are session maxima. The physics can raise the flat-road setpoint through slope, boosts and nut bonuses. [Race step](../../src/games/degringolade/rules.ts) · [Speed and steering constants](../../src/games/degringolade/state.ts) · [Paris configuration](../../src/games/degringolade/parisRoad.ts)

The driven radius is calculated from three horizontal world positions 0.25 s apart using the circle through them. Windows require speed of at least 12 m/s and grounded samples clear of wall and stun flags and frames reporting a bump. The tightest sample is from seed 1, seat 2, near race metre 821. The game also caps yaw rate at 2.7 rad/s. A 70 m/s entry therefore needs at least about 26 m even at that cap.

The eight grid positions alternate at ±2.6 m. They are staggered by 4.4 m per seat, spanning 30.8 m between the first and last centres. The mesh gives a static footprint rounded up to 7.34 m across and 33.86 m along. Keeping 0.6 m of clear space at both sides and both ends takes **at least 8.54 × 35.06 m**. This is the grid footprint, before allowing room to fan out. The released circuit gives drivers 13.99–17.01 m of asphalt across the lap and the rules allow another 0.6 m per side for the kart centre before the barrier. [Grid and drive rules](../../src/games/degringolade/rules.ts) · [Track and verge](../../src/games/degringolade/track.ts)

## Proposed acceptance criteria

| Check | Proposal and reason |
| --- | --- |
| Clear racing width | **12.0 m** as an initial eight-kart design target. Three swept widths rounded to 3.3 m, two 0.45 m passing gaps and two 0.6 m edge reserves total 12.0 m. Preserve about 14 m or more where matching the released course is the requirement. The 12 m target still needs eight-driver playtesting. |
| Grid and short straight pinch | Put the grid and launch on a straight 12 m clear corridor with at least 36 m for the grid itself. Reserve **8.55 m** for any proposed short two-wide straight pinch, away from the start and from bending or braking zones. That width leaves room for two 3.3 m sweeps, a 0.45 m gap and 0.6 m at each edge. Accept the pinch only after pack testing. |
| Lateral fit | Target **±0.30 m** agreement between surveyed and modelled carriageway edges. After allowing for survey uncertainty, keep the entire swept envelope at least **0.60 m** inside kerbs, bollards, parked objects and barriers. Measure clear width across the intended axis after removing parking, islands and other fixed obstructions. |
| Turn geometry | Start with **22 m centreline radius** for Normal on clean dry pavement, with room for the inside line. The existing centreline reaches 21.38 m and a driven drift reached about 16 m. Aim for **30 m or more** where carrying a 70 m/s boost through a turn is intended. Check entry speed where that radius is unavailable. |
| Vertical fit | Target **±0.10 m** against surveyed pavement elevations and a **≤0.02 m** step at seams across the wheel paths. The pilot’s modelled kerb is 0.135 m and the smallest underbody height on the measured chassis is about 0.10 m. Survey absolute heights independently and audit joins, level changes and crossings separately. |
| Grade and crossfall | Start with **≤8%** longitudinal grade, **≤3%** crossfall and a grade change of **≤2 percentage points per 5 m** of a rounded transition. An 8% grade changes the speed target by 6.4% in the current rules and a 3% crossfall changes height across the maximal sweep by about 0.10 m. The crest guideline limits vertical acceleration to about 7.1 m/s² at 42 m/s and 19.6 m/s² at 70 m/s. The current game takes height from the longitudinal profile and authored ramps. Test surveyed camber and intended jump approaches separately. |

These thresholds are proposals for the geo handoff. The pilot uses a flat datum for public streets. It provides no measured street elevations or slopes.

## The 12 excursions

The sample ranges below use the debug overlay's published-line origin. The simulation measures race distance from the finish, 250 samples later. At every sample of each excursion, the width check compares distance to each surface axis minus half its recorded width and records the nearest carriageway by edge. The widths summarize those matched records across the run. They are IGN individual carriageway widths, and the reported reserve can shrink with islands, parking or changes in connectivity. “Yes on width” is provisional for a recentered route on a connected band. It requires a survey and a radius check at junctions. A 3 m width on Rivoli may represent one lane or an individual carriageway. [Pilot route audit](../../debug/city-data/route-audit.json)

| Published samples | Recorded carriageway across the run | Is there 12 m of clear street in the saved evidence? |
| --- | --- | --- |
| 526–544 | Place de l’Opéra 12 and 24 m, Capucines 21 m | **Yes on width.** Check the 12 m connection and the islands. |
| 570–578 | Capucines 21 m, Place de l’Opéra 15 m | **Yes on width.** Verify the link across the junction. |
| 597–611 | Place de l’Opéra and Capucines, both 15 m | **Yes on width.** Check kerb returns and usable turn radius. |
| 630–682 | Capucines 15 m, Place de l’Opéra 24 m, Rue de la Paix 10.5 m | **No through the full stretch.** The square and boulevard have room. Rue de la Paix would need a surveyed alternative or a tested pinch. |
| 894–999 | Rue de la Paix 10.5 m, Rue Danielle Casanova 3 m | **No.** The Casanova section is below even the straight-pinch width. |
| 1038–1045 | Rue Danielle Casanova 3 m, Rue du Marché Saint-Honoré 5 m | **No.** Both records are below the pinch width. |
| 1074–1077 | Rue du Marché Saint-Honoré 5 m, Place du Marché Saint-Honoré 7 m | **No.** Verify whether a separate paved apron joins the square. |
| 1090–1103 | Place du Marché Saint-Honoré 3–7 m | **No.** The saved lines do not establish a wider usable square crossing. |
| 1109–1159 | Place du Marché Saint-Honoré 3–7 m, Rue Gomboust and Rue de la Sourdière 3 m | **No.** The Gomboust corridor is too narrow in the records. |
| 1165–1184 | Rue de la Sourdière, Rue Gomboust and Rue Saint-Roch, 3 m | **No.** None of the matched streets reach the pinch width. |
| 1231–1242 | Rue Saint-Roch and Rue d’Argenteuil, 3 m | **No.** A different connection is needed at these widths. |
| 1577–1699 | Place des Pyramides 9 m, Rue de Rivoli 3 m, Rue de l’Échelle 9 m | **No on the saved widths.** Survey Rivoli’s full connected drivable area before ruling it out. The two 9 m approaches could only qualify as short straight pinches. |

All 434.1 m of excursions are still on the released line. The first survey should establish connected carriageway polygons and levels at Place de l’Opéra and Rivoli, then carry those measurements through the matching kerb and turning-radius checks.
