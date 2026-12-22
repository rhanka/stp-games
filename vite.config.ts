import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // @sentropic/design-system-themes 0.23.0 ships a malformed `prefers-color-scheme: dark` block that the
    // minifier rejects. Browsers skip that block; src/shell/colorMode.ts selects the valid explicit dark block.
    cssMinify: false,
  },
  test: { include: ['src/**/*.test.ts', 'e2e/**/*.unit.ts'], environment: 'node', css: true },
});
