import type { Language } from '../core/i18n';

/** One file of a game: its address relative to the page, its SHA-256, or the beginning of it, and its size in bytes once decompressed. */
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

/**
 * One share of the lists of files, as published in a file of its own: each file once, and for each game the places of its files in that list. A game
 * and its parts are in the same share, that of the game: src/core/shares.ts.
 */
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

/** What a page takes from one share. */
export interface Share {
  packs: Pack[];
  /** What the page asks for before any game needs it: the rest of the shell and the 3D part. */
  early: PackFile[];
  scene: PackFile[];
  /** The rest of the shell, which is in the list of every game and belongs to none. */
  rest: PackFile[];
  own: PackFile[];
}

/** Reads a share that src/pwa/packs.ts has written, without what the other language needs. */
export function readShare(text: string, language: Language = 'fr'): Share {
  const { files, games, scene = [], rest = [], own = [] } = JSON.parse(text) as PackList;
  const filesAt = (places: readonly number[]) => places.map((place) => files[place]);
  return {
    packs: games.map(({ only = {}, ...game }) => {
      const others = new Set(Object.entries(only).flatMap(([one, places]) => (one === language ? [] : places)));
      return { ...game, files: filesAt(game.files.filter((place) => !others.has(place))) };
    }),
    early: filesAt([...rest, ...scene]), scene: filesAt(scene), rest: filesAt(rest), own: filesAt(own),
  };
}

/** The hash in the name of a share is the beginning of its SHA-256, in the alphabet of the addresses. */
const NAMED = /-([\w-]{8})\.json$/;
/** The shares that the page names, in order. Each one is checked against its name. Null outside a build. */
export function readShares(text: string | undefined): PackFile[] | null {
  if (!text) return null;
  return text.split(' ').map((path) => [path, `sha256-${NAMED.exec(path)![1].replaceAll('-', '+').replaceAll('_', '/')}`, 0]);
}

/** Name shared by every cache of the site at this address. Other sites can share the same origin. */
export const cachePrefix = (base: string) => `stp-games ${base} `;
/** Cache of the large games and of the parts, common to all the versions. src/pwa/sw.js uses the same names. */
export const gamesCache = (base: string) => `${cachePrefix(base)}games`;
/** Address of the entry that says that a large game or a part is kept on this device. It is never requested. */
export const keptMark = (base: string, id: string) => `${base}kept/${id}`;
