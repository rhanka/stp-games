import { describe, expect, it } from 'vitest';
import { QUALITIES } from '../../gl3d/quality';
import { DISC_FRAGMENT, litFragment, PLAIN_FRAGMENT } from '../../gl3d/shaders';
import { withoutNotes } from '../../shell/build/shaders';
import { FLOORS, mirrored, steelSeed } from './steel3d';
import { TABLES } from './tables';
import { PARTS } from './testing/parts';

describe('the ball of steel', () => {
  it('is added to the shader with the lights, as written and as built, at every level', () => {
    for (const quality of Object.values(QUALITIES)) for (const text of [litFragment(quality), withoutNotes(litFragment(quality))]) {
      const more = mirrored(text);
      expect(more).toContain('vOwn.y > 32767.0');
      // What it reads is there, with the same names, before the place where it is put.
      const before = text.slice(0, text.search(/vec3 room ?=/));
      const inner = before.slice(before.lastIndexOf('gloss>0.0') < 0 ? before.lastIndexOf('gloss > 0.0') : before.lastIndexOf('gloss>0.0'));
      for (const name of ['f0', 'r']) expect(inner).toMatch(new RegExp(`vec3 ${name} ?=`));
      expect(before.slice(before.indexOf('void main()'))).toMatch(/vec3 key ?=/);
      for (const name of ['sky', 'bounce', 'keyColor']) expect(before).toMatch(new RegExp(`uniform vec3 ${name};`));
      expect(before).toMatch(/flat in vec3 vOwn;/);
      expect(text.split(/vec3 room ?=/)).toHaveLength(2);
      // The directives stand alone on their line.
      expect(more.split('\n').filter((line) => /#(if|endif)/.test(line) && !/^\s*#/.test(line))).toEqual([]);
    }
  });
  it('leaves the other shaders as they are', () => {
    for (const text of [PLAIN_FRAGMENT, DISC_FRAGMENT]) expect(mirrored(text)).toBe(text);
  });
  it('has a floor for each table that is played', () => {
    expect(Object.keys(PARTS).filter((table) => !FLOORS[table])).toEqual([]);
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
