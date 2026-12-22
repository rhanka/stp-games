import { expect, it } from 'vitest';
import css from './shell.css?raw';

it('gives the status area a fixed height, so that its text never resizes the canvas', () => {
  const blocks = [...css.matchAll(/\.status \{([^}]*)\}/g)].map((match) => match[1]);
  expect(blocks.length).toBeGreaterThan(0);
  for (const block of blocks) expect(block).toMatch(/(^|\s)height: [\d.]+em;/);
  expect(blocks[0]).toContain('flex: none;');
  expect(blocks[0]).toContain('overflow: auto;');
});
