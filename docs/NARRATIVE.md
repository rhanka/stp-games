# Narrative games: one engine

`src/narrative/` plays escape games, investigations and stories. A title is a data file, its *scenario*, plus the drawings of its scenes. No title has rules of its own.

| File | Holds |
| --- | --- |
| `format.ts` | the types of a scenario |
| `rules.ts` | what is true, what can be done, one action, the saved position |
| `moves.ts` | from the gestures of a scenario to those of the page |
| `clock.ts` | the price of a mistake, the ranks, the result |
| `check.ts` | the proof that a scenario can be finished, and that its length is the one announced |
| `texts.ts` | the sentences of the engine, in both languages |
| `game.ts` | `narrativeGame`: a scenario and its pictures become a game |
| `Panel.tsx`, `narrative.css` | the texts and the plain controls, over the picture or under it |
| `gestures/`, `parts.tsx` | one file for each gesture and each control of a question, and what they share with the panel |
| `picture.ts`, `paint.ts` | what a title draws, and shared tools: skies, water, planks, lights |

The kind `adventure` is in the format and in the proof of the scenario. Its rooms and the proof of its walk are not written yet.

## The idea

1. A scenario is a set of **scenes**. A scene is a place in an escape game or an investigation, a page in a story.
2. A scene offers **steps**. A step is anything the player does: look, take, talk, choose, use an object, answer a question.
3. Doing a step makes **facts** true: an object is in the bag, a clue is in the notebook, the story remembers a choice.
4. A fact never becomes false. It can open a way; it can never close one.
5. The game ends when the player enters a scene that is an **ending**.
6. Two answers can exclude each other: steps with the same `choice`. This is the only thing that closes something. What tells the answers apart may then change what is told
   or shown, and **opens nothing**.

Rules 4 and 6 are what keeps children safe from dead ends, and what makes the proof short. A choice still matters: it leads to another page or
leaves a fact that later pages read.

## Format

A scenario is one JSON file. Every text for the player holds both languages, as in `src/core/i18n.ts`. Plain summary; `src/narrative/format.ts` is the reference.

