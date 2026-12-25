import { expect, it } from 'vitest';
import { contrast, mix } from '../gl/color';
import type { Color } from '../gl/types';
import game from './theme/games.css?raw';
import css from './theme/round.css?raw';
import { TOAST } from './placeBoard';

const parseColor = (hex: string): Color => [...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255), 1] as unknown as Color;
/** What the rules with exactly this selector say, all together. */
const block = (selector: string) => css.split(`\n${selector} {`).slice(1).map((rest) => rest.split('}')[0]).join('');
/** Without the values of an age: theme/theme.test.ts has them. */
const house = game.replace(/\n:root\[data-age[^{]*\{[^}]*\}/g, '');
/** A value of the theme: the first one is that of the day, and the last one that of the evening. */
const value = (name: string, light: string) => {
  const found = [...house.matchAll(new RegExp(`--st-semantic-game-${name}: ([^;]*);`, 'g'))].map((match) => match[1]);
  return parseColor(light === 'day' ? found[0] : found.at(-1)!);
};
const HEX = /#[0-9a-f]{6}/;

it('gives the sentence of a tutorial a fixed height, so that its text never resizes the canvas', () => {
  expect(block('.message')).toMatch(/(^|\s)height: [\d.]+em;/);
  expect(block('.message')).toContain('flex: none;');
  expect(block('.message')).toContain('overflow: auto;');
});

it.each(['day', 'evening'])('writes over a scene only on pieces whose colours are known, by %s', (light) => {
  // The capsule and the toast are slabs of ivory, from light to dark.
  expect(game).toMatch(/\.g-toast,\n\.g-capsule,\n[^}]*background: linear-gradient\(var\(--st-semantic-game-ivory-light\), var\(--st-semantic-game-ivory-dark\)\)/);
  for (const ground of ['ivory-light', 'ivory-dark']) {
    for (const ink of ['ivory-text', 'ivory-textSoft']) expect(contrast(value(ink, light), value(ground, light))).toBeGreaterThanOrEqual(4.5);
  }
  // The view on screen: light on dark.
  expect(block('.view-switch .view-shown')).toContain('background: var(--st-semantic-game-ivory-text);');
  expect(contrast(value('ivory-light', light), value('ivory-text', light))).toBeGreaterThanOrEqual(4.5);
});

it('writes the message in the room that the board leaves to it: two lines, and the edge of the piece', () => {
  const long = block('.stage-message .g-long,\n.stage-low .g-toast');
  const [, padding] = /padding: ([.\d]+)rem /.exec(long)!;
  const [, line] = /line-height: ([.\d]+)rem;/.exec(long)!;
  const [, edge] = /padding-bottom: ([.\d]+)rem;/.exec(block('.stage .stage-message'))!;
  expect(16 * (2 * Number(padding) + 2 * Number(line) + Number(edge))).toBeLessThanOrEqual(TOAST);
  expect(block('.g-toast .g-more')).toContain(`/${line}rem `); // the help has the same lines
  expect(game).not.toMatch(/\.g-toast[^{}]*\{[^}]*display: inline;/); // each on its own line, never in one run of text
  // A short one, in the writing of the theme.
  const [, tall] = /min-height: ([.\d]+)rem;/.exec(/\n\.g-toast \{([^}]*)\}/.exec(game)![1])!;
  expect(16 * (Number(tall) + Number(edge))).toBeLessThanOrEqual(TOAST);
});

it('keeps the news of the view in the band, whatever their length', () => {
  expect(block('.stage-message > .view-news')).toContain('max-width: 100%;');
});

