# Which files may ship with the engine?

This is the map for every version that ships it. The inventory was drawn from version 0.2.194, the last with MIT as the top-level licence. Rights validly granted under MIT remain in effect. Third-party material remains subject to its applicable terms. The three new licences apply when the company distributes material with this map. List the paths of the version you hold with:

```sh
git ls-tree -r --name-only HEAD
```

The counts below include the licence-map files, the kart and Midnight Wake
carousels, and the alpine descent of Poudre d’escampette. Each tracked path has one whole-path assignment
from the Engine inventory, the Whole-path assignments table, or the games
licence for paths left over. Some files contain separately licensed portions,
such as sound data, the tone curve or glyph outlines. These portions are
documented below and do not add to the path counts.

| Whole-path assignment | Tracked paths |
| --- | ---: |
| Apache 2.0 | 499 |
| STP Games Free Play Licence 1.0 | 2,970 |
| ODbL 1.0 | 23 |
| CC BY-NC 4.0 | 7 |
| CC BY 4.0 | 117 |
| MIT | 34 |
| SIL OFL 1.1 | 11 |
| unknown | 491 |
| **Total** | **4,152** |

Counts include accompanying licence texts and records where listed. CC BY-NC
4.0 also covers original sounds, music and Paris scenery within mixed files. Those
files are counted under their whole-path assignment.

## Engine inventory

Read each row relative to the repository root. The entries name direct files
of the directory in the left column. Multiple rows for one directory add
their named files. An unlisted first-party file, including any file added
later, belongs to the games licence unless another inventory
applies. No file under `src/games/` is part of the engine.

