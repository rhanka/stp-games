import type { Language } from '../core/i18n';

/** One file of a game: its address relative to the page, its SHA-256 and its size in bytes once decompressed. */
export type PackFile = readonly [path: string, integrity: string, size: number];

/** The files that a game needs beside those of the page. */
export interface Pack {
  id: string;
  /** Downloaded only when the player asks. The others are kept offline with the app. */
  large?: true;
  /** A part of a game, `<game>/<value>`: downloaded when the player chooses it, then kept offline. The first one is among the files of its game. */
  part?: true;
  files: PackFile[];
  /** Those of its files that one language alone needs: the story of an escape game. */
  only?: Partial<Record<Language, readonly string[]>>;
}

/** As written in the page: each file once, and for each game the places of its files in that list. */
export interface PackList {
  files: PackFile[];
  /** The places of the files of the 3D part, which every 3D game has among its own. */
  scene?: number[];
  /** The places of the files of the rest of the shell, which every game has among its own: a round, a tutorial, the pages of the parents. */
  rest?: number[];
  /** The places of the files that the page also asks for by itself, without any game: the painter of the boxes can share one with games. */
  own?: number[];
  games: (Omit<Pack, 'files' | 'only'> & { files: number[]; only?: Partial<Record<Language, number[]>> })[];
}

/** Reads what src/pwa/packs.ts wrote in the page, without what the other language needs. Null outside a build. */
export function readPacks(text: string | undefined, language: Language = 'fr'): Pack[] | null {
  if (!text) return null;
  const { files, games } = JSON.parse(text) as PackList;
  return games.map(({ only = {}, ...game }) => {
    const others = new Set(Object.entries(only).flatMap(([one, places]) => (one === language ? [] : places)));
    return { ...game, files: game.files.filter((place) => !others.has(place)).map((place) => files[place]) };
  });
}

/** The files of the 3D part, that the page asks for early. None outside a build. */
export function readScene(text: string | undefined): PackFile[] {
  if (!text) return [];
  const { files, scene = [] } = JSON.parse(text) as PackList;
  return scene.map((place) => files[place]);
}

/** The files of the rest of the shell, that the page asks for early and that every game has in its list. None outside a build. */
export function readRest(text: string | undefined): PackFile[] {
  if (!text) return [];
  const { files, rest = [] } = JSON.parse(text) as PackList;
  return rest.map((place) => files[place]);
}

/** What the page asks for early, before any game needs it: the rest of the shell and the 3D part. */
export const readEarly = (text: string | undefined): PackFile[] => [...readRest(text), ...readScene(text)];

/** The files of the games that the page also asks for by itself: they do not say that a game was opened. */
export function readOwn(text: string | undefined): PackFile[] {
  if (!text) return [];
  const { files, own = [] } = JSON.parse(text) as PackList;
  return own.map((place) => files[place]);
}

/** Name shared by every cache of the site at this address. Other sites can share the same origin. */
export const cachePrefix = (base: string) => `stp-games ${base} `;
/** Cache of the large games and of the parts, common to all the versions. src/pwa/sw.js uses the same names. */
export const gamesCache = (base: string) => `${cachePrefix(base)}games`;
/** Address of the entry that says that a large game or a part is kept on this device. It is never requested. */
export const keptMark = (base: string, id: string) => `${base}kept/${id}`;
