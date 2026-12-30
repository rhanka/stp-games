import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const map = readFileSync(new URL('SPLIT.md', root), 'utf8');

function rows(heading: string) {
  const section = map.split(`\n## ${heading}\n`)[1].split('\n## ')[0];
  return section.split('\n').filter((line) => line.startsWith('| `')).map((line) => {
    const [, left, right] = line.split('|');
    const paths = (cell: string) => Array.from(cell.matchAll(/`([^`]+)`/g), ([, path]) => path);
    return { left: paths(left), right: paths(right) };
  });
}

it('assigns matching tracked paths to at most one licence class', () => {
  const tracked = execFileSync('git', ['ls-files', '--cached', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0').filter(Boolean);
  const owners = new Map<string, string>();
  function assign(pattern: string, licence: string) {
    const matches = tracked.filter((path) => pattern.endsWith('/**')
      ? path.startsWith(pattern.slice(0, -2))
      : path === pattern);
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
      assign(path, 'engine');
    }
  }

  const upstream = rows('Upstream paths and mixed-file exceptions');
  expect(upstream.length).toBeGreaterThan(0);
  for (const { left: paths } of upstream) {
    for (const path of paths) assign(path, 'upstream');
  }
  // The games licence covers first-party paths left after these assignments.
});

it('preserves the publisher’s Apache 2.0 licence byte for byte', () => {
  const bytes = readFileSync(new URL('LICENSE-APACHE', root));
  expect(createHash('sha256').update(bytes).digest('hex'))
    .toBe('cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30');
});
