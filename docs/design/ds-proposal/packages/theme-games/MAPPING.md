# Games → Sentropic mapping

This package gives the **original** look of stp-games, "the games table", the shape of a Sentropic theme (`TenantTheme`). It is not a clone: no brand, no logo and no asset of a third party was measured or copied. Its two lights are the day (`tokens`) and the evening (`tokensDark`). Font *names* only, no font binaries.

> What to know before reading the table: the main action is a piece of brass, so `button.primaryBackground` is a gradient, while `action.primary` stays the brown accent, which can also be a text, a line or a tick. In the evening the accent is brass too, with dark writing on it.

## Sources
- The look: `docs/design/GAME_THEME.md` of stp-games, called GT, by section number.
- The same values, as the app uses them: `docs/design/theme/games.css` of stp-games. The two were compared by a script: every variable of its first section has the same value here, in both lights.

## Colour mapping

| Sentropic role | Source | Day | Evening |
|---|---|---|---|
| `surface.default` / `slate.10` / `selection.*` ground | GT 2, `surface-default` | `#fbf3e3` | `#22150d` (also `slate.90`, `text.inverse` of the evening) |
| `surface.subtle` / `blue.10` / `action.secondary` by day | GT 2, `surface-subtle` | `#f1e4ca` | `#2b1c12` |
| `surface.raised` / `slate.0` / `field.fillBg` / `card.background` / `action.secondary` in the evening | GT 2, `surface-raised` | `#fffaf0` | `#34241a` |
| `surface.overlay` | `games.css`, `--st-semantic-surface-overlay` | `rgb(24 12 4 / 0.62)` | `rgb(10 4 1 / 0.72)` |
| `text.primary` / `surface.inverse` / `slate.80` | GT 2, `text-primary` | `#2c1a0f` | `#f8eedc` |
| `text.secondary` / `slate.60` | GT 2, `text-secondary` | `#63432a` | `#d3bfa1` |
| `text.muted` | GT 2, `text-muted` | `#75553a` | `#b59d7d` |
| `text.link` | GT 2, link | `#7a3e08` | `#f5c46b` |
| `border.subtle` / `slate.20` / `action.secondaryHover` | GT 2, `border-subtle` | `#dcc79c` | `#4a3423` |
| `border.strong` / `control.border` / `toggle.trackColor` | GT 2, `border-strong` | `#93692f` | `#9b7a4f` |
| `action.primary` / `border.interactive` / `blue.60` | GT 2, `action-primary` | `#8a4b0c` | `#f1b043` |
| `action.primaryText` | GT 2, `action-primaryText` | `#fffaf0` | `#2c1a0f` |
| `action.primaryHover` / `blue.80` | derived | `#6b3908` *(à confirmer)* | `#ffd781` *(à confirmer)* |
| `feedback.success` / `status.completed` | GT 2, `feedback-success` | `#2c6b34` | `#7fc487` |
| `feedback.warning` / `status.pending` | GT 2, `feedback-warning` | `#8a4b0c` | `#f1b043` |
| `feedback.error` / `status.failed` / `action.danger` | GT 2, `feedback-error` | `#a5281b` | `#f2917f` |
| `feedback.info` / `status.processing` | GT 2, `feedback-info` | `#1d5c86` | `#8cc6ec` |
| `data.category1` to `4` (blue, red, green, yellow wood) | GT 2, `data-category` | `#1f66a3` `#b23a22` `#2f7a45` `#9a6206` | `#6db3ea` `#f08a72` `#7dc48a` `#f0bd52` |
| `data.category5` to `8` (violet, pink, teal, brown wood) | GT 2, `data-category` | `#6d4a9e` `#b13468` `#1c7577` `#7c4526` | `#b79be6` `#f08db4` `#5fc4c4` `#d1996f` |
| `game.brass.light` / `cyan.10` / `button.primaryBackground`, top | GT 2, `brass-light` | `#ffe08c` | `#ffd781` |
| `game.brass.dark` / `cyan.50` / `button.primaryBackground`, foot | GT 2, `brass-dark` | `#f1b043` | `#e8a23a` |
| `game.brass.edge` / `cyan.70` | GT 2, `brass-edge` | `#a4661a` | `#865010` |
| `game.ivory.light`, `dark` / `button.secondaryBackground` | GT 2, `ivory-light`, `ivory-dark` | `#fffaf0` `#f0dcb6` | `#f9ebce` `#dfc493` |
| `game.ivory.ring` / `button.secondaryBorder`, `game.ivory.edge` | GT 2, `ivory-ring`, `ivory-edge` | `#a26f1f` `#b48748` | `#8d6220` `#7a5628` |
| `game.ivory.text`, `textSoft`, `game.brass.text` | GT 2, writing on a piece | `#2c1a0f` `#63432a` | `#2c1a0f` `#5a3c25` |
| `game.room.wall`, `shade`, `text` | GT 2, `room-*` | `#8a9f76` `#2b4132` `#fff8ea` | `#5c3418` `#170c07` `#fff1d6` |
| `game.room.veil`, `foot` | GT 2, `room-*` | `rgb(18 36 26 / 0.84)` `rgb(40 20 8 / 0.94)` | `rgb(20 8 4 / 0.84)` `rgb(14 6 2 / 0.94)` |
| `game.drop` / `shadow.floating` | GT 2, `drop` | `rgb(38 20 6 / 0.42)` | `rgb(0 0 0 / 0.55)` |
| `shadow.subtle`, `shadow.medium` | derived from `drop` | `rgb(38 20 6 / 0.2)` `rgb(38 20 6 / 0.28)` *(à confirmer)* | `rgb(0 0 0 / 0.45)` `rgb(0 0 0 / 0.5)` *(à confirmer)* |
| `game.mark.fill`, `rim` | GT 2, `mark-*` | `#45b8f0` `#12303f` | the same |
| `focus.color` / `game.focus.halo`, `game.focus.line` | GT 2, `focus-*` | `#12306b` `#fffdf8` | the same |