| Directory | Files under Apache 2.0 |
| --- | --- |
| `.` | `.gitignore` `.nvmrc` `LICENSE` `LICENSE-APACHE` `SPLIT.md` |
| `debug` | `carousel-fixture.css` `carousel.html` `carousel.spec.ts` `carousel.tsx` `playwright.carousel.config.ts` |
| `docs` | `CORE_API.md` `ERGONOMICS.md` `GAME_CONTRACT.md` `LEARNING_MODE.md` `LOADING.md` `RATINGS.md` `TIME_LIMITS.md` `VISUAL_QA.md` |
| `docs` | `VOICE.md` |
| `docs/design/3d` | `surface.glsl` |
| `docs/design/fonts` | `outlines.mjs` `subset.mjs` |
| `e2e` | `asked.ts` `documents.ts` `documents.unit.ts` `ear.ts` `frameClock.ts` `pace.ts` `pace.unit.ts` `pixels.ts` |
| `e2e` | `places.ts` `play.ts` `seed.ts` `touch.ts` |
| `e2e/visual` | `observer.ts` `observer.unit.ts` |
| `scripts` | `chromium.sh` `chromium.test.ts` `licence-map.test.ts` |
| `scripts/cars` | `glb.mjs` |
| `scripts/cities` | `route.mjs` |
| `scripts/streets` | `blocks.mjs` `check.mjs` `check.test.ts` `compare.mjs` `detail.mjs` `etoile.mjs` `fittings.mjs` `geometry.mjs` `mesh.mjs` `pack.mjs` `page.mjs` `proof.mjs` `race.mjs` `sightlines.mjs` `simplify.mjs` `sites.mjs` `source.mjs` `studies.mjs` `tones.mjs` `verify.mjs` `view.mjs` |
| `scripts/music` | `loops.mjs` `piano-tails.mjs` |
| `scripts/voice` | `resolve.mjs` |
| `src/audio` | `guitar-amp.ts` `pitched-samples.ts` `pitched.ts` `recorded-file.ts` `recorded.ts` |
| `src/bench` | `bench.test.ts` `bench.ts` `engraving.ts` `flat.ts` `View.test.ts` `View.tsx` |
| `src/carousel` | `Carousel.tsx` `README.md` `carousel.css` `core.test.ts` `core.ts` |
| `src/cities` | `back.ts` `city.ts` `engine.ts` `house.ts` `letters.ts` `mark.ts` `mason.ts` `path.ts` |
| `src/cities` | `place.ts` `street.ts` `theme.ts` |
| `src/core` | `ages.ts` `box.ts` `categories.ts` `canvasWords.ts` `contract.ts` `cues.test.ts` `cues.ts` `energy.ts` `english.ts` |
| `src/core` | `frames.test.ts` `frames.ts` `gamepads.test.ts` `gamepads.ts` `i18n.ts` `input.test.ts` `input.ts` `look.ts` `loop.test.ts` `loop.ts` |
| `src/core` | `options.test.ts` `options.ts` `parts.test.ts` `parts.ts` `progressMarks.ts` `random.test.ts` `random.ts` `rhythm.test.ts` |
| `src/core` | `rhythm.ts` `session.test.ts` `session.ts` `shares.test.ts` `shares.ts` `teacher.ts` `testing.test.ts` `testing.ts` |
| `src/core` | `touch.test.ts` `touch.ts` `tutorial.test.ts` `tutorial.ts` `words.test.ts` `words.ts` |
| `src/ergo` | `approximate.ts` `check.test.ts` `check.ts` `count.test.ts` `count.ts` `ergo.ts` `measure.ts` `overlay.ts` |
| `src/ergo` | `page.test.ts` `page.ts` `record.test.ts` `record.ts` `shapes.ts` `summary.test.ts` `summary.ts` |
| `src/gl` | `atlas.test.ts` `atlas.ts` `color.ts` `framed.test.ts` `framed.ts` `ivory.test.ts` `ivory.ts` `options.ts` |
| `src/gl` | `program.ts` `readable.test.ts` `readable.ts` `renderer.test.ts` `renderer.ts` `theme.ts` `types.ts` `vivid.ts` |
| `src/gl` | `vivify.test.ts` `vivify.ts` `wood.test.ts` `wood.ts` |
| `src/gl3d` | `bake.ts` `camera.test.ts` `camera.ts` `faces.ts` `fluid.test.ts` `fluid.ts` `fluidMeter.test.ts` `fluidMeter.ts` |
| `src/gl3d` | `geometry.test.ts` `geometry.ts` `hazards.ts` `loft.ts` `materials.test.ts` `materials.ts` `matrix.test.ts` `matrix.ts` |
| `src/gl3d` | `moods.test.ts` `moods.ts` `offscreen.ts` `orbit.test.ts` `orbit.ts` `picking.ts` `plate.ts` `quality.test.ts` |
| `src/gl3d` | `quality.ts` `renderer.test.ts` `renderer.ts` `scaled.test.ts` `scaled.ts` `scene.test.ts` `scene.ts` `shaders.test.ts` |
| `src/gl3d` | `sections.test.ts` `sections.ts` `shaders.ts` `shadows.test.ts` `shadows.ts` `shapes.test.ts` `shapes.ts` `solid.ts` `stage.ts` `stepped.ts` |
| `src/gl3d` | `stuffs.ts` `surfaces.test.ts` `surfaces.ts` `testContext.ts` `testFill.ts` `testing.ts` `theme.ts` `turning.ts` |
| `src/gl3d` | `turntable.test.ts` `turntable.ts` `types.ts` |
| `src/gl3d/wcr1` | `atlasShaders.ts` `models.test.ts` `models.ts` |
| `src/gl3d/board` | `board.test.ts` `board.ts` `camera.ts` `events.ts` `keys.test.ts` `keys.ts` `playback.test.ts` `playback.ts` |
| `src/gl3d/board` | `seat.ts` `sounds.test.ts` `sounds.ts` `touch.ts` |
| `src/gl3d/cards` | `around.ts` `card.ts` `motion.ts` `pick.ts` `print.ts` |
| `src/gl3d/places` | `table.ts` |
| `src/gl3d/toys` | `options.ts` `paints.ts` `table.ts` `toy.ts` `toys.test.ts` |
| `src/grids` | `layout.ts` `zones.ts` |
| `src/narrative` | `format.ts` `paint.ts` `picture.ts` `testingLetters.ts` |
| `src/opinions` | `client.ts` `draft.test.ts` `draft.ts` `flow.test.ts` `flow.ts` `load.ts` `myOpinions.test.ts` `MyOpinions.tsx` |
| `src/opinions` | `on.ts` `OpinionPanel.tsx` `opinions.css` `texts.ts` |
| `src/patience` | `cards.ts` |
| `src/platform` | `clock.ts` `maths.ts` |
| `src/pwa` | `client.test.ts` `headers.ts` `install.ts` `library.ts` `outdated.test.ts` `outdated.ts` `pack.ts` `sw.js` |
| `src/pwa` | `update.ts` `version.test.ts` `version.ts` |
| `src/shell` | `ageLook.test.ts` `ageLook.ts` `autoUpdate.test.ts` `autoUpdate.ts` `colorMode.ts` `components.tsx` `firstLoad.ts` `FlatCanvas.test.ts` |
| `src/shell` | `FlatCanvas.ts` `gameSelection.test.ts` `gameSelection.ts` `hold.ts` `image.test.ts` `image.ts` `imageTexts.ts` `keptAge.ts` `library.ts` `look.ts` |
| `src/shell` | `message.test.ts` `message.ts` `openView.test.ts` `openView.ts` `pageTexts.ts` `placeBoard.test.ts` `placeBoard.ts` `roundPolicy.ts` |
| `src/shell` | `roundTexts.test.ts` `roundTexts.ts` `router.test.ts` `router.ts` `rungs.ts` `Select.tsx` `settle.ts` `shell.css` |
| `src/shell` | `shell.test.ts` `showcaseForm.test.ts` `showcaseFrames.test.ts` `showcaseFrames.ts` `startForm.ts` `startPlan.test.ts` `startPlan.ts` `startTexts.test.ts` |
| `src/shell` | `startTexts.ts` `storageData.ts` `testPage.ts` `typography.test.ts` `typography.ts` `viewStore.test.ts` `viewStore.ts` |
| `src/shell/testing` | `viewStore.v195.ts` |
| `src/shell/account` | `account.css` `AccountOpinion.test.ts` `AccountOpinion.tsx` `client.test.ts` `client.ts` `MyDataPanel.tsx` `NotOldEnough.tsx` `storage.test.ts` |
| `src/shell/account` | `storage.ts` `texts.test.ts` `texts.ts` |
| `src/shell/build` | `languages.test.ts` `languages.ts` `sheets.test.ts` `sheets.ts` `softBox.ts` `theme.ts` `variables.test.ts` `variables.ts` |
| `src/shell/build` | `virtual.d.ts` |
| `src/shell/catalogue` | `age.test.ts` `age.ts` `card.ts` `catalogue.css` `firstPart.ts` `GameTags.tsx` `organise.ts` `painter.ts` |
| `src/shell/catalogue` | `picture.ts` `PinOrder.tsx` `place.test.ts` `place.ts` `preferences.test.ts` `preferences.ts` `query.ts` `queue.ts` |
| `src/shell/catalogue` | `rememberRounds.ts` `solid.ts` `solidPainter.ts` `solidShaders.ts` `texts.test.ts` `texts.ts` |
| `src/shell/learning` | `adult.test.ts` `adult.ts` `learning.css` `minutes.test.ts` `minutes.ts` `MinutesText.tsx` `openSettings.ts` `policy.test.ts` |
| `src/shell/learning` | `policy.ts` `store.test.ts` `store.ts` `testStorage.ts` `texts.test.ts` `texts.ts` `Unlock.tsx` `useClock.ts` |
| `src/shell/learning` | `values.ts` |
| `src/shell/limits` | `closure.ts` `fields.tsx` `limits.css` `limits.test.ts` `limits.ts` `LimitsPage.tsx` `LimitsPanel.tsx` `policy.ts` |
| `src/shell/limits` | `reports.ts` `texts.test.ts` `texts.ts` `TimeText.tsx` |
| `src/shell/loading` | `Awaited.tsx` `connection.test.ts` `connection.ts` `early.test.ts` `early.ts` `HeldView.test.ts` `HeldView.tsx` `keepFocus.ts` |
| `src/shell/loading` | `KeptGames.tsx` `loading.css` `Progress.tsx` `texts.test.ts` `texts.ts` `trying.ts` `Waiting.tsx` |
| `src/shell/ratings` | `changes.tsx` `RatingEditor.tsx` `ratings.css` `Stars.tsx` `store.test.ts` `store.ts` `texts.test.ts` `texts.ts` |
| `src/shell/results` | `store.test.ts` `store.ts` |
| `src/shell/sound` | `settings.test.ts` `settings.ts` `texts.test.ts` `texts.ts` |
| `src/shell/theme` | `games.css` `levelMap.css` `painted.ts` `round.css` `rungWin.css` `showcase.css` |
| `src/tiles` | `eye.ts` `layout.ts` `numbers.ts` |
| `src/voice` | `check.ts` `texts.ts` `voice.ts` |

