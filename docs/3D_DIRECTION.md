# 3D direction

One look for every game, so that a player sees at first glance that things have a volume. Written on 22 December 2026 against `main`
at `88a03bf`. Names of events and motions, and the five durations, come from [ENGINE_PRINCIPLES.md](ENGINE_PRINCIPLES.md) (branch
`design/engine-principles`). The briefs of each game are in [3D_GAMES.md](3D_GAMES.md).

Figures marked (r) were read on still pictures of the scenes, made at 336 x 494 CSS px in both themes by a throw-away renderer that is
not in the repository. Nothing was measured on a phone: every speed figure is a target, *unverified*.

## 1. The idea: a toy on a table, near a window

Each game is a thing one could hold: a tray, a board, an upright frame, a garden in a box. Painted wood, enamel, paper, one steel ball.
Round edges, plain colours of the theme, one warm light, cool shadows. No photograph, no neon, no glass panel.

**First-glance test.** A still picture of the game shows at least four of the first five signs, and the first second of play the sixth:

1. **Perspective:** edges that converge, on the play area and in the pattern of its ground.
2. **Thickness:** what the player acts on shows a second face, 3 CSS px or more.
3. **Cast shadow:** it falls to the lower right, touches the thing at rest and leaves it when the thing is lifted.
4. **Light:** the top, the left and the front of a box have three different tones.
5. **Overlap:** something stands in front of something else.
6. **A motion that needs depth:** a card turns over, a disc tips, a ball rolls.

Tried on one draughts board, one change at a time (r): perspective changes the most, then cast shadows with gloss, then the direction of
the light. A parallel camera alone, as in the board layer today, still reads as a flat board.

## 2. Camera

| Family | Games | Pitch | `fov` | Far edge / near edge |
| --- | --- | --- | --- | --- |
| Tray, leaning towards the player | Briques, pinball | 60° | 40° | 0.72 to 0.80 |
| Cards on a table | Solitaire, Paires, Sudoku, Jardin des nombres | 66 to 72° | 20 to 28° | 0.88 to 0.93 |
| Board | Échecs, Dames, Reversi, Démineur | 58° | 16° | 0.88 to 0.92 |
| Upright | Aligne 4, Cascade | 8 to 12° | 30° | columns stay vertical and equal |
| Place | Petit Saut, Serpent, Labyrinthe, course | 50 to 58° | 35 to 40° | follows the character |

No yaw: a turned board makes the columns on one side narrower than a finger. No idle sway. The camera moves only because of the player,
in `update`, and never while a finger is down.

## 3. Light, materials, colours

**One light, from the top left of the screen,** like the shadows of the interface: `[-0.45, 0.8, -0.4]` for a scene that lies down,
`[-0.45, 0.62, 0.72]` for an upright one. Today's default comes from the front: the front of a box keeps 0.84 of the luminance of its top.
From behind it keeps 0.58, and the thickness appears. A shadowed ground keeps about 60 % of its luminance; the edge of a shadow is 2 to 3
CSS px wide. In the dark theme the room is dark, not the toys: grounds go dark, light and pieces stay.

| Material | Gloss | Used for | How it lands |
| --- | --- | --- | --- |
| Painted wood | 0.15 | trays, boards, frames, pawns | rocks by 3° once, 160 ms |
| Enamel | 0.4 | bricks, discs, tiles, bumpers | the same |
| Paper | 0 on the face, 0.1 on the back | cards, labels | bends while carried, flat after 120 ms |
| Steel | 0.9 | balls, rails | never deforms; a ball rolls: angle = distance / radius |
| Ground | 0 | felt, planks, grass, water | |
| Soft | 0.1 | animals, fruit, leaves | squashes by 10 %, 120 ms |

| Part | Light theme | Dark theme |
| --- | --- | --- |
| Backdrop, from top to bottom | `mix(background, hue, 0.2)` to `background` | `mix(background, hue, 0.12)` to `background` |
| Ground, a middle tone so that light and dark things both stand out | `mix(surface, hue, 0.35)` | `mix(surface, hue, 0.22)` |
| Pattern of the ground: planks, stripes, joints | 0.14 towards `raised` | 0.05 towards `text` |
| Wood | `mix(raised, pieces[1], 0.55)` | `mix(raised, pieces[1], 0.34)` |
| Pieces | `pieces[n]` | `pieces[n]` |
| Mark on a piece | `mix(piece, text, 0.8)` | `mix(piece, background, 0.8)` |

`hue` is one of `pieces`: 0 for Paires, 1 for boards, 3 for Cascade, 4 for Solitaire, gardens and Briques, which is a garden bed. With 0.8, a
mark reaches 3.1:1 on every piece colour in both themes (computed). Gloss never goes on a face that carries a text: it washes the ink out (r).

**Thickness and scale.** One metre is one cell, one card width or one brick height. Things are as thick as they must be to be seen, not as
in life: playing card 0.025, picture card 0.06, tile 0.18, disc 0.24, brick 0.6 to 1, rail 1.3. Edges are rounded by 0.04 to 0.16. A thing of
height `h` hides `h / tan(pitch)` behind it: at most 35 % of a cell.

## 4. Motion

- **Weight.** The answer to the player starts on the next frame. Only what the player did not do is announced: a piece of the computer rises
  for 90 ms before it goes.
