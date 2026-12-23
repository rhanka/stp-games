# 3D direction

One look for every 3D game. Written on 22 December 2026 for `main` at `84bff88`. This second version answers two remarks of the owner: the
chess game did not read as 3D, and the look was not premium. The briefs of each game are in [3D_GAMES.md](3D_GAMES.md). Names of events and the
five durations come from [ENGINE_PRINCIPLES.md](ENGINE_PRINCIPLES.md) (branch `design/engine-principles`).

| Chess, evening room | Petit Saut, golden hour |
| --- | --- |
| ![A wooden chess board on a table, a lit lamp, books, a cup and a window at dusk](design/3d/chess-evening.jpg) | ![A hedgehog in a meadow at sunset, carts of pumpkins and hay, a stream, trees in the haze](design/3d/petit-saut-golden.jpg) |

**(r)** marks what was read on such pictures: 360 x 640 CSS px, made by a throw-away software renderer that follows section 3 formula by formula.
Nothing ran on a phone and nothing was compiled for WebGL: speed figures are computed from a data sheet and stay *unverified*.

## 1. One rule: at first sight, anyone says "this is 3D"

Every game happens in one of two places of the same house. **The table** of the living room holds boards, cards, trays and upright frames.
**The garden** holds characters, paths and beds. The scene covers the whole screen; controls float over it. Light theme: the table by day, the
garden at golden hour. Dark theme: the table in the evening, the garden at night. Same things, another light.

`view3d.test.ts` of each game checks the signs with one shared helper, `measureDepth` in `src/gl3d/testing.ts`:

| Sign | Test |
| --- | --- |
| It converges | far edge of the play area / near edge: 0.55 to 0.80, on the first frame at rest |
| Things have a height | what the player acts on shows a side of 6 CSS px or more on average when it is flat, 18 or more when it is tall |
| The scene fills the screen | the play area takes 85 % of the width or 60 % of the height of the free rectangle; no pixel of plain page around it |
| Three tones | top, front and shaded side of a box: a luminance ratio of 1.3 or more between two neighbours |
| It stands on something | everything that casts a shadow is in the box `stage`; a lifted thing leaves its shadow behind |
| It moves in depth | the first second of play shows a motion that needs a third dimension: a piece rises, a card turns, a ball rolls |

## 2. Camera

### 2.1 One stage camera: angle and convergence first, the lens follows

A field of view gives a different picture on each shape of screen. So a game chooses a pitch and a convergence, and the camera finds the rest.
A **pose** is `{ yaw, pitch, lens, scale, x, y }`: `lens` is 1 / distance of the eye, in 1/m, 0 for parallel lines; `scale` is the size of one
metre at the target, in logical units; `x, y` is where the target falls on the screen.

```
back = (sin yaw · cos pitch, sin pitch, cos yaw · cos pitch)       right = (cos yaw, 0, -sin yaw)       up = back x right
a, b, c = coordinates of (point - target) along right, up, back    w = 1 - lens · c
screen x = x + scale · a / w                                       screen y = y - scale · b / w
lens for a convergence r on a ground of depth D: 2 (1 - r) / (D · cos pitch · (1 + r))
```

Matrix, checked against these formulas for both cases (r): with `ox = 2 x / width - 1`, `oy = 1 - 2 y / height`, a near plane `n` metres in front of the target and a far plane `f`
metres behind it, `A = (lens (n - f) - 2) / (n + f)` and `B = 1 + lens f + A f`; in column order, `[2 scale / width, 0, 0, 0,  0, 2 scale / height, 0, 0,  -lens ox, -lens oy, A, -lens,
ox, oy, B, 1]` applies to `(a, b, c)`. The view matrix has its origin at the target, not at the eye; the shaders get the eye as `(lens · target + back, lens)`.

**Fit, without iteration:** project the points that must stay in view with `scale = 1` and `x = y = 0`; their bounds give the scale (the smaller of
the two ratios with the free rectangle), then `x` and `y`. It holds for every yaw, so a board that turns always stays whole. The last row of the
matrix is `w`; at `lens = 0` it is exactly the parallel projection of the 2D view, which section 2.4 needs.

### 2.2 Values

| Family | Games | Pitch | Convergence | Notes |
| --- | --- | --- | --- | --- |
| Board, tall pieces | Échecs | 46° (42 to 50) | 0.74 | squares 28 to 38 CSS px wide, a pawn shows 21 of height |
| Board, flat pieces | Dames, Reversi | 44° | 0.74 | discs 0.34 thick, which show 6 to 8 CSS px |
| Cards | Solitaire, Paires | 54° (50 to 58) | 0.70 to 0.74 | larger cards near the player, faces tilted to the eye: section 2 of the briefs |
| Things to read | Sudoku, Démineur, Jardin des nombres | 56° | 0.76 | tiles are wedges: their face leans 15 to 18° more towards the eye |
| Tray | Briques; pinball | 60°; 52° | 0.75; 0.66 | the tray leans on the table |
| Upright frame | Aligne 4, Cascade | 12° | far side / near side 0.82 | seen from a corner, yaw of -20°: thickness and back show |
| Place | Petit Saut, Serpent, Labyrinthe, course | 42 to 50° | 0.60 on 10 m | sky or hedge on top; an endless ground bends down: `y -= 0.0062 (z0 - z)²` |

