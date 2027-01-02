import { expect, it } from 'vitest';
import icons from './icons.svg?raw';
import css from './games.css?raw';
import posters from './posters.css?raw';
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

/** The colours of the sheet under these selectors, the last one first. */
const valuesOf = (...selectors: string[]) => (name: string) => {
  const blocks = selectors.flatMap((selector) => [...css.matchAll(/^([^\n{}]+) \{\n([^}]*)\}/gm)].filter((match) => match[1] === selector).map((match) => match[2]));
  const found = blocks.flatMap((block) => new RegExp(`--st-${name.startsWith('component-') ? '' : 'semantic-'}${name}: (#[0-9a-f]{6});`).exec(block)?.[1] ?? []);
  if (found.length === 0) throw new Error(`No colour ${name}`);
  return found.at(-1)!;
};
const EVENING = ':root[data-color-mode="dark"]';
const TEENS = ':root[data-age="11-14"]';
const LIGHTS = {
  'by day': valuesOf(':root'),
  'in the evening': valuesOf(':root', EVENING),
  'from 11 to 14 years, by day': valuesOf(':root', TEENS),
  'from 11 to 14 years, in the evening': valuesOf(':root', EVENING, TEENS, `${TEENS}[data-color-mode="dark"]`),
};

it('gives an age values only, each one on its line, and as many colours of its own as the house has', () => {
  const rules = [...css.matchAll(/^([^\n{}]*data-age[^\n{}]*) \{\n([^}]*)\}/gm)];
  expect(rules.map(([, selector]) => selector)).toEqual([TEENS, `${TEENS}[data-color-mode="dark"]`]);
  for (const [, , block] of rules) for (const line of block.trimEnd().split('\n')) expect(line).toMatch(/^  --st-[\w-]+: [^;]+;$/);
  // The wood, the ivory and the brass of the house are nowhere in it.
  for (const name of ['room-wall', 'room-shade', 'ivory-light', 'ivory-dark', 'brass-dark', 'frame-face']) {
    for (const [own, house] of [['from 11 to 14 years, by day', 'by day'], ['from 11 to 14 years, in the evening', 'in the evening']] as const) expect(LIGHTS[own](`game-${name}`)).not.toBe(LIGHTS[house](`game-${name}`));
  }
});