```ts
type Text = { fr: string; en: string };

/** Everything in the list must be true. A group asks for some of its facts only. */
type Condition = (string | { count: number; of: string[] })[];

interface Scenario {
  format: 1;
  id: string;                    // equals the directory of the game
  version: number;               // raised when the steps change; a saved position names it
  kind: 'escape' | 'investigation' | 'story' | 'adventure'; // the look of the page and the limits of the check, never the rules
  title: Text;
  goal: Text;                    // one sentence that stays on screen
  age: number;                   // from this age
  minutes: number;               // the length announced
  players: 1 | '1-2';
  credit?: Text;                 // for an adaptation: the source text, its author and why it may be used
  roles?: { id: string; name: Text; text: Text }[];
  people?: { id: string; name: Text; text: Text; says?: Paragraph[] }[]; // `says`: once nothing new is left to say, the last one that holds; the first has no condition
  quests?: { id: string; name: Text; text: Text; start?: Condition; done: Condition }[]; // computed from facts. The first one that is open is shown at the top
  chapters: { id: string; title: Text; roam?: true }[];
  start: string;                 // a scene
  facts: Record<string, Fact>;
  bag?: Step[];                  // steps done inside the bag: put two objects together
  scenes: Scene[];
  play?: Staging;                // clock, gestures, break: see "The part play"
}

interface Fact {
  type: 'thing' | 'clue' | 'memory'; // in the bag, in the notebook, or shown nowhere
  name?: Text; text?: Text;      // required, except for a memory
  by?: string;                   // the person who says it: the clue is a testimony
  role?: string;                 // private: only this role sees it
  until?: string;                // a clue only: once this is true, it is crossed out in the notebook, and still known
  sound?: string;                // a clue only: key of a sound to listen to. The text says the same: ears are never required
  decor?: true;                  // there to be looked at: no step needs it
}

interface Scene {
  id: string;
  chapter: string;
  name?: Text;                   // required for a place and for an ending
  role?: string;                 // who sees it when two players have a screen each
  needs?: Condition;             // a place of a roam chapter that opens later
  room?: string; hints?: [Text, Text, Text]; closed?: Record<string, Text>; // adventure
  picture?: string; alt?: Text;  // key of a drawing, and what it shows, in words
  text: Paragraph[];
  gives?: string[];              // facts, true on arrival
  steps?: Step[];
  ending?: 'success' | 'other';
}

/** Negative conditions exist here only: they change what is told, never what can be done. */
interface Paragraph extends Text { when?: Condition; unless?: Condition; by?: string; air?: string }

interface Step {
  id: string;
  label: Text;                   // the name of the spot, or the words of the choice
  needs?: Condition;
  locked?: Text;                 // shown while `needs` does not hold; without it, the step is hidden
  air?: string; still?: Text;    // done only under this weather, and what is said under the others: see "The weathers"
  with?: string;                 // said to this person, wherever this person stands
  choice?: string;               // the steps with this name are answers to one question: doing one hides the others
  uses?: string[];               // things to bring from the bag; two or more for a step of the bag. With `with`: a present, not a puzzle
  ask?: Question;
  reply?: Paragraph[];           // told once it is done; by default, the texts of what it gives
  gives?: string[];              // facts
  to?: string;                   // goes to this scene, and does not come back
  wrong?: Text;                  // answers a wrong object or a wrong answer
  hints?: [Text, Text, Text];    // what is needed, a nudge, the solution and its reason
  sign?: Sign;                   // two screens: the word to tell the other player
}

/** A row of slots to fill with options. Every puzzle with an answer is one of these. */
interface Question {
  look: 'dials' | 'pick' | 'order' | 'beats' | 'sentence' | 'plan';
  text: Text;                    // for a sentence, `{who}` marks the slot `who`
  slots: { id: string; label?: Text; options?: string[] }[];
  options?: string[];            // for the slots that have none of their own
  words?: Record<string, Text>;  // names of the options that are not ids of the scenario
  once?: true;                   // an option serves in one slot only
  answer: Record<string, string>;
  also?: Record<string, string>[]; // other answers that are just as right
  from: string[];                // the clues that lead to the answer
  rules?: Rule[];                // what each clue says about it
}

interface Rule {
  clues: string[];               // of `from`: what one has to know to see this
  text: Text;                    // said to a player who holds these clues and answers against them
  is?: Record<string, string>;   // this slot holds this option
  not?: Record<string, string[]>; // this slot holds none of these
  before?: [string, string];     // this option comes before that one
  next?: [string, string];       // this option comes just before that one
}
```

All ids live in one space. **The id of a step becomes true when it is done, the id of a scene when it is entered**, so a condition can
name them directly. A `memory` is only needed when several steps lead to the same fact. The scenario files use plain spaces and typographic
quotes (`’`, `« »`, `“ ”`). The page itself puts the French no-break spaces, so that nobody has to type them.

A step of the first escape game, with its question (shortened):

```json
{
  "id": "cadenas",
  "label": { "fr": "Le cadenas", "en": "The padlock" },
  "needs": ["bache"],
  "ask": {
    "look": "dials",
    "text": { "fr": "Le cadenas a trois molettes : un canard, un nénuphar, une marche…", "en": "The padlock has three dials: a duck, a water lily, a step…" },
    "slots": [{ "id": "nb-canards" }, { "id": "nb-nenuphars" }, { "id": "nb-marches" }],
    "options": ["1", "2", "3", "4", "5", "6"],
    "answer": { "nb-canards": "4", "nb-nenuphars": "3", "nb-marches": "5" },
    "from": ["vu-canards", "vu-nenuphars", "vu-marches"],
    "rules": [{
      "clues": ["vu-canards"],
      "is": { "nb-canards": "4" },
      "text": { "fr": "Le canard grince. Et celui qui se cache, l’as-tu compté ?", "en": "The duck dial creaks. Did you count the one that is hiding?" }
    }]
  }
}
```

### Where the player can go

- In a chapter marked `roam`, the scenes are places. The player goes from one to any other whose `needs` hold, as often as wanted.
- In any other chapter, a scene is a page. It is left by a step with `to`.
- A step with `to` is the only thing that cannot be undone in play. The check proves that nothing needed is left behind.
- An ending is a page: it is never a place, and it has no step.
- A step of the `bag` has no place: it is open wherever the player is.
- In an adventure, the player goes from place to place on foot. The scenario says which places are open, the rooms say how to get there.