Briques keeps its present camera: 60° and `fov` 40° already give 0.75. The seated camera of Échecs (branch `echecs-3d-camera`, 50° and `fov` 40°)
gives 0.75 too: section 2.4 replaces its body, not its look.

**The camera never rises to keep a size of touch.** When something is too small, move things: larger near the player, raised under the finger,
laid out in depth. When something must be read, tilt the thing.

### 2.3 A touch follows what is seen

`pickThing(camera, things, x, y)` in `src/gl3d/picking.ts`, the general form of `pickSquare`. A thing is a box or an upright cylinder, with `useful`.

1. The ray under the finger meets the volumes: the nearest *useful* one wins, even behind one that is of no use now.
2. Nothing useful under the finger: the useful thing whose outline is nearest, up to 26 CSS px.
3. Still nothing: the nearest thing seen, so that the game can explain why it cannot be chosen.

The choice shows while the finger is down (the thing rises, its square lights up) and counts when it lifts: sliding corrects it. Targets smaller
than 44 CSS px are then allowed, down to 20 between centres. A test picks the centre and the head of every thing back, for every angle of the camera.

### 2.4 Turn around the board, come back, flatten

Shared by Échecs and Dames, then Reversi, Mahjong and others. Module `src/gl3d/orbit.ts`, without WebGL. Looked at on pictures with a yaw of 0, 30,
45, -55 and 180° and a pitch of 30, 46 and 62° (r).

| Gesture | Value |
| --- | --- |
| One finger, or the mouse | starts outside the outline of the board grown by 8 CSS px, further than 26 from a useful thing, off the controls. It is a turn after 8 CSS px of movement; before that it is still a tap |
| On the board | never a turn: a drag there moves a piece, or does nothing |
| Two fingers | anywhere, even on a piece: the piece in hand goes home, the middle of the two fingers leads |
| The arc | a brass arc with a knob lies on the table, 60° wide, 6.2 m from the centre, always on the side of the eye: it says that the table turns. Touch: 26 around it. It fades to 35 % after the first turn of a round |
| Sideways | 0.5° per CSS px: half a turn for one width of a phone. The table follows the finger, so the sign changes when the drag starts above the middle of the board |
| Up and down | 0.25° per CSS px, finger down raises the eye. With one finger, the first 8 CSS px choose sideways or up and down for the whole gesture |
| Limits | pitch 28 to 78°. Beyond, 30 % of the movement, 6° at most, and back in 200 ms. No limit sideways |
| Glide | speed of the last 80 ms, 360°/s at most, time constant 0.28 s, ends under 4°/s. Any touch stops it |
| Magnet | a glide that ends within 5° of a quarter turn goes to it, in 180 ms |
| Keys | Shift + arrows: 15° sideways, 8° up or down for a press; 90 and 45°/s when held. Home: base view. V: 2D or 3D. By place on the keyboard, as in `core/input.ts` |
| Base view | control shown when yaw or pitch is more than 3° away; back in 450 ms, ease in and out, the shortest way round |
| 2D or 3D | 500 ms, below |

**While the view turns**, the fit keeps the board whole. On 360 x 640, squares measure 23 to 33 CSS px at the base view, 20 to 32 turned by 45°, 27 to
31 turned by 45° at the highest pitch (square root of the area, computed). The fit keeps the whole frame in view at 0 and 90°, 40 % of it at 45°:
`rim (1 - 0.6 sin²(2 yaw))`. Things of the room higher than 1 m, within 35° of the direction of the eye, shrink away in 180 ms: a lamp never stands before the
board. The backdrop slides with the yaw.

**Signs stay readable.** Marks on the board are round or square and carry no writing. Everything with a sense of its own is drawn by `render` at a
projected place, so it is always upright: coordinates, `!` above the head of a king in check, `?`, arrows of castling. Coordinates sit on the two sides
of the frame nearest to the eye, and change side only when the other one is 8 % nearer. A mark hidden by a piece moves inside its square
(`findOpenSpot`), looked up again when the view rests, with a slide of 120 ms. When nothing of the square shows, `render` draws the mark over the piece at
45 %.

**Into 2D.** Everything is one move of the pose, so the last frame of the scene falls exactly on the 2D drawing (r):

