import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isBinaryExpression, isBindingElement, isCallExpression, isComputedPropertyName, isElementAccessExpression,
  isIdentifier, isImportDeclaration, isImportSpecifier, isLiteralTypeNode, isNoSubstitutionTemplateLiteral,
  isParenthesizedExpression, isPropertyAccessExpression, isPropertyAssignment, isStringLiteral, isTemplateExpression,
  isTypeAliasDeclaration, isUnionTypeNode, isVariableDeclaration, NodeFlags, SyntaxKind, type Node, type SourceFile,
} from 'typescript/ast';
import { API } from 'typescript/sync';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file: string) => readFileSync(join(root, file), 'utf8');
const storageFile = 'src/core/storage.ts';
const games = readdirSync(join(root, 'src/games'), { withFileTypes: true }).filter(item => item.isDirectory()).map(item => item.name);
const gridStore = 'src/grids/progress.ts';
const tileStore = 'src/tiles/store.ts';
const imageStore = 'src/shell/image.ts';

function walk(node: Node, visit: (node: Node) => void) {
  visit(node);
  node.forEachChild(child => walk(child, visit));
}

function parse<T>(api: API, file: string, code: string, inspect: (tree: SourceFile) => T): T {
  const lease = api.createSourceFile(join(root, file), code);
  try {
    return inspect(lease.sourceFile);
  } finally {
    lease.dispose();
  }
}

type Constants = ReadonlyMap<string, Node>;

function literal(node?: Node, constants?: Constants, seen = new Set<string>()): string | undefined {
  if (!node) return;
  if (isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (isIdentifier(node) && !seen.has(node.text)) {
    return literal(constants?.get(node.text), constants, new Set([...seen, node.text]));
  }
  if (isParenthesizedExpression(node)) return literal(node.expression, constants, seen);
  if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.PlusToken) {
    const left = literal(node.left, constants, seen), right = literal(node.right, constants, seen);
    if (left !== undefined && right !== undefined) return left + right;
  }
  if (isTemplateExpression(node)) {
    let text = node.head.text;
    for (const { expression, literal: tail } of node.templateSpans) {
      const part = literal(expression, constants, seen);
      if (part === undefined) return;
      text += part + tail.text;
    }
    return text;
  }
  return undefined;
}

function name(node: Node | undefined, constants?: Constants): string | undefined {
  if (!node) return;
  if (isIdentifier(node)) return node.text;
  if (isPropertyAccessExpression(node)) return node.name.text;
  if (isPropertyAssignment(node)) return name(node.name, constants);
  if (isBindingElement(node)) return name(node.propertyName, constants);
  if (isElementAccessExpression(node)) return literal(node.argumentExpression, constants);
  if (isComputedPropertyName(node)) return literal(node.expression, constants);
  if (isStringLiteral(node)) return node.text;
  return undefined;
}

const deviceStores = new Map<string, readonly string[]>([
  ['src/core/profileSpaces.ts', ['localStore', 'tabStore']],
  ['src/pwa/update.ts', ['tabStore']],
  ...[
    'src/gl3d/quality.ts', 'src/shell/account/storage.ts', imageStore, 'src/shell/language.ts',
    'src/shell/learning/store.ts', 'src/shell/sound/settings.ts', 'src/shell/viewStore.ts', 'src/voice/preferences.ts',
    'src/shell/flipperPurchase.ts',
  ].map(path => [path, ['localStore']] as const),
]);
const browserNames = new Set(['localStorage', 'sessionStorage', 'indexedDB', 'cookieStore', 'openDatabase', 'cookie']);
const cacheNames = new Set(['caches', 'CacheStorage', 'Cache']);
// The recorded loops are files of the site too, kept beside the packs once they are verified.
const siteCaches = new Set(['src/main.tsx', 'src/audio/recorded-file.ts', 'src/pwa/library.ts', 'src/pwa/sw.js', 'src/pwa/testSite.ts']);
const keyFactories = new Set(['profileKey', 'defaultProfileKey', 'deviceKey']);
const itemMethods = new Set(['getItem', 'setItem', 'removeItem']);