### Six looks, one question

| Look | The player | Used for |
| --- | --- | --- |
| `dials` | turns one dial per slot | a number, a row of shapes |
| `pick` | touches one option | a person, a pair, a weight |
| `order` | puts options in a row | a timeline, a stack |
| `beats` | repeats a sequence, heard and seen | a rhythm, a path |
| `sentence` | fills the gaps of a sentence | a hypothesis: who, where, why |
| `plan` | puts options on named places | who was where |

A lock takes several slots, options of its own for each slot, and other right answers in `also`. An option that is a fact is offered only once the player
knows it, so the list of options never tells what remains to be found.

### Two levels

A step can have `easy`, with its own `ask`, `hints` or `wrong`, and a fact its own `text`: they take the place of the usual ones when the player chooses the easy level. The page of the
game then offers « Niveau », « Moyen » by default. The places and the steps are the same at both levels, so that a saved round reads either. `check` proves the two stories, and starts what
it says of the second one with `easy level:`.

A step with `hard: true` is not in the easy story, nor is anything that only it gives: the conditions, texts and quests that name it do without it. So a long story can have a
shorter way for the younger players. A saved round keeps its level, and a picture reads it in `see.easy`. `easy` can also replace `gives` and `reply`, a `Move` of the kind
`shadow` has `easy.stage`, and `clock.easy` has the `penalty` and the `hint` of that level. The title gives `shorter` of `shorter.ts`: the others do not carry it.

### The part `play`

What the screen adds to the texts. The proof of the way does not depend on it.

```ts
interface Staging {
  format: 1;
  clock?: {
    start: 'countdown' | 'none';  // the first choice on the page of the game; the other one stays beside it
    minutes: number;
    stops?: string[];             // `scene:<id>`: time does not count there
    penalty: { answer: number; object: number; pair: number };
    hint: [number, number, number];
    most?: number;                // of one step, hints included
    end?: { inTime: Text; over: Text }; // one sentence for the end, instead of a rank
  };
  page?: string[];                // places left by their own step only, and not entered again; or the first page of the end, whose texts then come later
  rest?: { scene: string; text: Text }; // a good moment for a break
  moves?: Record<string, Move>;   // what the hand does, by step
  benches?: Record<string, BenchThing[]>; // things under a lamp, by place: see "The bench"
}
```

A `Move` has a `kind`, and members for the page. `gesture`, `parts`, `sees` and `hears` are notes for the people who draw and build: the build drops them.

| `kind` | Played by the page today | With |
| --- | --- | --- |
| `combine` | one thing of the bag, then another, or a place of the picture | the step itself |
| `set` | a wheel, a crank or a key turned with the finger | `right: { turns }`, 1 to 6 |
| `set` and `code` with `right: 'answer'` | the slots of the question: see "Six looks" | the step itself |
| the same, `control: 'discs'` | round discs that a finger turns, the chosen picture under a mark | an icon for each option |
| the same, `control: 'taps'` | handles, a quarter of a turn from shut to open; a level shows what is left once every clue is known | an icon for each slot, `weighs` |
| `look` | a picture on the whole sheet | `picture`, `alt` |
| `move` | a light over a dark picture, until each thing has been seen | `picture`, `alt`, `finds`: `x` and `y` from 0 to 100, and a name |
| `move`, `how: 'reach'` | a thing that hangs, led by the finger to its place | the same, one find, and `from` |
| `move`, `how: 'throw'` | a thing pulled back like a sling, then let go; a miss is free and shows the whole way | the same |
| `shadow` | things and a lamp to move until their shadow fills an outline: `src/shadows/`, whose stages the title gives with `shadowsOf(stages)`, as `shadow` in `gestures.ts` or as `walls` in `laterGestures.ts` | `stage`, `easy.stage`, and `waits` for one of `walls` |
| `listen` | a sequence, heard and shown | `notes`: `long`, `short`, `low`, `middle`, `high`, `rest`; `watch` for a light, without a sound |

A title names the gestures and the controls that its story needs in its own `gestures.ts`, one import for each: a game never loads those of another. `checkPictures` compares the list with the
story. A new gesture is a file of `src/narrative/gestures/`: a component for a sheet, or a `Playing` (`parts.tsx`) for what is done in the picture itself.

