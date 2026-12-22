# stp-games

Small games for the whole family, in one web page. Free and open source. The interface is in French.

- **Zero ads, zero payment.** Nothing to buy, nothing to unlock.
- **Nothing leaves the device.** No account, no tracker, no chat, and no network call once the page is loaded.
- **Phone or computer.** Every game must be playable by touch alone and by keyboard alone.

Play at <https://rhanka.github.io/stp-games/>.

## Run it locally

You need Node.js 22.12 or later. CI uses the version in `.nvmrc`.

```sh
npm ci
npm run dev
```

`npm run check` runs the type check, the unit tests and the production build. CI runs the same command.
CI also plays every game in a real browser: `npm run e2e`, after `npm run build` and `npx playwright install chromium`.
`npm run ergonomics` looks for hidden, cramped or pale texts in every game: see [the ergonomics checker](docs/ERGONOMICS.md).
The build in `dist/` uses relative paths only, so it can be served from a sub-directory or from a domain root.

## Add a game

A game is one directory, `src/games/<id>/`. The catalogue finds it by itself; no shared file needs an edit.

1. Read the [game contract](docs/GAME_CONTRACT.md): the interface, the renderer and the quality bar.
2. Use the [core API](docs/CORE_API.md) for input, randomness and test helpers.
3. Keep the pure rules in `rules.ts`, tested in `rules.test.ts`.
4. Run `npm run check`, then open a pull request.

Names, art, sounds and layouts must be original.

## License

[MIT](LICENSE)
