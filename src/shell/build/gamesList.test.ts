import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAMES_LIST_FILE, gamesList, gamesListFile, MAX_GAMES } from './gamesList.ts';

const tempDirs: string[] = [];

function makeTempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'stp-games-list-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('gamesList', () => {
  it('returns exactly schemaVersion, version and sorted games without mutating input', () => {
    const input = ['zeta-2', 'alpha', 'mid-1'];
    const result = gamesList('0.2.160', input);
    expect(result).toEqual({
      schemaVersion: 1,
      version: '0.2.160',
      games: ['alpha', 'mid-1', 'zeta-2'],
    });
    expect(Object.keys(result)).toEqual(['schemaVersion', 'version', 'games']);
    expect(input).toEqual(['zeta-2', 'alpha', 'mid-1']);
    expect(JSON.stringify(result)).toBe('{"schemaVersion":1,"version":"0.2.160","games":["alpha","mid-1","zeta-2"]}');
  });

  it('accepts boundary valid ids and 2,000 entries', () => {
    const maxId = 'a'.repeat(128);
    expect(gamesList('1.0.0', ['a', '0', '-', maxId]).games).toEqual(['-', '0', 'a', maxId]);
    const many = Array.from({ length: MAX_GAMES }, (_, index) => `g-${index}`);
    expect(gamesList('1.0.0', many).games).toHaveLength(MAX_GAMES);
  });

  it('rejects invalid version', () => {
    for (const bad of ['', ' ', '0.2.160 ', '0.2.160\n', 'a b']) {
      expect(() => gamesList(bad, ['alpha'])).toThrow();
    }
  });

  it('rejects invalid ids, duplicates and more than 2,000 games', () => {
    for (const bad of ['', 'Alpha', 'has_underscore', 'has.dot', 'has space', 'a'.repeat(129), 'é']) {
      expect(() => gamesList('0.2.160', [bad])).toThrow();
    }
    expect(() => gamesList('0.2.160', ['alpha', 'beta', 'alpha'])).toThrow();
    const tooMany = Array.from({ length: MAX_GAMES + 1 }, (_, index) => `g-${index}`);
    expect(() => gamesList('0.2.160', tooMany)).toThrow();
  });
});

describe('gamesListFile', () => {
  it('emits games-list.json during build with only src/games directories that have look.ts', () => {
    const root = makeTempRoot();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.2.160' }));
    mkdirSync(join(root, 'src', 'games', 'zeta'), { recursive: true });
    writeFileSync(join(root, 'src', 'games', 'zeta', 'look.ts'), 'export const look = {};\n');
    mkdirSync(join(root, 'src', 'games', 'alpha'), { recursive: true });
    writeFileSync(join(root, 'src', 'games', 'alpha', 'look.ts'), 'export const look = {};\n');
    mkdirSync(join(root, 'src', 'games', 'without-look'), { recursive: true });
    writeFileSync(join(root, 'src', 'games', 'without-look', 'game.ts'), 'export {};\n');
    writeFileSync(join(root, 'src', 'games', 'look.ts'), 'export {};\n');

    const emitFile = vi.fn();
    const plugin = gamesListFile();
    expect(plugin.apply).toBe('build');
    expect(typeof plugin.configResolved).toBe('function');
    expect(typeof plugin.generateBundle).toBe('function');

    (plugin.configResolved as unknown as (config: { root: string }) => void)({ root });
    (plugin.generateBundle as unknown as (this: { emitFile: typeof emitFile }) => void).call({ emitFile });

    expect(emitFile).toHaveBeenCalledTimes(1);
    expect(emitFile).toHaveBeenCalledWith({
      type: 'asset',
      fileName: GAMES_LIST_FILE,
      source: '{"schemaVersion":1,"version":"0.2.160","games":["alpha","zeta"]}',
    });
  });

  it('throws when a game directory with look.ts has an invalid id', () => {
    const root = makeTempRoot();
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.2.160' }));
    mkdirSync(join(root, 'src', 'games', 'Bad_Id'), { recursive: true });
    writeFileSync(join(root, 'src', 'games', 'Bad_Id', 'look.ts'), 'export const look = {};\n');

    const emitFile = vi.fn();
    const plugin = gamesListFile();
    (plugin.configResolved as unknown as (config: { root: string }) => void)({ root });
    expect(() =>
      (plugin.generateBundle as unknown as (this: { emitFile: typeof emitFile }) => void).call({ emitFile }),
    ).toThrow();
    expect(emitFile).not.toHaveBeenCalled();
  });
});
