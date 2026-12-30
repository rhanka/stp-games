# Midnight Wake asset sources

The Goblin, Selva and Vacum GT adaptations retain their upstream [CC BY 4.0 terms](../../../public/race-cars/v3/CC-BY-4.0.txt).

Les adaptations de Goblin, Selva et Vacum GT conservent leurs conditions d’origine [CC BY 4.0](../../../public/race-cars/v3/CC-BY-4.0.txt).

## Prototype class

The linked Sketchfab uploads identify the original works and authors. The input files came from Objaverse. Licence declarations were recorded on December 26, 2026.

| Game car | Original work and author | Download |
| --- | --- | --- |
| Goblin | [Fictional supercar - V12 Goblin](https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786) by [ollitei](https://sketchfab.com/ollitei) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-112/0a20e49ad5774d778567cb5c3f345786.glb) |
| Selva | [Selva Hypercar concept by Max Hordin 2019](https://sketchfab.com/3d-models/selva-hypercar-concept-by-max-hordin-2019-e426a6e57b364b3fa6c29775c72cac05) by [Max Hordin](https://sketchfab.com/maxhordin) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-147/e426a6e57b364b3fa6c29775c72cac05.glb) |
| Vacum GT | [vacum gt](https://sketchfab.com/3d-models/vacum-gt-2b4231d8c4bf405893e3f7385e69e9be) by [MZdesignart](https://sketchfab.com/MZdesignart) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-053/2b4231d8c4bf405893e3f7385e69e9be.glb) |

The catalogue cover and its flat fallback depict the adapted Goblin in a new game-engine render and a tracing of that render, respectively. The model credit and CC BY 4.0 link are also available in the garage’s model credits.

### Changes made for the game

- Goblin. Removed the plate geometry, layered clear-coat shell and ground shadow. Painted out emblems and wheel marks in the body atlas and omitted the embossed sidewall lettering. Combined color, paint and light masks and tyre tread into one atlas, and gave the rear discs red lenses. The source maps are 1024 × 512, and Detailed keeps that density.
- Selva. Removed the licence plate, adjacent badge pieces and hub markings. Refinished bodywork, glass and wheels. Widened the two rear emitters. All tiers retain canopy borders and use tighter simplification tolerances near the glass.
- Vacum GT. Replaced the wheel face covers with open alloy spokes and removed the fixed metal fairings over the front wheels. Refinished the hub caps, darkened the rear light housing and fitted two wider red emitters along its curve.

Original file SHA-256 digests:

```text
goblin     9e9c3e082c502bffc45b9313e9cfc1998a6a50339fda5763d9d04f6aedf129eb
selva      3ed8af35f62ede6ab99987f50b69bef867d62c732021592df813d6dba465ef2e
vacum-gt   f3f57a8ed45516a5f73edfd9eee9417b3280bc44e3aa737eaf42609802bf5286
```

## Road class

Vinish.dev declares CC BY 4.0 for the source models of Ternik, Orvane, Cadrin GT, Sorell and Ioneve. Source not verified. The five adaptations are excluded from the three STP Games licences.

Vinish.dev déclare les modèles d’origine de Ternik, Orvane, Cadrin GT, Sorell et Ioneve sous CC BY 4.0. Mention « source non vérifiée ». Les cinq adaptations sont exclues des trois licences STP Games.

| Game car | Original work and credit | Changes |
| --- | --- | --- |
| Ternik | “Hot Hatchback” by [vinish.dev](https://vinish.dev/free-3d-models/) | Fired orange bodywork and revised lamp finishes. |
| Orvane | “Sport Sedan” by [vinish.dev](https://vinish.dev/free-3d-models/) | Blue bodywork and a new painted front panel with two horizontal intake slots. |
| Cadrin GT | “Grand Tourer” by [vinish.dev](https://vinish.dev/free-3d-models/) | Garnet bodywork and a wide single front intake. |
| Sorell | “Executive Sedan” by [vinish.dev](https://vinish.dev/free-3d-models/) | Warm silver bodywork, a satin grille and subdued rear lamps. |
| Ioneve | “Electric Fastback” by [vinish.dev](https://vinish.dev/free-3d-models/) | Teal bodywork, revised rear light bar and tinted glass roof. |

All five omit plate meshes, plate holders, source textures and display faces. The game assigns solid finishes to the bodywork, cabin and wheels, tints the glazing and uses the lamp units' geometry for their emitted light. Panel seams take their colour from the paint, and Light retains more of the bumper curvature. The [source record](../../../public/race-cars/v3/vinish-source-2026-12-27.md) includes the 27 December 2026 research excerpt, upstream links and hashes.

## Rebuilding the adaptations

Run from the project root with Node 24. Name each local source GLB by its game ID, such as `ternik.glb` or `vacum-gt.glb`. The script reads local binary buffers and the Goblin atlas images. Every car uses a shell, a glass mesh and four pivoted wheels. The script normalizes orientation and scale, merges draw groups, quantizes the geometry and simplifies the meshes to fit the tier budgets.

```sh
npm install --prefix tmp/car-tools --ignore-scripts --no-audit --no-fund --save-exact meshoptimizer@1.3.0 sharp@0.35.6
node scripts/cars/prepare.mjs tmp/car-sources
node scripts/cars/lighten.mjs tmp/car-tools public/race-cars/v3
```

The last step simplifies every tier per finish with meshoptimizer and gzips the result, keeping the packed format, palettes, pivots and the Goblin atlas unchanged. Detailed keeps roughly twice the triangles of Balanced and Balanced more than twice Light, with the wheels simplified hardest because their tread shows least. All car files together weigh 7,576,395 compressed bytes (7,682,159 with the Goblin atlases), within the 8 MB the published archive can spare; `models.test.ts` guards that total. Lightening only lowers the counts above, so the credits and the changes listed per car still describe the meshes.

The assets are served from `public/race-cars/v3/` and fetched on demand. Give revised files new paths when publishing them, so the service worker can keep serving the original files to an open page.

### Transfer and mesh counts

Each cell gives compressed bytes / triangles / mesh draw calls per car at that tier. Goblin's bytes include its WebP atlas. The six calls cover the shell, glazing and four wheels. The scene batches contact shadows and lamp effects separately.

The full car directory weighs 7,702,770 bytes including the source record and licence. The preceding v3 directory weighed 32,831,825 bytes.

| Car | Light | Balanced | Detailed |
| --- | ---: | ---: | ---: |
| Ternik | 115,950 / 10,802 / 6 | 320,929 / 28,688 / 6 | 572,131 / 54,059 / 6 |
| Orvane | 114,825 / 10,467 / 6 | 321,334 / 28,636 / 6 | 567,379 / 53,433 / 6 |
| Cadrin GT | 120,259 / 10,576 / 6 | 294,200 / 26,127 / 6 | 504,599 / 47,343 / 6 |
| Sorell | 117,190 / 10,533 / 6 | 316,563 / 27,829 / 6 | 554,772 / 51,862 / 6 |
| Ioneve | 112,286 / 10,275 / 6 | 279,821 / 26,139 / 6 | 516,213 / 48,188 / 6 |
| Goblin | 137,443 / 9,771 / 6 | 341,937 / 24,816 / 6 | 617,293 / 44,833 / 6 |
| Selva | 107,120 / 10,523 / 6 | 291,865 / 31,458 / 6 | 552,137 / 58,239 / 6 |
| Vacum GT | 101,979 / 10,028 / 6 | 228,528 / 22,490 / 6 | 475,406 / 45,626 / 6 |

| Other asset | Source | Rights |
| --- | --- | --- |
| Offline fallback car and rival livery | Original geometry in [car.ts](car.ts) | Original work for this game, reserved by the project owner. |
| Circuit and dockside city | Original route in [track.ts](track.ts) and generated scenery in [city.ts](city.ts) | Original work for this game, reserved by the project owner. |
| Motor, tyres, wind, rain and race cues | Existing synthesis in [held.ts](../../audio/held.ts) and [effects.ts](../../audio/effects.ts) | Existing project code under the [repository licence](../../../LICENSE). |
| Race interface | Original geometry in [hud.ts](hud.ts) | Original work for this game, reserved by the project owner. |
| Catalogue cover and flat fallback | [Catalogue render](../../shell/theme/pictures/box-quai-sillage.webp) and [tracing](box.ts) of the adapted Goblin | CC BY 4.0, derived from ollitei's Goblin. |
| Shared typography | [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) and [Gabarito](https://github.com/naipefoundry/gabarito), bundled by the shell | SIL Open Font License 1.1. Local notices for [Caprasimo](../../shell/fonts/caprasimo-LICENSE.txt) and [Gabarito](../../shell/fonts/gabarito-LICENSE.txt). |
