# Educational mode

Off by default. An adult turns it on from "Réglages des parents", at the end of the catalogue. Educational games then stay open, and
the other games use minutes. The code is in `src/shell/learning/`; games know nothing about it. The [time limits by game](TIME_LIMITS.md)
are set apart: they share the page of the parents, the question for adults, the gift and the entry on the device.

**It is a help, not a lock.** An older child can solve the calculation. Clearing the data of the site, a private window or another browser
starts again with the mode off. Real parental control (sign-in, guardian, age check) is separate work.

## Rules

| | Default | Choices |
| --- | --- | --- |
| Minutes earned per educational round | 5 | 1 to 20 |
| Minutes in stock, at most | 30 | 10 to 120 |
| Minutes of other games per day, at most | 45 | 15 to 180 |

- **Which games.** `meta.educational`, false when missing: see [CATALOGUE.md](CATALOGUE.md).
- **Earning.** The round goes to its end, whatever its outcome, with at least 30 active seconds and a press in at least 4 different ones.
  Nothing else is checked: not the effort, not the quality of the play, not who is playing. The settings page says so.
- **A nearly full stock** takes what fits, and the end of the round says that it is now full.
- **Using.** Only active seconds count, as measured by the session: never a pause or a hidden page. The clock of the device gives the
  day, not the time played.
- **A round started again in 2D**, when its 3D view fails or is lost, is still the same round: the time already played stays counted, and
  its minutes are used or earned once.
- **The tutorial** ("Comment jouer") is not a round: it neither uses nor earns minutes. Its steps can be played for as long as one wants,
  but the page without minutes does not offer it.
- **Starting** needs one minute. A line in the round warns when two minutes are left.
- **At the end**, two more active minutes let the player finish. The round then stops, and is not shown as lost. The game first runs
  five more seconds unseen, for a last animation: an outcome that comes then is kept, whatever it is. It can be a defeat that the player
  did not see, in a game that goes on by itself.
- **Then** a page proposes three educational games, a break, and the way in for an adult. It has no countdown.
- **An adult's gift** (10 to 60 minutes at once, 120 in total) is used first and is outside every limit.

## Question for adults

A calculation in two steps, such as "Multipliez 17 par 8, puis retirez 29", new each time, or a 4-digit code chosen by the adult.
Wrong answers in a row wait 5, 15, 30, 60, 120, then 300 seconds, and are forgotten after 15 minutes, by the clock of the device: moving
it forwards ends the wait. The code is stored as it is: do not reuse one that protects something. The page has no way around a
forgotten code: it tells the parent to clear the data of the site, which erases the minutes, the settings and the pinned games.

## On the device

One `localStorage` entry, `stp-games.learning`: settings, stock, gift, day and time used on it, the same for later days
when the clock went back, wrong answers, and the time limits. No name, age, score or
request. Nothing is written before the first use, and "Tout effacer" removes it.

| Situation | What happens |
| --- | --- |
| Storage disabled or full | The mode works until the page closes, and the settings page says so. An older entry comes back at the next visit |
| Damaged entry | Each unreadable field falls back to its default, "off" for the mode |
| Two tabs | Each change starts from what the device holds, so changes made in turn add up. Two changes at the same instant are not protected from each other: one of them can be lost |
| Clock moved backwards | The time already used stays counted. A wait after a wrong answer starts again from the new time |
| Clock back, then forward | A day already counted finds its count again, with what was used meanwhile |
| Clock moved to a later day not counted yet | The daily limit opens again, even if that day is in the past. The stock is not affected |
| Midnight | A new daily count, even during a round |

## What can be bypassed

Clearing the data or editing it with developer tools, another browser, moving the date to a day not counted yet (daily limit only) or
the clock forwards (wait after an error), solving the calculation, playing in several tabs at the same instant, replaying the tutorial of a
game, and playing both sides of a two-player educational game, or waiting before losing it on purpose, to earn minutes.

## Replacing it later

`SessionPolicy` in `src/core/session.ts` has three calls: `refusal` before a round, `spend` about once per active second, which can stop the
round, at once or at the next moment of rest of the game, and `record` at its start and end. `src/shell/roundPolicy.ts` combines the policies of the site. A policy backed by a server goes
there; it answers at once from what it already knows. `GamePage.tsx` and the texts on screen read the state of this mode, and would
have to read the new one.

Texts are in `src/shell/learning/texts.ts`, in French and in English, French in use: `t()` is the one place to change.
