/** One file of a game: its address relative to the page, its SHA-256 and its size in bytes once decompressed. */
export type PackFile = readonly [path: string, integrity: string, size: number];

/** The files that a game needs beside those of the page. */
export interface Pack {
  id: string;
  /** Downloaded only when the player asks. The others are kept offline with the app. */
  large?: true;
  files: PackFile[];
}

/** Reads what src/pwa/packs.ts wrote in the page. Null outside a build. */
export function readPacks(text: string | undefined): Pack[] | null {
  return text ? (JSON.parse(text) as Pack[]) : null;
}

/** Name shared by every cache of the site at this address. Other sites can share the same origin. */
export const cachePrefix = (base: string) => `stp-games ${base} `;
/** Cache of the large games, common to all the versions. src/pwa/sw.js uses the same names. */
export const gamesCache = (base: string) => `${cachePrefix(base)}games`;
/** Address of the entry that says that a large game is kept on this device. It is never requested. */
export const keptMark = (base: string, id: string) => `${base}kept/${id}`;
