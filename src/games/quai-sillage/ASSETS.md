# Midnight Wake asset sources

The imported cars are adaptations distributed under [Creative Commons Attribution 4.0 International](../../../public/race-cars/v3/CC-BY-4.0.txt).

## Prototype class

The linked Sketchfab uploads identify the original works and authors. The input files came from Objaverse. Licence declarations were recorded on December 26, 2026.

| Game car | Original work and author | Download |
| --- | --- | --- |
| Goblin | [Fictional supercar - V12 Goblin](https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786) by [ollitei](https://sketchfab.com/ollitei) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-112/0a20e49ad5774d778567cb5c3f345786.glb) |
| Selva | [Selva Hypercar concept by Max Hordin 2019](https://sketchfab.com/3d-models/selva-hypercar-concept-by-max-hordin-2019-e426a6e57b364b3fa6c29775c72cac05) by [Max Hordin](https://sketchfab.com/maxhordin) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-147/e426a6e57b364b3fa6c29775c72cac05.glb) |
| Vacum GT | [vacum gt](https://sketchfab.com/3d-models/vacum-gt-2b4231d8c4bf405893e3f7385e69e9be) by [MZdesignart](https://sketchfab.com/MZdesignart) | [Objaverse GLB](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-053/2b4231d8c4bf405893e3f7385e69e9be.glb) |

### Changes made for the game

- Goblin. Removed the plate geometry, layered clear-coat shell and ground shadow. Painted out emblems and wheel marks in the body atlas and omitted the embossed sidewall lettering. Combined color, paint and light masks and tyre tread into one atlas. The source maps are 1024 × 512, and Detailed keeps that density.
- Selva. Removed the licence plate, adjacent badge pieces and hub markings. Refinished bodywork, glass, wheels and lamps. Light and Balanced retain canopy borders and use tighter simplification tolerances near the glass.
- Vacum GT. Replaced the wheel face covers with open alloy spokes and removed the fixed metal fairings over the front wheels. Refinished the hub caps and tinted the rear light lenses red.

Original file SHA-256 digests:

```text
goblin     9e9c3e082c502bffc45b9313e9cfc1998a6a50339fda5763d9d04f6aedf129eb
selva      3ed8af35f62ede6ab99987f50b69bef867d62c732021592df813d6dba465ef2e
vacum-gt   f3f57a8ed45516a5f73edfd9eee9417b3280bc44e3aa737eaf42609802bf5286
```

## Road class

| Game car | Original work and credit | Changes |
| --- | --- | --- |
| Ternik | “Hot Hatchback” by [vinish.dev](https://vinish.dev/free-3d-models/), CC BY 4.0 | Fired orange bodywork and revised lamp finishes. |
| Orvane | “Sport Sedan” by [vinish.dev](https://vinish.dev/free-3d-models/), CC BY 4.0 | Blue bodywork and a new painted front panel with two horizontal intake slots. |
| Cadrin GT | “Grand Tourer” by [vinish.dev](https://vinish.dev/free-3d-models/), CC BY 4.0 | Garnet bodywork and two stacks of narrow front vents in place of the chrome centre grille. |
| Sorell | “Executive Sedan” by [vinish.dev](https://vinish.dev/free-3d-models/), CC BY 4.0 | Warm silver bodywork and revised lamp and trim finishes. |
| Ioneve | “Electric Fastback” by [vinish.dev](https://vinish.dev/free-3d-models/), CC BY 4.0 | Teal bodywork, revised rear light bar and tinted glass roof. |

All five omit plate meshes, plate holders, source textures and display faces. The game assigns solid finishes to the bodywork, cabin and wheels, gives the cabin tinted glazing and uses the geometry of the lamp units for their emitted light. The [source record](../../../public/race-cars/v3/vinish-source-2026-12-27.md) includes the 27 December 2026 research excerpt, upstream links and hashes.

## Rebuilding the adaptations

Run from the project root with Node 24. Name each local source GLB by its game ID, such as `ternik.glb` or `vacum-gt.glb`. The script reads local binary buffers and the Goblin atlas images. Every car uses a shell, a glass mesh and four pivoted wheels. The script normalizes orientation and scale, merges draw groups, quantizes the geometry and simplifies the Light and Balanced tiers.

```sh
npm install --prefix tmp/car-tools --ignore-scripts --no-audit --no-fund --save-exact meshoptimizer@1.3.0 sharp@0.35.6
node scripts/cars/prepare.mjs tmp/car-sources
```

The assets are served from `public/race-cars/v3/` and fetched on demand. Use a new versioned directory and update the runtime URL when publishing changes to those files.

### Transfer and mesh counts

Each cell gives compressed bytes / triangles / mesh draw calls per car at that tier. Goblin's bytes include its WebP atlas. The six calls cover the shell, glazing and four wheels. The scene batches contact shadows and lamp effects separately.

The full car directory weighs 32,831,825 bytes including the source record and licence. The previous directory weighed 33,458,120 bytes. The rest of the game's shared asset library is unchanged.

| Car | Light | Balanced | Detailed |
| --- | ---: | ---: | ---: |
| Ternik | 120,862 / 11,066 / 6 | 405,072 / 36,539 / 6 | 1,352,677 / 141,650 / 6 |
| Orvane | 125,772 / 11,297 / 6 | 409,625 / 36,616 / 6 | 1,365,815 / 141,741 / 6 |
| Cadrin GT | 122,888 / 10,579 / 6 | 375,349 / 33,543 / 6 | 1,247,774 / 128,932 / 6 |
| Sorell | 122,328 / 10,800 / 6 | 400,752 / 35,292 / 6 | 1,316,516 / 136,490 / 6 |
| Ioneve | 112,931 / 10,160 / 6 | 365,671 / 32,943 / 6 | 1,259,896 / 128,156 / 6 |
| Goblin | 160,504 / 11,413 / 6 | 490,256 / 35,489 / 6 | 879,123 / 64,556 / 6 |
| Selva | 118,654 / 11,511 / 6 | 755,622 / 78,626 / 6 | 10,937,490 / 1,247,543 / 6 |
| Vacum GT | 208,656 / 20,640 / 6 | 745,146 / 69,827 / 6 | 9,411,835 / 1,147,912 / 6 |

| Other asset | Source | Rights |
| --- | --- | --- |
| Offline fallback car and rival livery | Original geometry in [car.ts](car.ts) | Original work for this game, reserved by the project owner. |
| Circuit and dockside city | Original route in [track.ts](track.ts) and generated scenery in [city.ts](city.ts) | Original work for this game, reserved by the project owner. |
| Motor, tyres, wind, rain and race cues | Existing synthesis in [held.ts](../../audio/held.ts) and [effects.ts](../../audio/effects.ts) | Existing project code under the [repository licence](../../../LICENSE). |
| Interface and race picture | Original geometry in [hud.ts](hud.ts) and [box.ts](box.ts) | Original work for this game, reserved by the project owner. |
| Shared typography | [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) and [Gabarito](https://github.com/naipefoundry/gabarito), bundled by the shell | SIL Open Font License 1.1. Local notices for [Caprasimo](../../shell/fonts/caprasimo-LICENSE.txt) and [Gabarito](../../shell/fonts/gabarito-LICENSE.txt). |
