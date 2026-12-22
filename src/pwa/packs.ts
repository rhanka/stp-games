// Runs when the site is built: which files belong to each game, and whether they stay within their budget.
import { gzipSync } from 'node:zlib';
import type { Pack } from './pack.ts';

/** The part of an entry of the bundle used here. */
export interface BundleFile {
  type: 'chunk' | 'asset';
  isEntry?: boolean;
  facadeModuleId?: string | null;
  imports?: string[];
  dynamicImports?: string[];
  viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> };
}
export type Bundle = Readonly<Record<string, BundleFile>>;

export interface GameWeight {
  id: string;
  weight?: 'light' | 'large';
}

/** Every file reached from these ones. The files of the page do not count its dynamic imports: those are the games. */
function reach(bundle: Bundle, starts: readonly string[], dynamic: boolean): Set<string> {
  const found = new Set<string>();
  const visit = (name: string) => {
    if (found.has(name)) return;
    found.add(name);
    const file = bundle[name];
    if (file?.type !== 'chunk') return;
    for (const next of [...(file.imports ?? []), ...(dynamic ? file.dynamicImports ?? [] : [])]) visit(next);
    for (const next of [...(file.viteMetadata?.importedCss ?? []), ...(file.viteMetadata?.importedAssets ?? [])]) visit(next);
  };
  starts.forEach(visit);
  return found;
}

/** The files that the page itself loads. */
export function findCore(bundle: Bundle): Set<string> {
  return reach(bundle, Object.keys(bundle).filter((name) => bundle[name].isEntry), false);
}

/** The files of each game that the page has not loaded already. A file shared by several games is in each of their lists. */
export function findPacks(bundle: Bundle, games: readonly GameWeight[]): Map<string, string[]> {
  const core = findCore(bundle);
  return new Map(games.map(({ id }) => {
    const start = Object.keys(bundle).find((name) => bundle[name].facadeModuleId?.replaceAll('\\', '/').endsWith(`/src/games/${id}/index.ts`));
    if (!start || core.has(start)) throw new Error(`The game ${id} has no file of its own in the build`);
    const files = [...reach(bundle, [start], true)].filter((name) => !core.has(name)).sort();
    // An old page asks for its files by address alone: the address has to change with the content.
    for (const name of files) if (!/^assets\/[^/]+-[\w-]{8}\.\w+$/.test(name)) throw new Error(`No hash in the name of ${name}`);
    return [id, files];
  }));
}

const KB = 1000;
/** Limits in bytes, as transferred. A game above the first one has to say that it is `large`, which is a visible line of its code. */
export const LIMITS = { core: 130 * KB, light: 40 * KB, large: 8000 * KB, file: 2000 * KB } as const;

/** Compressed size for text, as hosts send it, and the real size for the rest. */
export const transferSize = (path: string, data: Uint8Array) => (/\.(js|css|html|json|svg|webmanifest|txt)$/.test(path) ? gzipSync(data).length : data.length);

/** The table of the sizes. A limit that is exceeded stops the build. */
export function checkBudgets(core: number, games: readonly GameWeight[], packs: ReadonlyMap<string, readonly string[]>, sizes: ReadonlyMap<string, number>): string {
  const wrong: string[] = [];
  const line = (name: string, size: number, limit: number) => {
    if (size > limit) wrong.push(`${name}: ${size} bytes, over the limit of ${limit}`);
    return `${name.padEnd(28)} ${(size / KB).toFixed(1).padStart(8)} / ${limit / KB} kB`;
  };
  const table = [line('core', core, LIMITS.core)];
  for (const { id, weight = 'light' } of games) {
    const files = packs.get(id)!;
    table.push(line(`${id} (${weight})`, files.reduce((sum, path) => sum + sizes.get(path)!, 0), LIMITS[weight]));
    for (const path of files) if (sizes.get(path)! > LIMITS.file) wrong.push(`${path}: over the limit of ${LIMITS.file} bytes for one file`);
  }
  if (wrong.length > 0) throw new Error(`Too large to download:\n${wrong.join('\n')}`);
  return table.join('\n');
}

/** Written in the page: a page always knows the files of its own version, even once the site has another one. */
export function packsMeta(packs: readonly Pack[]): string {
  const content = JSON.stringify(packs).replaceAll('&', '&amp;').replaceAll("'", '&#39;').replaceAll('<', '&lt;');
  return `<meta name="packs" content='${content}'>`;
}
