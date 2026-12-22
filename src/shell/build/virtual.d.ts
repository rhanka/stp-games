/** Written by src/shell/build/plugin.ts. */
declare module 'virtual:cards' {
  const cards: import('../catalogue/card').GameCard[];
  export default cards;
}

declare module 'virtual:pictures' {
  const pictures: Readonly<Record<string, import('../catalogue/picture').Picture>>;
  export default pictures;
}
