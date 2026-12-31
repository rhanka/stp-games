import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ASSET_LINKS, GENERATED, assetLinks, missingGames, readFingerprints, readGames, resFiles, writeAssetLinks, writeRes } from './android-games.mjs';

const game = {
  id: 'flipper',
  package: 'ca.senttech.games.flipper',
  code: 20189,
  titles: { fr: 'Flipper des histoires', en: 'Storybook Pinball' },
  start: 'https://games.sent-tech.ca/?app=flipper#/jeu/flipper',
  colours: { background: '#25475c', foreground: '#f4e8cc' },
  age: '13+',
};
const file = (one: unknown = game) => JSON.stringify({ site: 'https://games.sent-tech.ca', games: [one] });

it('reads the data file of the three apps', () => {
  const { site, games } = readGames(file());
  expect(site).toBe('https://games.sent-tech.ca');
  expect(games).toEqual([game]);
});

it('refuses what is not the convention', () => {
  const bad = (mutate: Record<string, unknown>) => {
    const one = { ...game, ...mutate };
    return () => readGames(file(one));
  };
  expect(bad({ id: 'Flipper' })).toThrow('bad id');
  expect(bad({ id: 'flipper_2' })).toThrow('bad id');
  expect(bad({ package: 'ca.senttech.games.flipper2' })).toThrow('letters only');
  expect(bad({ package: 'ca.senttech.games.la-barque' })).toThrow('letters only');
  expect(bad({ package: 'ca.senttech.other.flipper' })).toThrow('bad package');
  expect(bad({ titles: { fr: 'Flipper' } })).toThrow('missing en title');
  expect(bad({ titles: { fr: '', en: 'Storybook Pinball' } })).toThrow('missing fr title');
  expect(bad({ start: 'https://games.sent-tech.ca/#/jeu/flipper' })).toThrow('start must be');
  expect(bad({ start: 'https://games.sent-tech.ca/?app=other#/jeu/flipper' })).toThrow('start must be');
  expect(bad({ start: 'https://other.example/?app=flipper#/jeu/flipper' })).toThrow('start must be');
  expect(bad({ start: 'http://games.sent-tech.ca/?app=flipper#/jeu/flipper' })).toThrow('start must be');
  expect(bad({ colours: { background: '#25475c' } })).toThrow('bad foreground colour');
  expect(bad({ colours: { background: 'red', foreground: '#f4e8cc' } })).toThrow('bad background colour');
  expect(bad({ age: '13' })).toThrow('bad age');
  expect(bad({ age: 'all' })).toThrow('bad age');
  expect(bad({ code: 0 })).toThrow('bad code');
  expect(bad({ code: -1 })).toThrow('bad code');
  expect(bad({ code: 1.5 })).toThrow('bad code');
  expect(bad({ code: '20189' })).toThrow('bad code');
  expect(bad({ code: 2_100_000_001 })).toThrow('bad code');
  expect(bad({ code: undefined })).toThrow('missing code');
  expect(bad({ extra: 1 })).toThrow('unknown field extra');
  expect(() => readGames('{"site": "https://games.sent-tech.ca", "games": []}')).toThrow('non-empty');
  expect(() => readGames('not json')).toThrow('not valid JSON');
  expect(() => readGames(JSON.stringify({ site: 'https://games.sent-tech.ca', games: [game], other: 1 }))).toThrow('unknown field other');
});

it('refuses two games with the same id or the same package', () => {
  const two = JSON.stringify({ site: 'https://games.sent-tech.ca', games: [game, { ...game, package: 'ca.senttech.games.other' }] });
  expect(() => readGames(two)).toThrow('duplicate id');
  const again = JSON.stringify({ site: 'https://games.sent-tech.ca', games: [game, { ...game, id: 'other', start: 'https://games.sent-tech.ca/?app=other#/jeu/other' }] });
  expect(() => readGames(again)).toThrow('duplicate package');
});

it('writes the strings of both languages, the web relation and the colours of the game', () => {
  const site = 'https://games.sent-tech.ca';
  const files = resFiles({ ...game, titles: { fr: 'L’’ <histoire> & "co"', en: 'Storybook Pinball' } }, site);
  const fr = files.find(({ path }) => path === 'values/strings.xml')!.content;
  expect(fr).toContain('<string name="app_name">L’’ &lt;histoire&gt; &amp; &quot;co&quot;</string>');
  expect(fr).toContain('<string name="asset_statements" translatable="false">');
  expect(fr).toContain('\\"site\\":\\"https://games.sent-tech.ca\\"');
  expect(fr).toContain('delegate_permission/common.handle_all_urls');
  const en = files.find(({ path }) => path === 'values-en/strings.xml')!.content;
  expect(en).toContain('<string name="app_name">Storybook Pinball</string>');
  expect(en).not.toContain('asset_statements');
  const colors = files.find(({ path }) => path === 'values/colors.xml')!.content;
  expect(colors).toContain('<color name="colorPrimary">#25475c</color>');
  expect(colors).toContain('<color name="backgroundColor">#25475c</color>');
  expect(colors).toContain('<color name="icon_background">#25475c</color>');
  expect(colors).toContain('<color name="icon_foreground">#f4e8cc</color>');
});

