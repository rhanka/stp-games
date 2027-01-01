import { defineConfig } from 'vitest/config';
import { join } from 'node:path';

export default defineConfig({
  root: join(import.meta.dirname, '../..'),
  envDir: false,
  cacheDir: 'tmp/service/vite',
  test: {
    include: ['services/games/**/*.test.ts'],
    testTimeout: 20_000,
    maxWorkers: 2,
  },
});
