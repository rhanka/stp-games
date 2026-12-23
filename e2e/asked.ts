import type { Pack } from '../src/pwa/pack';

/**
 * The games whose own code was asked for, from the addresses of the requests. A file that several games share says nothing about which one
 * was opened: every game has the colours in its list, so one game is enough to ask for a file of all of them.
 */
export function gamesAsked(packs: readonly Pack[], asked: Iterable<string>, page: string): string[] {
  const addresses = new Set(asked);
  const owners = new Map<string, number>();
  for (const { files } of packs) for (const [path] of files) owners.set(path, (owners.get(path) ?? 0) + 1);
  return packs.filter(({ files }) => files.some(([path]) => owners.get(path) === 1 && addresses.has(new URL(path, page).href))).map(({ id }) => id);
}