it.each(Object.entries(LIGHTS))('keeps the contrasts of the design, %s', (_, value) => {
  const text = [
    ['game-ivory-text', 'game-ivory-dark'], ['game-ivory-textSoft', 'game-ivory-dark'], ['game-ivory-textSoft', 'game-ivory-light'], ['game-brass-text', 'game-brass-dark'],
    ['game-ivory-text', 'game-ivory-light'], ['game-brass-text', 'game-brass-light'], ['game-tick-text', 'game-ivory-text'], ['action-primaryText', 'action-primary'],
    ['text-primary', 'surface-default'], ['text-secondary', 'surface-default'], ['text-muted', 'surface-default'], ['text-secondary', 'surface-raised'],
    ['game-room-text', 'game-room-shade'], ['text-primary', 'surface-subtle'], ['text-secondary', 'surface-subtle'], ['text-muted', 'surface-subtle'],
  ];
  for (const [ink, ground] of text) expect(contrast(value(ink), value(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  // Of the line and the halo of the focus, one always stands out.
  for (const ground of ['game-ivory-light', 'game-ivory-dark', 'game-brass-light', 'game-room-wall', 'game-room-shade', 'surface-default']) {
    expect(Math.max(...['line', 'halo'].map((part) => contrast(value(`game-focus-${part}`), value(ground)))), `focus on ${ground}`).toBeGreaterThanOrEqual(3);
  }
  for (const ground of ['game-ivory-dark', 'surface-default']) expect(contrast(value('game-ivory-ring'), value(ground)), `ring on ${ground}`).toBeGreaterThanOrEqual(3);
});

it.each(Object.entries(LIGHTS))('keeps the contrasts of the links, the signs and the edges, %s', (_, value) => {
  for (const ground of ['surface-default', 'surface-raised']) {
    for (const ink of ['component-link-text', 'feedback-success', 'feedback-warning', 'feedback-error', 'feedback-info']) expect(contrast(value(ink), value(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    for (const edge of ['border-strong', 'border-interactive']) expect(contrast(value(edge), value(ground)), `${edge} on ${ground}`).toBeGreaterThanOrEqual(3);
  }
});

/** What is seen of a colour laid over another one. */
const over = (top: string, alpha: number, ground: string) => `#${[1, 3, 5].map((at) => Math.round(parseInt(top.slice(at, at + 2), 16) * alpha + parseInt(ground.slice(at, at + 2), 16) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
const DRESSED = Object.entries(LIGHTS).filter(([name]) => name.includes('years'));

it.each(Object.entries(LIGHTS))('keeps captions readable even over pure white snow, %s', (_, value) => {
  const [, colour, alpha] = /--cornes-caption: (#[a-f0-9]{6})([a-f0-9]{2});/.exec(posters)!;
  const snow = over(colour, parseInt(alpha, 16) / 255, '#ffffff');
  expect(contrast(value('game-room-text'), snow)).toBeGreaterThanOrEqual(4.5);
});

it.each(DRESSED)('can still be read when a button waits, %s', (_, value) => {
  const opacity = Number(/\.g-choice :disabled [^{]*\{[^}]*?opacity: ([\d.]+);/.exec(css)![1]);
  for (const [piece, face] of [['ivory', 'light'], ['ivory', 'dark'], ['brass', 'light'], ['brass', 'dark']]) {
    for (const ground of ['game-room-shade', 'game-room-wall']) {
      const [ink, plate] = ['text', face].map((part) => over(value(`game-${piece}-${part}`), opacity, value(ground)));
      expect(contrast(ink, plate), `${piece} ${face} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it.each(DRESSED)('writes over the lit horizon what can be read, also on a ray of its floor, %s', (_, value) => {
  const scene = /--st-semantic-game-room-scene: ([^;]*);/.exec(css)![1];
  const lights = [...scene.matchAll(/rgb\((\d+) (\d+) (\d+) \/ (\.\d+)\)/g)].map(([, red, green, blue, alpha]) => [`#${[red, green, blue].map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`, Number(alpha)] as const);
  const [line, ray, , glow] = lights;
  expect(lights).toHaveLength(4);
  const [, sky, floor] = /#[0-9a-f]{6} 30%, (#[0-9a-f]{6}) 58%, (#[0-9a-f]{6}) 58%/.exec(scene)!;
  const text = value('game-room-text');
  expect(contrast(text, over(...glow, sky)), 'sky').toBeGreaterThanOrEqual(4.5);
  expect(contrast(text, over(...ray, over(...glow, floor))), 'ray').toBeGreaterThanOrEqual(4.5);
  // The line itself is brighter, but thinner than the stroke of a letter.
  expect(scene).toContain(`rgb(75 216 255 / ${String(line[1]).slice(1)}) 58% 58.2%`);
});

it('counts a shelf that is not laid out as high as the same one laid out, so that a pin moves nothing under the finger', () => {
  const rem = (source: string, rule: string, property: string) => {
    const body = source.split(`\n${rule} {\n`)[1].split('}')[0];
    return Number(new RegExp(`(?:^|\\s)${property}: (?:auto )?(-?[\\d.]+)rem`).exec(body)![1]);
  };
  const head = rem(scenery, '.g-head', 'min-height');
  const row = 2 * rem(css, '.g-row', 'padding') + rem(css, '.g-row', 'margin');
  const [, picture, title] = /grid-template: ([\d.]+)rem ([\d.]+)rem /.exec(css.split('\n.g-box {\n')[1].split('}')[0])!;
  const box = Number(picture) + Number(title);
  // On every shelf, not only on those that wait: the second one becomes the third, and has to know its height.
  expect(rem(scenery, '.g-niche', 'contain-intrinsic-size')).toBe(head + row + box);
  expect(scenery.match(/contain-intrinsic-size:/g)).toHaveLength(1);
});
