// The one data file of the three Android apps: android/games.json. Node alone reads it, checks it
// and writes the resources of each game into android/app/generated/<id>/res, which
// android/app/build.gradle wires into one product flavor per game. No dependency, no network.
//
//   node scripts/android-games.mjs check       validates the file and that each game exists on the site
//   node scripts/android-games.mjs res         writes the generated resources (strings, colours)
//   node scripts/android-games.mjs assetlinks writes public/.well-known/assetlinks.json from the
//                                             fingerprints of android/fingerprints.json, or removes
//                                             it when there is none (absent as long as there is none)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const GAMES_FILE = 'android/games.json';
export const GENERATED = 'android/app/generated';
/** The fingerprints Google Play gives for each package, written by the owner; absent until then. */
export const FINGERPRINTS_FILE = 'android/fingerprints.json';
/** Where the site must serve the Digital Asset Links statements. */
export const ASSET_LINKS = 'public/.well-known/assetlinks.json';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The name after ca.senttech.games. is letters only: a package name is permanent once at Google. */
const PACKAGE = /^ca\.senttech\.games\.[a-z]+$/;
const COLOUR = /^#[0-9a-f]{6}$/i;
const AGE = /^[0-9]+\+$/;
const SITE = /^https:\/\/[a-z0-9.-]+$/;

const GAME_FIELDS = ['id', 'package', 'code', 'titles', 'start', 'colours', 'age'];

const fail = (message, where = 'games.json') => { throw new Error(`${where}: ${message}`); };