## Game material and mixed directories

| Paths in the stock tree | Decision |
| --- | --- |
| `src/games/**` | All 91 game directories. The company reserves its implementations of rules, level generators and data, scripts, scenarios, translated titles and dialogue, artwork, tests and `play.e2e.ts` files, subject to the Paris, sound and music inventories. The Gabarito outlines in `paires/letters.ts` have their own licence. The reservation covers the company's expression and applicable marks. Anyone may independently implement a game mechanic. |
| `src/tiles/`, `src/grids/`, `src/patience/` | The tile move rules, level makers and scoring, grid rules, hints and progress, and patience deals, solvers and illustrated faces travel with the games. The tile coordinate helpers `eye.ts`, `layout.ts`, `numbers.ts`, grid layout and border geometry `layout.ts`, `zones.ts`, and ordinary pack arithmetic `patience/cards.ts` can ship with the engine. Font material is identified below. |
| `src/boards/**`, `src/platform/**`, `src/narrative/**`, `src/shadows/**` | The supplied turn systems, platform movement rules, narrative puzzles, scripted gestures, shadow-matching rules and family fixtures belong to the games. The platform clock and maths, narrative data format, picture layout, drawing helpers and letter-test utility are the engine exceptions in the table.  |
| `src/gl/`, `src/gl3d/`, `src/bench/`, `src/cities/` | The renderers, shader and mesh machinery, furnished table, boards, card tray, toys, hazard drawings, bench geometry and data-driven city renderer are the 3D library, under Apache 2.0. `gl3d/cards/cards.test.ts` reads the letters of a game and stays with the games. All authored courses and city looks in `src/cities/places/**` and `src/cities/themes/**` are on the game side, subject to the IGN data rights below. |
| `src/audio/**`, `src/shell/sound/**` | The installed `@sentropic/sound` package supplies the sound library under its published MIT and CC0-1.0 terms. The local instrument and recording playback code is in the Apache inventory. The stock binding in `door.ts`, the world loader and stock integration tests follow the games licence. The company’s sounds, including rendered audio and note and parameter data, are under CC BY-NC 4.0 as described below. The shell settings and settings texts listed above can be reused. `gl3d/board/sounds.ts` maps events to identifiers and contains no score or effect recipe. |
| `src/core/ageOrder.ts`, `src/shell/**`, `public/**` | Curated lists, title metadata in `catalogue/existingGames.ts`, `sameTitles.ts`, game-specific colours in `theme/sides.ts`, the stock pictures and sprite, and all branded icons and both web manifests belong to the collection. The reusable shell includes routing, panels and controls, preference stores, layout, loading and ratings components listed above. A sample title used as a test identifier grants no rights in its game or brand. |
| `src/pwa/**`, `src/start.ts`, `src/main.tsx`, `index.html`, `vite.config.ts` | Installation, the service-worker template, offline pack reader, client library and update lifecycle are engine components. The two entry scripts, branded HTML and Vite assembly start the stock collection. `pwa/packs.ts` contains per-title budgets and `pwa/plugin.ts` assembles the game's actual chunks. A publisher can populate the worker template with its own file list. Every distributed build must carry the licences and notices listed at the end of this file. |
| `README.md`, `docs/**` | The nine engineering manuals, reference shader and two font-processing scripts in the inventory are Apache. A reader may follow a reference in a manual without changing the referenced file's licence. `docs/design/theme/games.css` is an older copy of `src/shell/theme/games.css`: the rules found in both may be used under Apache 2.0. The catalogue, family and game design briefs, release notes, music documentation, `docs/design/ds-proposal/**`, design boards, studios, photos, WebPs, SVGs and embedded demo art belong to the collection. The font exceptions follow. |
| `*.test.ts`, `e2e/**`, `scripts/**` | The engine table includes the reusable tests and helpers for PNG measurement, timing and browser observation. The collection’s QA includes `games.spec.ts`, `hands-1.unit.ts`, `hands-2.unit.ts`, visual game runs and WebKit/wide-screen scenarios. The table also includes the Chromium utility and its test, the generic GLB reader and TypeScript loader, and `scripts/cities/route.mjs`. Game, level, icon and cover generators and the release scripts belong to the collection. |
| Root build and release files | `.github/**`, the two npm manifests, both TypeScript configurations and all four Playwright configurations describe the complete product. Their project-specific content is on the game side. Upstream package information in the lockfile retains its provenance. |

