# Time limits by game

Off by default. An adult turns them on from "Réglages des parents", with or without the [educational mode](LEARNING_MODE.md). The code is in
`src/shell/limits/`; games know nothing about it, except that an endless one says when it is at rest.

**It is a help, not a lock.** The page of the parents says so, and that real control needs an account, which does not exist yet.
The minutes are our careful choices, not a medical rule: the page says that too.

## Levels

| In the code | For parents | Meaning | Games |
| --- | --- | --- | --- |
| `calm` | Calme | The game waits | all the others |
| `lively` | Tonique | The game moves on by itself | Briques, Serpent, La nuit des lampions, Labyrinthe de lucioles, Le remorqueur des comètes, Cascade at constant speed |
| `very-lively` | Très tonique | It moves on by itself, and pushes to start again | Cascade, Petit Saut, Tout Roule !, the endless night of La nuit des lampions, the endless trip of Le remorqueur des comètes |

A game declares `meta.energy`. The choice of an option can declare another level, for a slower or a faster pace. Without either, a game of the
category "Adresse", or without any category, is lively, and any other one is calm. A parent can change the level of each game, which then
wins over everything else.

## Rules

| | Souple | Équilibré (default) | Strict |
| --- | --- | --- | --- |
| In one go: very lively, lively | 30, 30 | 20, 30 | 15, 20 |
| Break | 5 | 10 | 15 |
| A day by game: very lively, lively | 45, 60 | 30, 45 | 20, 30 |
| A day for all very lively games together | none | none | 30 |

Each limit can be left out. A game can have its own minutes a day, calm ones included. The three choices leave the bedtime and the choices
made game by game as they are.

- **In one go.** Lively and very lively games add up, so another game does not start again from zero. When the level being played reaches
  its limit, all of them have a break. Leaving them alone for as long as a break, in a calm game or in a pause, is a break.
- **Evening.** Lively and very lively games close one hour before the bedtime, 20:30 by default, until 7:00. A switch closes the calm games
  too.
- **Calm games** have no limit of length. After 30 minutes of any games without a break, a simple word is shown between two rounds.
- **Between two rounds only.** A round needs one minute to start, then goes to its end. Nothing is said during it. "Dernière partie avant la
  pause." comes before it, when less than three minutes are left.
- **Endless games** (`meta.endless`) get at most five more active minutes. From the fourth, the round stops as soon as the game is at rest
  (`atRest`): a new piece in Cascade, a meadow in Petit Saut. It is not shown as lost.
- **Then** a page gives the reason, the time when the game opens again, an idea, three calm games that are open, and the way in for an adult.

The time counted is that of the educational mode: active seconds, told by the session, without the tutorial. Everything played while the
limits are on is counted, for the line of each game and the view of the last seven days.

## With the educational mode

`src/shell/roundPolicy.ts` combines both. A game opens when both allow it. Of several reasons, `closureOf` gives the one that lasts longest, so
that the time on the screen is true, and adds that minutes will be needed when the stock is empty. The educational mode keeps its own warning
and its two last minutes during a round.

The gift of an adult is the same for both. It is used first and once, and no limit applies to it: not the day, nor a break, nor the evening.
Parents see it in the times. A game that only the evening will close does not use it during the day.

## On the device

`limits`, in the entry `stp-games.learning`: settings, seconds by game for today and for up to 14 other days, time in one go. "Tout effacer" removes it
with the rest. Nothing is sent.

| Situation | What happens |
| --- | --- |
| Storage refused, damaged entry, two tabs, midnight | As with the educational mode |
| Clock moved backwards | What was used stays counted. A break starts again from the new time. The view can show the same time on two days |
| Clock moved forwards | A break ends, and a day not counted yet is open. The evening follows the clock |

## What can be bypassed

What the educational mode lists, and also: moving the clock past a break or out of the evening, and making a round last, since it goes
to its end. In Briques, the ball waits for the player.

Texts are in `src/shell/limits/texts.ts`, in French and in English, French in use.