/** Parses and validates the data file. Throws on the first fault, with a word for whoever edits it. */
export function readGames(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail('not valid JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('top level must be an object');
  for (const key of Object.keys(data)) if (!['site', 'games'].includes(key)) fail(`unknown field ${key}`);
  if (typeof data.site !== 'string' || !SITE.test(data.site)) fail(`bad site ${data.site}: an https origin, no path`);
  if (!Array.isArray(data.games) || data.games.length === 0) fail('games must be a non-empty array');
  const ids = new Set();
  const packages = new Set();
  const games = data.games.map((game, at) => {
    const where = `game ${at + 1}`;
    if (!game || typeof game !== 'object' || Array.isArray(game)) fail(`${where}: not an object`);
    for (const key of Object.keys(game)) if (!GAME_FIELDS.includes(key)) fail(`${where}: unknown field ${key}`);
    for (const key of GAME_FIELDS) if (!(key in game)) fail(`${where}: missing ${key}`);
    const { id, package: name, code, titles, start, colours, age } = game;
    if (typeof id !== 'string' || !ID.test(id)) fail(`${where}: bad id ${id}`);
    if (ids.has(id)) fail(`duplicate id ${id}`);
    ids.add(id);
    if (typeof name !== 'string' || !PACKAGE.test(name)) fail(`${where}: bad package ${name}: ca.senttech.games.<letters only>`);
    if (packages.has(name)) fail(`duplicate package ${name}`);
    packages.add(name);
    if (!titles || typeof titles !== 'object' || Array.isArray(titles)) fail(`${where} (${id}): titles must be an object`);
    for (const key of Object.keys(titles)) if (!['fr', 'en'].includes(key)) fail(`${where} (${id}): unknown title language ${key}`);
    for (const lang of ['fr', 'en']) {
      if (typeof titles[lang] !== 'string' || !titles[lang].trim()) fail(`${where} (${id}): missing ${lang} title`);
    }
    let url;
    try {
      url = new URL(start);
    } catch {
      fail(`${where} (${id}): bad start address ${start}`);
    }
    // The start address opens straight on the game and carries the mark of the app: ?app=<id>.
    if (url.origin !== data.site || url.pathname !== '/' || url.search !== `?app=${id}` || url.hash !== `#/jeu/${id}`) {
      fail(`${where} (${id}): start must be ${data.site}/?app=${id}#/jeu/${id}`);
    }
    if (!colours || typeof colours !== 'object' || Array.isArray(colours)) fail(`${where} (${id}): colours must be an object`);
    for (const key of Object.keys(colours)) if (!['background', 'foreground'].includes(key)) fail(`${where} (${id}): unknown colour ${key}`);
    for (const key of ['background', 'foreground']) {
      if (typeof colours[key] !== 'string' || !COLOUR.test(colours[key])) fail(`${where} (${id}): bad ${key} colour ${colours[key]}`);
    }
    if (typeof age !== 'string' || !AGE.test(age)) fail(`${where} (${id}): bad age ${age}: a number followed by +`);
    // The version code of this package at Google. It belongs to the package alone and only grows:
    // before each upload of this app, raise it above the last code uploaded for this package.
    if (!Number.isInteger(code) || code < 1 || code > 2_100_000_000) fail(`${where} (${id}): bad code ${code}: an integer from 1 to 2100000000`);
    return { id, package: name, code, titles: { fr: titles.fr, en: titles.en }, start, colours: { background: colours.background, foreground: colours.foreground }, age };
  });
  return { site: data.site, games };
}

/** The ids of the file that are not games of the site: src/games/<id>/index.ts must exist. */
export function missingGames(games, root, exists = (path) => existsSync(path)) {
  return games.map(({ id }) => id).filter((id) => !exists(join(root, 'src/games', id, 'index.ts')));
}

/** XML text, escaped. */
const escaped = (value) => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&apos;');

/** A JSON text inside an Android string resource: each quote is written \" for Android, and only & < > are XML-escaped. */
const androidJson = (value) => JSON.stringify(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '\\"');

const XML = '<?xml version="1.0" encoding="utf-8"?>\n';

/** The resource files of one game, as pairs of path relative to its res folder and content. */
export function resFiles(game, site) {
  const bar = game.colours.background;
  // The web relation that lets the browser trust the app: the same site for every game.
  const statements = androidJson([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'web', site } }]);
  const strings = (title, more = '') => `${XML}<resources>\n    <string name="app_name">${escaped(title)}</string>${more}\n</resources>\n`;
  const colors = [
    ['colorPrimary', bar], ['colorPrimaryDark', bar],
    ['navigationColor', bar], ['navigationColorDark', bar],
    ['navigationDividerColor', bar], ['navigationDividerColorDark', bar],
    ['backgroundColor', bar],
    ['icon_background', game.colours.background], ['icon_foreground', game.colours.foreground],
  ];
  return [
    { path: 'values/strings.xml', content: strings(game.titles.fr, `\n    <string name="asset_statements" translatable="false">${statements}</string>`) },
    { path: 'values-en/strings.xml', content: strings(game.titles.en) },
    { path: 'values/colors.xml', content: `${XML}<resources>\n${colors.map(([name, value]) => `    <color name="${name}">${value}</color>`).join('\n')}\n</resources>\n` },
  ];
}

