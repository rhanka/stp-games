import { expect, it } from 'vitest';
import icons from './icons.svg?raw';
import css from './games.css?raw';
import scenery from './scenery.css?raw';

const code = import.meta.glob<string>('../**/*.tsx', { query: '?raw', import: 'default', eager: true });

it('has a drawing for every icon that the shell names', () => {
  const drawn = new Set([...icons.matchAll(/<symbol id="([^"]+)"/g)].map((match) => match[1]));
  const names = Object.values(code).flatMap((text) => [...text.matchAll(/<Icon name="([a-z-]+)"/g)].map((match) => `i-${match[1]}`));
  const listed = [.../type IconName =([^;]*);/.exec(code['./Icon.tsx'])![1].matchAll(/'([a-z-]+)'/g)].map((match) => `i-${match[1]}`);
  expect(listed.length).toBeGreaterThan(10);
  expect([...names, ...listed, 'star', 'pawn-s', 'pawn-m', 'pawn-l'].filter((name) => !drawn.has(name))).toEqual([]);
  expect(icons).not.toMatch(/ style=|<style|<script|href="(?!#)/); // the policy of the site refuses them
});

it('ends the arc of an arrow that turns at the point of its head, whose arms open backwards, and mirrors the left one for the right', () => {
  const [left, right] = ['left', 'right'].map((side) => {
    const drawing = new RegExp(`<symbol id="i-turn-${side}".*</symbol>`).exec(icons)![0];
    return [...drawing.matchAll(/ d="([^"]+)"/g)].map(([, path]) => [...path.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]));
  });
  for (const [arc, [one, point, other]] of [left, right]) {
    expect(arc.at(-1)).toEqual(point);
    const [x, y] = arc.at(-2)!; // the arc comes from there: straight up
    expect([x, y > point[1]]).toEqual([point[0], true]);
    expect([one[1] > point[1], other[1]]).toEqual([true, one[1]]);
    expect(point[0] - one[0]).toBeCloseTo(other[0] - point[0]);
    // Half of the stroke is 1.3: nothing is cut.
    for (const [x, y] of [...arc, one, point, other]) expect(Math.min(x, y, 24 - x, 24 - y)).toBeGreaterThan(1.3);
  }
  expect(right).toEqual(left.map((path) => path.map(([x, y]) => [Math.round((24 - x) * 10) / 10, y])));
});

it('never changes a text already on screen when a font arrives', () => {
  const faces = css.match(/@font-face \{[^}]*\}/g)!;
  expect(faces).toHaveLength(2);
  for (const face of faces) expect(face).toContain('font-display: optional;');
});

it('draws the cross of the search in a colour of the field, whose contrast is checked below', () => {
  const rule = /::-webkit-search-cancel-button \{([^}]*)\}/.exec(css)![1];
  expect(rule).toContain('appearance: none;');
  expect(new Set(rule.match(/--st-semantic-[\w-]+/g))).toEqual(new Set(['--st-semantic-game-ivory-textSoft']));
  expect(/\.g-field \{[^}]*?background: ([^;]*);/.exec(css)![1]).toBe('var(--st-semantic-game-ivory-light)');
});

/** WCAG 2 contrast of two #rrggbb colours. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

it.each(['day', 'evening'])('keeps the contrasts of the design, by %s', (light) => {
  const value = (name: string) => {
    const found = [...css.matchAll(new RegExp(`--st-semantic-${name}: (#[0-9a-f]{6});`, 'g'))].map((match) => match[1]);
    return light === 'day' ? found[0] : found.at(-1)!; // a role with one value has the same in both
  };
  const text = [
    ['game-ivory-text', 'game-ivory-dark'], ['game-ivory-textSoft', 'game-ivory-dark'], ['game-ivory-textSoft', 'game-ivory-light'], ['game-brass-text', 'game-brass-dark'],
    ['game-room-text', 'game-room-shade'], ['text-primary', 'surface-subtle'], ['text-secondary', 'surface-subtle'], ['text-muted', 'surface-subtle'],
  ];
  for (const [ink, ground] of text) expect(contrast(value(ink), value(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  for (const ground of ['game-ivory-dark', 'surface-default']) expect(contrast(value('game-ivory-ring'), value(ground)), `ring on ${ground}`).toBeGreaterThanOrEqual(3);
});

it('counts a shelf that is not laid out as high as the same one laid out, so that a pin moves nothing under the finger', () => {
  const rem = (source: string, rule: string, property: string) => {
    const body = source.split(`\n${rule} {\n`)[1].split('}')[0];
    return Number(new RegExp(`(?:^|\\s)${property}: (?:auto |[\\d.]+rem minmax\\()?(-?[\\d.]+)rem`).exec(body)![1]);
  };
  const head = rem(scenery, '.g-head', 'min-height');
  const row = 2 * rem(css, '.g-row', 'padding') + rem(css, '.g-row', 'margin');
  const box = 9.5 + rem(css, '.g-box', 'grid-template-rows');
  // On every shelf, not only on those that wait: the second one becomes the third, and has to know its height.
  expect(rem(scenery, '.g-niche', 'contain-intrinsic-size')).toBe(head + row + box);
  expect(css).toContain('grid-template-rows: 9.5rem minmax(2.5rem, auto);');
  expect(scenery.match(/contain-intrinsic-size:/g)).toHaveLength(1);
});
