// The texts leave the sources of the shell in a build only: here, what the sources become.
import { expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { checkTexts, drawnAfterStart, inOneLanguage, withoutTexts, wordsOf } from './languages';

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

it('stops the build when a game reads, by any way, texts that its own files do not hold', () => {
  const words = new Map([['a', ['patience/texts.ts', 'games/a/texts.ts']], ['a/one', ['games/a/tale.ts']]]);
  const check = (imports: Record<string, string[]>) => {
    const whole = (name: string) => `/site/src/${name}`;
    return () => checkTexts(words, Object.keys(imports).map(whole), (id) => (imports[id.replace('/site/src/', '')] ?? []).map(whole));
  };
  const good = { 'games/a/index.ts': ['patience/game.ts', 'games/a/texts.ts', 'games/a/parts/one.ts'], 'patience/game.ts': ['patience/texts.ts', 'patience/game.ts'], 'games/a/parts/one.ts': ['games/a/tale.ts', 'patience/texts.ts'], 'games/b/index.ts': ['core/rng.ts'] };
  expect(check(good)).not.toThrow();
  // Another directory between the game and the engine, what a game shows later, and a game that reads the texts of a part.
  expect(check({ ...good, 'games/b/index.ts': ['cards/index.ts'], 'cards/index.ts': ['patience/game.ts'] })).toThrow('games/b/index.ts reads patience/texts.ts, which is not in the files of texts of b');
  expect(check({ ...good, 'games/b/later.ts': ['patience/texts.ts'] })).toThrow('games/b/later.ts reads patience/texts.ts');
  expect(check({ ...good, 'games/a/index.ts': ['games/a/tale.ts'] })).toThrow('games/a/index.ts reads games/a/tale.ts');
  expect(check({ ...good, 'games/a/parts/two.ts': ['games/a/tale.ts'] })).toThrow('not in the files of texts of a/two');
});