The profile storage code and tests in `src/core/storage.ts`,
`storage.test.ts`, `profileSpaces.ts`, `profileSpaces.test.ts` and
`testing/profile-spaces-0.2.181.json` follow the games licence. The storage
registry names the stock games and the profile switcher uses that registry.
The shared progress-mark merge is in the engine table. The game formats
in `src/core/bridgeProgress.ts` and `sandProgress.ts`, the save adapter
`src/shell/savedProgress.ts`, and `saved.ts`, `saved.test.ts`,
`savedCompatibility.test.ts`, `testing/v0.2.173Results.ts` and
`testing/v0.2.173Saved.ts` follow the games licence. The generic storage
parsing helpers in `src/shell/storageData.ts` are in the engine table.

`e2e/unit-sequencer.ts` contains measured costs for actual game tests.
`src/note-highway/` contains the shared design and rules of the two
instrument games. `src/shell/imageControls.ts` exposes stock screens,
and `src/shell/upright.test.ts` loads stock games. The voice generation
and playback integration uses the Écris, et hop ! recordings and follows
the games licence, including `scripts/generate-voices.mjs`,
`scripts/voice/generate.test.ts`, `inventory.ts` and `v1.sha256` in
that directory, `src/voice/hop.ts`, `src/voice/preferences.ts`,
`src/voice/voice.test.ts` and `src/shell/voice/RecordingChoices.tsx`,
`recorded.ts` and `recording.css` in that directory. The car conversion,
reduction and filming scripts in `scripts/cars/` use the stock assets
and remain with the games. The engine table names the generic GLB reader.

## Paris street inventory · Rues de Paris

© 16987231 Canada Inc. · CC BY-NC 4.0 (LICENSE-SOUNDS). Original 3D models and map-based scenery, including shapes, colors and surface designs defined in the Apache scripts listed below and the Étoile illustration in `Selection.tsx`. The adapted OpenStreetMap database and the route it supplies to `selectionMaps.ts` remain ODbL 1.0. See [method and sources](scripts/streets/ETOILE.md).

Les modèles et décors originaux des rues de Paris relèvent de CC BY-NC 4.0, y compris les formes, couleurs et motifs définis dans le code. Le code de modélisation relève d’Apache 2.0 et la base cartographique adaptée d’ODbL 1.0.

## Sound and music inventory

The sound and music grant in LICENSE applies wherever the audio, notes or parameters are defined. Code in reserved game files stays under the games licence. The reusable sound engine is Apache 2.0.

La licence des sons et musiques indiquée dans LICENSE couvre le rendu, les notes et les paramètres. Le code des fichiers réservés reste sous la licence des jeux. Le moteur sonore réutilisable relève d’Apache 2.0.

The source locations below include changes through version 0.2.194. The games synthesize effects and music during play and also use separately credited instrument recordings. The recorded speech has its own provenance below. The table illustrates where the company’s sound data appear, including inline definitions and copies of the same data.