| Time | What |
| --- | --- |
| 0 to 500 ms | with a cubic ease in and out: yaw to 0 or 180°, pitch to 90°, `lens` to 0, `x` and `y` straight, `scale` by a constant ratio, to the pose `{ yaw, 90°, 0, SQUARE, centre of the 2D board }` |
| 125 to 425 ms | pieces lie down on their square: they turn by 90° about their foot, head away from the player; the foot slides by 0.4 square towards the player; the height becomes 0.8 square, the thickness 30 %. Seen from above, a lying piece *is* its 2D drawing |
| 380 to 500 ms | `render` appears over the scene, from 0 to 100 %. The 2D board uses the same two colours of squares, so only the ink seems to change |
| 500 ms | the shell stops calling `render3d`: a flat view costs what it costs today |

Back to 3D plays the same frames from the end. A touch during the change ends it at once, then counts in the new view. **Reduced motion:** the picture
never turns by itself; the change is a fade of 120 ms; base view, magnet and glide jump to their end.

**Two players on one device:** option `plateau`, value `tourne`, as in Échecs today, off by default, to add to Dames. After the move and 400 ms of rest the
board makes half a turn in 700 ms, pitch 8° higher half way. It starts from the base view: what a player had turned by hand is forgotten at each move.

```ts
// src/gl3d/stage.ts
export interface Pose { yaw: number; pitch: number; lens: number; scale: number; x: number; y: number }
export function lensFor(converge: number, depth: number, pitch: number): number;
/** Reads yaw, pitch and lens of `out`, writes the rest. `anchor` 1 puts the scene on the bottom of `area`, 0.5 in the middle. */
export function fitPose(out: Pose, points: readonly Vec3[], area: Area, anchor?: number): void;
export interface StageCamera extends Camera { readonly pose: Readonly<Pose>; set(pose: Pose): void } // allocates nothing

// src/gl3d/orbit.ts
export interface OrbitInit {
  view: { width: number; height: number };
  free: Area;                              // for the board; 44 more under it, for the arc and the pieces taken
  points(yaw: number): readonly Vec3[];    // corners of the frame, heads of the tallest pieces on the corner squares
  pitch: number; converge: number; depth: number;
  flat?: Pose;                             // the 2D drawing; without it, no change of view
  back?: boolean;
}
export interface Orbit {
  readonly camera: StageCamera;
  readonly depth: number;                  // 1 scene, 0 flat: the pieces lie down with it
  readonly moved: ReadonlySignal<boolean>; // the shell shows "Vue de base"
  /** True: the view took the event, the game ignores it. `isFree` is false on a useful thing or a button. */
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  face(back: boolean): void;               // gives the board to the other player
  show(view: '2d' | '3d'): void;
  reset(): void;
  update(dt: number, reducedMotion: boolean): void;
}
```

**What it needs from the core and the shell.** Today `vue` is an option of the start form, a game exists with or without `render3d` for the whole round,
and `session.change` creates the game again from its seed, which loses the moves.

1. `GameInstance.view?: { shown: ReadonlySignal<'2d' | '3d' | 'both'>; moved: ReadonlySignal<boolean>; show(view): void; reset(): void }`. A game that has it always
   defines `render` and `render3d`. A game without it keeps the present behaviour.
2. `openView` creates the renderer with a scene when the game has `view`. When 3D cannot start or is lost, it calls `view.show('2d')` instead of
   `session.change`: the round goes on. `GameCanvas` passes `render3d` to the frame only while `shown` is not `2d`.
3. `Session.keep(options)` changes the saved choices and the next rounds, without touching the current game.
4. `Renderer.opacity(value)` multiplies every colour that follows, for the fade.
5. `core/input.ts`: a second finger sends `cancel` for the first, then `{ type: 'view', phase, x, y }` with the middle of both. Shift + arrows, Home and V send
   `{ type: 'view', key: 'left' | 'right' | 'up' | 'down' | 'base' | 'switch', phase }`, and no `action` any more.
6. Two controls of the shell in the bar of the round, 44 x 44 CSS px, real buttons: **2D / 3D** (`aria-pressed`, hidden after a failure of 3D) and **Vue de base** /
   **Base view** (its place stays reserved, it fades in 160 ms). Line of help: "Fais glisser la table pour tourner autour du plateau." / "Drag the table to
   look around the board."

**Tests:** (1) with a yaw every 15° and a pitch of 28, 46, 62 and 78°, every square and every head is picked back; coordinates and marks are inside the canvas and 10
CSS px high or more; (2) a drag that starts on a piece, on a square or on a button never turns the view, and two fingers never move a piece; (3) at `depth` 0 the corners of
all squares fall within 0.5 CSS px of `squarePosition`; (4) 3D, 2D, 3D in the middle of a round leaves position, selection, clock, score and the next numbers of
`ctx.random` as they were; (5) the way back is the shortest, ends in 0.45 s and hides the control; (6) with reduced motion no pose lies between two rests; (7) 60 s
of random gestures never leave the limits.

