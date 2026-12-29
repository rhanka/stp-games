import { deepEqual, ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { describe, pack } from '../../../release.mjs';
import { archiveLimits } from '../release-check/check.mjs';
import { loadSites, parseTarGzip } from '../scripts/publish.mjs';

test('publisher, verifier and both sites use the same release limits', () => {
  for (const site of loadSites(new URL('../sites.json', import.meta.url))) {
    const { maxArchiveBytes, maxTotalBytes, maxFiles } = site;
    deepEqual({ maxArchiveBytes, maxTotalBytes, maxFiles }, archiveLimits);
  }
  deepEqual(archiveLimits, { maxArchiveBytes: 32 * 1024 ** 2, maxTotalBytes: 50 * 1024 ** 2, maxFiles: 2000 });
});

test('the build fits in 95% of each release limit in sites.json', () => {
  const directory = process.env.DEPLOY_BUILD_DIR ?? 'dist';
  const temp = mkdtempSync(join(tmpdir(), 'games-budget-'));
  try {
    const manifest = describe(directory, '0.0.0', 'budget');
    const output = join(temp, 'release');
    const date = Number(execFileSync('git', ['show', '--no-patch', '--format=%ct', 'HEAD'], { encoding: 'utf8' }));
    pack(directory, output, manifest, date);
    const archive = join(output, 'stp-games-0.0.0.tar.gz');
    const [site] = loadSites(new URL('../sites.json', import.meta.url));
    const counts = [
      ['archive bytes', statSync(archive).size, site.maxArchiveBytes],
      ['unpacked bytes', manifest.files.reduce((sum, file) => sum + file.size, 0), site.maxTotalBytes],
      ['files', manifest.files.length, site.maxFiles],
    ];
    const figures = counts.map(([name, size, limit]) =>
      `${name} ${size}/${limit} (${(100 * size / limit).toFixed(1)}%, budget ${Math.floor(limit * 0.95)})`).join(', ');
    console.log(figures);
    ok(counts.every(([, size, limit]) => size <= Math.floor(limit * 0.95)), figures);
    parseTarGzip(readFileSync(archive), archiveLimits);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