Contrast, by the WCAG formula, at the worst end of a gradient (`src/contrast.test.ts` holds the floors): text 4.5 or more on the three surfaces, the lowest being 5.1 by day (`feedback.success` on `surface.subtle`) and 5.7 in the evening (`text.muted` on `surface.raised`); words on brass 8.7 and 7.7; lines 3.7 or more; categories 4.0 or more.

## À confirmer (derived or no published brand token)
- **`action.primaryHover`** (`#6b3908`, `#ffd781`): the app has no such state; by day the accent darker, in the evening the light end of the brass.
- **`action.secondary`, `secondaryHover`**: surfaces and a line of GT 2, chosen for this package.
- **`shadow.subtle`, `shadow.medium`**: the shadow of a piece, lighter.
- **The mapping of the ramps** `blue`, `cyan` and `slate` to brown, brass and ivory: there is no blue and no grey in this look.
- **`focus.color` in the evening**: `#12306b` alone is 1.4 to 1 on `#22150d`. The rule "3 to 1 on `surface.default`" is met by the white line beside it, as in WCAG technique C40: the two are 12.6 to 1 against each other, so one of them always shows.
- **Spacing, `z`, the general easing, `motion.normal` and `slow`**: those of the base.
- **Sizes of the components that the app does not use** (tabs, pagination, breadcrumb, alert, accordion, collapsible): the type scale of GT 3 applied, never seen in an app.

## Typography
- **Names and results** (`font.display`): **Caprasimo**, one weight. A title of the design system asks for a heavier one: declare the file with `font-weight: 400 900`, so that no browser thickens it.
- **What is touched** (`typography.control`, `typography.label`): **Gabarito** 700.
- **What is read** (`font.sans`, `typography.field`): the font of the device. 17 px for controls and fields, nothing under 15.
- **Monospace** (`font.mono`): system stack.
- Both fonts have the SIL Open Font License 1.1. stp-games serves its own subsets, 15.7 and 13.5 kB; without them Georgia and the font of the device are used.
- Links: underlined at rest, thicker on hover.

## Signatures anatomiques
- **Fields**: `field.style = "outline"`, raised ground, a 1 px edge in `border.strong` (3.7 to 1 or more), radius 12 px, chevron in the accent.
- **Radius**: 8, 12 and 16 px; buttons, tags and pages are pills.
- **Focus**: `focus.strategy = "double"`, a white line of 3 px, then a blue one of 3 px.
- **Buttons**: primary brass, secondary ivory with its ring of 2 px. The edge that goes down under the finger has no token yet.
- **Density**: 44, 48 and 56 px, for buttons, fields and round buttons alike.
- **Motion**: 80 ms for a press. The spring of the pieces (420 ms) stands apart, in `semantic.game.motion`. The app has a finer curve, in `linear()`, which the grammar of values refuses.

## Asset officiel
None. The icons, the pictures and the two font files stay in stp-games.
