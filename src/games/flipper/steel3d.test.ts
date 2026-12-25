import { describe, expect, it } from 'vitest';
import { QUALITIES } from '../../gl3d/quality';
import { DISC_FRAGMENT, litFragment, PLAIN_FRAGMENT } from '../../gl3d/shaders';
import { withoutNotes } from '../../shell/build/shaders';
import { mirrored, steelSeed } from './steel3d';
import { TABLES } from './tables';

describe('the ball of steel', () => {
  it('is added to the shader with the lights, as written and as built, at every level', () => {
    for (const quality of Object.values(QUALITIES)) for (const text of [litFragment(quality), withoutNotes(litFragment(quality))]) {
      const more = mirrored(text);
      expect(more).toContain('vOwn.y > 32767.0');
      // What it reads has the same names there.
      for (const name of ['f0', 'key', 'r']) expect(text).toMatch(new RegExp(`vec3 ${name} ?=`));
      expect(text).toMatch(/flat in vec3 vOwn;/);
      // The directives stand alone on their line.
      expect(more.split('\n').filter((line) => /#(if|endif)/.test(line) && !/^\s*#/.test(line))).toEqual([]);
    }
  });
  it('leaves the other shaders as they are', () => {
    for (const text of [PLAIN_FRAGMENT, DISC_FRAGMENT]) expect(mirrored(text)).toBe(text);
  });
  it('says the floor of each table in a seed that a number of the graphics card holds', () => {
    const seeds = Object.values(TABLES).map(({ id }) => steelSeed(id));
    for (const seed of seeds) {
      expect(seed).toBeGreaterThan(32767);
      expect(seed).toBeLessThan(65536);
      expect(Math.fround(seed)).toBe(seed);
    }
  });
});