| Source | Sound or music definition |
| --- | --- |
| `src/audio/effects.ts`, `src/audio/held.ts`, `src/audio/platform.ts` | One-shot, sustained and platform effect recipes, including the synthesis settings and functions that generate their waveforms. |
| `src/audio/worlds/` | Procedural scores in `buccaneer.ts`, `canyon.ts`, `clock.ts`, `dance.ts`, `fanfare.ts`, `garden.ts`, `hearth.ts`, `lighthouse.ts`, `neon.ts`, `powder.ts`, `shore.ts`, `stream.ts` and `workshop.ts`. The calmer arrangements use `calm.ts` and the three calmer-variant tempo values in `index.ts`. |
| `src/audio/pitched.ts` and `src/audio/guitar-amp.ts` | Sound-defining fallback, mix, amp and vibrato parameters. The playback code retains its whole-path assignment. |
| `public/music/` and `src/audio/recorded-loops.ts` | The five Flipper MP3s and the generated per-piece loop data, including the waveform fingerprints and calibration gains. The instrument recordings within the loops retain their CC0 1.0 status. See [the credits](public/music/CREDITS.md) and NOTICE. The encoder code in `scripts/music/loops.mjs` is Apache 2.0. Its per-piece loop and gain data are under CC BY-NC 4.0. |
| `src/note-highway/scores.ts` | The company’s transcriptions, timing and arrangements for Pluie de touches and Cordes d’ambre, subject to the public-domain status of the source compositions and editions listed in [the score provenance](src/note-highway/PROVENANCE.md). |
| `src/games/echo/tunes.ts`, `rules.ts`, `instrument.ts` in the same directory | The encoded note banks, their pitch and harmony decoding, and the tempo, spacing and timbre data for the notes as played. Game modes, answer logic and save data stay with the game. |
| `src/games/la-corde-a-sauter/tunes.ts`, `rules.ts`, `index.ts` in the same directory | The tune phrases and forms, the pace and accented note timing that determine how they sound, and the use of the low tone for those pitches. Jump timing rules, scoring, level progression and rendering stay with the game. |
| `src/games/tape-en-rythme/charts.ts` and `index.ts` | The note degrees, pitch mappings and musical timing and voicing of the audible cues, including the calibration clicks. Chart data used as level rules, judging, scoring and game flow stay with the game. |
| `src/games/avis-de-beau-temps/scenario.json`, `src/games/gare-en-retard/scenario.json`, `src/games/theatre-des-ombres/scenario.json` | The audible note and rest sequences in listening gestures and the tone data used for audible answers. The corresponding timbre and duration data are `HEARD` in `src/narrative/gestures/tones.ts` and `LASTS` in `src/narrative/gestures/Listen.tsx`. Story text, puzzle answers and gesture handling stay with the games. |
| `src/games/*/sounds.ts` and inline sound calls | Audio parameters where they define an audible variation of an existing effect. Examples include the pitch, level and timing data in `src/games/flipper/sounds.ts` and the sustained motor, tyre and wind settings in `src/games/degringolade/sounds.ts`. Event detection, effect selection and playback triggers stay with the games. |
| `src/games/grand-ressort/music.ts` and `src/games/grand-ressort/sounds.ts` | Only the comb values as used to define the audible pitches and their pitch mapping. The comb layout, spring physics and the scene in `music2d.ts` and `music3d.ts` stay with the game. |
| `src/games/` inline figures | The effect, pitch and timing data of sequences embedded in gameplay, including `cinq-fois-cinq/index.ts`, `en-orbite/index.ts`, `la-cloture-du-pre/index.ts`, `le-message-code/index.ts`, `ponts-et-ilots/round.ts`, `quatre-familles-de-mots/index.ts` and `rayon-de-lune/index.ts`. |

A reference that only selects an existing sound or score, such as a `music` or `musicAt` entry in a game's look, leaves the selector under its existing licence. Browser speech reads game text, which remains under the games licence. The existing upstream terms and earlier MIT grants described below continue to apply.

## Whole-path assignments

A directory ending in `/**` covers its tracked descendants. A pattern ending
in `/*.mp3` matches MP3s directly in its directory. The table includes
accompanying records and notices. The explicit games entries record the
additions through 0.2.194 alongside the games licence texts.

