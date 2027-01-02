# Ages

Every game says for which ages it is, and one touch on the first page puts the games of an age first. It is a help to find a game: no birth date is asked, nothing
is checked, and no game is ever closed. Only a game that says `notFor` an age leaves the first page of that age; the search still finds it. The bands are in `src/core/ages.ts`.

| Band | On the page | Who |
| --- | --- | --- |
| `3-6` | 3-6 | Does not read yet. An adult says the rule once |
| `7-10` | 7-10 | Reads short sentences, counts to 100 |
| `11-14` | Ados | Wants a real challenge, and no picture for small children |
| `15` | 15+ | The same, and adults |

## The table

For the owner to correct: each line is one line `ages` in `src/games/<id>/look.ts`. Five ages are stated by the scenario of the game. The others are judged on the
rules, the texts, the options and the tone; none is measured with players. The last column says what is missing. "Level to begin with" is in the order of the bands:
advice for whoever chooses, except that Par les cornes selects Tranquille when the 7–10 band opens its chooser.

| Game | Ages | Level to begin with | Why | To go further |
| --- | --- | --- | --- | --- |
| À sa place ! | 7-10 | Des détails | Sentences to read and understand | 11-14: longer texts, another place than a child's room |
| Aligne 4 | 7 and up | Facile, Moyen, Difficile | One rule, a plan of two or three moves, neutral look | |
| Avis de beau temps | 10 and up | | Stated by its scenario: an escape game of about 60 minutes, much to read | |
| Bond par bond | 3-10 | Jusqu’à 10, Jusqu’à 20 | Counting on from a number, little to read | Nothing: its subject ends at 10 years |
| Avant la pluie | 4-10 | Petits nuages, Gros nuages, Grand vent | One gesture, no reading: the voice and the pictures say it. An easy round is won 2 times in 3 by taking any toy, always by looking at the cloud that shakes (computed, no child seen) | 11-14: "Grand vent" is hard enough, the look is for small children |
| Briques du jardin | 3-10 | Raquette: Large, then Classique | One gesture, no reading, six patterns of flowers | 11-14: a faster ball, more levels, a look without a garden |
| Cascade | 7 and up | Calme, Progressif, Progressif | Turning pieces under time, neutral look | |
| Démineur | 7 and up | Facile, Moyen, Difficile | Pure deduction. The hedgehogs are hardly seen | |
| Dix par boîte | 7-10 | Jusqu’à 50 | Tens and units, a subject of the first school years | Nothing: its subject ends there |
| Échecs | 7 and up | Facile, Moyen, Difficile | Many rules, no time limit, neutral look | |
| Écris, et hop ! | 3-10 | Image et mot, Image seule | Building words from syllables, from 5 or 6 years | Nothing: its subject ends there |
| Flipper des histoires | 7 and up | Facile, Moyen, Difficile | Two short texts at a time, aim and timing, stories of all ages | |
| Par les cornes | 7 and up | Tranquille, Vif, Féroce | A race against four other riders with jumps and tricks. The 7–10 shelf places it alongside the snowball ski game | |
| Gomme brûlée | 7 and up | Rapide, Très rapide, Folle | Slides to time against rivals. The words are short, the tone is not one for small children | |
| Grand damier | 7 and up | Facile, Moyen, Difficile | Captures to calculate, neutral look | |
| Jardin des nombres | 7-10 | Addition jusqu’à 20 | Mental sums, short tables | 11-14: larger numbers, a look without flowers |
| La balance du marché | 7-14 | Facile, Moyen | Sums up to 18, then a difference, then fruits weighed against other fruits: a first step to equations | 15: larger numbers, a look without fruits |
| La corde à sauter | 7-10 | Tranquille, Qui change, Pressée | One gesture in time, and no failure. The easy rope never changes its pace: 3-6 only once children have been seen with it | Nothing: its subject ends there |
| La cueillette | 7-10 | Niveau 1 | Orders to read, few moves left | 11-14: the levels are hard enough, the orchard is not for them |
| La gare a du retard | 13 and up | | Stated by its scenario: about 90 minutes, false leads, elimination | |
| La nuit des lampions | 7-14 | Courte and Facile, Difficile | Signs to read, quick moves; "Difficile" and "Sans fin" are hard | 15: another hero, other enemies |
| La station muette | 13 and up | | Stated by its scenario: about 40 minutes for its first chapter, objects to examine and codes to work out | |
| Labyrinthe de lucioles | 7 and up | Facile | Four hunters with their own habits, three lives. From 11 years on, the look « Forêt de nuit » is proposed: a drone, an owl, a stag beetle, a bat and a snake | |
| Les nénuphars | 7 and up | Facile, Moyen, Difficile | One rule: hop, then sink a pad. Then a plan: keeping room, and guessing where the other one goes. Three rules to read, no time limit; a round lasts about 20 turns | 3-6: a player who often sinks a pad at random wins 1 easy round in 4 |
| La pyramide de treize | 7 and up | Facile, Moyen, Difficile | Sums up to 13, with the jack for 11 and the queen for 12; then the choice of the right pair | |
| Le bac endormi | 7-10 | | Its scenario states 7: about 25 minutes, one or two players. The tone of a story for children | 11-14: Avis de beau temps |
| Le bloc qui roule | 7 and up | The first levels | One rule, then a plan. The path goes from easy to hard | |
| Le code des coquillages | 7 and up | Facile, Moyen, Difficile | Deduction from answers; the rules are long to read | |
| Le dernier pion | 7 and up | The first levels | One gesture, then thinking backwards | |
| Le moulin | 7 and up | Facile, Moyen, Difficile | Three in a row, then a plan for two threats; six rules to read, no time limit | |
| Le mot mystère | 7 and up | Words of 8-10 ans, 11 ans et plus, Adultes | Spelling, with a clue to read. From 11 years the flower has no face, and the words are neutral | A look without a flower |
| Le renard et les oies | 7 and up | Facile, Moyen, Difficile | One gesture for each side, then a plan: closing ranks, or finding the gap. Seven rules to read, no time limit. An easy round lasts 30 to 50 turns | |
| Le remorqueur des comètes | 7-14 | Facile, Moyen | Thrust and drift to control, a sober look of space | 15: another tone in the texts |
| Le théâtre des ombres | 7-14 | | Stated by its scenario, from 7: about 45 minutes, five walls of shadows to fill. The easy level is shorter, and no hint or mistake costs a minute there | 15: a plot with more false leads |
| Les bassins | 7 and up | Facile, Moyen, Difficile | Counting and deduction, on 5 × 5 to 7 × 7 | |
| Les bulles du lagon | 7-10 | Facile | Angles, many rules, no time limit | 11-14: "Difficile" is hard enough. Other characters |
| Les caisses au quai | 7 and up | The first levels | Two crates at first, answers of 37 pushes at the end | |
| Les toits en vue | 7 and up | Facile, Moyen, Difficile | Taking the place of somebody else, on 4 × 4 at first | |
| La nuit des huit bras | 7 and up | Brise, Grand vent, Tempête | One rule at a time on the first screen, a sign before each danger, a tone of storm and not of nursery. A robot with a reaction of 0.4 s finishes the first screen at "Brise" (computed, no child seen) | |
| Paires | 3-10 | 12 cartes, 16 cartes | Memory, one word on each card | 11-14: more cards, cards that look alike |
| Petit Saut | 3-10 | Calme, Vif | One gesture, no reading needed | 11-14: another hero and another world. The first candidate for a look |
| Poudre d’escampette | 3–10 | Facile, Moyen | Ski alone and stay ahead of a snowball, with little to read | |
| Quart de tour | 7 and up | Facile (4 turns), Moyen (9), Difficile (25) | A help that says what comes next, and lessons | |
| Reversi | 7 and up | Facile, Moyen, Difficile | One rule, a long plan, neutral look | |
| Serpent | 3 and up | Lente and open edges, Moyenne, Rapide | No reading, speed makes the level, sober grid | Records to beat |
| Solitaire | 7 and up | One card and always won, one card, three cards | Numbers in order, patience | |
| Sudoku | 3 and up | 4 × 4 with shapes, 6 × 6, 9 × 9 Facile, 9 × 9 Moyen | The size makes the level | |
| Sur la glace | 7-14 | The first levels | A path to follow with the eyes, short rules | 15: another tone than a penguin going home |
| Tableau caché | 7 and up | Facile, Moyen, Difficile | Two lists of numbers to cross | |
| Tuiles jumelles | 3 and up | Nid, Escargot, Volcan, Montagne; pictures, then families | Finding the same picture, then a plan over 144 tiles | |
| Un chat par jardin | 7 and up | Facile, Moyen, Difficile | Elimination, one place after the other | |

