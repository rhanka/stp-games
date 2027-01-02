/** Written by src/shell/build/apps.ts: the ids of the apps of android/games.json, the only marks `?app=<id>` the site accepts. */
declare module 'virtual:app-ids' {
  const ids: string[];
  export default ids;
}

/** Written by src/shell/build/plugin.ts. */
declare module 'virtual:cards' {
  const cards: import('../catalogue/card').GameCard[];
  export default cards;
}

declare module 'virtual:cards-*' {
  const cards: import('../catalogue/card').GameCard[];
  export default cards;
}
/** The cards of the first screen, with the outline of the shelves. Outside a build, all the cards and no outline. */
declare module 'virtual:first-cards' {
  const first: import('../catalogue/firstPart').FirstPart;
  export default first;
}

/** Defined by src/shell/build/code.ts, true only on the local review server. */
declare const __KART_REVIEW__: boolean;

/** Where the code of the games is, in shares: src/shell/build/code.ts. */
declare module 'virtual:game-code' {
  type Files<T = unknown> = Readonly<Record<string, () => Promise<T>>>;
  type ByLanguage = Readonly<Record<import('../../core/i18n').Language, Files>>;
  /** By game, part or deferred entry: its texts in one language, read before the code runs. Empty outside a build. */
  type Words = Readonly<Record<string, Readonly<Record<import('../../core/i18n').Language, () => Promise<unknown>>>>>;
  const shares: readonly (() => Promise<{ games: Files<import('../../core/contract').GameModule>; parts: Files; stories: ByLanguage; rests: ByLanguage; laters: Files; selections: Files<import('../../core/contract').GameSelection>; gestures: Files; words: Words }>)[];
  export default shares;
}

/** The drawings of the games whose box is painted, for a box that cannot be loaded. */
declare module 'virtual:spare-pictures' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}

/** The boxes that the games have made themselves: for each of these games, the file of its shelf. */
declare module 'virtual:pictures' {
  const pictures: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, import('../catalogue/solid').Solid>>; address: string }>>>;
  export default pictures;
}

/** Written by src/shell/build/languages.ts: all the texts of the shell in one language, and the cards of the first screen. */
declare module 'virtual:language-fr' {}
declare module 'virtual:language-en' {}
declare module 'virtual:pictures-*' {
  const pictures: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, import('../catalogue/solid').Solid>>; address: string }>>>;
  export default pictures;
}
declare module 'virtual:spare-pictures-*' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}
