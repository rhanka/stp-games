/** Written by src/shell/build/plugin.ts. */
declare module 'virtual:cards' {
  const cards: import('../catalogue/card').GameCard[];
  export default cards;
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

/** Written by src/shell/build/languages.ts: all the texts of the shell in one language, and the cards of the games. */
declare module 'virtual:language-fr' {}
declare module 'virtual:language-en' {}
/** Of each game made of parts, by `<game>` or `<game>/<value>`: loads its texts in one language, which its code reads as soon as it runs. Empty outside a build. */
declare module 'virtual:words' {
  const words: Readonly<Record<string, Readonly<Record<import('../../core/i18n').Language, () => Promise<unknown>>>>>;
  export default words;
}
declare module 'virtual:pictures-*' {
  const pictures: Readonly<Record<string, () => Promise<{ default: Readonly<Record<string, import('../catalogue/solid').Solid>>; address: string }>>>;
  export default pictures;
}
declare module 'virtual:spare-pictures-*' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}