## 3. Premium rendering, once in `src/gl3d/`

### 3.1 Why the present picture looks cheap

Found in `renderer.ts` and `scene.ts`: light is computed on screen values, so shades turn grey; one light and one constant give every top the same tone; shadows are
soft discs at 26 %, whatever the thing; one matte surface serves for wood, grass and water; boxes are sharp; the same bush is copied; the backdrop is one plain colour.

### 3.2 What is worth its price

Price of one frame on a Mali-G57 with two cores, a common mid-range part, at 720 x 1280. Per core and per cycle: 64 operations, 4 plain or 2 compared texture reads
([Arm reference sheet][arm]). Assumed, *unverified*: 950 MHz, 60 % of the arithmetic really used. Shaded fragments per pixel: 1.6 (1.4 and 2.2 on the two pictures (r)).

| | What | Price |
| --- | --- | --- |
| 1 | **Light in linear colour**: a warm key light, a sky colour from above, a bounce colour from below, a rim light from behind. Tone curve Khronos PBR Neutral ([definition][neutral]), because it keeps the colours of a theme; then sRGB, and a grain of 1/255 against bands | 3.0 ms |
| 2 | **Real shadows, soft**: one depth map along the key light, 1024 x 1024, 8 comparisons on a disc of 5 to 12 cm. Drawn again only when something in `stage` moved | 3.1 ms, map 0.5 ms |
| 3 | **Things sit in their place**: a height map of the scene from above, 256 x 256, blurred by its own mipmaps, read twice. Corners, feet and gaps go dark by themselves, in every game, without a line of code in it | 0.8 ms, map 0.2 ms |
| 4 | **Materials**: a grain from one small texture made by code, a clear coat that reflects a window, sheen for cloth, light through leaves | 1.2 ms, and 1.4 ms on glossy things |
| 5 | **A bevel on every edge**: a box of 44 triangles whose edges catch the light, by default | triangles only |
| 6 | **Shapes of their own, no two copies alike**: turned pieces, cut plates, leafy lumps; size, turn and tint chosen by the place | triangles only |
| 7 | **Backdrop**: a blurred room, or a sky with a low sun, on one triangle; haze that takes the colour of the sun | 0.3 ms |
| 8 | **Sparks, halos, dust, trails**: additive discs; two small lamps, for flashes and for the lamp on the table | 0.3 ms |
| 9 | **Smooth edges**: the 4 samples of the canvas, `antialias: true`, already there | in the figures above |

The sum is 11 ms if nothing runs in parallel, 7 if texture reads and arithmetic do. The fragment shader is ready to copy:
[design/3d/surface.glsl](design/3d/surface.glsl).

Two traps found on pictures (r). Each comparison of the shadow map must follow the slope of the surface, or a low sun draws stripes on the grass with 4 comparisons.
The map needs an empty border of one texel, or shadows stretch to the horizon.

**Not worth it:** bloom and depth of field (one or two full-screen passes each; halos and a painted blur do the same work here); screen-space occlusion (item 3 is cheaper
and steadier); a cube map (one reflected window is enough on small glossy things); textures to download (weight, and rights); baked light (it needs a build step, and
things move).

### 3.3 Moods: `src/gl3d/moods.ts`

Linear light. `key` is a direction to the light and a colour; `soft` is the radius of the edge of a shadow, in metres.

| | `evening` | `day` | `golden` | `neutral` |
| --- | --- | --- | --- | --- |
| Used by | table, dark theme | table, light theme | garden, light theme | games not adapted yet, both themes |
| `key` direction | -0.52, 0.74, -0.42 | -0.56, 0.70, -0.44 | -0.62, 0.50, -0.60 | -0.50, 0.78, -0.38 |
| `key` colour; `soft` | 2.45, 1.72, 1.06; 0.07 | 2.50, 2.28, 1.92; 0.12 | 2.35, 1.42, 0.66; 0.10 | 0.897, 0.846, 0.769; 0.07 |
| `pool`: full light, end, rest | 3.8 m, 12 m, 0.10 | 6 m, 16 m, 0.70 | none | none |
| `sky` | 0.24, 0.265, 0.36 | 0.44, 0.50, 0.60 | 0.34, 0.40, 0.74 | 0.30, 0.34, 0.40 |
| `bounce` | 0.30, 0.19, 0.12 | 0.42, 0.34, 0.26 | 0.24, 0.20, 0.12 | 0.27, 0.25, 0.23 |
| `rim` direction | 0.66, 0.30, -0.68 | the same | 0.50, 0.50, -0.70 | 0.66, 0.30, -0.68 |
| `rim` colour | 0.95, 1.35, 2.30 | 0.35, 0.38, 0.42 | 0.50, 0.36, 0.42 | 0.25, 0.28, 0.34 |
| `window` direction | 0.20, 0.70, -0.69 | -0.42, 0.62, -0.66 | the sun | -0.35, 0.66, -0.66 |
| `window` cosines; colour | 0.952, 0.988; 1.5, 1.9, 2.7 | 0.94, 0.98; 2.6, 2.7, 2.8 | 0.90, 0.995; 3.2, 2.0, 0.95 | 0.94, 0.98; 0.9, 0.95, 1.0 |
| Occlusion: radius, strength | 0.5, 0.85 | 0.5, 0.80 | 0.5, 0.85 | 0.5, 0.80 |
| Haze: colour; density, start, most | none | none | 0.80, 0.52, 0.46; 0.034, 12 m, 0.82 | none |
| Haze added towards the sun | | | 0.62, 0.36, 0.06 | |
| Exposure, saturation, vignette | 1.04, 1.04, 0.35 | 0.92, 1.05, 0.18 | 1.00, 1.06, 0.24 | 1.00, 1.03, 0.12 |
| `shine`, light that every surface reflects | 0 | 0 | 0 | 0.04 |

