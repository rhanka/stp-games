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
 * The first page and the game shell each load their static dependencies together, which also lets those dependencies compress together.
 * What the first script needs comes before both, by itself: src/start.ts.
 */
export const pageCode = {
  name(id: string, bundler: { getModuleInfo: Links }) {
    const links: Links = (module) => bundler.getModuleInfo(module);
    if (isNeededBy('/src/start.ts', id, links)) return null;
    if (isNeededBy('/src/main.tsx', id, links)) return 'page';
    return isNeededBy('/src/shell/rest.ts', id, links) ? 'game-shell' : null;
  },
};