| Whole paths | Assignment | Notes |
| --- | --- | --- |
| `LICENSE-SOUNDS` | CC BY-NC 4.0 | Licence text. |
| `src/games/degringolade/parts/paris-etoile-0.ts` `src/games/degringolade/parts/paris-etoile-1.ts` `src/games/degringolade/parts/paris-etoile-sites.ts` `src/games/degringolade/parts/paris-etoile.ts` `src/games/degringolade/review/**` `src/games/degringolade/parts/streets/arc.ts` `src/games/degringolade/parts/streets/architecture.ts` `src/games/degringolade/parts/streets/building.ts` `src/games/degringolade/parts/streets/course.ts` `src/games/degringolade/parts/streets/dial.ts` `src/games/degringolade/parts/streets/layout.ts` `src/games/degringolade/parts/streets/line.ts` `src/games/degringolade/parts/streets/monument.ts` `src/games/degringolade/parts/streets/part.ts` `src/games/degringolade/parts/streets/seine.ts` `src/games/degringolade/parts/streets/street.ts` `src/games/degringolade/parts/streets/surfaces.ts` | Apache 2.0 | Code. See Paris street inventory. |
| `src/games/degringolade/detail/avenues.ts` `src/games/degringolade/detail/court.ts` `src/games/degringolade/detail/data/etoile.ts` `src/games/degringolade/detail/etoile.ts` `src/games/degringolade/detail/fixtures.ts` `src/games/degringolade/detail/horizon.ts` `src/games/degringolade/detail/load.ts` `src/games/degringolade/detail/opera.ts` `src/games/degringolade/detail/public.ts` `src/games/degringolade/detail/relief.ts` `src/games/degringolade/detail/road.ts` `src/games/degringolade/detail/square.ts` `src/games/degringolade/detail/stone.ts` `src/games/degringolade/detail/survey.ts` `src/games/degringolade/detail/validate.ts` `src/games/degringolade/parts/paris-etoile-arc.ts` `src/games/degringolade/parts/paris-etoile-facades.ts` `src/games/degringolade/parts/paris-etoile-fond0.ts` `src/games/degringolade/parts/paris-etoile-fond1.ts` `src/games/degringolade/parts/paris-etoile-rues0.ts` `src/games/degringolade/parts/paris-etoile-rues1.ts` `src/games/degringolade/parts/paris-etoile-sol.ts` `src/games/degringolade/parts/streets/paving.ts` `src/games/degringolade/parts/streets/slice.ts` | Apache 2.0 | Code. See Paris street inventory. |
| `scripts/streets/etoile.json` `src/games/degringolade/detail/data/etoile/**` `src/games/degringolade/detail/data/opera.json` `src/games/degringolade/parts/streets/data/**` | ODbL 1.0 | OpenStreetMap. See NOTICE for Copernicus. |
| `public/music/ile-au-tresor.mp3` `public/music/neuf-mondes.mp3` `public/music/odyssee.mp3` `public/music/tour-du-monde.mp3` `public/music/vingt-mille-lieues.mp3` `src/audio/recorded-loops.ts` | CC BY-NC 4.0 | Original Flipper recordings and their generated loop data. |
| `LICENCE-JEUX.fr.md` `LICENSE-GAMES` | STP Games Free Play Licence 1.0 | Licence texts. |
| `debug/kart-machines.html` `debug/kartMachinesDebug.ts` `debug/vite.config.mjs` `scripts/kart-machines.mjs` `scripts/kart-choices.mjs` `scripts/boats.mjs` | STP Games Free Play Licence 1.0 | Game-specific previews and tools. |
| `scripts/ski-descent.mjs` `src/games/poudre-d-escampette/descent/**` `src/games/poudre-d-escampette/stories/combe.ts` `src/games/poudre-d-escampette/parts/combe.ts` `src/shell/theme/pictures/part-poudre-d-escampette-combe.webp` | STP Games Free Play Licence 1.0 | Original Sacha meshes, alpine panoramas and catalogue view, descent code and artwork export tooling. |
| `docs/design/PAR_LES_CORNES.md` `scripts/cornes-horizon.mjs` `src/games/par-les-cornes/**` | STP Games Free Play Licence 1.0 | Original race: rules, run, riders, rigs, painted horizon, shaders of its snow and the tool that paints the horizon. |
| `docs/releases/0.2.190.md` `docs/releases/0.2.191.md` `docs/releases/0.2.192.md` `docs/releases/0.2.193.md` `docs/releases/0.2.194.md` `public/music/CREDITS.md` | STP Games Free Play Licence 1.0 | Release notes and credits. The credited recordings and samples have their own terms. |
| `src/audio/recorded-file.test.ts` `src/audio/recorded-fixture.ts` `src/audio/recorded-ids.ts` `src/audio/recorded-levels.test.ts` `src/audio/recorded.test.ts` | STP Games Free Play Licence 1.0 | Stock recording IDs and integration tests and fixture. |
| `src/games/degringolade/kartMachines.test.ts` `src/games/degringolade/kartMachines.ts` `src/games/degringolade/kartMachinesView.test.ts` `src/games/degringolade/machines.test.ts` `src/games/degringolade/raceMachines.test.ts` | STP Games Free Play Licence 1.0 | Kart models, garage and tests. |
| `src/games/la-barque-coincee/boat-looks.ts` `src/games/la-barque-coincee/boat-model.ts` `src/games/la-barque-coincee/boats.test.ts` `src/games/la-barque-coincee/boats.ts` `src/games/la-barque-coincee/fleet.ts` `src/games/la-barque-coincee/reference-levels.ts` `src/games/la-barque-coincee/wake.test.ts` `src/games/la-barque-coincee/wake.ts` `src/games/la-barque-coincee/water.ts` | STP Games Free Play Licence 1.0 | Game-specific boats, water and tests. |
| `src/games/flipper/Selection.tsx` `src/games/flipper/SelectionStage.tsx` `src/games/flipper/SelectionStage.test.ts` `src/games/flipper/selection.css` `src/games/flipper/selection.ts` `src/games/flipper/selection/texts.ts` `src/games/flipper/selectionWindow.ts` `src/games/flipper/selectionWindow.test.ts` | STP Games Free Play Licence 1.0 | Pinball table chooser, preview scene, and tests. |
| `src/games/grand-ressort/view3d.test.ts` `src/games/taquin/view3d.test.ts` | STP Games Free Play Licence 1.0 | Game-specific 3D tests. |
| `public/assets/voice/ecris-et-hop/fr/v1/*.mp3` | unknown | Excluded synthetic recordings. |
| `docs/design/fonts/caprasimo-fr-en.woff2` `docs/design/fonts/caprasimo-LICENSE.txt` `docs/design/fonts/gabarito-700-fr-en.woff2` `docs/design/fonts/gabarito-LICENSE.txt` `docs/design/fonts/liberation-serif-LICENSE.txt` | SIL OFL 1.1 | |
| `src/shell/fonts/caprasimo-fr-en.woff2` `src/shell/fonts/caprasimo-LICENSE.txt` `src/shell/fonts/gabarito-700-fr-en.woff2` `src/shell/fonts/gabarito-LICENSE.txt` `src/games/paires/letters.ts` `src/patience/letters.ts` | SIL OFL 1.1 | |
| `public/instrument-samples/**` | CC BY 4.0 | Instrument recordings and accompanying records. |
| `public/race-cars/v3/goblin-high.car` `public/race-cars/v3/goblin-high.webp` `public/race-cars/v3/goblin-light.car` `public/race-cars/v3/goblin-light.webp` `public/race-cars/v3/goblin-medium.car` `public/race-cars/v3/goblin-medium.webp` | CC BY 4.0 | Goblin adaptation and atlases. |
| `src/shell/theme/pictures/box-quai-sillage.webp` | CC BY 4.0 | Catalogue render of the Goblin adaptation. |
| `public/race-cars/v3/selva-high.car` `public/race-cars/v3/selva-low.car` `public/race-cars/v3/selva-medium.car` | CC BY 4.0 | Selva adaptation. |
| `public/race-cars/v3/vacum-gt-high.car` `public/race-cars/v3/vacum-gt-light.car` `public/race-cars/v3/vacum-gt-medium.car` | CC BY 4.0 | Vacum GT adaptation. |
| `public/race-cars/v3/ternik-high.car` `public/race-cars/v3/ternik-low.car` `public/race-cars/v3/ternik-medium.car` | unknown | Excluded adaptation. |
| `public/race-cars/v3/orvane-high.car` `public/race-cars/v3/orvane-low.car` `public/race-cars/v3/orvane-medium.car` | unknown | Excluded adaptation. |
| `public/race-cars/v3/cadrin-gt-high.car` `public/race-cars/v3/cadrin-gt-low.car` `public/race-cars/v3/cadrin-gt-medium.car` | unknown | Excluded adaptation. |
| `public/race-cars/v3/sorell-high.car` `public/race-cars/v3/sorell-low.car` `public/race-cars/v3/sorell-medium.car` | unknown | Excluded adaptation. |
| `public/race-cars/v3/ioneve-high.car` `public/race-cars/v3/ioneve-low.car` `public/race-cars/v3/ioneve-medium.car` | unknown | Excluded adaptation. |
| `public/race-cars/v3/CC-BY-4.0.txt` `public/race-cars/v3/vinish-source-2026-12-27.md` | CC BY 4.0 | Car licence text and source record. |
| `scripts/deploy/vendor/js-yaml.mjs` `scripts/deploy/vendor/LICENSE` `scripts/deploy/publisher/**` `scripts/deploy/server/**` | MIT | The publisher and server come from another repository of the same owner. Keep their existing LICENSE files. |