The light comes from behind, on the left: shadows fall towards the player and to the right, fronts are darker than tops, edges shine. The curve takes 0.04 away from
every colour: `shine` gives it back in `neutral`, so that a level face in the light keeps the colour of the theme, within 7 levels out of 255 except white, which becomes `f1f1f1`
(computed); without it the three other moods have deeper colours. The games of today get shadows and bevels, and keep their contrasts (r). `night` for the garden (moon, lanterns,
fireflies) belongs to the lane that builds the first garden game; until then the garden keeps `golden` in both themes.

### 3.4 Materials: `src/gl3d/materials.ts`

| Material | Gloss, sharpness | Grain, amount | Other | For |
| --- | --- | --- | --- | --- |
| `matte` | 0 | | | paper, marks |
| `wood` | 0.10, 40 | wood 0.30 | | tables, planks, carts |
| `varnish` | 0.50, 170 | wood 0.30 | | boards, frames, trays |
| `turned` | 0.55, 190 | turned 0.24 | | pieces, trunks, logs |
| `ceramic`; `enamel` | 0.85, 260; 0.60, 160 | | | cups, eyes; discs, tiles, bricks, bumpers |
| `brass`; `steel` | 1, 120; 1, 220 | fine 0.08, scale 2; none | metal 1 | lines, lamps; balls, rails |
| `felt`; `cloth` | 0 | felt 0.16; 0.20 | sheen 0.35; 0.50 | card table; books, ribbons |
| `leaf`; `grass` | 0.10, 24; 0 | blotch 0.32; grass 0.30 | leaf 0.75; 0.35 | trees, bushes; ground |
| `stone`; `earth` | 0.06, 16; 0 | stone 0.34; 0.30, scale 0.6 | | rocks; paths |
| `water` | 0.90, 220 | water 0.10 | | streams |
| `skin`; `fur` | 0.12, 30; 0.05, 20 | none; fine 0.25 | leaf 0.25; sheen 0.50 | animals |
| `straw` | 0 | straw 0.34 | sheen 0.30 | hay |

Natural colours, sRGB: maple `d9ae78`, walnut `8a5638`, dark frame `4a2b1e`, table `6a4531`, boxwood `f6e7c8`, ebony `35201b`, brass `e0b060`, felt `2f6b4f`; leaves
`4b8238` `3b7442` `63913c` `2f6848` `8a9c40`, grass `83a04c` and `779648`, earth `d9a066`, bark `6b4a30`, cut wood `e3b67c`, stone `8d8f98` to `a89a86`, water `2f8fa8`, straw
`dcae52`. The eight colours `theme.pieces` stay for whatever a rule tells apart by its colour.

### 3.5 Shapes and variation: `src/gl3d/shapes.ts`

- `box` gets a bevel of `min(0.03, 8 % of the smallest side)` unless the game gives a radius; `0` keeps a sharp edge.
- `lathe(profile, sides)`: points `[radius, height]` from the foot to the top. `plate(outline, depth, bevel)`: any outline, both faces bevelled. `lump(radius, wave, seed)`: a
  leafy ball. `tube(path, radius)`. `join(...)`: several shapes, with their colours and materials, become one mesh and one draw call.
- `vary(seed)` gives `{ turn: 0 to 360°, size: 0.8 to 1.25, height: 0.9 to 1.2, tone: 0.85 to 1.15, hue: 0 to 0.35 }`. The seed comes from the place, never from
  `ctx.random`. Three meshes per kind at least, never the same twice side by side.
- Detail follows distance: a tree has 840 triangles near the eye and 130 in the haze (r).

### 3.6 Interface

