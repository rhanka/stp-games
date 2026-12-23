import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../core/testing';
import { contrast, mix } from '../gl/color';
import css from './shell.css?raw';

it('gives the message area a fixed height, so that its text never resizes the canvas', () => {
  const blocks = [...css.matchAll(/\.message \{([^}]*)\}/g)].map((match) => match[1]);
  expect(blocks.length).toBeGreaterThan(0);
  for (const block of blocks) expect(block).toMatch(/(^|\s)height: [\d.]+em;/);
  expect(blocks[0]).toContain('flex: none;');
  expect(blocks[0]).toContain('overflow: auto;');
});

it('keeps the texts of the page readable over any scene', () => {
  const rule = /([^}]*)\{([^}]*color-mix\(in srgb, var\(--st-semantic-surface-raised\) (\d+)%, transparent\)[^}]*)\}/.exec(css)!;
  for (const part of ['.play-bar', '.message', '.round-notice', '.end', '.end-actions']) expect(rule[1]).toContain(part);
  // The heights of the header and of the message stay fixed: only the sides get some room.
  expect(rule[2]).not.toMatch(/padding(-block)?:/);
  for (const theme of [testTheme, darkTestTheme]) {
    for (const behind of [[0, 0, 0, 1], [1, 1, 1, 1]] as const) {
      const ground = mix(behind, theme.raised, Number(rule[3]) / 100);
      for (const ink of [theme.text, theme.textSecondary]) expect(contrast(ink, ground)).toBeGreaterThan(4.5);
    }
  }
});

it('gives the buttons of the view 44 px, and lets the touches between them through', () => {
  const block = (selector: string) => css.split(`\n${selector} {`).slice(1).map((rest) => rest.split('}')[0]).join('');
  for (const side of ['width', 'height']) expect(block('.view-controls .button')).toContain(`min-${side}: 2.75rem;`);
  expect(block('.stage-controls')).toContain('pointer-events: none;');
  expect(block('.stage-controls .button')).toContain('pointer-events: auto;');
});

it('lets the touches through the box of the game to a canvas that covers the page, safe areas included', () => {
  const block = (selector: string) => css.split(`\n${selector} {`).slice(1).map((rest) => rest.split('}')[0]).join('');
  expect(block('.board')).toContain('pointer-events: none;');
  expect(block('.stage-solid')).toContain('pointer-events: none;');
  const canvas = block('.stage.stage-solid canvas');
  for (const line of ['position: absolute;', 'inset: 0;', 'z-index: -1;', 'pointer-events: auto;']) expect(canvas).toContain(line);
  expect(block('.play-body:has(.stage-solid)')).toContain('isolation: isolate;');
  expect(block('.stage')).not.toContain('position:'); // else it would hold the canvas
});

it('shows the whole name of a game in the bar of a round: 12 px at least, with the score under it on a phone', () => {
  expect(css.split('\n.play-bar h1 {')[1].split('}')[0]).toContain('font-size: max(.75rem,');
  const phone = css.split('@media (max-width: 39.99rem) {')[1].split('\n}')[0];
  // One column for the name, then the score, and one for the button.
  expect(phone).toContain('grid-template-columns: minmax(0, 1fr) auto;');
  expect(phone).toContain('grid-area: 1 / 2 / span 2;');
});
