import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const map = readFileSync(new URL('SPLIT.md', root), 'utf8');
const games = 'STP Games Free Play Licence 1.0';

function rows(heading: string) {
  const section = map.split(`\n## ${heading}\n`)[1].split('\n## ')[0];
  return section.split('\n').filter((line) => line.startsWith('| `')).map((line) => {
    const [, left, right] = line.split('|');
    const paths = (cell: string) => Array.from(cell.matchAll(/`([^`]+)`/g), ([, path]) => path);
    return { left: paths(left), right: paths(right), licence: right.trim() };
  });
}

it('assigns every tracked path exactly once and reconciles the published counts', () => {
  const tracked = execFileSync('git', ['ls-files', '--cached', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0').filter(Boolean);
  const owners = new Map<string, string>();
  function assign(pattern: string, licence: string) {
    const matches = tracked.filter((path) => {
      if (pattern.endsWith('/**')) return path.startsWith(pattern.slice(0, -2));
      if (pattern.endsWith('/*.mp3')) {
        const directory = pattern.slice(0, -5);
        return path.startsWith(directory) && !path.slice(directory.length).includes('/') && path.endsWith('.mp3');
      }
      return path === pattern;
    });
    expect(matches.length, pattern).toBeGreaterThan(0);
    for (const path of matches) {
      expect(owners.has(path), `${path} already assigned to ${owners.get(path)}`).toBe(false);
      owners.set(path, licence);
    }
  }

  const engine = rows('Engine inventory');
  expect(engine.length).toBeGreaterThan(0);
  for (const { left: [directory], right: files } of engine) {
    expect(files.length, directory).toBeGreaterThan(0);
    for (const file of files) {
      expect(file, 'engine entries must name direct files').not.toMatch(/[/\\*?!\[\]]/);
      const path = directory === '.' ? file : `${directory}/${file}`;
      expect(path, 'game files cannot enter the engine inventory').not.toMatch(/^src\/games(?:\/|$)/);
      assign(path, 'Apache 2.0');
    }
  }

  const whole = rows('Whole-path assignments');
  expect(whole.length).toBeGreaterThan(0);
  for (const { left: paths, licence } of whole) {
    for (const path of paths) assign(path, licence);
  }
  // The games licence covers first-party paths left after these assignments.
  for (const path of tracked) if (!owners.has(path)) owners.set(path, games);

  const privateService = /^(?:services\/games\/|src\/(?:duo\/|core\/net\/|games\/aligne-4\/online\/)|docs\/SERVICE_GAMES\.md$)/;
  const counts: Record<string, number> = {};
  let privateCount = 0;
  for (const [path, licence] of owners) {
    if (privateService.test(path)) {
      expect(licence, path).toBe(games);
      privateCount++;
    } else {
      counts[licence] = (counts[licence] ?? 0) + 1;
    }
  }
  const privateInventory = readFileSync(new URL('docs/SERVICE_GAMES.md', root), 'utf8');
  expect(privateInventory).toContain(`| Games service, Duo, network code, online referee and this document | ${privateCount} |`);
  const summary = map.split('| Whole-path assignment | Tracked paths |\n')[1].split('\n\n')[0];
  const published = Object.fromEntries(Array.from(summary.matchAll(/^\| ([^|]+?) \| ([\d,]+) \|$/gm),
    ([, licence, value]) => [licence, Number(value.replaceAll(',', ''))]));
  expect(counts).toEqual(published);
  expect(owners.size).toBe(tracked.length);
  expect(summary).toContain(`| **Total** | **${(tracked.length - privateCount).toLocaleString('en-US')}** |`);
});

it('points both npm manifests to the repository licence map', () => {
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL('package-lock.json', root), 'utf8'));
  expect(manifest.license).toBe('SEE LICENSE IN LICENSE');
  expect(lock.packages[''].license).toBe(manifest.license);
  expect(lock.packages[''].version).toBe(manifest.version);
});

it('preserves the publisher’s Apache 2.0 licence byte for byte', () => {
  const bytes = readFileSync(new URL('LICENSE-APACHE', root));
  expect(createHash('sha256').update(bytes).digest('hex'))
    .toBe('cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30');
});