/** Writes the resources of every game under android/app/generated/<id>/res, and removes what a removed game left. */
export function writeRes(root, data) {
  const games = data.games;
  const base = join(root, GENERATED);
  const kept = new Set(games.map(({ id }) => id));
  let existing = [];
  try {
    existing = readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    // Nothing generated yet.
  }
  for (const stale of existing) if (!kept.has(stale)) rmSync(join(base, stale), { recursive: true, force: true });
  for (const game of games) {
    for (const { path, content } of resFiles(game, data.site)) {
      const file = join(base, game.id, 'res', path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
  }
  return games.map(({ id }) => join(GENERATED, id, 'res'));
}

// ---------- The Digital Asset Links file ----------

/** A SHA-256 certificate fingerprint as Google Play shows it: 32 bytes, hex pairs separated by colons. */
const FINGERPRINT = /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/;

/** Parses and validates the fingerprints Google gave, by package name. */
export function readFingerprints(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    fail('not valid JSON', 'fingerprints.json');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail('top level must be an object', 'fingerprints.json');
  const fingerprints = {};
  for (const [name, list] of Object.entries(data)) {
    if (!PACKAGE.test(name)) fail(`bad package ${name}`, 'fingerprints.json');
    if (!Array.isArray(list) || list.length === 0) fail(`${name}: an array of fingerprints`, 'fingerprints.json');
    for (const print of list) {
      if (typeof print !== 'string' || !FINGERPRINT.test(print)) fail(`${name}: bad fingerprint ${print}`, 'fingerprints.json');
    }
    fingerprints[name] = [...new Set(list.map((print) => print.toUpperCase()))];
  }
  return fingerprints;
}

/**
 * The assetlinks.json statements for the packages that have fingerprints, or null when there are
 * none. A fingerprint for a package that games.json does not name is a fault, not a statement.
 */
export function assetLinks(games, fingerprints) {
  const unknown = Object.keys(fingerprints).filter((name) => !games.some(({ package: name2 }) => name2 === name));
  if (unknown.length) fail(`not packages of games.json: ${unknown.join(', ')}`, 'fingerprints.json');
  const statements = games
    .filter(({ package: name }) => fingerprints[name]?.length)
    .map(({ package: name }) => ({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: name, sha256_cert_fingerprints: fingerprints[name] },
    }));
  return statements.length ? statements : null;
}

/**
 * Writes public/.well-known/assetlinks.json from the fingerprints, or removes it when there are
 * none: the file is absent as long as there is no fingerprint. Returns the written path or null.
 *
 * Note for whoever runs this: our publisher does NOT serve a folder that starts with a dot. The
 * release archive checker (scripts/deploy/publisher/release-check/archive.mjs, validateEntryPath)
 * refuses any segment that starts with a dot ("tar: hidden file refused"), so this file cannot be
 * published through the signed release pipeline as it is; nginx itself would serve it. Serving it
 * needs an explicit exception in the publisher, or another way to put the file on the host.
 */
export function writeAssetLinks(root, games, fingerprints) {
  const file = join(root, ASSET_LINKS);
  const statements = assetLinks(games, fingerprints);
  if (statements === null) {
    rmSync(file, { force: true });
    return null;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(statements, null, 2)}\n`);
  return ASSET_LINKS;
}

if (process.argv[1] === import.meta.filename) {
  const root = join(import.meta.dirname, '..');
  const [command] = process.argv.slice(2);
  const read = () => readGames(readFileSync(join(root, GAMES_FILE), 'utf8'));
  const fingerprints = () => {
    const file = join(root, FINGERPRINTS_FILE);
    return existsSync(file) ? readFingerprints(readFileSync(file, 'utf8')) : {};
  };
  if (command === 'check') {
    const { games } = read();
    const missing = missingGames(games, root);
    if (missing.length) {
      console.error(`Not games of the site: ${missing.join(', ')}`);
      process.exit(1);
    }
    assetLinks(games, fingerprints()); // validates the fingerprints file when there is one
    for (const game of games) console.log(`${game.id}: ${game.package}, code ${game.code}, "${game.titles.fr}" / "${game.titles.en}", ${game.age}`);
  } else if (command === 'res') {
    const data = read();
    for (const dir of writeRes(root, data)) console.log(`wrote ${dir}`);
  } else if (command === 'assetlinks') {
    const { games } = read();
    const written = writeAssetLinks(root, games, fingerprints());
    if (written === null) {
      console.log('no fingerprint: no .well-known/assetlinks.json (absent as long as there is none)');
    } else {
      console.log(`wrote ${written}`);
      console.log('note: the publisher refuses a folder that starts with a dot (release-check/archive.mjs: "hidden file refused"); serving this file needs an exception or another way.');
    }
  } else {
    console.error('usage: node scripts/android-games.mjs check | res | assetlinks');
    process.exit(1);
  }
}