The illustrated Goblin in `src/games/quai-sillage/box.ts` traces the catalogue render and retains the model’s CC BY 4.0 terms.

The instrument recordings and the Goblin, Selva and Vacum GT adaptations retain their upstream CC BY 4.0 terms. Vinish.dev declares CC BY 4.0 for the source models of Ternik, Orvane, Cadrin GT, Sorell and Ioneve. Source not verified. The five adaptations above are excluded from the three STP Games licences. See NOTICE.

Les enregistrements d’instruments et les adaptations de Goblin, Selva et Vacum GT conservent leurs conditions d’origine CC BY 4.0. Vinish.dev déclare les modèles d’origine de Ternik, Orvane, Cadrin GT, Sorell et Ioneve sous CC BY 4.0. Mention « source non vérifiée ». Les cinq adaptations ci-dessus sont exclues des trois licences STP Games. Voir NOTICE.

The Julien and Léa `.mp3` recordings under `public/assets/voice/ecris-et-hop/fr/v1/` are excluded from the three STP Games licences. Source not verified. The accompanying `manifest.json` is covered by the games licence. See NOTICE.

Les enregistrements `.mp3` de Julien et Léa dans `public/assets/voice/ecris-et-hop/fr/v1/` sont exclus des trois licences STP Games. Mention « source non vérifiée ». Le fichier `manifest.json` relève de la licence des jeux. Voir NOTICE.

- **Sound and scene packages.** `@sentropic/sound` 0.1.2 supplies synthesis, instruments, mixing, playback and scores. Its published terms are MIT and CC0-1.0. `@sentropic/scene` 0.1.1 supplies reusable scene and rendering modules under Apache 2.0. Local wrappers and local renderer code are named in the engine inventory.
- **Number generator.** Mulberry32, by Tommy Ettinger, stays under CC0-1.0 in `src/core/random.ts`, the other local copies, and the installed scene and sound packages.
- **Fonts.** The font bytes embedded in `docs/design/game-theme.html` and the Liberation Serif `RANKS` data in `src/patience/realFaces.ts` retain OFL 1.1. Other artwork in those mixed files follows the games licence.
- **Tone curve.** “Khronos PBR Neutral” is adapted from Khronos code under Apache 2.0. Keep the notice in NOTICE with the local adaptations and with the installed scene package.
- **Models.** The eight imported cars and their derivative atlas and mesh files are listed in [the car provenance](src/games/quai-sillage/ASSETS.md). The procedural fallback car, circuit and dockside scenery follow the games licence, along with the game-authored pieces in `src/games/aligne-4/pieces3d.ts`, `src/games/dames/pieces3d.ts`, `src/games/echecs/pieces3d.ts` and `src/games/reversi/pieces3d.ts`, the volumes in `src/games/envahisseurs/models.ts`, and the models built by `src/games/petit-saut/art/model.ts`.
- **Paris.** IGN-derived coordinates, building footprints and visibility tables in `src/cities/places/parisLine.ts`, `parisPoints.ts`, `parisPlots.ts` and `parisBackViews.ts`, and the outline and heights of the Palais Garnier in `garnier.ts`, retain Licence Ouverte 2.0 wherever reused. `paris.ts` and `parisBack.ts` feed the Dégringolade variants. Keep the dated source and modification credit with the circuit. The game displays it in French and English. The procedural artwork and game code have the company terms shown above.
- **Packages and past releases.** Installed packages are outside this Git tree. NOTICE records the versions, terms and attributions of the installed runtime packages. The `LICENSE` of version 0.2.194 is the MIT text with the 2026 stp-games contributors notice. The top-level `LICENSE` supplied with this file is the map for every version that ships it.

