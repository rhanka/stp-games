// The texts leave the sources of the shell in a build only: here, what the sources become.
import { expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { drawnAfterStart, inOneLanguage, withoutTexts, wordsOf } from './languages';

const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!./*'], { query: '?raw', import: 'default', eager: true });
const holds = Object.entries(sources).filter(([, code]) => /\bspoken\(\{ fr, en \}\)/.test(code));

it('finds every file of texts, by its last line', () => {
  expect(holds.map(([file]) => file).sort()).toEqual([
    '../catalogue/texts.ts', '../imageTexts.ts', '../learning/texts.ts', '../limits/texts.ts', '../loading/texts.ts', '../pageTexts.ts', '../ratings/texts.ts',
    '../roundTexts.ts', '../sound/texts.ts', '../startTexts.ts',
  ]);
  for (const [file, code] of holds) expect(code.trimEnd().split('\n').at(-1), file).toMatch(/^export const \w+ = .*spoken\(\{ fr, en \}\);$/);
});

it('leaves no text in the page, and one language in each file', () => {
  const code = "import { spoken } from '../core/i18n';\nconst fr = { go: 'Partez' };\nconst en: typeof fr = { go: 'Go' };\nexport const t = (): typeof fr => spoken({ fr, en });\n";
  expect(withoutTexts(code, 'demo.ts')).toBe("import { toldOf } from '/src/core/i18n.ts';\nexport const t = (): typeof fr => toldOf(\"demo.ts\");\n");
  expect(inOneLanguage(code, 'en')).toContain('export default en;');
  expect(inOneLanguage(code, 'en')).not.toContain('spoken(');
});

it('has the first drawing wait for the first script, and says so when the page has changed its form', () => {
  expect(drawnAfterStart('<head><script type="module" crossorigin src="./a.js"></script></head>')).toBe('<head><script type="module" blocking="render" crossorigin src="./a.js"></script></head>');
  for (const page of ['', '<script src="./a.js"></script>', '<script type="module" src="a"></script><script type="module" src="b"></script>']) expect(() => drawnAfterStart(page), page).toThrow('one script');
});

it('gives the texts of the engine of the patiences to the games that play with it, and to no other', async () => {
  const words = await wordsOf(fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''));
  const engine = [...words].filter(([, files]) => files.includes('patience/texts.ts')).map(([name]) => name).sort();
  expect(engine).toEqual(['les-collines', 'pyramide-de-treize', 'quatre-cases-libres']);
});
