import { expect, it } from 'vitest';
import { QUALITIES } from './quality';
import * as shaders from './shaders';

// No compiler here: these are the mistakes that a text can show. The shaders are compiled for real in a browser only.
const PAIRS = [
  ...Object.entries(QUALITIES).map(([level, quality]) => [`lit, ${level} quality`, shaders.LIT_VERTEX, shaders.litFragment(quality)] as const),
  ['backdrop', shaders.BACKDROP_VERTEX, shaders.BACKDROP_FRAGMENT],
  ['shadow map', shaders.SHADOW_VERTEX, shaders.SHADOW_FRAGMENT],
  ['height map', shaders.HEIGHT_VERTEX, shaders.HEIGHT_FRAGMENT],
  ['plain', shaders.PLAIN_VERTEX, shaders.PLAIN_FRAGMENT],
  ['disc', shaders.DISC_VERTEX, shaders.DISC_FRAGMENT],
] as const;

/** Of GLSL ES 3.00, the words that look like names. */
const RESERVED = `attribute varying coherent volatile restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine
common partition active asm class union enum typedef template this goto inline noinline public static extern external interface long short
double half fixed unsigned superp input output filter sizeof cast namespace using`.split(/\s+/);

const bare = (source: string) => source.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
const declared = (source: string, kind: string) =>
  [...bare(source).matchAll(new RegExp(`^((?:flat )?)${kind} (\\w+) (\\w+);`, 'gm'))].map(([, flat, type, name]) => `${flat}${type} ${name}`).sort();

it.each(PAIRS)('%s: both shaders are well formed and agree', (_, vertex, fragment) => {
  for (const source of [vertex, fragment]) {
    expect(source.startsWith('#version 300 es\n')).toBe(true);
    expect(source).toMatch(/^[\n\x20-\x7e]*$/); // WebGL refuses other characters, even in a comment on some devices
    const code = bare(source);
    expect(code.match(/^#if/gm)?.length).toBe(code.match(/^#endif/gm)?.length);
    for (const [open, close] of ['()', '{}', '[]']) expect(code.split(open).length).toBe(code.split(close).length);
    expect(RESERVED.filter((word) => new RegExp(`\\b${word}\\b`).test(code))).toEqual([]);
    // GLSL ES does not turn an integer into a float.
    const integers = code.replace(/^#.*|location = \d+|gl_VertexID == \d+|\bint\b[^;]*;[^;]*;|\[\d+\]|\+ 1\]|kind > 0|== \d+|\(\d+ \* |\* \d+ \+ \d+/gm, '');
    expect(integers.match(/.*(?<![\w.])\d+(?![\w.]).*/g)).toBeNull();
    // A name used only where it is declared is a mistake.
    for (const [, name] of code.matchAll(/^uniform \w+ (\w+)(?:\[\d+\])?;/gm)) {
      expect(code.match(new RegExp(`\\b${name}\\b`, 'g'))!.length, name).toBeGreaterThan(1);
    }
  }
  expect(declared(vertex, 'out')).toEqual(declared(fragment, 'in'));
  expect(fragment).toContain('precision highp float;');
  // Only the plain samplers have a default precision, and it is low.
  for (const [, type] of fragment.matchAll(/^uniform (sampler\w+)/gm)) expect(fragment).toContain(`precision highp ${type};`);
});