A move without these members is played with the plain control: one button. So a scenario can name a gesture that is not drawn yet. Each gesture works with a finger and with the
keyboard, and has no price. After a thing is brought, only a mechanism to turn.

Two steps can share one place of a picture, the same object in `spots`: the last one that is open is shown.

### The bench

`play.benches` turns a place into a bench: a few things lie under a lamp, and the player turns them, opens them and puts a part of one on another. What the hand does there is **not a new
mechanism: each part is a step of the place**, with its `needs`, its `uses` and its hints. So the proof, the clock, the bag, the help and the saved rounds know nothing of 3D.

A thing says what is seen on its five faces (front, right side, back, left side, top) in words that follow the facts, and `on` says on which face each step is. A step with `until` leaves
the face once it is done and that other step too: a screw, a cover. Without it, it stays to be read again. A step never leaves before it is done, even when the part that it is on is taken away first, so nothing can be missed. The places of one face are moved
apart on the screen until 44 px separate them, with a line to the part.

A title gives the shapes: `bench: benchOf({ place: look })` in laterGestures.ts, one file of things for each chapter: they come after the game, and a round has nothing left to load. `BenchLook` (src/bench/bench.ts) has the size of
each thing, the point where each step is touched, and `places`, the state of the parts read from the facts. When 3D does not start, src/bench/flat.ts draws the same things as still pictures.
The words and the buttons are enough to play. Arrows turn the thing when it has the keyboard.

### The weathers

`play.airs` names facts of the type `memory` that the player can open in the whole house, one at a time, as often as wanted. A step with `air` is done only while that one is open, and says `still` under
the others; a paragraph with `air` is told only then. The open one is in the saved position.

Nothing is closed by it. A weather that the player has is never lost, and to change it is free, so **to own one is to reach all that it shows**: the proof reads `air` as one more thing in `needs`, and keeps
its form. A step may wait for one weather only: two could never be open together.

The page has a row of buttons for the weathers that the player has, and a picture reads the open one in `see.air`. The look `trace` joins
the options of a question in one line, from point to point (`at`); `overlay` slides and turns a sheet over another, drawn by the title itself; `move` with `how: 'wipe'` rubs until each of `finds` is seen. A story whose pictures are not all here has `draft: true` in its metadata: it opens by its address only.

## What is loaded

The page loads a story in one language. The first file holds the engine, the first pictures and the story; it stays under the 40 kB of a small game. All the rest is
asked for while the round goes, kept offline with the app, and has the limit of a part, 15 kB for each file.

- `src/games/<id>/later.ts` exports by default pictures that the round can do without for a moment. The texts say all that they show.
- `src/games/<id>/laterGestures.ts`, beside it and with `hasMoreGestures`, exports by default the gestures and the controls of the places further on. The first question that needs one
  waits for it, with the clock stopped. When they cannot come, a question has the plain control, a search is told in words, and any other gesture is not counted as
  done: the page says that the round is kept, and asks for the file again on a button. A gesture that
  is in no file of the title, once they have all come, is told in words with a way on: else nobody could finish. A picture that could not come has the button that asks again.
- What a picture has in writing is in the language of the page, as its text says it: a test reads the strokes with `src/narrative/testingLetters.ts`.
- With `play.page`, the build cuts the story at the step that leads to the first page (`cutStory` in `src/shell/build/stories.ts`). The texts that nobody can read
  before that step are in a second file. If it is not there in time, the round and its clock wait, and the page says so.
- `play.after` names steps of the same use, without a page: some way into the story, so that the file has come long before. The hints and the question of a named
  step stay in the first file, with the notebook and the help. `src/narrative/cut.test.ts` plays every story, and refuses a text that could be met before its file.

## The clock

The owner decided it on 23 December 2026: an escape game lasts from 15 to 90 minutes, with a clock and penalties. It applies to the kinds `escape` and
`investigation`. A story has no clock.

- The player chooses on the page of the game: with the clock, whose length is written on the choice, or without. `clock.start` gives the first choice. From
  age 13 it is `countdown`.
