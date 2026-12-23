// Runs when the site is built: the style sheets lose their comments and their indentation. vite.config.ts says why they are not minified.
import type { Plugin } from 'vite';

/**
 * The same sheet for the browser. A comment goes only after a space, a brace, a semicolon or at the start: two words never become one.
 * Texts between quotes stay as they are.
 */
export const withoutComments = (sheet: string) => sheet
  .replace(/("(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*')|(?<=^|[\s{};])\/\*[^]*?\*\//g, (_, text: string | undefined) => text ?? '')
  .replace(/\s*\n\s*/g, '\n')
  .trim();

/** In the build only. It comes after the plugin that reads the variables of the theme line by line. */
export function leanSheets(): Plugin {
  return {
    name: 'stp-games:sheets',
    apply: 'build',
    enforce: 'pre',
    transform: (code, id) => (id.endsWith('.css') ? { code: withoutComments(code), map: null } : null),
  };
}
