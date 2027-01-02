import { expect, it } from 'vitest';
import { BACKDROP_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment } from '../../gl3d/shaders';
import { FRAGMENT } from '../catalogue/solidShaders';
import { AMONG_CODE, leanShaders, PIECES, shortened, withoutNotes } from './shaders';

/** The code without its comments, read sign by sign: another way than the one of the build, which it checks. */
function bare(code: string): string {
  let [out, quote] = ['', ''];
  for (let i = 0; i < code.length; i++) {
    if (!quote && code.startsWith('//', i)) i = (code + '\n').indexOf('\n', i);
    else if (!quote && code.startsWith('/*', i)) i = code.indexOf('*/', i) + 2;
    if (quote ? code[i] === quote && code[i - 1] !== '\\' : /['"]/.test(code[i] ?? '')) quote = quote ? '' : code[i];
    out += code[i] ?? '';
  }
  return out;
}

const sources = Object.values(import.meta.glob<string>(['../../gl3d/shaders.ts', '../catalogue/solidShaders.ts'], { query: '?raw', import: 'default', eager: true }));

it('takes out the comments, the indentation, the empty lines and the spaces around the signs', () => {
  expect(withoutNotes('const A = `#version 300 es\n// why\nuniform vec2 fog;   // start\n\nvoid main() {\n  int a = 1; // one\n}`;\n')).toBe('const A = `#version 300 es\nuniform vec2 fog;\nvoid main(){\nint a=1;\n}`;\n');
  // The start of a comment that is none, before a true one: nothing of the code goes.
  expect(withoutNotes("const a = '/*';\nint b = 1; // see /* there\nint c = 2; /* no */\nconst d = 'https://a';\n")).toBe("const a='/*';\nint b=1;\nint c=2;\nconst d='https://a';\n");
  expect(withoutNotes('#define NEAR (1.0)\nfloat b = a - -c * (d + 1.0) ;\n')).toBe('#define NEAR (1.0)\nfloat b=a - -c*(d+1.0);\n');
});

it('leaves every word and every sign of the shaders, on the same lines, and every uniform at the start of its line', () => {
  // As a compiler reads them: `a - -b` is not `a--b`, and `< =` is not `<=`.
  const SIGNS = /[\w$.]+|\+\+|--|&&|\|\||\^\^|=>|<<|>>|[-+*/=<>!%&|]=|\/\*|\*\/|[^\s\w]/g;
  const words = (code: string) => bare(code).split('\n').map((line) => (line.includes('#') ? line.trim() : line.match(SIGNS)?.join(' ') ?? '')).filter(Boolean);
  for (const [one, other] of [['a - -b', 'a--b'], ['a < = b', 'a <= b'], ['a * /b', 'a */b']]) expect(words(one)).not.toEqual(words(other));
  expect(sources).toHaveLength(2);
  const uniforms = (code: string) => [...code.matchAll(/^uniform \w+ (\w+)(?:\[\d+\])?;/gm)].map(([, name]) => name);
  for (const source of sources) {
    expect(words(withoutNotes(source))).toEqual(words(source));
    expect(words(source).length).toBeGreaterThan(100);
    expect(uniforms(source).length).toBeGreaterThan(5);
    expect(uniforms(withoutNotes(source))).toEqual(uniforms(source));
  }
  // A `//` between quotes would be cut: the shaders have none.
  for (const shader of [LIT_VERTEX, DISC_VERTEX, BACKDROP_FRAGMENT, litFragment({ taps: 8, reads: 2, fine: true, window: true }), FRAGMENT]) expect(shader).not.toMatch(/https?:/);
});

it('shortens the shaders of the boxes without changing a number, a sign or a uniform, with one letter for each name in the whole file', () => {
  const source = sources.find((code) => code.includes('LIGHT_VERTEX'))!;
  const TOKEN = /\d+\.\d*|\.\d+|\w+|[^\s\w]/g;
  const shaders = (code: string) => [...code.matchAll(/`#version 300 es\n([^`]*)`/g)].map(([, text]) => text);
  const [long, short] = [withoutNotes(source), shortened(withoutNotes(source))];
  expect(shaders(short)).toHaveLength(4);
  for (const shader of shaders(short)) expect(shader).not.toContain('\n');
  const [before, after] = [long, short].map((code) => shaders(code).flatMap((text) => text.match(TOKEN)!));
  expect(after).toHaveLength(before.length);
  const letters = new Map<string, string>();
  before.forEach((word, i) => {
    if (/^\d*\.?\d+$/.test(word)) expect(Number(after[i])).toBe(Number(word));
    else if (after[i] !== word) {
      expect(after[i]).toMatch(/^[A-Z]$/);
      expect(letters.get(word) ?? after[i]).toBe(after[i]);
      letters.set(word, after[i]);
    }
  });
  expect(letters.size).toBeGreaterThan(15);
  expect(new Set(letters.values()).size).toBe(letters.size);
  const uniforms = (code: string) => [...code.matchAll(/uniform \w+ \w+/g)].map(([text]) => text);
  expect(uniforms(short)).toEqual(uniforms(long));
  expect(shortened('const A = `#version 300 es\nvec3 off = 0.0 + 10.50 + 1.0;`; // 1.0 off')).toBe('const A = `#version 300 es\nvec3 A = 0. + 10.50 + 1.;`; // 1.0 off');
});

it('leaves no comment in any shader of the site', () => {
  const files = import.meta.glob<string>(['/src/**/*.ts', '!/src/**/*.test.ts', '!/src/**/testing/*', '!/src/shell/build/*'], { query: '?raw', import: 'default', eager: true });
  const WHOLE = /`#version[^`]*`/g;
  // The pieces of the ball of steel give no place to a vertex: `vBack` is theirs.
  const holders = Object.keys(files).filter((file) => /`#version|gl_Position|\bvBack\b/.test(files[file]));
  // The canvas shaders now stand in the package, which this test does not read; fluid.ts and scaled.ts are the ones left here.
  expect(holders.filter((file) => AMONG_CODE.test(file))).toHaveLength(2);
  expect(holders.filter((file) => PIECES.test(file))).toHaveLength(3);
  expect(holders.filter((file) => !AMONG_CODE.test(file) && !PIECES.test(file)).sort()).toEqual(['/src/gl3d/shaders.ts', '/src/shell/catalogue/solidShaders.ts']);
  const transform = leanShaders().transform as (code: string, id: string) => { code: string } | null;
  for (const file of holders) {
    if (PIECES.test(file)) {
      const [before, after] = [files[file], transform(files[file], file)!.code].map((code) => code.match(/`[^`]*`/g)!);
      expect(after.filter((text) => /\bgl_|\beP\b|\bmodelAtlas\b|\bvBack\b|\bvWorld\b/.test(text)).length, file).toBeGreaterThan(2);
      expect(after, file).toHaveLength(before.length);
      after.forEach((text, i) => {
        expect(text.replace(/^#.*$/gm, ''), file).not.toMatch(/\/\/|\/\*|^[ \t]| [*/=<>?:,;{}()|&!]|[*/=<>?:,;{}()|&!] /m);
        // Only spaces and comments have gone.
        expect(text.replace(/\s/g, ''), file).toBe(bare(before[i]).replace(/\s/g, ''));
      });
      continue;
    }
    // A shader that starts in another way would keep its comments.
    if (AMONG_CODE.test(file)) for (const [text] of bare(files[file]).matchAll(/`[^`]*`/g)) if (/\bgl_|\bvoid main\b/.test(text)) expect(text, file).toMatch(/^`#version/);
    const texts = transform(files[file], file)!.code.match(WHOLE)!;
    expect(texts.length, file).toBe(files[file].match(WHOLE)!.length);
    for (const text of texts) expect(text, file).not.toMatch(/\/\/|\/\*/);
  }
});
