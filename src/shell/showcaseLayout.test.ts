import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/shell/theme/showcase.css', 'utf8');
const flat = Number(css.match(/min-width: (\d+)px\) and \(min-aspect-ratio: 6\/5/)![1]);

it('fits both columns above the dock on short phones', () => {
  for (const [w, h] of [[568, 320], [600, 360], [667, 375]]) {
    expect(w).toBeGreaterThanOrEqual(flat);
    const available = h - 55 - 12;
    expect(available).toBeGreaterThanOrEqual(100 + 2 * (44 + 8));
    expect(available).toBeGreaterThanOrEqual(Math.max(68, h * .2) + 48 + h * .05 + 78);
    expect(w * .46).toBeGreaterThanOrEqual(32 + 56 + 12 + 140);
  }
});

it('fits six full paint targets in the left column including at 600px', () => {
  const gap = Number(css.match(/\.g-showcase \.g-paints \{[^}]*gap: (\d+)px/)![1]);
  for (const width of [600, 568, 667]) {
    const inset = Number(css.match(/padding-left: (\d+)px/)![1]);
    const margins = Number(css.match(/\.g-showcase \.g-paints \{[^}]*width: calc\(100% - (\d+)px/)![1]);
    const column = width - inset - width * .46;
    expect(column).toBeGreaterThanOrEqual(296);
    expect(column - margins).toBeGreaterThanOrEqual(6 * 44 + 5 * gap);
  }
});
