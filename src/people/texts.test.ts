import { expect, it } from 'vitest';
import { en, fr } from './texts';

const sources = import.meta.glob<string>(['./*.ts', './*.tsx', './*.css'], { query: '?raw', import: 'default', eager: true });
const pages = Object.entries(sources).filter(([path]) => path.endsWith('.tsx'));

/** Each text by its name, the ones that wait for words with « W ». */
function flat(value: unknown, name = ''): [string, string][] {
  if (typeof value === 'string') return [[name, value]];
  if (typeof value === 'function') return [[name, name === '.devices' ? [0, 1, 2].map((count) => value(count)).join(' / ') : value('W', 'W', 'W')]];
  return Object.entries(value as object).flatMap(([key, one]) => flat(one, `${name}.${key}`));
}

it('has the same texts in both languages, and no other', () => {
  expect(flat(en).map(([name]) => name)).toEqual(flat(fr).map(([name]) => name));
  for (const [name, text] of [...flat(fr), ...flat(en)]) expect(text.trim(), name).not.toBe('');
  const used = pages.map(([, code]) => code).join('\n');
  for (const name of Object.keys(fr)) expect(used, name).toMatch(new RegExp(`texts\\.${name}\\b`));
});

it('keeps a French sign with its word, and says « vous »', () => {
  for (const [name, text] of flat(fr)) {
    expect(text, name).not.toMatch(/ [?!:;»%]|« /);
    expect(text, name).not.toMatch(/'|\b(tu|ton|ta|tes|toi)\b/i);
  }
});

it('never says that somebody has a nickname or an account, nor that somebody had agreed', () => {
  for (const [name, text] of [...flat(fr), ...flat(en)]) expect(text, name).not.toMatch(/existe|exist|pas de compte|no account|aviez|had accepted|had agreed/i);
});

it('writes no text in the pages, and asks for none', () => {
  for (const [path, code] of pages) {
    expect(code.match(/>\s*[A-Za-zÀ-ÿ][^<>{}=;()]*<\//g), path).toBeNull();
    expect(code, path).not.toMatch(/<textarea|type="(email|password|date|number)"|contenteditable/);
  }
});

it('takes its colours and its radii from the theme', () => {
  expect(sources['./people.css'].replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|border-radius:\s*\d|font-size:\s*\.[0-6]/i);
});
