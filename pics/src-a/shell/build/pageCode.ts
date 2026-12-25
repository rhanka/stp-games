// Runs when the site is built.
/** The part of a module of the bundler used here. */
interface ModuleLinks { readonly importers: readonly string[] }
type Links = (id: string) => ModuleLinks | null;

/** Whether this file imports the module, straight or through others, without `import()`. */
function isNeededBy(start: string, id: string, links: Links): boolean {
  const seen = new Set([id]);
  for (const module of seen) {
    if (module !== id && module.endsWith(start)) return true;
    for (const importer of links(module)?.importers ?? []) seen.add(importer);
  }
  return false;
}

/**
 * All that src/main.tsx needs goes in one file. Left to itself, the bundler makes one for each way of sharing, with the rest of the shell, the page of the
 * settings or the games: they compress less well, and the first page has to load them all anyway. What the first script needs comes before, by itself: src/start.ts.
 */
export const pageCode = {
  name(id: string, bundler: { getModuleInfo: Links }) {
    const links: Links = (module) => bundler.getModuleInfo(module);
    return isNeededBy('/src/main.tsx', id, links) && !isNeededBy('/src/start.ts', id, links) ? 'page' : null;
  },
};