```ts
interface SceneLook { /* as today, and */ mood?: Mood; stage?: Box3; lamps?: readonly Lamp[]; backdrop?: Backdrop; bend?: { from: number; amount: number } }
interface Renderer3D { // as today, and
  readonly free: Area;                               // part of the canvas that no control covers: fit the camera to it
  material(material: Material, seed?: number): void; // for the shapes that follow in this group
  glow(amount: number): void;                        // light given by the thing: 0.3 during 150 ms for a thing that was hit
  mesh(mesh: Mesh, x: number, y: number, z: number, color: Color): void;
  spark(x: number, y: number, z: number, radius: number, color: Color, softness?: number): void;
}
```

An instance grows from 20 to 24 numbers: material, seed, glow, one spare. With real shadows on, `shadow()` draws nothing, and it draws its disc again at the low quality: games
written today change no line. A frame equal to the last one (same instances, same 2D vertices, same camera) is not drawn: a board at rest costs no battery. So nothing in the
room moves by itself; only the garden has wind, water and dust.

**Whole screen.** With a scene, the canvas covers the screen. Logical units stay the CSS px of a phone 360 wide: `width` is 360 and `height` follows the shape of the screen; on
a wide screen `height` is 640 and `width` grows. Pointers, `render` and `render3d` share this space; `free` is what the controls leave, `meta.view` the least size that the game needs in
it. A game not adapted yet keeps its box, centred in `free`, and the renderer widens its camera to the whole canvas.

### 3.7 Quality, chosen by the time that frames really take

| | High | Medium | Low |
| --- | --- | --- | --- |
| Pixel ratio, at most | 2, and 1.1 million pixels | 1.5 | 1.25 |
| Shadow map, comparisons | 1024, 8 | 1024, 4 | none: soft discs, moved away from the light |
| Height map | 2 reads | 1 read | none |
| Grain; window in the clear coat | yes; yes | yes; yes | first read only; no |
| Sparks alive; dust | 160; yes | 80; yes | 40; no |
| Computed price on the same part | 7 to 11 ms | 3.5 to 5.5 ms | 1.5 ms |

A device starts on high, or on the level it kept (`stp-games.3d-quality`, on the device only). The arrival of the camera is the test: average of 30 frames above 19 ms, one
level down. Later, 45 frames in a row above 20 ms: one level down. Never up during a round; at the start of a round, one level up if the last round stayed under 17.5 ms and a day
has passed. High and medium look alike at arm's length (r); low keeps colours, light and backdrop. **Reduced motion** changes no quality: same light and shadows, no dust, no wind,
no halo that pulses, no camera that moves by itself. A game of fast action has its own steps and never accepts 30 pictures per second: [3D_GAMES.md](3D_GAMES.md).

**Budget of a frame:** 60,000 triangles, 100,000 at most, twice that when the shadow map is drawn again; 40 draw calls, 80 at most; script 4 ms; graphics 10 ms. The two pictures have
61,000 and 111,000 triangles, trees outside the picture included.

### 3.8 Tests, without a graphics card

`moods.test.ts` computes `shade(mood, normal, colour)`, the same formula in TypeScript: `neutral` keeps a level face within 8 levels out of 255 of its colour, white excepted; three tones on a box in every mood (top / front is 4.6 to 9.8 today);
every pair of ink and paper named by a game keeps 4.5:1. `renderer.test.ts`, with the present fake context: order of the passes, nothing drawn for an equal frame, every texture built
again after a lost context. `quality.test.ts` feeds times. `shapes.test.ts`: closed meshes, triangles facing out, budgets. The shader itself is seen only in a browser: compare it
with the two pictures.

## 4. Two reference scenes

### 4.1 Échecs, in the evening

- **Camera:** pitch 46°, convergence 0.74 on the 9 m of the board, so `lens` 0.0478 (eye 20.9 m away); near edge 344 CSS px wide at y = 520 of 640.
- **Board:** block 9 x 0.5 x 9, bevel 0.09, dark frame, `varnish`; a brass line 0.045 wide on a square of 8.24; squares of 0.992, bevel 0.014, maple and walnut, `varnish`, each with
  its own seed; their top is at 0. The table is at -0.5: planks 1.485 wide, every 1.5, tone 0.82 to 1.12.
- **Pieces:** `turned`, boxwood and ebony, 28 sides, 0.025 at most away from the middle of their square, turned at random. Points are `radius,height`; all share the foot.