- **Curves.** Rise: ease-out, 90 ms. Carry: ease in and out over the ground, while the height follows an arc of 0.35 cell above what it
  passes. Fall: constant acceleration, then one rebound of at most 8 % of the height. Never a linear motion, never an elastic one on wood.
- **Overlap.** Two things start 45 to 140 ms apart; a series shares 240 ms of delay at most, an opening deal 700 ms. Any touch ends them.
- **Sparks:** 4 per contact, 10 per break, 24 for the end of a level, 120 alive, 0.45 s, 2 to 5 CSS px, in the colour of the thing.
- **Nudge of the camera:** 3 CSS px, damped in 160 ms, for an impact caused by the player, once per second at most. Never in card and
  board games.
- **Light on touch:** the thing that was hit gets 30 % brighter for 150 ms. Never the whole screen, never more than three times in one second
  ([WCAG 2.3.1][flash]). No slow motion and no frozen frame: time belongs to the rules.
- **Reduced motion** ([WCAG 2.3.3][motion]): same scene, light and shadows; every motion is shown at its end; no spark, nudge, trail or bend.
  A ball or a snake keeps moving, because that is the game.

## 5. Reading comes first, at 336 x 494 CSS px

- A text has 12 CSS px *after* projection and 4.5:1. In the scene it lies on a face turned to the eye by 60° or more; otherwise `render`
  draws it over the scene.
- A target has 44 CSS px where the 2D view has them; if the camera cannot give that, it leans less. The far squares of a board get
  smaller (Dames: 27 x 22 instead of 33 x 33): the finger then takes the nearest *useful* square within 22 CSS px, as `pickSquare` does.
- Picking uses the same camera, at the height of the thing. A test projects the centre and four inner points of every target and picks them back.
- Nothing important behind a thing, a hand or a button. 2D stays one tap away.

## 6. Budget of a frame, for a mid-range phone

| | Target | Limit | Known today |
| --- | --- | --- | --- |
| Triangles, shadows included | 30,000 | 50,000 | without shadows: Briques 8,100, Solitaire 9,000, Aligne 4 12,000, Dames 17,000 (r) |
| Draw calls | 25 | 60 | 11 at most, without pictures and meshes |
| Pictures | one texture of 2048 x 2048 | the same | every WebGL 2 device has 4096 ([MDN][mdn]) |
| Pixel ratio with a scene | 2 | 2 | not limited: 1.5 million pixels at a ratio of 3 |
| Script, rules included | 4 ms | 8 ms | *unverified* on a phone |
| Graphics card | 8 ms | 12 ms | *unverified* |

## 7. What `src/gl3d` lacks, in order

S is under 100 lines, M 100 to 300, L 300 to 500, tests included. A to E edit the same two files, so one agent does them in a row; F and G are
apart. Each lot leaves the games of today unchanged or better.

| | Addition | Size | Serves |
| --- | --- | --- | --- |
| A | **Stage.** `createStageCamera(view, { show, pitch, fov, area, yaw })`: perspective, distance found once so that the box `show` fills `area`. The two lights of section 3 as constants, the first as default. `meta.view3d`, optional: shape of the canvas in 3D (`GameCanvas`, `attachInput`, `testing.ts`) | S | every game; Briques gets 336 CSS px instead of 278 |
| B | **Cast shadows.** `look.cast`: the box whose shapes cast and receive. One depth map of 1024 x 1024 along the light, snapped to its texels, 4 linear comparisons per pixel, receiver moved by 1.5 texel along its normal. While it is on, `shadow()` draws nothing: a game written today keeps its soft discs as a fallback and changes no line | M | every game |
| C | **Gloss and glow.** `r3.material(gloss, glow)`, part of the group like `translate`; two floats more per shape. Light computed in linear space, sky and ground tints, one highlight. A lit horizontal face keeps the exact colour of the theme, as today | S | every game |
| D | **Pictures.** `createPictures({ count, width, height, paint(r, index) })`, painted once per theme and language with the 2D `Renderer` into one texture with mipmaps. `r3.picture(pictures, index, x, y, z, width, depth)` lies on a face; `r3.sheet(...)` is a card: thickness, round corners, two pictures, bend | L | Solitaire, Paires, Sudoku, Démineur, Jardin des nombres, pinball, coordinates of boards; gives texts inside the scene |
| E | **Meshes.** `createMesh(...)` from `lathe(profile, sides)`, `plate(outline, { holes, depth, bevel })` or `tube(path, radius)`, then `r3.mesh(mesh, x, y, z, color)`: same instance data, one draw call per mesh, 2,000 triangles at most | M | Aligne 4, Échecs, Dames, Reversi, Serpent, pinball |
| F | **Motion kit**, in `src/core/`: events and playback of the board layer, curves of section 4, `createSparks`, `createNudge`. Sparks have their own random generator: `ctx.random` belongs to the rules | M | every game |
| G | **Guard.** Pixel ratio of 2 at most with a scene. After 45 frames in a row above 20 ms, one step down for the rest of the round: 1.5, then no cast shadow, then 1.25 | S | slow phones |

Later, when a game needs it: translucent shapes sorted by depth.

[flash]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[motion]: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
[mdn]: https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
