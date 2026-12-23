import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import { createShelfPacker, fontOf, GlyphAtlas, rasterSize } from './atlas';

afterEach(() => vi.unstubAllGlobals());

it('packs boxes without overlap, then reports a full atlas', () => {
  const packer = createShelfPacker(100);
  expect(packer.place(60, 30)).toEqual({ x: 0, y: 0 });
  expect(packer.place(40, 40)).toEqual({ x: 60, y: 0 });
  expect(packer.place(50, 60)).toEqual({ x: 0, y: 40 });
  expect(packer.place(60, 10)).toBeNull();
  packer.clear();
  expect(packer.place(100, 100)).toEqual({ x: 0, y: 0 });
  expect(packer.place(101, 1)).toBeNull();
});

it('never rasterises text below the requested size, up to the limit', () => {
  for (let size = 4; size <= 256; size += 0.5) expect(rasterSize(size)).toBeGreaterThanOrEqual(size);
  expect(rasterSize(1000)).toBe(256);
});

it('writes the two fonts of the theme in the only weight that each one has', () => {
  const families = { fontFamily: 'system-ui', titleFamily: 'Caprasimo, serif', labelFamily: 'Gabarito, sans-serif' };
  expect(fontOf(families, 'normal', 12)).toBe('400 12px system-ui');
  expect(fontOf(families, 'bold', 12)).toBe('700 12px system-ui');
  expect(fontOf(families, 'title', 24)).toBe('400 24px Caprasimo, serif');
  expect(fontOf(families, 'label', 14)).toBe('700 14px Gabarito, sans-serif');
});

it('forgets its letters when a font comes late, once, and stops listening at the end', () => {
  const fonts = new EventTarget();
  const context = new Proxy({}, { get: () => () => ({}), set: () => true });
  vi.stubGlobal('document', { fonts, createElement: () => ({ getContext: () => context }) });
  const gl = new Proxy({}, { get: () => () => ({}) }) as WebGL2RenderingContext;
  const atlas = new GlyphAtlas(gl, testTheme);
  const cleared = vi.spyOn(atlas, 'clear');
  expect(atlas.setFamilies({ ...testTheme })).toBe(false);
  fonts.dispatchEvent(new Event('loadingdone'));
  expect(atlas.setFamilies(testTheme)).toBe(true);
  expect(atlas.setFamilies(testTheme)).toBe(false);
  expect(atlas.setFamilies({ ...testTheme, labelFamily: 'other' })).toBe(true);
  expect(cleared).toHaveBeenCalledTimes(2);
  atlas.dispose();
  fonts.dispatchEvent(new Event('loadingdone'));
  expect(atlas.setFamilies({ ...testTheme, labelFamily: 'other' })).toBe(false);
});