```
foot    0,0 .31,0 .345,.025 .35,.07 .33,.105 .285,.125 .275,.15 .285,.175 .26,.21
pawn    foot .19,.27 .135,.38 .112,.5 .125,.56 .2,.58 .21,.6 .2,.62 .125,.645 .155,.69 .185,.75 .19,.8 .175,.86 .13,.92 .07,.95 0,.96
rook    foot .215,.27 .18,.4 .165,.6 .175,.7 .235,.735 .24,.76 .205,.785 .235,.83 .25,.86 .25,.93 .19,.93 .19,.87 0,.87
        and 6 blocks of .13 x .09 x .075 on a circle of .215, centre at .965
bishop  foot .19,.29 .13,.44 .105,.66 .115,.76 .2,.785 .205,.81 .135,.835 .16,.85 .125,.875 .165,.95 .18,1.02 .165,1.1 .115,1.19 .05,1.25 .045,1.27
        .065,1.295 .06,1.33 0,1.35 and a dark slot, .02 x .16 x .12, at 1.1
queen   foot .21,.29 .145,.46 .115,.72 .12,.88 .205,.905 .215,.93 .14,.955 .175,.98 .13,1.005 .145,1.1 .18,1.2 .24,1.31 .225,1.335 .16,1.32 .12,1.365
        .06,1.395 .05,1.41 .07,1.435 .06,1.475 0,1.49 and 9 balls of .036 on a circle of .225, at 1.345
king    foot .215,.29 .155,.48 .125,.76 .13,.94 .215,.965 .225,.99 .15,1.015 .185,1.045 .14,1.07 .155,1.17 .19,1.28 .225,1.37 .215,1.4 .14,1.435
        .07,1.455 0,1.46 and a cross: .06 x .2 x .06 at 1.555, .17 x .06 x .06 at 1.57
knight  foot .24,.24 0,.245 and a plate, .23 thick, bevel .055, of outline x,y: .21,.2 .235,.33 .19,.45 .13,.54 .15,.575 .235,.57 .315,.585 .365,.64
        .36,.71 .3,.77 .235,.85 .185,.95 .17,1.03 .135,1.115 .075,1.04 0,1.02 -.1,.965 -.185,.86 -.235,.72 -.25,.56 -.235,.38 -.21,.2
        eyes at .2,.83; it looks along +x turned by 26° to the back; a black knight looks the other way
```

- **Marks:** a disc of 0.155 in `38b6e8`, glow 0.35, on a dark disc of 0.20, stands out on both woods. The piece in hand floats 0.62 above the board, its shadow stays on it.
- **Room:** lamp with a brass foot at (-3.05, -0.5, -10.2), shade from 1.65 to 3.6 high, `ff9440` to `ffd79c`, glow 0.85 to 1.6, and a lamp light 0.8, 0.46, 0.2 with a reach of 2.4; three
  books, 0.3 to 0.42 thick, `5a2327`, `24414f`, `6d5a34`, at (-0.55, -7.6); a cup at (3.45, -6.3); the pieces taken by the player in front of the board from (-2.9, 5.45) to the right, the
  others behind it.
- **Backdrop:** wall from 0.030, 0.021, 0.026 at the top to 0.105, 0.060, 0.040 at y = 230 CSS px. Window centred at 292, 66, half size 58 x 74, edges soft over 24 %, from 0.10, 0.19, 0.42
  to 0.52, 0.43, 0.44 towards its foot, with a dark cross. Five blurred lights. Halo of 215 CSS px around the shade, 0.95, 0.50, 0.19 at 50 %. Up and down the backdrop does not
  move with the camera; sideways it slides by 680 CSS px per radian, with two more windows around the room.
- **By day:** mood `day`, wall 0.40, 0.42, 0.44 to 0.62, 0.58, 0.52, window 0.55, 0.68, 0.85 to 1.10, 1.10, 1.05, shade in plain cloth `e9d7b8`, no halo, no blurred light (r).

### 4.2 Petit Saut, golden hour

- **Camera:** pitch 43°, convergence 0.60 between 1.6 m behind the hedgehog and 8 m before him; he is at y = 535 of 640, to raise to 470 once controls lie at the bottom. The ground
  bends from 4 m on, by 0.0062.
- **Ground:** `grass`, one row lighter than the next; paths of `earth` with two ruts of 0.09 and small stones; `water` 0.12 under the level of the paths, foam and pebbles along both
  banks. Tufts (3 to 6 blades) and flowers only on the 13 nearest rows: beyond, the grain is enough.
- **Plants:** a bush is 3 or 4 lumps of 0.24 to 0.30, with flowers or berries on three out of five. A tree is a turned trunk with 5 lumps of 0.40 to 0.62, 3 further than 9 m. A pine has 4
  skirts. Along the borders, one tree every five rows and bushes between, then two more depths of trees, so that the wood closes the picture. All go through `vary`.
- **Things:** a stone is two rough lumps with moss on top; stumps and logs show their rings; carts have planks, posts, shafts and spoked wheels; pumpkins have 8 ribs; hay is in bales with two
  strings.
- **Hedgehog:** body 0.27, about 120 spines in 9 rings laid towards the tail, dark at the root and pale at the tip; round head 0.20, two ears with a pink inside, black nose and eyes in
  `ceramic`. 5,000 triangles in one mesh: he is the only one to have that many. His nose turns by 35° at rest, so that his face shows.
