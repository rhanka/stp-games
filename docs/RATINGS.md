# Ratings

The player can give 1 to 5 stars to a game, with a comment of up to 500 characters. Nothing is sent. The code is in
`src/shell/ratings/`.

## Where

- **Page of a game** (`GameRating.tsx`): the section "Ma note", to give, read, change or delete the rating. It asks nothing.
- **End panel of a round** (`RatingInvitation.tsx`): one line, "Noter ce jeu" or "Non merci". It is shown once per game and per
  visit, for a game that is not rated. It never comes back after "Non merci", nor after a rating was deleted. It takes no focus. Like
  the whole end panel, it answers no press for its first 0.4 s, nor when the dialog closes, because a finger may still be playing: see
  `src/shell/settle.ts`. The editor opens in a dialog, only when asked.
- **Catalogue**: the stars of the player on the card, and the sort "Mes notes". The comment is not shown there.

A change or a deletion can be undone until the next change, here or in another tab, or until the player leaves the page. An undo has
no time limit.

The invitation comes after the minutes that an educational round brought. The tutorial and the page without minutes never show it, nor
does a round that starts again in 2D: only an ended round does.

## What is kept on the device

One `localStorage` entry, `stp-games.ratings`:

```json
{ "version": 1, "ratings": { "serpent": { "stars": 4, "comment": "..." } }, "dismissed": ["reversi"] }
```

- `dismissed` lists the games that must not invite again.
- The comment is plain text, trimmed, with its line breaks. Its length is counted as `maxlength` does: most emoji count for two.
- A damaged rating is left out and the others stay. An unreadable entry counts as empty, and the next change replaces it.
- An entry of a later version is never overwritten: changes then last for the visit.
- When the storage is denied or full, a rating lasts for the visit and the screen says that it will be lost. A change made in another
  tab does not erase it, unless it is about the same game. The next change writes it too, if there is room again.
- Each change starts from what the device holds, so two tabs can rate two games. For the same game, the last write wins.

There is one rating per game and per browser. Anyone who uses the device can read, change or delete it, and it disappears with the
data of the site: the editor says so, and asks to write no personal information. "Effacer mes choix", in the catalogue, does not delete
the ratings, and says so.

## For a later release

`RatingStore` has four functions: `list`, `get`, `put` and `remove`. A deliberate "send" only needs `get`, and adds its own button.
What only the device knows (`kept`, `dismiss`, `receive`) is in `DeviceRatings`.

## Texts and tests

`texts.ts` holds every text in French and in English; the shell shows French for now. `src/shell/testPage.ts` is a minimal page that
runs the screens of the shell in the unit tests, without layout or style. `e2e/ratings.spec.ts` checks the rest in a browser.