- The clock counts down from `clock.minutes`. It stops with the round: pause, hidden page, closed page. At zero **nothing is lost**: it counts up, and the time over counts in the result.
- `penalty` has the price of a wrong answer, of a thing that does not fit a step, and of two things that do not go together; `hint` that of each rung, the first one usually free. A step
  never costs more than `most`: one bad puzzle does not ruin an evening. A price is
  written before the player pays it, and the minutes are shown when they are added. Once a step has reached `most`, no price is written any more.
- **The same mistake counts once.** A touch that tries nothing, a locked step, a part of the right things and an answer while a clue is missing cost nothing.
- **To try everything is never the short way.** With the clock, a new wrong answer that costs no minute makes the player wait 20 seconds before the next one: past `most`, or from
  the fourth one while a clue is missing. The button says how long, and the clock runs. The wait and the
  answers already tried are in the saved position. The 216 ways to set a padlock would take more than an hour.
- At the end: time, penalties, hints and a rank. Comet: within 60 % of the length, without a paid hint. Compass: within the length. Lantern: within one and a half
  times. Anchor: everybody else who finished. A scenario with `clock.end` says its own sentence instead. The best result stays on the device.
- Without the clock, the game is the same and nothing costs anything.
- Without `play.clock`, a scenario has the prices of its age: an answer costs 1 minute, the hints 0-1-2, a step 4 at most below 13; 2, 0-1-3 and 8 from 13. A title of the site gives its own.

**The length is proven too.** `check` measures the shortest way, with only the steps that the ending needs, and a slow and normal one: everything is read and done, with one
mistake for two puzzles. Both must fit the length announced, and the slow one must fill at least half of it. The reading speeds are design values: no player has been timed.

## Rules of play

- **State.** The ids of the steps done and of the places entered, in order, and the current scene; the hints opened, the seconds and the different mistakes. Everything else
  is computed from them: what is true, the bag, the notebook, the quests, the open steps, the penalties.
- **A wrong answer teaches something.** The engine looks for the first rule that the answer breaks and whose clues are all known, and says
  the text of this rule: the player learns which clue to read again. Without one, it says `wrong`.
- **"You have everything."** Next to a question, the engine says whether all the clues of `from` are known. Nobody works on a puzzle
  with a part missing. With two screens, it adds that the other player holds a part, when a clue belongs to the other role.
- **Hints.** Three rungs per step: what is needed, a nudge, the solution with its reason. They are always within reach, never pushed.
  The last rung asks for a confirmation. A general "What can I do now?" names one open step.
- **Nothing is lost.** No answer, no time and no hint can stop a round, and nothing has to be unlocked.
- **Spent things leave the bag** by themselves, once every step that uses them is done. What is still in the bag may still serve.

## The proof

`src/narrative/check.ts` refuses a scenario that breaks one of these. `src/narrative/check.test.ts` runs it on every `src/games/*/scenario.json`.

| Proven | How |
| --- | --- |
| **It can be finished.** | Do every possible step, again and again, using an answer only when the clues of `from` are known. A success ending must be reached. |
| **It has no dead end.** | See below. |
| **Every answer is unique**, when the question has `rules`. | Try every way to fill the slots. Exactly the declared answers must pass. |
| **Everything serves.** | Every scene, step, fact and ending can be reached, every quest ends. A fact that nothing reads is reported, unless it is `decor`. |
| **No answer of a `choice` closes a way.** | An id that one answer gives and another does not may appear in no condition that opens something. One exception: a group with `count: 1` that each answer satisfies. |
| **No page is empty or too long**, whatever the player did before. | For each scene, try every set of the facts that its paragraphs read, and keep those that a player can really hold. |
| **Choices differ.** | Two choices of a page may not lead to the same page and leave the same facts. |
| **Both languages are complete,** each text is short enough for the age, each picture has its words, each puzzle its three hints. | Reading the file. |

**Why there is no dead end.** Facts are never lost, conditions are never negative and no way depends on the answer to a `choice`, so doing more never closes
anything. A player can only be stuck after a step with `to`, by having left something behind. The check looks for that player:

1. For each scene, take the player who did everything before coming in, and find a smallest set of things from before with which this
   player still finishes.
2. For each of these things, play again with a player who **refuses** it. Can this player still come in, even by answering at random?
3. If so, this player must be able to finish, without any luck. Go back to 1 with that player, who may miss another thing.