The bands are wide: 3 and up on Sudoku and Tuiles jumelles means from about 4 or 5 years, with somebody beside the child.

## The order of a shelf

`src/core/ageOrder.ts` holds the order of the games on a shelf once. It sets the "Ados" order and puts the two ski games next to each other at the start of "7-10". It comes from the subject, the pace and the tone of each game, and is not measured with players.
A new game that is not in it comes after those that are, by name: it never disappears. An age without an order has its games by name, those whose box looks right first.

The search opened by "Tout voir" goes on in the same order, under a word of its own among the sorts, "Notre choix": "Nom" stays alphabetical. The pinned games stand before the others there, as with any sort.

One rule decides for both, `orderedAge` in `src/shell/catalogue/organise.ts`. A visit begins in our order when the sort kept on the device is by name, chosen or not; any other kept sort stays, on the shelf
and in the search. Then the last word is the player's, until the end of the visit: "Notre choix" writes nothing and leaves the kept sort as it is, any other sort is kept as before.

## In a game

```ts
ages: ['7-10', '11-14', '15'],   // side by side, from the youngest: the box shows one range
from: 13,                        // only when the game starts at another age than its first band, as a story written for thirteen and over
```

`looksFor: ['11-14']` says that its box also looks right for that age: it then stands among the first ones on the shelf of that age and on those of the categories. The new games stay in the order of their arrival, and the pinned ones in the order of the player. It has to be one of its `ages`.

