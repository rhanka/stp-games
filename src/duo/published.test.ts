import { build, type Plugin, type Rolldown } from 'vite';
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
  vi.stubEnv('NODE_ENV', 'production');
  try {
    const result = await build({ configLoader: 'runner', envDir: false, logLevel: 'silent', plugins: [boundary], build: { write: false } }) as Rolldown.RolldownOutput;
    const files = result.output.map((file) => file.fileName);
    expect(files).toContain('index.html');
    expect(files.filter((file) => /(^|\/)(duo|trial|rooms)([-/.]|$)/i.test(file))).toEqual([]);
    for (const file of result.output) {
      if (file.type === 'chunk' || file.fileName.endsWith('.html')) {
        const content = file.type === 'chunk' ? file.code : file.source.toString();
        expect(/\/rooms\/ws|g-duo/.test(content), file.fileName).toBe(false);
        const routes = content.match(/\/api\/games[\w/-]*/g) ?? [];
        expect(routes.filter((route) => !releaseRoutes.has(route)), file.fileName).toEqual([]);
      }
    }
  } finally {
    vi.unstubAllEnvs();
  }
}, 140_000);
