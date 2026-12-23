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

declare module 'virtual:pictures' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}

/** Written by src/shell/build/languages.ts: all the texts of the shell in one language, and the cards of the games. */
declare module 'virtual:language-fr' {}
declare module 'virtual:language-en' {}
declare module 'virtual:pictures-*' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}
declare module 'virtual:spare-pictures-*' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}
