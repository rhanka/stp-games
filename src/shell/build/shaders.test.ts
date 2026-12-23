import { expect, it } from 'vitest';
import { BACKDROP_FRAGMENT, DISC_VERTEX, LIT_VERTEX, litFragment } from '../../gl3d/shaders';
import { withoutNotes } from './shaders';

const [source] = Object.values(import.meta.glob<string>('../../gl3d/shaders.ts', { query: '?raw', import: 'default', eager: true }));

it('takes out the comments, the indentation and the empty lines', () => {
  expect(withoutNotes('const A = `#version 300 es\n// why\nuniform vec2 fog;   // start\n\nvoid main() {\n  int a = 1; // one\n}`;\n')).toBe('const A = `#version 300 es\nuniform vec2 fog;\nvoid main() {\nint a = 1;\n}`;\n');
});

it('leaves every word of the shaders, and every uniform at the start of its line', () => {
  const words = (code: string) => code.replace(/\/\/.*$/gm, '').split(/\s+/).join(' ');
  expect(words(withoutNotes(source))).toBe(words(source));
  const uniforms = (code: string) => [...code.matchAll(/^uniform \w+ (\w+)(?:\[\d+\])?;/gm)].map(([, name]) => name);
  expect(uniforms(withoutNotes(source))).toEqual(uniforms(source));
  // A `//` between quotes would be cut: the shaders have none.
  for (const shader of [LIT_VERTEX, DISC_VERTEX, BACKDROP_FRAGMENT, litFragment({ taps: 8, reads: 2, fine: true, window: true })]) expect(shader).not.toMatch(/https?:/);
});
