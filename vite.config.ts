import { defineConfig } from 'vitest/config';
import { securityHeaders } from './src/pwa/headers.ts';
import { serviceWorker } from './src/pwa/plugin.ts';

export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  build: {
    target: 'es2022',
    // @sentropic/design-system-themes 0.23.0 ships a malformed `prefers-color-scheme: dark` block that the
    // minifier rejects. Browsers skip that block; src/shell/colorMode.ts selects the valid explicit dark block.
    cssMinify: false,
  },
  preview: { headers: securityHeaders },
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'e2e/**/*.unit.ts'], environment: 'node', css: true },
});
