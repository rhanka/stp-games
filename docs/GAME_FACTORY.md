# Game factory

How one builder makes ten good games of one family in a row. The games are in [BACKLOG.md](BACKLOG.md). The rules every game follows stay in [GAME_CONTRACT.md](GAME_CONTRACT.md),
[3D_GAMES.md](3D_GAMES.md), [ERGONOMICS.md](ERGONOMICS.md) and [VISUAL_QA.md](VISUAL_QA.md): this page only says what is shared, in which order it is made, and what refuses a game.

## The idea

**A family has one engine, and a game is what the engine cannot guess.** For a patience: where the piles are, which card goes on which, when it is won. The rest is written once: the drawing in 2D and
in 3D, the touch, the keys, undo, the hint, the sounds, the save, the tutorial that is checked, the proof of each deal.

- The engine is in `src/<engine>/`, beside `src/games/`: a game may not import another game, but it may import an engine. The first of the kind is `src/narrative/`, on its branch.
- A game stays a directory `src/games/<id>/` that is found by itself. Its `index.ts` gives its data to the engine: `patienceGame({ meta, rules, layout, texts, deals })`.
- An engine never tests which game is playing. When a game needs more, the engine gets a new *option that any game may use*, or the game writes its own function.
- An engine is made **with its first two games**, never alone, and the two are chosen as different as the family allows. What only one of them uses stays in that game.
- The games that exist before their engine move to it only when they have to be changed for another reason.

## The line, step by step

One builder keeps one family, and takes these steps for each game. The next one starts when the last one is committed.