When nobody new can come in, nobody can be stuck. This is a proof and not a sample. The tests compare it with a machine that plays every order of every step on 3,000
small random scenarios, some of them with answers that exclude each other. A first version, which looked only at the players who know the least, was refuted by that
comparison: a player who knows a little more can enter a place that the other never sees.

If a rule ever took a fact away, or gave a step a negative condition, this reasoning would fall and the check would have to try every order of
play. Do not add one. "The cake is no longer there" is written as two facts, `cake-given` and `cake-kept`, one for each choice.

**What the check cannot tell**: whether a puzzle is fair, whether a drawing shows what the text says, whether a clue can be read in two
ways, whether the story is good. Only people who play can. It also gives numbers for the author: length of the
rounds, longest page, puzzles open at the same time.

## Save, resume, go back

- The shell saves after **each** step, not at the end: the page may close, or the family may stop the round. A saved position is a string:
  the version, the list of ids, the scene, the hint rungs opened, the role. A step done on the word of the other player is marked.
- To resume, the engine replays the list, and leaves out what the scenario refuses. A text that cannot be read, or that names another `version`, starts the story again: the
  player keeps the clock that was chosen, and the page says what happened. So raise `version` only when steps or answers change, never for a sentence.
- A round started again forgets the former position at once.
- In a story, "Previous page" removes the last step and replays. It is always allowed: a finger kept between two pages.
- One position per title in the first version. It is removed at the ending.
- What must outlive a round is a second string, `progress`: here, the best result.

## Two players

`players: '1-2'` and two `roles` are in the format and in the proof. The page does not separate the roles yet: two players share one screen and see everything.

## What is attached to a scenario

The scenario never holds a coordinate, a colour or a file name. It holds keys.

| What | Where | Without it |
| --- | --- | --- |
| **Text** | in the scenario, shown by the page as real text: it can be enlarged, selected and read by a screen reader | the check refuses it |
| **Picture**, 2D | `pictures.ts` of the title: a function per key, drawn with the shared renderer. It asks which facts are true, so a mended thing looks mended | the page shows its text only |
| **Spots** | the same entry gives the touch area of each step, in units of a view of 360 x 240, inside `SAFE`. On a wide screen the button of the step is there, with its name; on an upright one the buttons are under the picture | the step is a button beside the others |
| **Icon** | `icons` of the title: the path of a 24 x 24 drawing, for a thing or an option | its name only |
| **Sound** | `sound` on a clue is in the format. The page does not play it yet; the gestures use the effects of the shell | the text of the clue, which is mandatory |

```ts
interface Picture {
  draw(r: Renderer, see: Seen): void;
  spots?: Record<string, Rect>;                  // by step, in reading order
}
interface Seen { has(id: string): boolean; time: number } // seconds since the scene opened; 60 with reduced motion
```

**A title** is a directory of `src/games/`: `scenario.json`, `pictures.ts`, `gestures.ts`, and an `index.ts` that calls `narrativeGame`. The line `import scenario from './scenario.json' with { type: 'json' };`
is read by the build: the page then loads the story in one language, before the code of the game (`src/shell/build/stories.ts`, `src/shell/games.ts`). Both languages are kept offline and count in
the weight of the game.

**Languages.** The state holds ids, never a sentence, so a saved position is resumed in either language.

## Size of a page

A page is read on a phone of 360 x 640; a longer one scrolls under its picture. The check applies these limits to the longer language.

| From age | Words per page | Words per paragraph | Words per choice | Choices per page |
| --- | --- | --- | --- | --- |
| 6 or less | 60 | 30 | 10 | 2 or 3 |
| 7 | 60 | 30 | 10 | 2 to 4 |
| 9 | 90 | 45 | 12 | 2 to 5 |
| 13 | 180 | 90 | 16 | 2 to 6 |

They are design values, not norms.

## Left out on purpose

- **Chance.** No die and no draw. A random event would need every one of its results to lead to an ending; the format has room for it later.
- **Counters** such as strength or gold. `{ count, of }` covers "at least three friends".
- **Free text**, in play and between players.
- **Carrying facts from one title to the next.** Only the parts of one title recall something, and for decoration.
- **Taking a thing away.** A thing leaves the bag when nothing needs it any more, never because the story takes it.
