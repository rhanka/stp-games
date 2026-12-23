# `@sentropic/design-system-theme-games`

Sentropic design-system theme (`games`, **day and evening**) for stp-games, free family games on phones: ivory and brass pieces, a room by day and by lamplight. Where each value comes from: `MAPPING.md`.

## 1. Use via npm / TypeScript (`gamesTheme`)

```ts
import { compileThemeWithModes } from "@sentropic/design-system-themes";
import { gamesTheme } from "@sentropic/design-system-theme-games";

const css = compileThemeWithModes(gamesTheme);
```

## 2. Use via static CSS (`css/games.css`)

```html
<html lang="fr" data-st-theme="games">
  <link rel="stylesheet" href="games.css" />
```

`css/games.css` is generated from `src/index.ts` through `compileThemeWithModes`, the same compiler path as `packages/themes/css/sent-tech.css`. It has three blocks: the day on `:root`, `[data-theme="games"]` and `[data-st-theme="games"]`; the evening when the device asks for it; the evening when `<html>` has `data-color-mode="dark"`. `data-color-mode="light"` keeps the day.

## 3. The two fonts

The theme names Caprasimo (names, results) and Gabarito (what is touched), and carries no file. Without them the page uses Georgia and the font of the device. To serve them, both under the SIL Open Font License 1.1:

```css
@font-face { font-family: Caprasimo; font-weight: 400 900; font-display: optional; src: url("caprasimo.woff2") format("woff2"); }
@font-face { font-family: Gabarito; font-weight: 700; font-display: optional; src: url("gabarito-700.woff2") format("woff2"); }
```

The range `400 900` is on purpose: Caprasimo has one weight, and a browser would thicken it for a title that asks for more.

## 4. The roles of a game (`--st-semantic-game-*`)

`room` (what is behind the pieces and written over a scene), `ivory` and `brass` (the two materials of a piece: face, ring, edge, text), `mark` (a place where a piece can go), `focus`, `drop` (the shadow of a piece), `font`, `motion` (a press of 80 ms, a spring of 420 ms). The buttons read `ivory` and `brass`; the rest is for the screens of a game. No other theme has these roles: a component that reads one needs a fallback.

## Scripts

```bash
npm --workspace packages/theme-games run build   # tsc + regenerate css/games.css
npm --workspace packages/theme-games run check   # tsc --noEmit
npm --workspace packages/theme-games run test    # vitest: identity, both lights, contrast, css/games.css freshness
```
