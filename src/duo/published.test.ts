import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, type Plugin } from 'vite';
import { expect, it, vi } from 'vitest';

const privateModules = /\/(?:src\/(?:core\/net|duo|games\/[^/]+\/online)|services\/games)\//;
// These routes already belong to the release's account and ratings screens.
const releaseRoutes = new Set([
  '/api/games/v1/feedbacks/aggregates', '/api/games/v1/feedbacks/mine/all',
  '/api/games/v1/feedbacks/rating', '/api/games/v1/feedbacks/texts',
  '/api/games/v1/me', '/api/games/v1/me/age', '/api/games/v1/me/erase',
  '/api/games/v1/me/export', '/api/games/v1/session/end',
]);

it('the production build ships no Duo entry, code or new Games API route', async () => {
  const boundary: Plugin = {
    name: 'test:public-games-boundary',
    load(id) {
      if (privateModules.test(id)) this.error(`Private Games module in public build: ${id}`);
    },
  };
  const outDir = mkdtempSync(join(tmpdir(), 'games-published-'));
  vi.stubEnv('NODE_ENV', 'production');
  try {
    await build({ configLoader: 'runner', envDir: false, logLevel: 'silent', plugins: [boundary], build: { outDir, emptyOutDir: true } });
    const files = readdirSync(outDir, { recursive: true, withFileTypes: true }).filter((file) => file.isFile())
      .map((file) => join(file.parentPath, file.name).slice(outDir.length + 1));
    expect(files).toContain('index.html');
    expect(files.filter((file) => /(^|\/)(duo|trial|rooms)([-/.]|$)/i.test(file))).toEqual([]);
    for (const file of files) {
      const content = readFileSync(join(outDir, file), 'latin1');
      expect(/\/rooms\/ws|g-duo/.test(content), file).toBe(false);
      const routes = content.match(/\/api\/games[\w/-]*/g) ?? [];
      expect(routes.filter((route) => !releaseRoutes.has(route)), file).toEqual([]);
    }
  } finally {
    vi.unstubAllEnvs();
    rmSync(outDir, { recursive: true, force: true });
  }
}, 140_000);
