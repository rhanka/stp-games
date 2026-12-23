import { expect, it } from 'vitest';
import { BACKDROP_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment } from '../../gl3d/shaders';
import { FRAGMENT } from '../catalogue/solidShaders';
import { withoutNotes } from './shaders';

const sources = Object.values(import.meta.glob<string>(['../../gl3d/shaders.ts', '../catalogue/solidShaders.ts'], { query: '?raw', import: 'default', eager: true }));

it('takes out the comments, the indentation, the empty lines and the spaces around the signs', () => {
  expect(withoutNotes('const A = `#version 300 es\n// why\nuniform vec2 fog;   // start\n\nvoid main() {\n  int a = 1; // one\n}`;\n')).toBe('const A = `#version 300 es\nuniform vec2 fog;\nvoid main(){\nint a=1;\n}`;\n');
  expect(withoutNotes('#define NEAR (1.0)\nfloat b = a - -c * (d + 1.0) ;\n')).toBe('#define NEAR (1.0)\nfloat b=a - -c*(d+1.0);\n');
});

it('leaves every word and every sign of the shaders, on the same lines, and every uniform at the start of its line', () => {
  // As a compiler reads them: `a - -b` is not `a--b`, and `< =` is not `<=`.
  const SIGNS = /[\w$.]+|\+\+|--|&&|\|\||\^\^|=>|<<|>>|[-+*/=<>!%&|]=|\/\*|\*\/|[^\s\w]/g;
  const words = (code: string) => code.replace(/\/\/.*$/gm, '').split('\n').map((line) => (line.includes('#') ? line.trim() : line.match(SIGNS)?.join(' ') ?? '')).filter(Boolean);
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
