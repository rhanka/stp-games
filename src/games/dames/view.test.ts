import { expect, it } from 'vitest';
import { testTheme } from '../../core/testing';
import { paletteOf } from './view';

it('mixes its palette once for each theme, not at each frame', () => {
  expect(paletteOf(testTheme)).toBe(paletteOf(testTheme));
  expect(paletteOf({ ...testTheme, dark: true })).not.toBe(paletteOf(testTheme));
});
