// What the style of the panel promises, read in the file itself.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('./narrative.css', import.meta.url), 'utf8');
/** The first rule of this selector: the one of the upright phone. */
const rule = (selector: string) => css.split(`\n${selector} {\n`)[1].split('\n}')[0];
const pixels = (selector: string, name: string) => Number(new RegExp(`^ *${name}: (-?\\d+)px`, 'm').exec(rule(selector))?.[1]);

it('leaves room for the ring of the focus in the bag, which scrolls, and keeps the row as high as before', () => {
  const ring = pixels('.n-panel :focus-visible', 'outline') + pixels('.n-panel :focus-visible', 'outline-offset');
  expect(ring).toBeGreaterThan(0);
  expect(rule('.n-bag')).toContain('overflow-x: auto');
  expect(pixels('.n-bag', 'padding')).toBeGreaterThanOrEqual(ring);
  expect(pixels('.n-bag', 'scroll-padding')).toBeGreaterThanOrEqual(ring);
  expect(pixels('.n-bag', 'margin')).toBe(-pixels('.n-bag', 'padding'));
});

it('lets a full bag scroll in its own row, so that the help stays in sight', () => {
  expect(rule('.n-foot')).toContain('grid-template-columns: minmax(0, 1fr)');
});