it('shows who plays by a ring that stands out, not only by a colour', () => {
  const now = block('.g-token.g-now');
  const ground = parseColor(HEX.exec(now)![0]);
  for (const light of ['day', 'evening']) {
    expect(contrast(value('brass-dark', light), ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(ground, value('ivory-dark', light))).toBeGreaterThanOrEqual(3);
  }
  expect(now).toContain('box-shadow: inset 0 0 0 3px');
});

it('has no text under 12 px and no button under 44 px', () => {
  const sizes = [...css.matchAll(/font(?:-size)?: (?:[a-z\d]+ )*?([\d.]+)rem/g)].map((match) => Number(match[1]) * 16);
  expect(sizes.length).toBeGreaterThan(3);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(12);
  expect(block('.g-capsule-name')).toContain('font-size: max(.75rem,');
  const height = (rule: string, text: string) => Number(new RegExp(`${rule}: ([\\d.]+)rem;`).exec(text)![1]) * 16;
  expect(height('min-height', block('.view-switch'))).toBeGreaterThanOrEqual(44);
  expect(height('height', /\.g-round \{([^}]*)\}/.exec(game)![1])).toBeGreaterThanOrEqual(44);
  expect(height('min-height', /\.g-chip \{([^}]*)\}/.exec(game.slice(game.indexOf('.g-play svg')))![1])).toBeGreaterThanOrEqual(44);
});

it.each(['day', 'evening'])('keeps the texts of the end readable over any picture, by %s', (light) => {
  // Flat behind the texts: it only melts in the room kept under them.
  expect(block('.end-head')).toMatch(/padding: \S+ \S+ \S+ 1\.25rem 3rem;|padding: max\(.*\) 1\.25rem 3rem;/);
  expect(block('.end-head')).toContain('background: linear-gradient(var(--st-semantic-game-room-veil) calc(100% - 3rem), transparent);');
  const veils = [...game.matchAll(/--st-semantic-game-room-veil: rgb\((\d+) (\d+) (\d+) \/ ([.\d]+)\);/g)].map((match) => match.slice(1).map(Number));
  const [red, green, blue, share] = light === 'day' ? veils[0] : veils.at(-1)!;
  // The sentences have their own piece of veil: it is enough alone, where that of the head has melted, over any picture.
  expect(block('.end-head > p')).toContain('background: var(--st-semantic-game-room-veil);');
  for (const behind of [[0, 0, 0, 1], [1, 1, 1, 1], [1, 0.9, 0, 1], [0, 1, 1, 1]] as const) {
    const ground = mix(behind, [red / 255, green / 255, blue / 255, 1], share);
    expect(contrast(value('room-text', light), ground)).toBeGreaterThanOrEqual(4.5);
  }
  for (const line of ['--st-semantic-game-ivory-light', '--st-semantic-game-ivory-dark']) expect(css).toMatch(new RegExp(`\\.end-notes > p,[^}]*${line}`));
});

it('lets the touches through all that is not a button, to a canvas that covers the page', () => {
  for (const selector of ['.play-bar', '.board', '.stage-solid', '.stage .stage-message', '.stage-controls']) expect(block(selector)).toContain('pointer-events: none;');
  for (const selector of ['.play-bar > *', '.view-controls > *']) expect(block(selector)).toContain('pointer-events: auto;');
  const canvas = block('.stage.stage-solid canvas');
  for (const line of ['position: absolute;', 'inset: 0;', 'z-index: -1;', 'pointer-events: auto;']) expect(canvas).toContain(line);
  expect(block('.play-body:has(.stage-solid)')).toContain('isolation: isolate;');
  expect(block('.stage')).not.toContain('position:'); // else it would hold the canvas
});

it('moves nothing when the player asks for calm', () => {
  const [still] = css.split('@media (prefers-reduced-motion: no-preference)');
  expect(still).not.toMatch(/(^|\s)(animation|transition)(-[a-z]+)?:/);
});

it('brings the message of a round from above: under it lies what the game draws at the top of its box', () => {
  expect(css).toMatch(/\n {2}\.stage-message \.g-toast \{\n {4}animation-name: message-come;/);
  // At the top of the stage, for two thumbs, it has the gap under the bar and no more.
  const [, fall] = /--g-fall: -([.\d]+)rem;/.exec(css.slice(css.indexOf('.stage-hands .stage-message {')))!;
  const [, gap] = /gap: ([.\d]+)rem;/.exec(css.slice(css.indexOf('.play-body {')))!;
  expect(Number(fall)).toBeLessThanOrEqual(Number(gap));
  expect(/@keyframes message-come \{\n {2}from \{([^}]*)\}/.exec(css)![1]).toMatch(/translate: 0 var\(--g-fall, -[\d.]+rem\);/);
});