`notFor` takes a game off the first page for the chosen age, unless the family has pinned it. Search, direct links and the games kept on the device can still reach it. On the first page, "3-6" shows Poudre d’escampette, "7-10" shows both ski games, and "Ados" and "15+" show Par les cornes. "Tous" shows both. Flipper des histoires also sits out of the "3-6" first page.

`src/shell/build/looks.test.ts` refuses a game without `ages`, and names all of them at once. `from` lies inside the first band, so that whoever has this age finds the game there: a story from 10 is
in `7-10`, and its box says "10+". The age of a story has to be the one of its scenario.

## In the catalogue

- The box shows the range in a few signs: "7-10", or "7+". The page of the game says it in words, "À partir de 7 ans", and a screen reader hears these words on the box too.
- Above the shelves: "Tous", "3-6", "7-10", "Ados", "15+". One touch gives the games of this age the first shelf and the first places on the others; the game of the week is one
  of them. "Tous" puts everything back. Every game keeps its shelves but one that says `notFor` this age, and the search finds them all.
- A shelf of more than 24 games ends with "Tout voir", which opens the search on this age, with a mark to take it off.
- The words "enfant", "petit" or "facile" are never used for a band. The words have not been tried with teenagers.

## What is kept

The band last touched, so that the site opens again with the same first shelf and the same look. It is in an entry of its own on the device, `stp-games.age`: `{ version: 1, band: "11-14" }`, written by
`src/shell/keptAge.ts`. "Tous" removes it, and so does "Effacer mes choix". A damaged entry, another version or an unknown band shows all the games; the entry of a later version is never written over. Without storage, the choice lasts for the visit. A tab that
is already open keeps its own choice until it is loaded again.

- **It is a filter, not somebody's age.** The row is named "Jeux pour…", on the page and for a screen reader; no word says "your age". An account must never read it as the age that somebody has declared.
- **It is never sent.** `src/shell/keptAge.test.ts` names the only files that read it, and refuses it in the ratings and in the other entries; `e2e/catalogue.spec.ts` looks for each band in every address, header and body, over a visit with a round and a rating.
- **One choice for one device.** After a teenager, a small child finds the dark look and the shelf "Ados" first, and "Tous" is one touch. A choice for each player belongs with the accounts.

`src/start.ts` puts the look on the page and on the bar of the browser, and the first drawing waits for that script (`blocking="render"`, written by `src/shell/build/languages.ts`): the green room is not seen first. A browser that does not know
this attribute can still show it for an instant. A page with a kept band also waits for the cards of all the games, as with any kept choice: its first shelf does not come in after the others.

## Parental control

The choice has no effect on the [educational mode](LEARNING_MODE.md) nor on the [time limits](TIME_LIMITS.md): neither reads it. A child who changes it gets another order of the games:
no minute more, and no closed game open.
