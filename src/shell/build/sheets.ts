// Runs when the site is built: the style sheets lose their comments and their indentation. vite.config.ts says why they are not minified.
import type { Plugin } from 'vite';

/** Left as they are: a text between quotes, its line breaks too, and a comment that has to stay. */
const KEPT = /("(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|\/\*[^]*?\*\/)/.source;
const COMMENTS = new RegExp(String.raw`(?<=^|[\s{};])/\*[^]*?\*/|${KEPT}`, 'g');
const LINE_BREAKS = new RegExp(String.raw`\s*\n\s*|${KEPT}`, 'g');
const SPACES = new RegExp(String.raw`(^[-\w]+:)[\t ]+|([;{}])\n|[\t ]+(?=\{$)|${KEPT}`, 'gm');

/** The same sheet for the browser. A comment goes only after a space, a brace, a semicolon or at the start: two words never become one. */
export const withoutComments = (sheet: string) => sheet
  .replace(COMMENTS, (_, kept: string | undefined) => kept ?? '')
  .replace(LINE_BREAKS, (_, kept: string | undefined) => kept ?? '\n')
  .trim();

/** Remove spaces at declaration and block boundaries. Leave selectors, values and strings alone. */
export const compactSheet = (sheet: string) => withoutComments(sheet)
  .replace(SPACES, (_, property?: string, boundary?: string, kept?: string) => kept ?? property ?? boundary ?? '');

/** In the build only. It comes after the plugin that reads the variables of the theme line by line. */
export function leanSheets(): Plugin {
  return {
    name: 'stp-games:sheets',
    apply: 'build',
    enforce: 'pre',
    transform: (code, id) => (id.endsWith('.css') ? { code: compactSheet(code), map: null } : null),
  };
}