function inspect(file: string, tree: SourceFile, grids: string[] = [], tiles: string[] = []) {
  const faults = new Set<string>();
  const keys = new Set<string>();
  const aliases = new Map<string, string>();
  const constants = new Map<string, Node>();
  walk(tree, node => {
    if (isImportSpecifier(node) && node.propertyName) aliases.set(node.name.text, node.propertyName.text);
    if (isVariableDeclaration(node) && node.parent.flags & NodeFlags.Const && isIdentifier(node.name) && node.initializer) {
      constants.set(node.name.text, node.initializer);
    }
  });
  const original = (id = '') => {
    const seen = new Set<string>();
    while (!seen.has(id)) {
      seen.add(id);
      const value = constants.get(id);
      const next = aliases.get(id) ?? (value && name(value, constants));
      if (!next) break;
      id = next;
    }
    return id;
  };
  walk(tree, node => {
    const member = original(isStringLiteral(node) ? undefined : name(node, constants));
    if (file !== 'src/shell/testPage.ts' && browserNames.has(member)) faults.add('direct browser storage: ' + member);
    if (cacheNames.has(member) && !siteCaches.has(file)) faults.add('Cache API outside the site-file cache: ' + member);
    if ((member === 'localStore' || member === 'tabStore') && !deviceStores.get(file)?.includes(member)) {
      faults.add('device storage outside its owners: ' + member);
    }
    const text = literal(node, constants) ?? (isTemplateExpression(node) ? node.head.text : undefined);
    if (text?.startsWith('stp-games.')) faults.add('raw entry name: ' + text);
    if (!isCallExpression(node)) return;
    const called = original(name(node.expression, constants));
    const [argument] = node.arguments;
    const entry = literal(argument, constants);
    if (itemMethods.has(called) && entry !== undefined && !entry.startsWith('stp-games.')) faults.add('raw storage key: ' + entry);
    if (!keyFactories.has(called)) return;
    if (entry !== undefined) {
      keys.add(entry.startsWith('image.') ? 'image.<game>' : entry);
    } else if (argument && isIdentifier(argument) && argument.text === 'id' && (file === gridStore || file === tileStore)) {
      for (const id of file === gridStore ? grids : tiles) keys.add(id);
    } else if (file === imageStore && argument && isTemplateExpression(argument)
      && argument.head.text === 'image.' && argument.templateSpans.length === 1 && argument.templateSpans[0].literal.text === '') {
      keys.add('image.<game>');
    } else {
      faults.add('storage entry name cannot be determined');
    }
  });
  return { faults: [...faults], keys };
}

function ownersOf(entries: ReadonlyMap<string, ReadonlySet<string>>) {
  const owners = new Map<string, string[]>();
  for (const [file, keys] of entries) {
    for (const key of keys) {
      const paths = owners.get(key) ?? [];
      paths.push(file);
      owners.set(key, paths);
    }
  }
  return owners;
}

const duplicateOwners = (owners: ReturnType<typeof ownersOf>) => [...owners].filter(([, paths]) => paths.length > 1);

function declaredEntries(tree: SourceFile, type: string) {
  const declaration = tree.statements.find(node => isTypeAliasDeclaration(node) && node.name.text === type);
  if (!declaration || !isTypeAliasDeclaration(declaration) || !isUnionTypeNode(declaration.type)) {
    throw new Error('Missing storage entry union: ' + type);
  }
  return declaration.type.types.flatMap(node => isLiteralTypeNode(node) && isStringLiteral(node.literal) ? [node.literal.text] : []);
}

