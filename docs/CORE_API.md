# Core API for game lanes

Complements [GAME_CONTRACT.md](GAME_CONTRACT.md). A game may import from `src/core/`, `src/gl/` and `src/gl3d/`, never from another game.

| Need | Import |
| --- | --- |
| Contract types | `../../core/contract` |
| `randomInt`, `shuffled` on top of `ctx.random` | `../../core/random` |
| `spoken`, `language`, `locale`: the texts in the language of the page ([Texts](GAME_CONTRACT.md#texts-in-two-languages)) | `../../core/i18n` |
| `Color`, `Theme`, `Renderer` | `../../gl/types` |
| `withAlpha`, `mix` | `../../gl/color` |
| `signal`, `computed` | `@preact/signals` |
| Test helpers (test files only) | `../../core/testing` |
| `Renderer3D`, `Camera`, `SceneLook`, `MutableVec3` | `../../gl3d/types` |
| `createIsometricCamera`, `createPerspectiveCamera`, `approach` | `../../gl3d/camera` |
| `pickRay`, `eyeRay`, `pickGround`, `pickCell`, `project` | `../../gl3d/picking` |
| `createSeatedCamera`, `createBoardCamera`, `pickSquare`, `findOpenSpot`, `createOpenSpots`, `projectBadge`, `projectLabel`, `firstSides`, `followSides`, `drawBoard`, `drawTable`, `drawArc`, `pushPiece`, marks | `../../gl3d/board/board` |
| `seatColors`, `createArc`, `createHelp`, `drawGround`, `isSettled` | `../../gl3d/board/seat` |
| `createSeatedCamera`, `createBoardCamera`, `isSettled` alone, without the wooden table: for a game that is played elsewhere | `../../gl3d/board/camera` |
| `seenStep` | `../../gl3d/board/keys` |
| `createOrbit`, only for a scene that is not a board | `../../gl3d/orbit` |
| `BoardEvent`, `BoardListener` | `../../gl3d/board/events` |
| `createPlayback` | `../../gl3d/board/playback` |
| `drawCard`, `drawBody`, `pushCard`, `pushSide`, `drawMark`, `createCast`, `createPose`, only for a game of cards | `../../gl3d/cards/card` |
| `createMotion`, `cardAt`, `print`, `prints`, `drawTray` | `../../gl3d/cards/motion`, `pick`, `print`, `around` |
| `createTouch`: a finger on targets, small slides forgiven | `../../core/touch` |
| `createToy`, `drawToy`, `drawFlatToy`, and the parts `block`, `rod`, `wheel`, `ball`, `cone`, `eye`, `smile` | `../../gl3d/toys/toy` |
| `createRoomOf`: lacquers, light of the room and pieces of ivory, for each theme | `../../gl3d/toys/paints` |
| `createTableCamera`, `settingOf`, `layOn`, `drawTable`, `drawFlatPlanks`, `drawToyShadow`, `drawButton`, `drawFocus`, `drawPaper`, `drawHand` | `../../gl3d/toys/table` |
| `EVENING`, `DAY`, `GOLDEN`, `NEUTRAL`, `shade` | `../../gl3d/moods` |
| `createRecordingRenderer3D` (test files only) | `../../gl3d/testing` |

## Input

- Arrows and the physical W, A, S, D keys (Z, Q, S, D on AZERTY) send the four directions. Enter and Space send `primary`.
  Backspace, X and the right mouse button send `secondary`. Key auto-repeat is filtered out.
- Escape and P belong to the shell (pause).
- An element with `data-own-keys` keeps its keys: the panel of a narrative game moves its own focus.
- In a game with a `view`, while its scene can be shown, some inputs go to `view.turn` and never to `input`: two fingers, Shift with a
  direction, Home (base view) and V (2D or 3D). A second finger first sends `cancel` for the first one.
- One pointer at a time. `move` is also sent for a hovering mouse, without a `down` before it.
- With `meta.fingers: 2`, a second finger plays at the same time, and each event of a pointer carries `finger`, 0 or 1: the first free number
  when the finger comes down, the same until it leaves. One finger must still be enough. A `view` can then go from 3D to 2D, but never turns.
  The whole screen feels the thumbs, in 2D too, and positions beside the view are sent as they are. The box of the view stands at the foot of the
  screen, and what is drawn over it is seen up to the top: the button of the view and the messages lie there.
- With `meta.hands: 'one'`, a key pressed while a finger is down first sends `cancel` for that finger, at its last position, then the key. The game
  hears nothing more of this finger, neither `move`, `up` nor its swipe, until it is down again. A key that was held before the finger came
  down, or that is released, ends nothing. On `cancel`, a piece in hand goes back and nothing is played. What a game
  has already played on `down` stays: a card of Paires is turned, and there the declaration keeps the cursor for the arrows and stops the table that
  the finger was turning. Without `hands`, the game hears both, and has to know what a finger may still do after a key. The keys of the view are not
  concerned: they go to `view.turn`.
- The core does not follow the turns: when `turn` changes, or when the round goes to its next part, a game forgets by itself the finger that is
  still down. A finger that turns the view goes on. Against the computer, the next turn is the one of the same player: a finger that slides may show its
  aim again, as a mouse that hovers, and plays nothing until it is down again.
- A swipe is reported after its `pointer` `up`. A game that uses both taps and swipes acts on
  `up`, never on `down`, and compares the two positions to leave swipes out.
- The core consumes the touch moves that start on the canvas, so that the first tap after a fast swipe reaches its button.
- Positions can fall outside the view when the pointer leaves it during a drag.
- Before a pause, a hidden page or the end of the visit, the game receives `up` for each held action and `cancel` for the
  current pointer, at its last position. A key still held after the pause counts again only once pressed again.
- There is no `secondary` on a touch screen: draw a button of at least 44 CSS px when the game needs one.
  At 360 px wide, one logical unit is about `336 / view.width` CSS px, less when the height is the limit.

## Loop

- `update` stops while the game is paused and as soon as `outcome` is not null. The state that ended the round is
  drawn once, then again only on a resize or a theme change. Set `outcome` after the last animation, not before it.
- The status is always there for the screen readers. The eyes see it for a few seconds over the scene, when its words change; a number that
  changes in it is not a new message, and a touch on the board or on the capsule closes it or brings it back. Keep `status` under 66 characters:
  a message has two lines at most, for which the shell keeps 52 px out of the box of the game on a phone held upright.
- A game for two players in turn gives `turn`, 0 for the side that starts and 1 for the other, and `robot`, the side of the computer. The shell
  then shows who plays at the top of the screen, all the time: do not write it again in the canvas.
- A game whose round is told in steps gives `chapter`, the name of the step and its count: the capsule shows them with the score, in the place of the
  name of the game. A `status` that begins with this name is then only for the screen readers. `src/games/flipper/` is an example. When only some choices need a file, `only` names them: `parts: { option: 'mode', only: ['apprendre'] }`. The others
bring no file, `ctx.part` is then undefined, and the option stays among the usual choices, without pictures. `src/games/echecs/` is an example.
- Options arrive complete: a missing or unknown choice is replaced by its default.
- An option can carry `when: { option: 'mode', value: 'ordinateur' }`: the game page shows it only while the option `mode`
  has the value `ordinateur`. The game still receives a value for a hidden option and ignores it. The other option must
  exist and have no `when` itself.
- When WebGL2 is missing or its context is lost, the shell pauses the round and says why. A game has nothing to do.
- `text` uses one flat colour, so colour emoji show as silhouettes: draw shapes instead.
- `r.reducedMotion` tells `render` to draw the end state of an animation.

## Catalogue

A game can declare `meta.categories` and `cover`, the round shown on its picture. Both are optional: see [CATALOGUE.md](CATALOGUE.md).

## Loading

A game imports its modules statically and never loads a file by itself. `meta.weight` says whether it comes with the app or is downloaded on
demand: see [LOADING.md](LOADING.md).

What only one choice of an option needs goes to a part: `parts: { option: 'table', first: 'ile-au-tresor' }` and one file for each choice,
`parts/<value>.ts`, with a default export. `create` finds it in `ctx.part`, whose type is `unknown`: the game gives it its own. `first` is the
default of the option; it comes with the game, and the tutorial and the cover use it. In a test, `withParts(module, get)` of
`src/core/parts.ts` gives a game its parts, and `src/shell/build/modules.ts` has every game with all of them.
`src/games/flipper/` is an example.

What a game shows only once a round has begun can wait in one file, `later.ts`, with a default export: the page asks for it with the game and waits for the game alone. It has the limit of a
part, 15 kB, beside those of the game, and it is kept offline with the app from the start. `ctx.later()` gives it, or fails when there is no connection yet: ask again. The game says
itself what it does without it. `src/games/bac-endormi/later.ts` is an example. A flat view can be such a file: the game gives `view.late` and
`view.ask`, and the shell does the rest. A round that opens in 2D is held, clock included, under a notice with a button to try again, and counts for the limits only once it is free; one in 3D
goes on, and the news of the view say that 2D has not come. A request without an answer for 20 seconds counts as failed; the answer is taken if it still comes. `src/games/flipper/` is an example.

The story of a narrative game, `scenario.json`, comes in the language of the page, before the code of the game: see [NARRATIVE.md](NARRATIVE.md).

## Help and tutorial

The shell shows every help text, over the scene and against the box of the game. Do not draw small help texts in the canvas.

- `hint`, optional in `GameInstance`, is the help of the moment: "Touche une tuile voisine.", or `''` for none. It appears with the
  status and is not announced, so `status` must be enough by itself. At most 60 characters. Above 66 together with the status, it comes after it.
- `tutorial`, optional in `GameMeta`, is a list of three to six steps, as data. The shell plays them in the real game behind
  "Comment jouer". Without it, the shell shows `rules`. `src/games/aligne-4/tutorial.ts` is an example.

| Field of a step | Use |
| --- | --- |
| `text` | One sentence, 60 characters at most in French |
| `keys` | The same gesture with the keyboard, same limits, shown on a wide screen that was not touched last |
| `start` | New game: `options`, `seed` (1 by default) and `prepared`. Without it, the current game goes on |
| `target` | Rectangle outlined over the canvas, in logical units. In 3D, `target3d(target)` of the game says where this place is seen now; the outline follows it at each frame. Without it, the rectangle is the same in both views. A game made of parts can answer with the place of the part that is played, in both views |
| `action` | Completes the step when the game reports it. Without it, the player reads and presses "Suivant" |

The game receives two optional members in its context, only during a tutorial:

- `ctx.prepared` is the position to start from, as a string in a format chosen by the game. Prefer a list of moves replayed by
  `rules.ts`: the position is then always legal.
- `ctx.did?.('align')` names what the player has just achieved. Call it once the effect is visible, from the code that applies the
  rule and not from the one that reads the input, and never for a move of the computer. Names are free; unknown ones are ignored.

The next step comes 0.9 s after the action. "Suivant" is always available, "Refaire" sets the latest scene again, and
"Fermer" or Escape leaves. The tutorial has its own session without a `SessionPolicy`; a round paused behind it does not move.
One canvas serves all the steps: in a game with both views, they all keep the `vue` chosen by the player, or 2D when 3D cannot start.

Checklist for a game:

- [ ] Three to six steps, one idea and one gesture each, the goal of the game included.
- [ ] Each sentence names what to touch: the outline is not read by a screen reader.
- [ ] Each step also works when the previous ones were skipped; otherwise it has its own `start`.
- [ ] No step waits for a move of the computer or for luck: choose `options`, `seed` or `prepared`.
- [ ] One tap on the centre of `target`, or one swipe from it, completes each step that has an `action`.
- [ ] A test of the game completes the steps with the keyboard.
- [ ] Help texts drawn in the canvas moved to `hint` or to the tutorial.

`src/shell/games.test.ts` runs `checkTutorial` on every declared tutorial: lengths, targets, options, and each action in the real
game. It does not check the keyboard or the wording.

## Tests

`src/shell/games.test.ts` checks every game against the contract: metadata, each option, no `Math.random`, a stable `render`.

```ts
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import module from './index';

const game = module.create(createTestContext({ seed: 3, meta: module.meta, options: { mode: 'duo' } }));
press(game, 'primary');
tap(game, 40, 100);
advance(game, 1.5); // seconds
const r = createRecordingRenderer(module.meta.view);
game.render(r);
r.texts(); // strings drawn
r.calls;   // every drawing call
```

A test speaks French. For English, load the modules again: `vi.resetModules()`, then `(await import('../../core/i18n')).speak('en')`, then `await import('./index')`.

## Two devices, not open to players

Two people, each on their own device. Nobody plays at a distance without an account, and an adult approves the friends of a child. The accounts are not there
yet: the site has neither the button nor any of this code (`src/duo/closed.test.ts`, `src/duo/published.test.ts`).

- `src/duo/players.ts` is all that the site knows of accounts: me, my friends, ask to connect, may I play, open a round, leave. A real provider implements
  `Players`, and `src/duo/open.ts` names it. Whatever it answers late, wrong or not at all is a refusal. The right to play has an end: `keepRight` asks again long before it.
- An end that the board has not decided has the same words for everyone, and the same message between devices: the other player never learns why.
- `src/duo/game.ts` is what a game gives, from `src/games/<id>/online/index.ts`. The pages come when the button is pressed.
- `src/people/` has the three screens of the accounts, which no page opens yet. `open(root, screen)`, from `index.tsx`, fills an element with `join` (an adult signs in and ends a
  first visit), `family` (an adult looks after theirs) or `device` (a device that nobody holds shows six digits), and gives what closes it. `{ passkey: true }`, with `join`: the sign-in
  server also takes a passkey. `{ inCharge: name }`: who answers for the games, shown as plain text; absent or blank, the screens say « la personne responsable des jeux ».
  They come alone, 15 KB at most with their style (`published.test.ts`), and call `/auth` and `/api/games/v1` of this origin. `calls.ts` knows one yes for
  each call: anything else is a refusal or a failure, and nobody waits more than 8 s. Every text is in `texts.ts`. `testService.ts` is the accounts in memory, for the tests: no network.
- `src/core/net/contract.ts` is the contract with the service of the rooms, copied as it is: never edit it. A game gives its referee, a `RoomCode`, as
  `room` in `src/games/<id>/online/room.ts`, with the language only: no clock, no chance, nothing later, 8,192 bytes at most.
- `src/shell/build/rules.ts` puts these referees in one script of their own. `npm run build` does not make it.
- `src/core/net/simulator.ts` is the service on a network with its own clock, for the unit tests: delay, losses, silence, cuts, rules that start again.
- To try the pages: `npm run rooms`, then `http://127.0.0.1:4174/`. This window is the adult, the accounts and the service: keep it open, and open two people from it, side
  by side. Its buttons answer yes, no, nothing or late, withdraw a friend, cut a player. `?seed=1` always gives the same first player, `?lasts=8` a right of 8 s.
- `services/games/` is the service of the games, on line nowhere, with no dependency of its own. What it asks of others is in two small files: `accounts.ts` (who holds this
  cookie, the name of the agreement between two people, is this device still open) and `rooms.ts`. A page names the room and nothing more: the service finds the person
  from the cookie, looks at the agreement, and signs the ticket of that person's own seat, which the page never sees. A seat belongs to a person and the device where they
  asked; the device of before keeps it until the new one has come in, unless an adult detaches it.
- It looks again after each write of the accounts and every 4 seconds. A no, another agreement, a closed device or two errors in a row end the round for both with
  4000, as when a player leaves; a return gets 4003.
- Nothing that can be older than a no brings a yes or a device back. Each copy says in its own file that it is one, and a start on a copy withdraws everything. The one
  exception is the last copy of an ordinary stop: a token in the store names it by its digest, and every start uses the token up. Each change also draws a mark, kept in the
  base, then in the store: a base with another mark withdraws everything. So a hard stop on the living base withdraws
  nothing, unless it falls in the middle of a writing, between the two writings of a mark, or while the store is away: then every agreement is asked again. Nine seconds after a change that the store has not
  had, no agreement is in force until it answers; a no always applies at once.
- The store has two folders: `copies/`, which expires after seven days by a rule of the store, and `marks/`, which must never expire. The key of the service writes, reads and
  lists; it never deletes. A copy leaves two seconds after a change, one minute apart at least, and once in less than a day when nothing changes.
- **Two instances must never hold the same base**: a volume for one program, and the old one stopped before the new one starts. The start is refused while another program
  of the same machine holds the base. After any return of the volume to an older state, delete the base before the start: docs/SERVICE_GAMES.md has the commands.
- Each device has a pace of writes and a few connections, and a request has little time to arrive: `LIMITS` in `limits.ts`. Outside of a trial, no cookie leaves without
  `Secure`, `HttpOnly` and `SameSite`.
- For its operator: docs/SERVICE_GAMES.md.
- To try the service: `npm run families`, then the address that it prints, one browser profile for each person. Its people are made up, in `trial/` alone: the service refuses
  them without `--trial`, and the folder goes away once cluster-mesh has the accounts (27 December 2026).

## 3D scene

A game with a `render3d` is drawn in 3D. Its module gives the shared renderer: `scene: SceneRenderer`, from `../../gl3d/renderer`. The shell calls `render3d(r3)`, then `render(r)` over the scene, on the same canvas:
`render` draws only texts and buttons, and must not call `clear`. `src/games/petit-saut/view3d.ts` is a full example.

```ts
const camera = createIsometricCamera(meta.view, { show: { width: 8, height: 1, depth: 8 } });
const LOOK: SceneLook = { fog: { near: 60, far: 120 } };

render3d(r3) {
  r3.begin(camera, LOOK);                                          // always first
  r3.box(0, -0.1, 0, 8, 0.2, 8, r3.theme.surface, 0.05);           // centre, size, colour, corner radius
  r3.shadow(1.5, 0, 0.5, 0.9, 0.9);                                // lies on the surface at height y
  r3.push();
  r3.translate(1.5, 0.3, 0.5);
  r3.rotateY(angle);
  r3.cone(0, 0, 0, 0.3, 0.6, r3.theme.pieces[0]);
  r3.pop();
},
input(event) {
  if (event.type === 'pointer' && event.phase === 'up') {
    const cell = pickCell(camera, event.x, event.y, { columns: 8, rows: 8 }); // row * columns + column, or -1
  }
}
```

- Units are metres, right-handed, y up, forward along -z, as in WebXR. Angles are in radians, counterclockwise.
  `x`, `y`, `z` is the centre of a shape. Cylinders and cones stand along y: turn a group to lay them down.
- Shapes: `box` (rounded with a radius), `cylinder`, `cone`, `sphere`, and `shadow`, a soft blob.
  Call order does not matter. An alpha below 1 is translucent and unsorted: keep it for a highlight or a ghost piece.
- Shapes of your own: `r3.mesh(mesh, x, y, z, color)` draws a `Mesh` of `../../gl3d/shapes` with its own origin at that place.
  `lathe(profile, sides)` turns a profile of `[radius, height]` around the y axis, up one side: a stem, a cup, a lamp. `plate(outline, depth, bevel)`
  gives a thickness to a flat outline, as for the horse of Échecs. Make each mesh once, never in `render3d`: all its copies in a frame then cost
  one draw call. `createSolid` knows their exact volume, for the touch.
- Curved shapes: `tube(points, radius, sides)`, `lump(seed, detail, amount)` for rocks and bushes, and `sheet(at, columns, rows)` for sails and
  leaves, in `../../gl3d/surfaces`. They are meshes too.
- Scenery and models: `r3.still(name, bake, draw, state)` calls `draw(r)` once, with the same calls as a frame on the renderer `r` that it gives, then
  shows the result by one call, wherever the group is. `bake` comes from `../../gl3d/bake`. This is the way to 100,000 triangles that do not move, and
  to a cart of forty shapes that does. Another `state` draws it again: never for a move. **In a frame with a model, only models throw real shadows, and
  those shadows stay where they are** until a model, `look.stage` or the number `look.shadows` changes: give a `stage`, and call `shadow()` under
  what moves, which then draws everywhere. Show the scenery outside any group: its shadows are kept in maps of their own, and only those of the other
  models are drawn again. `createRecordingRenderer3D` sees every shape of a model.
- The renderer lives as long as the page of the game, through every round. Two models with one name are one model: give `look.set` a word for what the names belong
  to, such as the table and the level. Another word forgets the models and the meshes of before and frees them; the same one keeps them, so a new round makes
  nothing again. Make a mesh once for the module, not once for each round: ten rounds would leave ten of them.
- `r3.level` says what the device can afford: `high`, `medium`, `low` or `plain`. Only a scene of many triangles needs it, to draw fewer of them at the last two.
  It goes down in the frame where the lights and the size of the picture do, and goes up only before the first frame of a round, in the same view. Put it in `look.set` when the models depend on it.
- The edges of a box are cut by 3 centimetres or less, so that they catch the light. A radius rounds them, `0` keeps them sharp; very thin
  boxes and pieces of ground stay sharp by themselves.
- Triangles per shape: box 44 (12 when sharp), rounded box 108, cylinder 60, cone 30, sphere 196. Use plain boxes for small details.
- Materials: `r3.material('wood', seed)` holds for the shapes that follow in the group, down to its groups. The names and what they are for are
  in `../../gl3d/materials`. The default, `satin`, only adds a soft highlight. `seed` shifts the grain: make it from the place of the thing.
  `r3.glow(0.3)` adds light to a thing, for instance for 150 ms when it is hit.
- Light: `look.mood` is one of `EVENING`, `DAY`, `GOLDEN` or `NEUTRAL` (the default) from `../../gl3d/moods`. In `NEUTRAL` a level face in
  the light keeps the colour of the theme within 8 levels out of 255 (15 for the brightest colours, white becomes `f1f1f1`); the three
  others give deeper colours. `look.light` only turns the main light. `shade(mood, normal, color)` gives the colour on the screen, to
  measure a contrast in a test. A look without a mood stays `NEUTRAL`.
- A room: `look.follows` keeps the lights around the eye when the player turns the scene, as when a board turns on its table. `look.lamp` is
  one lamp in the scene (`at`, `color`, `reach` in metres), `look.lamps` two of them, whose numbers may change at each frame. A thing that glows by more than 0.5 throws no shadow.
- Shadows: every opaque shape casts and receives them, and corners go dark by themselves, without a line in the game. They cover what the
  camera shows, up to 48 metres; `look.stage` chooses another box, and a smaller one gives sharper shadows. Glass casts nothing.
  `shadow()` then draws nothing where the real shadows are: keep calling it for far things and for the devices without them.
- `halo(x, y, z, size, color, flat)` adds a soft disc of light, turned to the eye or lying flat: a spark, a flash, the light of a lamp in the air.
- Behind the scene: the backdrop of the mood or `look.backdrop`, else a soft gradient around `look.background` on which `text` and
  `textSecondary` stay readable. `look.fog` melts the scene into it. A backdrop can hold a `window` and up to six `lights`, out of focus, placed
  in the units of the view. Over a backdrop that is not made from the theme, write each text on a ground of its own: `drawGround` of `board/seat.ts`.
- A device that cannot run the lights draws the scene with one plain light, and the shell tells the player.
- `createIsometricCamera` keeps a box in view at any angle: made for boards. `createPerspectiveCamera` takes a distance: made
  for a character. Create the camera with the game, not in `render3d`, because picking needs it too. Both accept an `area` of the view,
  which leaves room for buttons.
- Moving a camera: `follow(x, y, z, dt)` in `update` glides, `moveTo` jumps, `turnTo(yaw, pitch)` turns around the target.
  When `r3.reducedMotion` is true, call `moveTo` with the goal in `render3d`: a camera is part of the view, not of the rules.
- `project` gives the logical position of a point of the scene, to write a label over it in `render`. Nothing hides a 2D label.
- Budget: 40 draw calls and 60,000 triangles. The shapes above use at most 13 draw calls whatever the size of the scene, and
  each different mesh adds one: count triangles and skip what is out of sight. The layer allocates nothing per frame; mix the colours of a game once per theme, not per frame.
- Whole screen: with a scene, the canvas covers the screen behind the bar and the message. The box of `meta.view` keeps its place and its
  size, and so do the texts, the buttons and the pointer. Around it the scene goes on a little, then melts into what is behind it; with `look.whole` it goes on to
  the sides of the screen, as a table does. A side
  of the `area` of a camera that lies inside the view stays sharp. A plain `rect` as wide as the view that touches its top or its bottom
  goes on to the sides of the screen. `r3.free` is what the page leaves, in the units of the view: a game may place its camera and its
  buttons there. A pointer can come from outside the view: test the bounds.
- Quality: four levels, chosen by the time that frames take and kept on the device. When frames come slowly, what counts is the work of the
  page and of the graphics card on one of them: a phone that holds 30 images per second to save its battery keeps its level. The third one has no real shadows, no corners
  and fewer pixels; it keeps the colours, the light and the backdrop. The last one has the plain colours of the shapes under a soft light. A level goes down by one
  when 30 frames, after the first 10, take more than 19 ms on average, or when 45 in a row take more than 20 ms. For the third one, both
  limits are 40 ms, so a phone that shows 30 images per second keeps its lights. A game does nothing for any of this, unless it has tens of thousands of triangles: see `r3.level`.
- Quality that comes back: it goes up only when a round begins, never during one. After a round whose last frames took less than 17.5 ms on
  average, the next one tries the level that the device had before a fall of the same day, or else the level above. A trial that fails goes
  back within a second or two (two frames, when each takes longer), and the wait grows: a trial at the next round after the first fall, after
  five more rounds after the second one, then once a day. A level that holds for three rounds clears the count. What 0.6.0 to 0.9.0 stored counts as one recent fall.
- Quality of a very slow device: in a row of frames longer than 100 ms, the first one never counts, because it builds the shaders or follows a
  pause or a hidden page. Once the next ones add up to 1.5 seconds, the level goes down by two, or straight to the last one if the frame
  that reaches this sum is longer than 250 ms. After ten such frames or fewer, the new level holds for this round only: it is kept
  for the next ones once 30 more frames have been slower than 20 ms than not. So a good device that had a bad start begins the next
  round at the level it had.
- Pictures never run late behind the game: while three frames of a scene are sent and not finished, the loop of a round updates the game and leaves the
  picture out. The time between two pictures is then what they really cost, and the quality goes down when it must. A good device has one or two on the way.
- A frame equal to the last one is not drawn: same shapes, same camera, same 2D calls. So a board at rest costs no battery, if nothing
  in it moves for nothing.
- A lost context is handled as in 2D. A `Camera` is a list of eyes, so a headset could later give two of them.
- A game with both views names the option `vue`, with the choices `2d` and `3d` labelled 2D and 3D and the default `3d`,
  and puts its scene in `view3d.ts`: every browser check then plays both, and the visual QA films both.
  When 3D cannot start, the shell creates the game again in 2D.
  With a `view` in the instance, the player changes inside the round, and a failure of 3D keeps the round: see "Turning around a board".

```ts
import { createRecordingRenderer3D } from '../../gl3d/testing';

const r3 = createRecordingRenderer3D(meta.view).record(game); // throws on a non-finite number or an open group
r3.shapes('sphere'); // position, size, colour in the world
r3.stats();          // { drawCalls, triangles, instances }
```

## Board games in 3D

`src/gl3d/board/` holds what board games share; `src/games/echecs/` is the full example, and `src/games/dames/` the one with discs. One square is one metre, and squares are
numbered `row * columns + column`.

```text
rules -> game -> BoardEvent[] -> playback -> poses -> 3D scene
                              \-> sound, 2D view, headset
```

- **Events** (`events.ts`) are plain data, made once by the game after its rules have accepted an action: `moved`, `captured`,
  `placed`, `promoted`, `turned`, `noted`, `undone`, `refused`, `ended`. They hold no time and no drawing. The game sends those of
  one action together to its `BoardListener`s, in both views: the same round gives the same events in 2D and in 3D.
- **Sounds** (`sounds.ts`): `soundsOf` makes a listener that plays one sound for each action, when its piece touches the board.
- **Words of one game** go in `noted`: `{ type: 'noted', what: 'checked', at, hops: true }` in Échecs. The shared layer never reads `what`.
- **Direction**: `turned` with `into` turns a disc over, as in Reversi; with `yaw` it pivots a piece. Several in a row overlap. A piece
  keeps its `yaw` when it moves; `yawOf`, in the third argument of `createPlayback`, gives the first one, for instance half a turn for one side.
- **Order matters**: put a `captured` before the `moved` that takes it, so that it leaves while the other piece arrives. A
  `captured` after the last `moved` leaves at the end. It tips over and rolls off the board, on the
  side with fewer pieces. Two `moved` of one piece follow each other; those of two pieces overlap.
- **Playback** (`playback.ts`) starts from the first board, then needs only events. `pieces` is what to draw now, `settled` the end of
  every animation: draw that one with reduced motion. Actions wait for each other, faster when several wait.
  A move is an arc of about half a second, longer with the distance (`travelTime`), with a small rebound. `jump` sets its height; `drawDust` shows the `dust` of a pose.
  A `promoted` starts when its move lands, and a check `hops` once the new piece shows: less than 0.9 s in all.
  Call `settle()` when the player touches the board: an animation never blocks an input. Keep `outcome` null while `busy`.
  With reduced motion, call `settle()` in `update` too, so that the clock of the game does not wait for movements nobody sees.
- **Camera**: `createSeatedCamera(view, size, { fit, back, arrives, flat, pitch, converge, tallest })` shows the board in perspective, as from a chair: 54 degrees above
  the horizon, a field of view of 40 degrees, the far edge at 0.75 of the near one, which takes the width of `fit`. For 8 columns at
  360 px, squares go from 38 x 35 CSS px in front to 29 x 22 at the back. `arrives` starts from above and sits down in 0.8 s.
  `createBoardCamera(view, size, { fit, back, flat })` looks from higher, with parallel lines: every square is 41 x 34. Échecs offers both with
  its option `camera`. `face(back)` gives the board to the other player, and `update(dt, reducedMotion)` moves the camera. Do not call `update`
  while a touch of the game is down: the finger would end on another square. Keep 44 units under `fit` for the arc.
- **Touch**: `pickSquare` sends a ray under the finger: it meets the pieces first, exactly as they are drawn, then the board, and the
  nearest useful one wins. `pieces.solidAt` gives their volume: make it once per piece with `createSolid(draw)` (`gl3d/solid.ts`), from the
  function that draws it; `liftAt` tells how high a chosen piece is held. So a head means its own piece, never a move to the square behind, and an idle piece lets the touch through. With nothing
  useful under the finger, the nearest useful square answers, up to `reach`. Leave out `pieces` while a piece is dragged.
- **Hidden squares**: from a chair, a piece 1.42 squares tall hides the middle of the square behind it, but never the head of a piece
  0.88 tall. `findOpenSpot` gives the place where a mark on an empty square stays in sight; a touch there means that square.
  A tap that chooses a piece must not also play, even when a mark shows up under the finger: see `squareHeld` in `game.ts`.
- **Light and room**: `seatColors(theme, camera, size, width)` (`seat.ts`) gives the look: the evening in the dark theme, the day in the light one,
  with the table, the lamp and the window of `places/table.ts`. Take the colours of the things from its `WOODS`, and `SIGNAL` for a square where
  something can be done. The light stays on the left of the eye; `pushPiece` throws the shadow of a piece away from it on a device without the lights.
- **Drawing**: `drawTable(r3, camera, size)` lays the table and its things under a seated board, and a bare one under the high camera. `drawBoard` takes the `rim` of the camera, and asks for the
  colour of each square, tints included. `drawDot`, `drawRing`, `drawFrame` and `drawCorners` are the marks: choose one shape per meaning, never a colour alone. `drawAlarm`
  is the red ring of a piece in danger: no red shows on both woods, so it lies between two lines of ivory; in 2D, `drawAlarmSquare` of `src/gl/wood.ts` has the same red and an edge of ivory. `pushPiece` opens the group of a pose and draws its shadow;
  draw the piece with its foot on the origin, inside a radius of 0.32, then call `pop`. A piece that lies down stays on its square.
- A badge such as "?" or "!" is drawn in `render`, over the place given by `projectBadge`: the far right corner of the square, also
  while the board turns. For the coordinates, keep the result of `firstSides`, let `followSides` change it, and write at `projectLabel`.

### Turning around a board

Both cameras are an `Orbit` (`src/gl3d/orbit.ts`): plain state, tested without a browser.

- **Input**: give each event to `camera.input(event, isFree)` first, and stop there when it returns true. The view takes a finger that starts
  where `isFree` is true, once it has moved by 8 units, and keeps it until it leaves, also outside the canvas. A shorter gesture is a tap for
  the game, however slow. `isFree` must be false on a button, on a piece that can be dragged and near a useful square.
- **View**: `shown` and `moved` are the signals of `GameView`; `turn` takes two fingers and keys; `reset` comes back; `show` changes the view.
- **Change of view**: with `flat`, the place of the 2D board, the camera rises and flattens until its squares lie exactly on it, in half a second.
  `depth` goes from 1 to 0: give `1 - depth` and `home` to `pushPiece`, and tall pieces lie down; a disc needs neither. `ink` is the opacity of the 2D drawing over the scene.
  The rules, the clock, the selection and the playback know nothing about it. A touch ends the change at once. `update` stops at
  the `outcome`: set it once `isSettled` (`seat.ts`) is true, so that the camera has reached its end. Call `endChange` when a game cannot wait.
- **Clock**: wait for the discs that turn in the scene as long as it was shown since the move, also when the player goes to 2D meanwhile.
- **Arrow keys**: `seenStep(size, yaw, across, down)` gives the step on the board for an arrow of the screen, with the yaw of the camera as it is shown now:
  the nearest of the four sides decides. On one row, left and right change sides behind the board, and exactly from the side they are those of the front.
- **Limits**: 28 to 78 degrees above the horizon, all the way around. The board keeps its corners in view at every angle.
- **Marks**: `createOpenSpots` gives `findOpenSpot` for each square and lets a mark glide while the board turns.
- **Arc**: `drawArc` draws, on the table, a handle that shows the direction. `createArc` in `seat.ts` fades it after the first turn.
- **Reduced motion**: every goal is reached in one `update`, and nothing glides.
- **Tests**: check `pickSquare` against the drawn shapes at several angles, as `src/games/dames/view3d.test.ts` does.

## Cards in 3D

`src/gl3d/cards/` holds a card of thick board with round corners, and no rule. Only the games of cards load it. The table, the room, the camera and the arc are those of the boards.

- **Card** (`card.ts`): `drawCard(r3, name, pose, draw)` shows a model in its pose. All the cards with one `name` take one call. **A card whose face nobody may know has the name of
  its back, and a blank face**, so that no angle, shadow or test of the scene gives it away: change the name when it starts to turn, and again once it has turned back.
- **Shadows** are true ones. `createCast(look)` gives the look of the frame: `add` each card, then `end`, and they are drawn again only when a card has moved. On a device without
  them, draw a disc of `shadow` under each card.
- **Print** (`print.ts`): `print` gives a `pen` with the calls of the 2D renderer, and draws flat shapes: one function draws the face in both views, and it stays sharp when a card
  comes near. `prints` gives the same shapes to keep: when many cards share a rank or a suit, draw the kept mesh on each of them with `pushCard`, `pushSide` and `r3.mesh`, and they
  take one call. A small card has fewer sides at its corners with `steps`. `word` needs the outlines of its letters: `node docs/design/fonts/outlines.mjs docs/design/fonts/gabarito-700-fr-en.woff2 "abc"`.
- **Motion** (`motion.ts`): `go(...legs)` leaves from where the card is now, in the air too, and `then` adds a part. No corner goes through the table.
- **Touch** (`pick.ts`): `cardAt` finds the card under a finger, as it is drawn: lying, tilted or in the air, and with `spot` the place on that card. `groundAt` gives the place under the finger at a height, beside the view too.
- **Around** (`around.ts`): `drawTray` is the cloth in its frame. On a wide screen, `drawAround` puts the lamp, the books, the cup and a thing of the game at the sides of the tray, as the things of `drawTable`, and
  `lookAround` moves the light of the lamp with it. A seated camera is fitted to another part of the view with `fitTo(area)`: call `seatColors` again after it.

## A game that teaches

`src/core/teacher.ts` holds the form of what a game tells a teacher, and nothing else: types, no code in the bundle. `moment()` gives the position in a form that
the game can read back, the last moves with the piece by name, whose turn it is, the step of the lesson, the sentence on the screen, the last mistake and the next idea
with the squares lit for it. `src/games/echecs/school.ts` is an example.

- **A fact, never an opinion.** Each `Fact` has a `kind` from a closed list of the game, what it is about, and its `basis`: the rules, a proof by every case, a calculation
  that can be wrong further on. The sentences are written beside, one for each kind (`stories/school.ts`): "le pion peut prendre ta tour", not "mauvais coup".
- **Nothing is given away by accident.** `lesson.told` goes from 0 to 3 with each help that the pupil asks for, and `next` never holds more than that.
- The game names and draws its own `Ref`: `{ kind: 'move', id: 'd4d8' }` in chess.
- The key changes with the state: what was prepared for another key is not said any more.
- **The lights and the text say the same.** A lesson writes its sentence over the board (`written`), and the status says it whole, with the squares that are lit.
- `chapter` shows the lesson and its step in the bar. The place where the pupil stopped stays on the device, in an entry of the game.

## Toys on a table

`src/gl3d/toys/` gives the look of a game made of wooden and lacquered toys. `src/games/bond-par-bond/` is an example.

- A toy is data: `createToy(ball('red', 0, 0.2, 0, 0.4), rod('brass', 0, 0.6, 0, 0.05, 0.8))`. `drawToy` gives it volumes, `drawFlatToy` draws the same
  one from the front in the 2D view. Move, turn or squash the group around it.
- `createTableCamera` puts the origin of the table at a place of the screen, with so many logical units for one metre there.
- Lay the touch areas out in logical units, once for both views. `layOn(camera, rect, height)` tells where such a rectangle lies on the
  table: a thing drawn there is under the finger. Call it when the game is created.
- `settingOf(camera, width, top, back)` says where the table is: give it to `createRoomOf`, for the light of the house (`room.look`), and to `drawTable`, which
  goes on to the sides and to the foot of any screen, with the lamp, the books and the cup behind the toys. The lacquers stay the same in the evening: the light changes.
- `drawToy` gives each part its material (`MATTER`). `drawButton` is a piece of ivory, or of brass with `tone: 'main'`, in the colours of the page; `dim` lays it flat.
- `room.ink` on `room.paper` keeps 7:1 in both themes. The front of a thing is away from the light: write on a white one that glows a little (`r3.glow(0.35)`), or on `drawPaper`. `drawHand` shows a gesture to a child who cannot read.

## Browser check

On each pull request, `e2e/games.spec.ts` plays the changed games and one witness in Chromium, by touch at 360 x 640 and by keyboard
on desktop: generic inputs, pause, resume, exit, light and dark. A change of shared files plays every game. Every game is also played after each merge
and before a release. A game needs nothing for that. CI keeps the screenshots, and the longest main-thread task of each test is in the summary of the run.
`e2e/loading.spec.ts` checks the loading and the cut connection.
A game with an option `vue` is played in its default view, then in the other one.

The same job reports texts that are hidden, cramped, too small, too pale or already shown by the shell. To see them over your game, add
`?debug=ergo` to the address, before the `#`: see [ERGONOMICS.md](ERGONOMICS.md).

A game can add `src/games/<id>/play.e2e.ts`, which plays a full round to its end. It default-exports a `PlayFullRound`, described in
`e2e/play.ts`; `src/games/aligne-4/play.e2e.ts` is an example, and `src/games/sudoku/play.e2e.ts` one that knows the round from its seed. The seed of a test comes from its name, so a run always gets the same
rounds; `E2E_SEED=<number>` tries others. A script ends its round in 60 seconds at most; past 20 seconds, `checks.json` beside it says how long it lasts ([VISUAL_QA.md](VISUAL_QA.md#duration)).
When it has to wait for the game, it limits the time of play and not of the clock, with `e2e/pace.ts`: a slow runner slows the game down. For a game that waits for the player, `answers` limits each answer and never the whole round, whose time is then the one of the runner: the page itself notes each touch and each status with its time. When the touch has to come during a short moment, `standstill` makes the page hold the time of the game there until the script has given it. The script still reads the status or picks moves that work for any seed.
To repeat moves until the end, use `untilEnd`. `tap` and `swipe` only ever touch the canvas: they throw when the round has ended or when something else is there. Time is real:
a slow runner gives fewer inputs to a moving game.

The same run films a round of each game and measures how it plays: see [VISUAL_QA.md](VISUAL_QA.md). Export `byKeyboard` from `play.e2e.ts`, next to the
default export, to show that a round can also be finished with the keyboard.

No script presses the buttons of the view of a board: a touch that would fall on one is stopped, and the generic keys leave out `VIEW_KEYS`. Only `pressView`
of the driver does it, in `e2e/view.spec.ts`, which turns the board of chess, brings it back, then goes to 2D and back to 3D inside one round.
