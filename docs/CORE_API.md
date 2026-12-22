# Core API for game lanes

Complements [GAME_CONTRACT.md](GAME_CONTRACT.md). A game may import from `src/core/` and `src/gl/`, never from another game.

| Need | Import |
| --- | --- |
| Contract types | `../../core/contract` |
| `randomInt`, `shuffled` on top of `ctx.random` | `../../core/random` |
| `Color`, `Theme`, `Renderer` | `../../gl/types` |
| `formats`, `Translated`, `Text` | `../../core/i18n` |
| `withAlpha`, `mix` | `../../gl/color` |
| `signal`, `computed` | `@preact/signals` |
| Test helpers (test files only) | `../../core/testing` |

## Input

- Arrows and the physical W, A, S, D keys (Z, Q, S, D on AZERTY) send the four directions. Enter and Space send `primary`.
  Backspace, X and the right mouse button send `secondary`. Key auto-repeat is filtered out.
- Escape and P belong to the shell (pause).
- One pointer at a time. `move` is also sent for a hovering mouse, without a `down` before it.
- A swipe is reported after its `pointer` `up`. A game that uses both taps and swipes acts on
  `up`, never on `down`, and compares the two positions to leave swipes out.
- Positions can fall outside the view when the pointer leaves it during a drag.
- Before a pause, a hidden page or the end of the visit, the game receives `up` for each held action and `cancel` for the
  current pointer, at its last position. A key still held after the pause counts again only once pressed again.
- There is no `secondary` on a touch screen: draw a button of at least 44 CSS px when the game needs one.
  At 360 px wide, one logical unit is about `336 / view.width` CSS px, less when the height is the limit.

## Loop

- `update` stops while the game is paused and as soon as `outcome` is not null. The state that ended the round is
  drawn once, then again only on a resize or a theme change. Set `outcome` after the last animation, not before it.
- The status area has a constant height: three lines at 360 px, two from 640 px. Keep `status` within 38 characters in both
  languages: it then fits on one line at 360 px.
- Options arrive complete: a missing or unknown choice is replaced by its default.
- An option can carry `when: { option: 'mode', value: 'ordinateur' }`: the game page shows it only while the option `mode`
  has the value `ordinateur`. The game still receives a value for a hidden option and ignores it. The other option must
  exist and have no `when` itself.
- When WebGL2 is missing or its context is lost, the shell pauses the round and says why. A game has nothing to do.
- `text` uses one flat colour, so colour emoji show as silhouettes: draw shapes instead.
- `r.reducedMotion` tells `render` to draw the end state of an animation.

## French and English

The language can change while a round is paused, and the round goes on. So a game never stores a sentence: it stores *what to say*,
a function of its texts, and everything it shows follows `ctx.language` at once.

```ts
// texts.ts
import { formats, type Translated } from '../../core/i18n';

const fr = {
  start: 'Placez la première pièce.',
  gain: (points: number) => `Bravo : +${formats.fr.count(points, { one: 'point', other: 'points' })}.`,
};
export type Texts = typeof fr;
export const texts: Translated<Texts> = {
  fr,
  en: {
    start: 'Place the first piece.',
    gain: (points) => `Well done: +${formats.en.count(points, { one: 'point', other: 'points' })}.`,
  },
};

// index.ts
const say = signal((t: Texts) => t.start);
const status = computed(() => say.value(texts[ctx.language.value]));
say.value = (t) => t.gain(gained);                 // `gained` must not change afterwards: use a constant, not the state
r.text(texts[ctx.language.value].start, 180, 20, 15, r.theme.text);    // in render
outcome.value = { result: 'won', message: texts[ctx.language.value].won }; // the language cannot change once the round has ended
```

- Metadata holds both languages in place: `title: { fr: 'Briques du jardin', en: 'Garden Bricks' }`, and the same for `summary`,
  `learning`, each rule, each option label and each choice label. The game stays entirely in French until all of them are translated.
- `formats.fr` and `formats.en` come from `Intl`: `number`, `count` (a number and the noun that agrees with it) and `date`. French
  says "0 point", English "0 points": never write the rule by hand.
- Write numbers with `number` or `count` as soon as they can reach 1,000.
- In a test, `createTestContext({ language: 'en' })` gives the English version; pass a `signal` to change the language during the round.

### Migrate a game

`src/games/serpent/`, `briques/` and `cascade/` are examples.

- [ ] Move every text of the round to `texts.ts`, exported as `texts: Translated<Texts>`. Put the statuses under the key `status`.
- [ ] Give each function that chooses between fixed sentences the type `: string`; without it, TypeScript asks for the French words.
- [ ] Replace `status` by a `computed`, as above. `rules.ts` returns facts (`'ball-lost'`), never sentences.
- [ ] Pass `texts[ctx.language.value]` to the drawing code. Nothing drawn or announced is kept in one language.
- [ ] Write the metadata as `{ fr, en }`, last: this is what declares the game bilingual, and turns the check on.
- [ ] Write English that a child would say, not a word for word translation. Say "you". Name keys and gestures as the French does.
- [ ] Keep each status within 38 characters in both languages, and test the longest case of each status built by a function.
- [ ] Check the width of the canvas labels: English is often shorter, but not always.
- [ ] Choose an English title that is not a brand. The `id` stays the same.
- [ ] Keep the French of the existing tests. Read a text of the metadata through `localize(module.meta, 'fr')`.

`src/shell/languages.test.ts` checks each translated game: both languages complete, statuses within 38 characters, status and canvas
that follow the language, labels inside the view, no French left in the English. It hears only what short random rounds reach, and
knows common French words only, so read the English again. It also lists the games still to migrate, without failing:
`npx vitest run src/shell/languages.test.ts --reporter=default`.

The texts of the shell are in `src/shell/texts.ts`, read with `t()`. A test refuses words written directly in a component.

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

## Browser check

On each pull request, `e2e/games.spec.ts` plays every game of the built site in Chromium, by touch at 360 x 640 and by keyboard
on desktop: generic inputs, pause, resume, exit, light and dark. A game needs nothing for that. CI keeps the screenshots, and
the longest main-thread task of each test is in the summary of the run.

A game can add `src/games/<id>/play.e2e.ts`, which plays a full round to its end. It default-exports a `PlayFullRound`, described in
`e2e/play.ts`; `src/games/aligne-4/play.e2e.ts` is an example. Rounds are seeded at random, so the script reads the status or
picks moves that work for any seed.
