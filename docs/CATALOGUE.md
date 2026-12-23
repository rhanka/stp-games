# Catalogue

The code is in `src/shell/catalogue/`. `Shelf.tsx` is the list on the first page, `GameIntro.tsx` the picture and the pin button
on the page of a game.

## Pictures

Each game draws its own picture: `cover.ts` creates a seeded round, plays a few inputs, then `painter.ts` renders that state with the
shared renderer and copies a square of it into the page.

```ts
const module: GameModule = {
  meta: { /* ... */ categories: ['reflexion'] },
  create,
  cover: {
    seed: 3,
    options: { mode: 'duo' },
    area: { x: 0, y: 80, size: 360 }, // logical units, inside `meta.view`
    play({ press, tap, wait }) {
      tap(100, 200);
      wait(0.8); // seconds
      press('primary');
    },
  },
};
```

Everything is optional. Without a `cover`, a few generic inputs are played and the largest centred square is shown. If they end the
round or make the game fail, the start of the round is shown instead.
Advice: show the board rather than the score or the buttons, choose an area that reads at 104 CSS px, and keep `play` to a few seconds
of game time. Avoid options where the computer thinks. `src/shell/games.test.ts` checks that the picture is always the same.
A game with both views is always shown in 2D, whatever its default: `cover.ts` sets the option `vue` to `2d`.

One WebGL context, outside the page and without a depth buffer, draws all of them. A picture is drawn when its card is less than half a screen away; a frame starts no
other picture once 8 ms are spent. It is drawn again when the theme changes. Its box has a fixed size and a quiet background, which stays if WebGL2 is missing.

### Why not pictures produced in CI

| | Drawn by the game (chosen) | Produced in CI |
| --- | --- | --- |
| Theme, light and dark | Follows the device | Two files per game, wrong after a theme update until the next run |
| After a change of the game | Always right | Stale until regenerated, and a commit or a build step to maintain |
| Download | Nothing: the game code is already loaded | Two images per game, about a hundred files for fifty games |
| Sharpness | Drawn for the screen | One size, or several files |
| Cost on the device | Playing takes 1 to 5 ms per game on a workstation; drawing on a phone is not measured yet | Image decoding only |
| Without WebGL2 | Placeholder, and the games do not work either | Still shown |

CI pictures would become the better choice if games were loaded only when opened: the catalogue would then no longer have their code.

## Categories

`src/core/categories.ts` holds the list. A game declares `meta.categories`; "À deux" comes from `meta.players` and is never declared.
A game without any category is labelled "Autres", on its card, in the search and when the list is sorted by category. Otherwise it
appears under each of its categories.

`existingGames.ts` holds the categories, the educational tags, the energy and the pictures of the games written before these fields. New games do not go there, and what a
game declares wins over that file. After a change of the layout of one of these games, check its picture there too.

## Educational games

A game that teaches while playing declares `meta.educational: true`, with one sentence of reason in a comment. A game without the tag
is not educational. The tag is shown with an icon and a word on the card and on the page of the game, "Jeux éducatifs" keeps only
these games, and the search finds them by the word. What the tag changes for the player is in [LEARNING_MODE.md](LEARNING_MODE.md).

## Energy

`meta.energy` says how lively a game is, for the [time limits](TIME_LIMITS.md) of the parents. It is not shown in the catalogue. Declare it, with
one sentence of reason in a comment.

## Offline

Nothing to add for the catalogue: pictures are drawn by the code of the games, and the service worker stores every file of the build,
including the script of each game and the styles.

## Pins, sort and search

- Pinned games come first, whatever the sort, and are not repeated below. Their order changes with two buttons per game, in a list opened
  by "Changer l’ordre": the same gesture by touch, mouse, keyboard and screen reader. There is no drag and drop.
- The search ignores accents, case and punctuation. Every word must be found in the title, summary, learning or categories.
  The search and the filter are never stored.
- The sort "Mes notes" puts the games with the most stars of the player first, then the games not rated, by name. The stars come from
  the [ratings](RATINGS.md), which the catalogue only reads.

## What is kept on the device

One `localStorage` entry, `stp-games.catalogue`: `{ version: 1, pinned, sort, played }`. `played` holds the start of the last round of each
game, no score. A damaged field falls back to its default, and an entry of another version is ignored. Without storage, choices last for the
visit. "Effacer mes choix", at the end of the catalogue, removes the entry. The [ratings](RATINGS.md) have an entry of
their own, which it leaves, and so does the choice of [2D or 3D](GAME_CONTRACT.md) of each game.