## Import check and standalone engine

In the stock tree `src/core/look.ts` defines `MusicId` using `WorldId` from `src/audio/worlds/index.ts` and `RecordedId` from `src/audio/recorded-ids.ts`. The public contract and shell look both use that type. The world registry dynamically imports the compositions. TypeScript erases the type imports when it emits JavaScript, but checking the stock contract still resolves both registries.

For an engine-only source copy, supply these Apache-2.0 declarations for the host’s own soundtrack identifiers.

**`src/audio/worlds.d.ts`**

```ts
export type WorldId = string
```

**`src/audio/recorded-ids.d.ts`**

```ts
export type RecordedId = string
```

The declarations supply the soundtrack types for consumers of the listed engine files. The engine list leaves out the screens that run a round (`App.tsx`, `GamePage.tsx`, `GameCanvas.tsx`, `PlayScreen.tsx`, `StartScene.tsx`, `HowToPlay.tsx`, `PausePanel.tsx`, `EndPanel.tsx`, `LevelMap.tsx`, `LevelWinBar.tsx`, `PartChoice.tsx`, `ViewControls.tsx` and `Showcase.tsx` in `src/shell`). The stock screens and their product-specific wiring stay under the games licence. The consumer supplies its own screens, entry point, game modules, catalogue and pictures. The installed sound package can play sounds supplied by the consumer. The stock website packages the company's actual games.

| Consumer in the stock product | Dependency that determines its assignment |
| --- | --- |
| `src/shell/build/modules.ts`, `looks.ts` | Vite globs load `../../games/*/index.ts`, parts, later modules, title looks and painted heroes. Both build adapters are on the game side. |
| `src/shell/games.ts`, `src/shell/catalogue/cards.ts`, `src/shell/catalogue/pictures.ts` | The `virtual:game-code`, card and picture modules come from `src/shell/build/code.ts` and the catalogue plugin. Those producers enumerate games, build shelves from covers and load localized content. The consumers and stock producers stay together. |
| `src/shell/theme/pictures.ts`, `src/shell/theme/Icon.tsx`, `src/shell/language.ts` | The first globs the painted WebPs. The second imports the illustrated sprite as raw SVG. The third installs the stock localized manifest by URL. The generic picture state and OFL-backed CSS are in the engine list. |
| `src/shell/sound/sound.ts`, `src/shell/sound/round.ts` | Both name `../../audio/door`. The sound controller also imports it at runtime. That door is the stock adapter for the CC BY-NC 4.0 effects and music worlds. |
| `src/audio/recorded-file.ts` and `src/audio/pitched-samples.ts` | The Apache playback code expects the stock recording metadata and sample paths. Supply your own metadata and recordings when reusing it with other content, and include the upstream notices when distributing the stock samples. |
| `src/boards/testing.ts`, `src/tiles/tiles.test.ts`, `src/pwa/build.test.ts` | The board fixture globs `../games/*/family.ts`. The tile test loads real `levels.ts` and `index.ts` modules by game ID. The PWA build test uses the real game catalogue. All three stay with the games. |
| `src/gl3d/cards/cards.test.ts` | The card test reads glyph data from the game and patience directories. Excluding it also keeps game-directory paths out of the engine test kit. |

The earlier standalone import check predated the extraction of the installed
scene and sound packages and the addition of the profile storage and stock
save compatibility code. The path test accompanying this inventory checks
classification. A standalone distribution needs its own check of package
dependencies, game-specific adapters and assets.

## What every build must carry

Each distributed build of the site, archive and application must include a folder `licences/` emitted before the service worker generates its offline file list (`src/pwa/licencesBuild.ts`, before `serviceWorker` in `vite.config.ts`), so every file in `licences/` is stored offline with the installed copy:

- verbatim `.txt` copies: `licences/LICENSE.txt`, `licences/LICENSE-APACHE.txt`, `licences/LICENSE-SOUNDS.txt`, `licences/LICENSE-GAMES.txt`, `licences/LICENCE-JEUX.fr.txt`, `licences/NOTICE.txt`, `licences/SPLIT.txt` and `licences/CC-BY-4.0.txt` (the general CC BY 4.0 legal code, for the instrument recordings and the car prototypes alike, copied from `public/instrument-samples/headroom/LICENSE.txt`);
- bilingual offline notice pages with French and English page chrome: `licences/fr.html`, `licences/en.html`, `licences/licences.css` and `licences/back.js` (embedding verbatim licence texts from the repository and installed packages, with the third-party notices of `@sentropic/scene` and `@sentropic/sound`, and only the Vite core licence from the first part of Vite's `LICENSE.md`, alongside `music/CREDITS.md` already cached offline).

The catalogue (`src/shell/App.tsx`) links to the games licence and to the third-party notices in the language of the page, and Parent settings (`src/shell/learning/ParentsPage.tsx`) links to the notices page so single-game visits (`?app=<id>`) also reach it offline at zero cost to `rest of the shell` and game packs.
