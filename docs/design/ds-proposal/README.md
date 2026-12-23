# A "games" theme for the design system

An offer from stp-games (free family games, mostly on phones) to the design system team. Nothing was written in your repository. The look can be seen in `../game-theme.html`; its rules are in `../GAME_THEME.md`.

Read on 22 December 2026 at `3793db7d7`: tokens and themes 0.23.3 and the component packages. Figures about components come from `packages/components-preact/src/styles.css` (20,972 lines), whose sources are your Svelte files. "House themes" are sent-tech, forge and entropic.

## 1. What is here

`packages/theme-games/`, to copy as it is: the theme by day and in the evening, its tests, `MAPPING.md`, a README, and `css/games.css` (218.6 kB, 27.2 kB compressed; stp-games would ship the 1.9 kB that it reads). It follows your SOP and your METHOD, with these departures:

- **An original look, not a clone.** The sources of `MAPPING.md` are documents of stp-games. The README and the static sheet follow `theme-devmtl`.
- **A wrapper around `createComponent`.** It writes 21 leaves that no foundation token reaches: 7 for item 2 below, 9 for item 9, 4 for item 13, and `input.background`, which only stp-games reads. A test holds the exact list, so none is added in silence, and each one goes when its slot exists.
- **A new group, `semantic.game`**, which this theme alone emits: room, ivory, brass, mark, focus, drop, font, motion.
- **The focus colour in the evening.** `#12306b` is 1.4 to 1 on the dark page. The white line beside it gives the contrast (WCAG technique C40, 12.6 to 1 between the two). Your guard reads the day only, so it does not say it.
- **A spring** for the pieces, where your rules ask for no elastic easing. It is in `semantic.game.motion`, which your components do not read.

## 2. What is missing today

Every change below keeps the other themes as they are, unless it says so.

**First: without these, the theme looks wrong with your components**

| | Where | Today | Proposed |
|---|---|---|---|
| 1 | `Button`, primary | Its border of 2 px is transparent, and a gradient repeats under a transparent border: a dark line at the top, a light one at the foot | `background: … border-box`, at rest and under the mouse. No other theme has a gradient there |
| 2 | `Button` | No edge, no shadow, no pressed state: no `:active` rule in the whole sheet. `button.anatomy.states.active.transform` is emitted and never read; its value is `none` in your 154 themes | Read it. Slots in the foundation: `buttonPrimary` (background, hover, text, shadow, pressed shadow), the last three also in `buttonSecondary`, and a radius and a border width for buttons. Compose the shadow with the focus in `createComponent`, as `field` does |
| 3 | `Tag`, `Badge`, `FilterPill`, `SelectionChip`, `Avatar`, table cells | 38 `color-mix(…, white)`. In the evening the text of a `Tag` is 1.7 to 2.1 to 1 here, and 2.0 to 3.1 in the house themes; 4.5 is needed. `docs/audit/theming.md` saw it for `Avatar` | `var(--st-semantic-surface-default)` in place of `white`: 6.0 to 7.3 here, 4.7 to 7.3 in the house themes. By day nothing changes where the page is white; the tints of 17 clones move a little |
| 4 | `IconButton`, danger | Reads `--st-semantic-feedback-danger`, which no theme emits: always `#b91c1c`, 2.8 to 1 here in the evening, 3.0 in sent-tech | `--st-semantic-feedback-error`. Changes the red of the house themes a little |
| 5 | Focus `double` | The second colour is a written `#ffffff` | `focus.secondColor`, `#ffffff` by default |

**Then: the components that a game needs**

| | Where | Today | Proposed |
|---|---|---|---|
| 6 | `TileGroup` | No picture; tiles of 192 px at least, so one column at 360 px; description in 13 px | `media` in an item, a tick when there is one, `columns`. It is our choice of a level |
| 7 | `Rating` | 36 px at most. A second touch of the same star sends 0, so a double tap erases the answer | A size of 44 px, and `clearable`, true by default |
| 8 | `NumberInput`, React and Preact | Its two buttons call neither `onChange` nor `onInput`; with a `value`, they do nothing. Angular, Svelte and Vue are right | Call with the new value. Buttons 44 px wide |
| 9 | Fields | Typed text is 13, 14 or 16 px whatever `typography.size` says; under 16, an iPhone enlarges the page when the field takes the focus. The edge comes from `border.subtle`: 1.23 to 1 by day in the house themes, 1.35 in the dark, where 3 is needed. `Select`, `Search` and `NumberInput` take their height from constants, `Input` from `density` | Size and height from `density`; `field.borderColor` |
| 10 | `Toast` | Corners written 0, `toast.radius` emitted and never read; message in 14 px; a title in every case | A radius slot, 0 by default; a one-line form, centred, over a scene |
| 11 | `Drawer` at the bottom, `Modal` | No radius at the top; `drawer.height` read, never emitted; the close button is 32 px | `drawer.radius`, `drawer.height`, a close button of 44 |
| 12 | `Stepper` | Circles of 24 px, numbers in 12; the present step has the size of the others and always shows its words | A `path` form: 28 px, the present step 40, a tick, a number or a ring, words for screen readers |
| 13 | `IconButton` | Sizes and radius are constants of `createComponent`; `touchSize` read, never emitted; no edge | From `density`; the shadow slot of item 2 |