| Step | What is made | What closes it |
| --- | --- | --- |
| 1. Rules | `rules.ts`: pure functions and data | Tests of each rule, each refusal, the end |
| 2. Automatic player | The solver of the family runs on the rules | It ends 200 deals or all the levels; it gives the list of the deals kept, by difficulty |
| 3. Measures | One table: length, choices, share of deals that can be won | [The quality floor](#the-quality-floor). A game refused here has cost no picture |
| 4. Layout | Places of the pieces in one flat plan, for both views | Sizes of touch and text, by the tests of the family |
| 5. Texts | `texts.ts`, in French and in English | `bothLanguages.test.ts`, then a person who reads both |
| 6. Tutorial | Three to six steps on a prepared deal | `checkTutorial` plays it |
| 7. Pictures | Five sizes, two views, day and evening, empty, full and final states | Looked at by the builder, then by somebody who did not make the game |
| 8. Box | The picture of the shelf, from the scene of the game | Known among the others at the size of a phone |
| 9. Full round | `play.e2e.ts`: a round from the first touch to the result | Runs in the browser within its limit |

**Steps 1 to 3 come first on purpose.** The rules and the solver need no browser and no lock, so ten games can be tried and three refused before anything is drawn.

### Data first

| Family | A game is mostly | And in code |
| --- | --- | --- |
| Card patiences | Places of the piles, deals kept | What a pile takes, what may leave it |
| Sliding, pushing and tipping | Levels as text, one letter for one tile | What one move does |
| Logic grids | Seeds or levels, signs, colours | The rules of a line, a zone or a neighbour |
| Learning games | Exercises by age, with the usual mistakes | The gesture when it is new |
| Escapes | Scenes, objects, clues | Nothing |

### Automatic player

- **With one answer or one goal**: a solver in the engine. It proves that the deal can be finished, gives the shortest way it found, and is also the hint in the game, a slice of time per frame.
- **Against the computer**: the computer plays itself. Each level must beat the one below in at least 65 rounds of 100, and the first player may not win more than 60 of 100 at the highest level.
- **Skill games**: a player with a delay of 250 ms and an error of aim. The slow one must last long enough to enjoy the game, the exact one must be able to finish.
- **Learning games**: a player who knows, one who guesses, and one who always makes the same mistake. The one who guesses must not pass, and the third must meet the help written for this mistake.

What a solver measures is not what a person feels: a deal that takes the solver long is not always hard for a player. The three levels are *unverified* until rounds of real players say so.

### One search for the computer

Three searches exist: Aligne 4, Reversi and Grand damier; the chess has a fourth that can stop and go on. **To write once, in `src/core/search.ts`**, by the builder of the boards:
`moves`, `after`, `score` and `key` given by the game; deeper and deeper until the time is over; a slice per frame, never more than 6 ms; the same answer for the same seed. The levels are the same three
for every game: 1 looks at one move and is wrong one time in four, 2 looks at its move and the answer, 3 takes all its time. Hidden cards need another one, which deals the unknown cards many
times and never reads the real ones.

### Pictures at five sizes

`npm run visual` films a round at 390 x 844, 1280 x 800 and 360 x 640. **To add: 844 x 390** (a phone on its side) **and 768 x 1024** (a tablet), as still pictures only: a film of each would double the longest check.
One sheet per game shows five sizes in two views, so that a person judges ten games in a few minutes. The checks of size, overlap and cut text come from `src/ergo`, without a person.

### Box

The boxes of today are paintings, 8 kB at most for each light, and all of them together may weigh 280 kB for one light. With 26 boxes the evening ones weigh 245 kB: **four more fit at the largest size, about
seven at the usual one**. So the next games have no painting. Their box is drawn by the game: `cover.box` in the contract, a few solid things in
the light of the painted boxes, under 1 kB ([GAME_CONTRACT.md](GAME_CONTRACT.md), "The box of a game"). The drawings are split by shelf, and `npm run boxes` shows them beside painted ones. Nothing has to be listed anywhere.
For every builder: write `cover.box(kit)` in `index.ts`, one large subject in a few blocks, balls and turned shapes; without it, the 2D view of the game lies on a table as a board, which is right for a draft only.

## What exists, what must be written

| Part | Exists | To write |
| --- | --- | --- |
| `src/core` | Contract, loop, input, seeds, sounds, test context, tutorial that is checked, limits of time | Four seats (two at most today); the shared search |
| `src/gl3d` | Renderer, cameras, shadows, cards (`cards/`), board with seat, marks and replay (`board/`), toys and table for the learning games (`toys/`) | A kit of tiles, walls and small figures; solid bodies that rest on each other |
| `src/shell` | Catalogue, page of a game, pause, results, help, both languages, choice of 2D or 3D | A shelf that takes 200 games: search, filters, what is new |
| `src/ergo`, `e2e/visual` | Measures of touch, text and overlap; films at three sizes; duration of a round | Two sizes; the sheet per game; the table of measures |
| Design system | Colours and tokens of its themes are used | A theme for games is only a proposal: nothing to wait for |
| cluster-mesh | Contracts, with a runtime for one instance | Nothing here can be used by a game played alone. Rooms for playing far away need a broker and a route |
| sentropic | Packages for accounts, comments and events | The accounts of the games are designed, not built. No family below needs them |
| engram | A data model, an ontology of the interactions, principles for engines, on their branches | The link between a measured mistake and the next exercise, for the learning families |

## The quality floor

A game is refused, or goes back to its rules, when one line is not kept. "Now" is what a test or a tool measures today; "to write" is a check that a person makes meanwhile.

| Measure | Refused when | Checked |
| --- | --- | --- |
| It can be finished | One deal or level offered has no proof of an end | Now, in the tests of the family |
| It resists | A player who takes the first legal move wins more than 1 round in 3 | Now, by the family |
| There are choices | Fewer than 2 useful moves on average, or more than half of the moves are forced | Now, by the family |
| It lasts | The usual round is under 90 seconds, except for a game that starts again at once | Moves now; seconds when somebody plays |
| It ends | The usual round is over twice the length written in the backlog | The same |
| It is not another one | Nobody can say in one sentence what must be learnt again | By a person, against the backlog |
| It can be read | A sign or a letter that matters under 14 px, on a page 360 px wide | Now, `npm run ergonomics` |
| It can be touched | A target under 44 px, or under 24 px with help such as a drag that finds the nearest place | Now, `npm run ergonomics` |
| It does not need colours | Two things differ by colour only | To write: the sheet in greys |
| It is understood | Somebody new cannot make a good move 20 seconds after the tutorial | By a person |
| It is never a dead end | No undo, no hint, or a position that is lost and does not say so | Now, by the family |
| It is right | An answer wrong in a language, a fact without its source | By a person who did not write it |
| It is light | 40 kB for the game with its engine, 40 draw calls, 60,000 triangles | Now |
| It is somebody's | One of its five pictures could be taken for another game of the family | By a person who did not make it |

The last line is the one a factory forgets. Each game of a family changes its **table, its light and one thing that moves** besides its rules. The same cards on the same cloth ten times is a poor shelf.

## What each family costs

Sizes are in lines of source, without tests, with the games that exist as the measure: a card or board game of today is 1,100 to 2,700 lines, the first Solitaire 2,744. "A game" is a usual S once the engine is
there. Weights are what one game loads, compressed. All of this is an **estimate** except where the proof below gives a figure.

| Family | Engine | A game | Weight | What may go wrong |
| --- | --- | --- | --- | --- |
| Card patiences | 1,500 | 200-350 | 30-35 kB | Ten columns do not fit in 360 px; games that look alike |
| Sliding, pushing and tipping | 1,500 | 150-300, and 40 levels | 20-25 kB | Levels proved but dull: length is not interest |
| Logic grids | 1,400 | 200-350 | 18-25 kB | Making a grid is slow on a phone: made beforehand, kept as seeds |
| Lines and networks | 1,100 | 200-300 | 18-25 kB | The finger hides the line |
| Boards, two families | 1,500, with the search | 250-400 | 22-30 kB | A computer too strong at level 1, or slow on an old phone |
| Hands of cards and tricks | 2,200 | 300-600 | 35-40 kB | Four seats missing; a computer that seems to cheat |
| Dice and races | 900 | 200-300 | 22-28 kB | Luck without choice; four seats |
| Matching and falling pieces | 1,000 | 200-350 | 20-25 kB | Looks like a known game: names and pieces are ours |
| Learning: numbers | 500, the toys exist | 300-450 | 22-30 kB | A quiz with a coat of paint: the gesture must be the idea |
| Learning: reading, and the world | 700 | 300, and content | 20-40 kB | Content read by nobody; voices not recorded; English is another content, not a translation |
| Words | 700 | 200, and content | 20-60 kB | The licence and the weight of a dictionary |
| Memory and attention | 500 | 200-300 | 18-25 kB | Too short, or too alike |
| Mazes, chases and exploring | 1,300 | 300-500 | 22-35 kB | Camera in a corridor |
| Crossing, running and duels | 2,500 | 600-3,000 | 40-80 kB | The most expensive to finish: they live by their feel |
| Balls, bricks and aim | 900, the ball of the pinball helps | 300-500 | 25-35 kB | Aim under the finger; one more pass for the feel |
| Flight, pinball, waves | 600 | 300-1,500 | 25-40 kB | The same |
| Balance and stacking | 2,000 | 300-600 | 30-40 kB | **Bodies that shake.** Prove a pile of ten at rest for a minute before any game |
| Shapes and construction | 1,000 | 300-900 | 22-35 kB | Turning in 3D with one finger |
| Music and rhythm | 700 | 200-400 | 18-25 kB | The delay of wireless headsets; who does not hear |
| Escapes and stories | Written, on a branch | 1,500-3,000 of scenario | 40 kB and parts | Weeks of writing and reading, not of code |
| Small worlds | 1,200 | 500-1,200 | 30-40 kB | No goal |

## What stops at two hundred

| Limit | Today | Where it breaks | What to do before |
| --- | --- | --- | --- |
| Core of the page, 130 kB | 120.8 kB | About 0.28 kB for each game in the lists and cards: **near 60 games** | Load the texts of the cards by shelf |
| Painted boxes, 280 kB a light | 249.8 kB in the evening | Closed: no box is painted any more | Done: boxes drawn by the games, 1 kB each, in files of 15 kB by shelf |
| All games once, 540 kB | Not measured with this list | With the first two families | Count by family: an engine is loaded once. The limit is a decision, not a figure to raise |
| Offline at the first visit | Every small game | About 3.5 MB at 200 games | Keep the games played and one shelf chosen |
| Checks in the CI | One run plays every game when a shared file changes | 28 to 39 minutes at 200 games | A change of an engine plays its family only |
| One machine for many builders | One lock for tests, one for the browser | From three builders | Steps 1 to 6 need no lock; one sheet of pictures for several games in one turn |
| Reading by a person | About ten pictures a game | 159 games | The sheet per game, and the refusals by measure first |

## First three families

Chosen for good games per hour and for variety: one to sit down with, one to touch, one to think. All three have a goal that a solver can prove, need one seat, no dictionary, no voice and no
painting. The boards against the computer and the ski are with other builders; the next one after these three is *Learning: numbers*, whose toys exist.

They can be built side by side: they share no file but `sameTitles.ts`.

### Brief: card patiences

**Goal.** Ten patiences, each with its own way to think. Branch from the last version, `src/patience/`, then `src/games/<id>/`.

- **Engine.** A state is a list of piles of cards. A game gives `deal(random)`, `takes(state, pile, index)`, `accepts(state, cards, from, to)`, `isWon(state)` and the place of each pile; it may give what the
  stock does, and what happens after a move. The engine gives the legal moves, the solver, hint, undo, end by itself when all is open, touch, drag, keys, both views, sounds and save.
- **Reuse.** `src/gl3d/cards` for the cards; the drawing, letters and touch of Solitaire, copied and made general. Solitaire stays as it is: it weighs 39.9 kB of its 40.
- **Measures.** A card is at least 47 px wide on a page of 360; one deal in three levels, by the effort of the solver; no deal without a proof.
- **Look.** Each game has its table: a garden bench for the cells, sand for the pyramid, grass for the hills. Same cards, so that they are read at once.
- **Order.** Quatre cases libres, La pyramide de treize (the proof), Les collines, Voisins de palier, Les quatre escaliers, La toile de cartes, Cinq fois cinq, Le grand déménagement, Combler les trous,
  L’accordéon. *La toile de cartes* and *Combler les trous* come late: ten columns and rows of thirteen ask for a narrow card, to be judged in pictures before their rules are finished.
- **Risk.** A hint that searches for long: slices of 4 ms, and the known answer of the deal as long as the player has not left it.

### Brief: sliding, pushing and tipping

**Goal.** Ten games of one gesture: a swipe, or a key. `src/tiles/`, then `src/games/<id>/`.

- **Engine.** A level is a text, one letter for one tile. A game gives `moves(state)`, `after(state, move)`, `isDone(state)` and what each letter looks like. The engine reads levels, searches the shortest answer
  breadth first, keeps the position, undoes without end, starts again, says "this can no longer be solved" when it is proved, and shows both views.
- **Levels.** 40 for each game, in four chapters. Made by a generator, kept by measures (shortest answer from 4 to 40 moves, at least one false way for each three moves, no level that is another one turned), then
  played by a person: **the first ten are made by hand**, since they teach.
- **3D.** One kit: ground, wall, crate, target, figure that walks. The board is a diorama on a table, seen from the south at 50 to 55°, never turning by itself.
- **Order.** Les caisses au quai, Le dernier pion, Le bloc qui roule, Sur la glace, La barque coincée, Taquin, Bonne nuit la maison, Les bocaux de sable, Les jumeaux, Le monde à l’envers.
- **Measures.** A tile is at least 40 px; the shortest answer is found in the tests in less than 2 seconds for each level; a wrong push is said at once when it is in a corner.
- **Risk.** Ours, not theirs: no level is copied from anywhere, even a famous one. The generator is the proof of it.

### Brief: logic grids

**Goal.** Ten grids with one answer, found by thinking and never by guessing. `src/grids/`, then `src/games/<id>/`.

- **Engine.** Cells, zones and lines with a small number of values. A game gives its rules as small deductions ("this line has all its cats"), each with its name and its sentence. The engine uses them for all: solve,
  prove that the answer is unique, measure (which deduction is the hardest one needed), and *explain* the hint, instead of giving the cell.
- **Content.** Seeds by level, found beforehand, checked in the tests. A grid that needs a guess is refused. Tableau caché also needs 120 pictures of our own, drawn in code by hand.
- **Touch.** One touch turns the value, a slide paints a line, a long press marks "not here". Two sizes of grid at most on a phone: 10 cells across is 34 px a cell, with a drag that follows the line.
- **Look.** A garden seen from above for the cats, roofs for the views, shells on sand for the code: the pieces stand in 3D, the 2D is a clean sheet with the same signs.
- **Order.** Tableau caché, Un chat par jardin, Le code des coquillages, Les toits en vue, Sucré salé, Les bassins, Une cabane par arbre, Les veilleuses, Enclos à calcul, Îles et rivière.
- **Risk.** Ten sheets that look the same. Each has its own thing that grows, lights up or fills when a part is right.

## The proof

Not measured yet: the engine of the patiences and its first two games. This part gets the real times.