let root: string;
beforeEach(() => (root = mkdtempSync(join(tmpdir(), 'stp-games-android-'))));
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('writes the generated resources of each game and removes what a removed game left', () => {
  const other = {
    ...game, id: 'degringolade', package: 'ca.senttech.games.gommebrulee',
    titles: { fr: 'Gomme brûlée', en: 'Burnt Rubber' },
    start: 'https://games.sent-tech.ca/?app=degringolade#/jeu/degringolade',
  };
  const data = { site: 'https://games.sent-tech.ca', games: [game, other] };
  const written = writeRes(root, data);
  expect(written).toEqual([join(GENERATED, 'flipper', 'res'), join(GENERATED, 'degringolade', 'res')]);
  expect(readFileSync(join(root, GENERATED, 'flipper', 'res', 'values', 'strings.xml'), 'utf8')).toContain('Flipper des histoires');
  expect(readFileSync(join(root, GENERATED, 'degringolade', 'res', 'values-en', 'strings.xml'), 'utf8')).toContain('Burnt Rubber');
  writeRes(root, { ...data, games: [other] });
  expect(() => readFileSync(join(root, GENERATED, 'flipper', 'res', 'values', 'strings.xml'))).toThrow();
  expect(readFileSync(join(root, GENERATED, 'degringolade', 'res', 'values', 'strings.xml'), 'utf8')).toContain('Gomme brûlée');
});

it('finds the ids that are not games of the site', () => {
  mkdirSync(join(root, 'src/games/flipper'), { recursive: true });
  writeFileSync(join(root, 'src/games/flipper/index.ts'), 'export default {}');
  expect(missingGames([game], root)).toEqual([]);
  expect(missingGames([game, { ...game, id: 'inconnu' }], root)).toEqual(['inconnu']);
});

// ---------- The Digital Asset Links file ----------

const print = (byte = 'ab') => Array(32).fill(byte).join(':');

it('reads the fingerprints Google gave, by package', () => {
  const fingerprints = readFingerprints(JSON.stringify({ 'ca.senttech.games.flipper': [print(), print('CD'), print()] })) as Record<string, string[]>;
  expect(fingerprints['ca.senttech.games.flipper']).toEqual([print('AB'), print('CD')]); // uppercased, deduplicated
  expect(() => readFingerprints('not json')).toThrow('fingerprints.json: not valid JSON');
  expect(() => readFingerprints(JSON.stringify({ 'ca.senttech.games.flipper': [] }))).toThrow('an array of fingerprints');
  expect(() => readFingerprints(JSON.stringify({ 'ca.senttech.games.flipper': ['ABCD'] }))).toThrow('bad fingerprint');
  expect(() => readFingerprints(JSON.stringify({ 'ca.senttech.games.flipper': [print().toLowerCase().replaceAll(':', '')] }))).toThrow('bad fingerprint');
  expect(() => readFingerprints(JSON.stringify({ 'ca.senttech.other.flipper': [print()] }))).toThrow('bad package');
});

it('builds one statement per package that has fingerprints, and none without', () => {
  const games = [game, { ...game, id: 'degringolade', package: 'ca.senttech.games.gommebrulee', start: 'https://games.sent-tech.ca/?app=degringolade#/jeu/degringolade' }];
  expect(assetLinks(games, {})).toBeNull();
  const statements = assetLinks(games, { 'ca.senttech.games.flipper': [print('AB')] });
  expect(statements).toEqual([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'ca.senttech.games.flipper', sha256_cert_fingerprints: [print('AB')] },
  }]);
  expect(() => assetLinks(games, { 'ca.senttech.games.inconnu': [print()] })).toThrow('not packages of games.json');
});

it('writes the file when there are fingerprints, and removes it when there are none', () => {
  const data = { site: 'https://games.sent-tech.ca', games: [game] };
  const written = writeAssetLinks(root, data.games, { 'ca.senttech.games.flipper': [print('AB')] });
  expect(written).toBe(ASSET_LINKS);
  const text = readFileSync(join(root, ASSET_LINKS), 'utf8');
  expect(JSON.parse(text)).toEqual([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'ca.senttech.games.flipper', sha256_cert_fingerprints: [print('AB')] },
  }]);
  // Absent as long as there is none: a stale file is removed.
  expect(writeAssetLinks(root, data.games, {})).toBeNull();
  expect(() => readFileSync(join(root, ASSET_LINKS))).toThrow();
  expect(writeAssetLinks(root, data.games, {})).toBeNull(); // removing what is not there is not a fault
});
