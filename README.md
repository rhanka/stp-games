# stp-games

Small games for the whole family, in one web page. Free games on an open-source engine. In French and in English: the site takes the language of the browser, and "Parent settings" can choose the other one.

- **Zero ads, zero payment.** Nothing to buy, nothing to unlock.
- **Nothing leaves the device.** No account, no tracker, no chat. The only network calls fetch the files of the site itself.
- **Optional [educational mode](docs/LEARNING_MODE.md).** An adult can ask for some learning before the other games. Off by default.
- **Optional [time limits](docs/TIME_LIMITS.md).** An adult can limit the lively games: time in one go, a day, in the evening. Off by default.
- **Installable, and playable offline.** One visit with a connection keeps the small games on the device. A large game shows its size,
  is downloaded when the player asks, and can be removed. [How games are loaded](docs/LOADING.md).
- **Phone or computer.** Every game must be playable by touch alone and by keyboard alone.

Play at <https://games.sent-tech.ca>.

## Run it locally

You need Node.js 22.12 or later. CI uses the version in `.nvmrc`.

```sh
npm ci
npm run dev
```

`npm run check` runs the type check, the unit tests and the production build. CI does the same in parallel jobs, `check` and `units`;
on a pull request it leaves out the unit tests of the games that the change does not reach.
While you build a game, `npm run test:game -- <id>` runs the types and the unit tests of this game and of what it uses, which is much shorter.
CI also plays the games in a real browser: `npm run e2e`, after `npm run build` and `npx playwright install chromium`.
`npm run ergonomics` looks for hidden, cramped or pale texts in the same games: see [the ergonomics checker](docs/ERGONOMICS.md).
`npm run visual` films them for a [visual review](docs/VISUAL_QA.md), whose contact sheet also shows what that checker found.
The build in `dist/` uses relative paths only, so it can be served from a sub-directory or from a domain root.

## Music and sounds

Web Audio plays the music and synthesizes the effects on the device. Games may also use individual instrument recordings licensed under CC BY or CC0, with credits in the game and provenance in the repository. [Music and sounds guide](docs/MUSIC.md)

## Installation and offline play

- The build writes `dist/sw.js`, a service worker that stores the page and the small games, never the ergonomics debugger.
  `npm run dev` does not use it.
- An update applies by itself on the catalogue when nothing is in use there, with one reload. It never interrupts a round,
  a rating being written or that can be undone, the settings, the screens of the minutes or the question for adults.
- [`src/pwa/sw.js`](src/pwa/sw.js) explains the life of a version and how to recover from a bad deployment.
- The icons come from `public/icons/icon.svg`. After a change, run `npm run icons` and commit the PNG files.

## Releases

[docs/RELEASE.md](docs/RELEASE.md) explains how to publish a version, and how a host verifies and serves it.

## Add a game

A game is one directory, `src/games/<id>/`. The catalogue finds it by itself; no shared file needs an edit.

1. Read the [game contract](docs/GAME_CONTRACT.md): the interface, the renderer and the quality bar.
2. Use the [core API](docs/CORE_API.md) for input, randomness and test helpers.
3. Keep the pure rules in `rules.ts`, tested in `rules.test.ts`.
4. Choose its categories and its picture: see [the catalogue](docs/CATALOGUE.md). Both are optional.
5. Run `npm run check`, then open a pull request.

Names, art, sounds and layouts must be original, with the [instrument sample exception](docs/MUSIC.md#recorded-instruments) for sound.

## Licences

### Français

Le moteur, avec ses bibliothèques 3D et sonores, est réutilisable, modifiable et redistribuable, y compris commercialement, sous [Apache 2.0](LICENSE-APACHE). Les effets sonores et les musiques de la société, y compris le rendu, les notes et les paramètres sonores, sont sous [CC BY-NC 4.0](LICENSE-SOUNDS).

Le code source des jeux est consultable. La [licence des jeux](LICENCE-JEUX.fr.md) permet d’adapter et d’héberger soi-même les éléments qu’elle couvre pour le jeu gratuit, y compris hors ligne. Sa permission audio couvre les effets sonores et les musiques de la société. La carte des licences et les avis ci-dessous précisent quelles adaptations de voitures et quels enregistrements de Julien et Léa sont exclus. Un commerce ordinaire peut installer sa propre borne gratuite, accessible de la même façon aux personnes qui n’achètent rien. Vous pouvez payer vos propres frais de serveur. Les paiements, dons et revenus publicitaires liés aux jeux sont exclus du jeu gratuit autorisé. La société se réserve la redistribution au-delà des copies nécessaires au jeu autorisé, ainsi que les boutiques d’applications, salles d’arcade et portails de jeux, même gratuits. La société peut vendre son édition officielle et autoriser des distributeurs par écrit. Les droits déjà accordés sous MIT jusqu’à la version 0.2.193 comprise demeurent valides. [Carte des licences](LICENSE) · [Inventaire](SPLIT.md) · [Avis et licences de tiers](NOTICE)

### English

The engine and its 3D and sound libraries may be reused, modified and redistributed commercially under [Apache 2.0](LICENSE-APACHE). The company’s sound effects and music, including rendered audio, notes and sound parameters, are under [CC BY-NC 4.0](LICENSE-SOUNDS).

The games are source-available. The [games licence](LICENSE-GAMES) allows adapting and self-hosting the material it covers for free play, including offline play. Its audio permission covers the company’s sound effects and music. The licence map and notices below identify the excluded car adaptations and Julien and Léa recordings. An ordinary shop may run its own free station with equal access for people who buy nothing. You may pay your own server costs. Authorized free play excludes payments, donations and ad revenue tied to the games. The company reserves redistribution beyond copies needed for authorized play, as well as app stores, amusement arcades and game portals, even when free. The company may sell its official edition and authorize distributors in writing. MIT rights already granted through version 0.2.193 remain valid. [Licence map](LICENSE) · [Inventory](SPLIT.md) · [Notices and third-party terms](NOTICE)

### Dependencies

- **Drawing engine** — `@sentropic/scene` 0.1.1, under Apache-2.0. It includes the PBR Neutral tone-mapping curve (Copyright 2024 The Khronos Group, Inc., Apache-2.0) and Mulberry32 by Tommy Ettinger (CC0-1.0); the engine began here under our MIT licence, and the package keeps that notice.
- **Sound engine** — `@sentropic/sound` 0.1.2, under MIT AND CC0-1.0. It includes Mulberry32 by Tommy Ettinger (CC0-1.0); the engine began here under our MIT licence, and the package keeps that notice.

### Instrument recordings

- **Flipper** has five original table pieces under CC BY-NC 4.0, played with CC0 instrument recordings from Versilian Studios, Karoryfer, FreePats and other contributors. [Piece licences and instrument credits](public/music/CREDITS.md)
- **Pluie de touches** uses Bengt Nilsson’s Headroom Piano under CC BY 4.0. [Recording credits and provenance](public/instrument-samples/headroom/PROVENANCE.md)
- **Cordes d’ambre** uses acoustic and electric guitar recordings under CC BY 4.0. [GuitarSet credits](public/instrument-samples/guitarset/PROVENANCE.md) · [Geoff’s Guitar DI credits](public/instrument-samples/geoffs-guitar-di/PROVENANCE.md)