- **Sky:** `ffcf8f` at y = 300 CSS px, `e59a8e` at 180, `4f6db0` at the top; sun at 62, 118, radius 20, with a glow of 65; seven flat clouds lit from below; hills at 50 to 60 m, almost lost
  in the haze. Forty grains of pollen of 2 to 5 cm, drifting by 0.15 m/s.

## 5. Motion and feedback

- **The camera arrives** in 900 ms, from 30 % further and 14° higher, ease-out. Any touch ends it at once, and counts. **It follows** a character with a damped spring of 250 ms, 1.2 m ahead
  of the way he goes. **It celebrates** a round won with one slow swing of 12° around the scene in 2.4 s, while pieces or petals fall; the end panel does not wait for it.
- **Weight.** The answer to the player starts on the next frame. What the player did not do is announced: a piece of the computer rises for 90 ms before it goes. Rise: ease-out, 90 ms.
  Carry: ease in and out over the ground, the height follows an arc of 0.35 cell above what it passes. Fall: constant acceleration, one rebound of 8 % at most. Never a linear motion.
- **Each material lands in its way:** wood rocks once by 3° in 160 ms; paper bends while carried and lies flat after 120 ms; steel never deforms, and rolls by distance / radius; soft
  things squash by 10 % in 120 ms.
- **Overlap.** Two things start 45 to 140 ms apart; a series shares 240 ms of delay at most, an opening deal 700 ms. Any touch ends them.
- **Sparks:** 4 per contact, 10 per break, 24 for the end of a level, 0.45 s, 2 to 5 CSS px, in the colour of the thing. **Trail** of a ball: 8 discs, 120 ms. **Flash:** a lamp of 0.6 for 150 ms
  at the point of a strong hit, while the thing glows by 0.3.
- **Nudge of the camera:** 3 CSS px, damped in 160 ms, for an impact caused by the player, once per second at most; never in card and board games. Never a flash of the whole screen, never
  more than three flashes in one second ([WCAG 2.3.1][flash]). No slow motion and no frozen frame: time belongs to the rules.
- **Reduced motion** ([WCAG 2.3.3][motion]): every motion of a thing shows its end; no spark, trail, nudge, bend, dust, arrival or celebration. A ball or a snake keeps moving, because that
  is the game.

## 6. Reading comes first

- A text has 12 CSS px *after* projection and 4.5:1 *after* the light of the mood. In the scene it lies on a face turned to the eye by 60° or more; otherwise `render` draws it over the scene.
  Gloss never goes on a face that carries a text.
- Status, score and controls have a quiet panel of their own, given by the shell: the scene does not have to stay calm under them. The scene keeps its points of interest inside
  `free`. (To compare with `docs/design/game-theme.html` of the theme designer, not written yet when this was.)
- Every colour that matters is doubled by a shape. Nothing important behind a thing, a hand or a control. 2D stays one tap away.

## 7. Order of work

S is under 100 lines, M 100 to 300, L 300 to 500, tests included. Lots 1 to 5 edit `renderer.ts` and `scene.ts`: one agent, in a row, each lot merged alone. After lot 4 every 3D game looks
better without a change of its own. Lots 6, 8 and 9 touch other files and can start with lot 1.

| | Lot | Size | Serves |
| --- | --- | --- | --- |
| 1 | Linear light, `Mood`, `neutral` by default, tone curve, backdrop, haze (items 1 and 7) | M | every game |
| 2 | Cast shadows and height map (items 2 and 3), `stage` | M | every game |
| 3 | Materials, noise texture, gloss, bevelled `box` (items 4 and 5) | M | every game |
| 4 | Quality levels, equal frames not drawn, `free`, canvas on the whole screen with the shell | M | every game |
| 5 | Meshes: `lathe`, `plate`, `lump`, `tube`, `join`, `vary` (item 6) | M | Échecs, gardens, pinball, scenery |
| 6 | `stage.ts`, `orbit.ts`, the change between 2D and 3D, with core and shell (section 2.4), applied to Échecs then Dames | L | boards |
| 7 | The two places: `src/gl3d/places/table.ts` (planks, lamp, books, cup, backdrop) and `garden.ts` (plants, sky) | M | every game picks one |
| 8 | Pictures: `createPictures({ count, width, height, paint(r, index) })`, painted once per language with the 2D renderer into one texture with mipmaps; `r3.picture` on a face; `r3.sheet`, a card with thickness, round corners, two pictures and a bend. Interface in [section 2.1 of the briefs](3D_GAMES.md#21-shared-kit-srcgl3dcards); built by the cards lane | L | cards, digits on tiles, pinball |
| 9 | Sparks, halos, trails, lamps (item 8), `createSparks`, `createNudge`; events and playback of the board layer moved to `src/core/` | M | every game |

[arm]: https://documentation-service.arm.com/static/6659a973876c8d213b7870b5
[neutral]: https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md
[flash]: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
[motion]: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
