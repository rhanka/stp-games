# Game contract (v0)

One SPA hosts many small games. Stack: TypeScript strict, Preact, `@preact/signals`, WebGL2, Vite, Vitest, npm.
No game engine, no other runtime dependency, no Python.

## Layout and ownership

| Path | Owner |
| --- | --- |
| `src/core/` | foundation lane: contract types, loop, input, session, random generator |
| `src/gl/` | foundation lane: shared WebGL2 renderer |
| `src/shell/` | foundation lane: catalogue, game page, pause, theme |
| `src/games/<id>/` | exactly one game lane |

A game lane writes only in its own directory. If the core lacks something, it reports the gap; it does not patch the core.
Games are discovered with `import.meta.glob('../games/*/index.ts')`, so adding one never edits a shared file.
A game must not import another game.

## Interface (`src/core/contract.ts`)

```ts
export type Language = 'fr' | 'en';
export type Text = string | { fr: string; en: string }; // a plain string is French only, accepted during the migration

export type Action = 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary';
export type InputEvent =
  | { type: 'action'; action: Action; phase: 'down' | 'up' }
  | { type: 'pointer'; phase: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number } // logical units
  | { type: 'swipe'; direction: 'up' | 'down' | 'left' | 'right' };

/** `GameMeta<Text>` is what a game declares; `GameMeta` is the same in one language, as the shell shows it. */
export interface GameMeta<T = string> {
  id: string;                       // equals the directory name
  title: T;                         // original name
  summary: T;                       // one sentence
  learning: T;                      // educational intent
  rules: T[];                       // short rules
  players: 1 | 2 | '1-2';
  view: { width: number; height: number }; // logical size, portrait friendly
  options?: GameOption<T>[];
}

export interface GameOption<T = string> {
  id: string;
  label: T;
  choices: { value: string; label: T }[];
  default: string;
  when?: { option: string; value: string }; // shown only while another option has this value
}

export interface GameContext {
  random(): number;                 // seeded; never use Math.random
  options: Readonly<Record<string, string>>;
  language: ReadonlySignal<Language>; // can change during a round
}

export type Outcome = { result: 'won' | 'lost' | 'draw' | 'finished'; score?: number; message: string };

export interface GameInstance {
  status: ReadonlySignal<string>;           // in ctx.language, shown and announced (aria-live)
  score: ReadonlySignal<number | null>;
  outcome: ReadonlySignal<Outcome | null>;  // non-null ends the round
  input(event: InputEvent): void;
  update(dt: number): void;                 // seconds, fixed step 1/60
  render(r: Renderer): void;                // draws only, no state change
  dispose(): void;
}

export interface GameModule { meta: GameMeta<Text>; create(ctx: GameContext): GameInstance }
```

`src/games/<id>/index.ts` default-exports a `GameModule`. Pure rules live in `rules.ts` (no DOM, no GL), tested in `rules.test.ts`.

## Languages

- The application and every game exist in French and in English. French is the default. The `id` is the same in both; the title may differ.
- The texts of a round live in `src/games/<id>/texts.ts`, those of the metadata in `meta`. A missing translation fails the type check.
- **The language can change during a round, and the round goes on.** Everything on screen follows at once: `status` is computed
  from `ctx.language`, and `render` reads `ctx.language.value`. A game never keeps a sentence in its state, only what it says.
- The switch is on the catalogue, on the game page and in the pause panel. It is not on the end panel, so `outcome.message` is a
  plain string, written in the language of that moment.
- No third-party brand in a title, in either language. The English name of a well-known game is often one.

## Renderer (`src/gl/`)

Batched 2D in logical units, origin top left: `clear`, `rect` (optional corner radius, rotation), `circle`, `line`, `poly` (convex),
`text` (glyph atlas built from system fonts), plus `r.theme`, the colours read from the design system CSS variables.
It handles device pixel ratio, resize and WebGL context loss.
Games take colours from `r.theme`; a colour must never be the only way to tell two pieces apart.

## Shell and rounds

- The shell owns start, pause, restart, exit, the seed, and automatic pause when the page is hidden.
- It emits `round-start` and `round-end` (game id, timestamps, active play time) to a `SessionPolicy`. The policy can refuse a new
  round. Tonight it allows everything; round count and time limits will plug in there.
- Nothing leaves the device: no network call at runtime, advert, tracker, account, chat or external font.

## Quality bar

- Playable by touch alone and by keyboard alone, at 360 x 640 and on desktop. Touch targets at least 44 CSS px.
- Respects `prefers-reduced-motion`. No flashing, violence, gambling mechanics, or pressure to keep playing.
- Original names, art, sounds and layouts. No third-party brand in code or UI.
- Computer opponents answer within 300 ms on a phone and never block the frame loop for longer.
- `npm run check` passes (types, unit tests, build).

## Workstation rule

Run npm commands one at a time across lanes: `flock ~/.cache/stp-games.lock npm run check`.
No container, no watch process left running, no browser bench unless the task asks for one check.
Commit messages are in English and carry no attribution to an AI or an agent.

## 2D and 3D (v0.1)

Games may be 2D or 3D. The 2D `Renderer` above is the base layer. A shared 3D layer comes next in `src/gl3d/`, owned by its own lane:
instanced boxes and simple meshes, orthographic or perspective camera, one directional light, picking from screen to board.
`rules.ts` never depends on either renderer, so a board game can offer both views over the same rules.
Every game stays playable without a server and has no means of payment.