**For every theme**

- **14. Names read that the house themes do not emit.** Where nothing is written beside the name, the line is dropped: the buttons that open a panel in `AppShell` and `PanelSection` have no focus ring (`border-focus`, then `brand-default`). Elsewhere the written value always wins. `--st-radius-small` (7 times), `-radius-full` (5), `-radius-xs` (3), `--st-spacing-5`, `--st-shadow-sm`, `--st-motion-duration-fast`, `--st-font-size-sm`, `--st-font-weight-medium`, `--st-typography-fontFamilyBody`, and in `--st-semantic-`: `border-default`, `border-focus`, `brand-default`, `feedback-danger`, `surface-contrast`, `surface-hover`, `surface-primary`, `text-disabled`, `text-on-emphasis`.
- **15. Small text that a theme cannot change**: 383 sizes under 15 px are written in the sheet, 191 of them outside the charts; 106 are under 12 px, 18 of them outside the charts.
- **16. Two themes in one page**: the dark blocks always aim at `:root`, whatever `selector` says.
- **17. Weight**: of the 178 kB of `sent-tech.css`, stp-games reads 11 kB. Its build takes the rest out (`src/shell/build/variables.ts`, on the branch `theme-lot1`): 22.3 kB compressed become 1.5. We offer it as a script of `packages/themes`.
- **18. Grammar**: `linear()` easings and radial gradients are refused. Our own sheet uses both; the theme does without.

## 3. Yours, ours

**Yours**, because any product for touch needs them: the edge and the pressed state, a choice with a picture, stars of 44 px, the path of steps, the panel at the foot of the screen, the message over a scene. **Ours**: the rooms, the shelves and boxes, the bar over a game, the stars of a round, the end of a round.

## 4. To take it in

1. Copy `packages/theme-games/`, run `npm install` for the lockfile, add the package to `apps/docs/package.json`. The catalogue finds it alone and keeps it private.
2. Choose where it lives. As a private package, npm cannot give it to stp-games. Published on its own, as `theme-latex`, it can. As a fourth house theme, with `css/games.css` beside `sent-tech.css`, it comes with a package that stp-games already installs: we would prefer this one. That list also feeds the Office registry, to build again.
3. After your next release (npm had 0.23.0 on 22 December), stp-games imports `games.css` in place of `sent-tech.css`, puts `data-st-theme="games"` on `<html>`, and drops the first section of its own sheet: lots 4 and 7 of `../GAME_THEME_LOTS.md`.

## 5. What was run, on a copy of your sources

| Check | Result |
|---|---|
| Types, with your `tsconfig` and TypeScript 5.9.3 | no error |
| Tests of the package | 16 of 16 |
| Your tests that read every theme: `tokens` (all), `themes` (six files of seven) | 38 of 38, 357 of 357 |
| `verify-theme-shape`, `verify-theme-invariants` | 11 of 11, after adding a row `games` to the table of the METHOD in the copy, so that they judge it |
| Eleven defects put in on purpose | each one caught |
| The 58 variables shared with the sheet of stp-games, in both lights | the same values |
| Items 7 and 8 | seen by mounting the two components in jsdom |

**Not verified**

- The package was never installed by npm nor built in your workspace, and `verify-theme-registration` was not run: it needs the lockfile of step 1.
- **No picture**: nobody has seen your components under this theme. Item 1 comes from the rules of CSS, sizes and contrasts from calculation.
- Only the Preact sheet was measured. Of the others, only `NumberInput` was read.
- Not looked at: charts and diagrams, the Focus kit, the Office registry, forced colours, screen readers.
- The values that only this package needs, marked *à confirmer* in `MAPPING.md`: hover of the accent, light shadows, the three ramps.