const sources = ['index.html', ...['src', 'public'].flatMap(folder =>
  readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter(file => file.isFile()).map(file => relative(root, join(file.parentPath, file.name))))].filter(file =>
  /\.(?:[cm]?[jt]sx?|html)$/.test(file) && !/\.(?:test|e2e)\.[jt]sx?$|\/testing\//.test(file));

test('storage entries have one owner and production code uses the approved storage APIs', () => {
  const api = new API();
  try {
    const entries = (type: string) => parse(api, storageFile, read(storageFile), tree => declaredEntries(tree, type));
    const grids = entries('GridEntry'), tiles = entries('TileEntry'), gameEntries = [...entries('GameEntry'), ...grids, ...tiles];
    const profile = entries('ProfileEntry');
    const device = [...entries('DeviceEntry'), 'active-slot', 'image.<game>', 'slot.<id>'];
    const all = [...profile, ...device, ...gameEntries];
    expect(new Set(all).size).toBe(all.length);

    const docs = read('docs/GAME_CONTRACT.md');
    const documented = (scope: string) => docs.split('\n').filter(line => line.startsWith('| ' + scope + ','))
      .flatMap(line => [...line.matchAll(/`([^`]+)`/g)].map(([, entry]) => entry)).sort();
    expect(documented('Profile')).toEqual([...profile, ...gameEntries].sort());
    expect(documented('Device')).toEqual(device.sort());

    const claims = new Map([[storageFile, new Set(['active-slot', 'slot.<id>'])]]);
    const faults: string[] = [];
    const usingGrid: string[] = [], usingTile: string[] = [];
    for (const file of sources) {
      if (file === storageFile) continue;
      const code = read(file);
      // Only the script bodies of the HTML pages are JavaScript.
      const html = file.endsWith('.html');
      const programs = html ? [...code.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(([, script]) => script) : [code];
      const keys = new Set<string>();
      const game = /^src\/games\/([^/]+)\//.exec(file)?.[1];
      for (const program of programs) {
        parse(api, html ? file + '.js' : file, program, tree => {
          const result = inspect(file, tree, grids, tiles);
          faults.push(...result.faults.map(fault => file + ': ' + fault));
          for (const key of result.keys) keys.add(key);
          if (game && file.endsWith('/index.ts')) {
            const calls = new Set<string>();
            walk(tree, node => {
              if (isCallExpression(node)) calls.add(name(node.expression) ?? '');
            });
            if (['gridGame', 'turnGame', 'pondsGame'].some(call => calls.has(call))) usingGrid.push(game);
            if (calls.has('createTileGame') || tree.statements.some(statement => isImportDeclaration(statement)
              && literal(statement.moduleSpecifier) === '../../tiles/store')) usingTile.push(game);
          }
        });
      }
      for (const key of keys) {
        if (game && key.split('.')[0] !== game) faults.push(file + ': entry belongs to another game or the shell: ' + key);
      }
      if (keys.size) claims.set(file, keys);
    }

    expect(faults).toEqual([]);
    expect(usingGrid.sort()).toEqual(grids.sort());
    expect(usingTile.sort()).toEqual(tiles.sort());
    const owners = ownersOf(claims);
    expect([...owners.keys()].sort()).toEqual(all.sort());
    expect(duplicateOwners(owners)).toEqual([]);
    // The shipped Flipper entitlement keeps its original game-prefixed key at device scope.
    const flipperEntitlement = 'flipper.play-entitlement.v1';
    expect(device).toContain(flipperEntitlement);
    expect(owners.get(flipperEntitlement)).toEqual(['src/shell/flipperPurchase.ts']);
    for (const key of [...profile, ...device.filter(key => key !== flipperEntitlement)]) expect(games, key).not.toContain(key.split('.')[0]);
    for (const key of gameEntries) expect(games, key).toContain(key.split('.')[0]);
  } finally {
    api.close();
  }
});

test.each([
  ['src/shell/language.ts', 'localStore().setItem("stp-games.x", "value")', 'raw entry name: stp-games.x'],
  ['src/other.ts', "window['local' + 'Storage'].clear()", 'direct browser storage: localStorage'],
  ['src/other.ts', "const part = 'Storage'; const key = `local${part}`; window[key].clear()", 'direct browser storage: localStorage'],
  ['src/other.ts', "window[`local${'Storage'}`].clear()", 'direct browser storage: localStorage'],
  ['src/other.ts', "const {'localStorage': s} = window; s.clear()", 'direct browser storage: localStorage'],
  ['src/other.ts', "const wrapped = {'localStorage': s}", 'direct browser storage: localStorage'],
  ['src/other.ts', "const mime = 'image/*'; window.localStorage.clear(); /* end */", 'direct browser storage: localStorage'],
  ['src/other.ts', 'localStore().clear()', 'device storage outside its owners: localStore'],
  ['src/other.ts', "await (await caches.open('player')).put(path, response)", 'Cache API outside the site-file cache: caches'],
])('rejects a storage bypass in %s via %s', (file, code, fault) => {
  const api = new API();
  try {
    expect(parse(api, file, code, tree => inspect(file, tree).faults)).toContain(fault);
  } finally {
    api.close();
  }
});

test.each([
  ['saved', 'src/shell/saved.ts'],
  ['echecs', 'src/games/echecs/store.ts'],
])('detects a second declaration of %s in another module', (entry, owner) => {
  const api = new API();
  try {
    const second = 'src/other.ts';
    const keys = parse(api, second,
      "import { profileKey as key } from './core/storage'; const k = key; const duplicate = k('" + entry + "');",
      tree => inspect(second, tree).keys);
    const claims = new Map([[owner, new Set([entry])], [second, keys]]);
    expect(duplicateOwners(ownersOf(claims))).toEqual([[entry, [owner, second]]]);
  } finally {
    api.close();
  }
});
