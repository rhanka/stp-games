// The cards and the pictures of the catalogue, against the games themselves.
import { expect, it } from 'vitest';
import design from '@sentropic/design-system-themes/css/sent-tech.css?raw';
import cards from 'virtual:cards';
import pictures from 'virtual:pictures';
import spare from 'virtual:spare-pictures';
import type { GameModule } from '../../core/contract';
import { createRecordingRenderer, darkTestTheme, testTheme, type DrawCall } from '../../core/testing';
import type { Renderer, TextOptions, Theme } from '../../gl/types';
import { prepareCover } from '../catalogue/cover';
import { existingGames } from '../catalogue/existingGames';
import { drawPicture } from '../catalogue/picture';
import { toCard } from './card';
import { behindBox, describeGames } from './catalogue';
import { modules } from './modules';
import { estimateWidth, recordPicture } from './pictures';
import { themeFromCss } from './theme';
import values from '../theme/games.css?raw';

const games = Object.values(modules);
/** Those that have a box: a draft has none yet. */
const listed = games.filter(({ meta }) => !meta.draft);
/** What the page loads, in this order. */
const css = `${design}\n${values}`;
/** Every game can draw its own picture, those that have a painted box too: a box can be taken away. */
const drawings = describeGames(css).pictures;
const [light, dark] = [themeFromCss(css, false), themeFromCss(css, true)];

it('gives the page the cards and the pictures that the games make now', () => {
  const made = describeGames(css);
  expect(cards).toEqual(JSON.parse(JSON.stringify(made.cards)));
  expect(spare).toEqual(JSON.parse(JSON.stringify(behindBox(made.pictures))));
  expect([...Object.keys(pictures), ...Object.keys(spare)].sort()).toEqual(listed.map(({ meta }) => meta.id).sort()); // every box has something to show
  expect(cards.map(({ meta }) => meta.id).sort()).toEqual(games.map(({ meta }) => meta.id).sort());
});

it('gives the page the box that a game has drawn only when nobody has painted one', async () => {
  const painted = Object.keys(import.meta.glob('../theme/pictures/box-*.webp')).map((path) => path.split('box-')[1].replace('.webp', ''));
  expect(Object.keys(pictures).sort()).toEqual(listed.map(({ meta }) => meta.id).filter((id) => !painted.includes(id)).sort());
  const made = describeGames(css, new Set(painted.filter((id) => id !== 'serpent')));
  expect(made.solids.serpent.parts.length).toBeGreaterThan(0);
  // The page finds each box in the file that its list gives.
  for (const [id, load] of Object.entries(pictures)) expect((await load()).default[id].parts.length).toBeGreaterThan(0);
});

it('completes the card of an older game with the shared file, which describes only games that exist', () => {
  const ids = games.map(({ meta }) => meta.id);
  expect(ids).toEqual(expect.arrayContaining(Object.keys(existingGames)));
  const [id, known] = Object.entries(existingGames).find(([, { educational }]) => educational)!;
  const { categories: _, educational: __, skins: ___, ...meta } = games.find((game) => game.meta.id === id)!.meta;
  const card = (part: object) => toCard({ meta: { ...meta, ...part }, create: () => { throw new Error('Not played here'); } }).meta;
  expect(card({})).toMatchObject({ categories: known.categories, educational: true });
  expect(card({ categories: ['cartes'], educational: false })).toMatchObject({ categories: ['cartes'], educational: false });
  expect(card({ id: 'new' })).toMatchObject({ categories: [], educational: false });
  expect(card({ weight: 'large' }).weight).toBe('large');
  const named = { parts: { option: 'mode', only: ['ecole'] }, skins: { option: 'decor', only: ['salon'] } };
  expect(card(named)).toMatchObject(named);
  expect([card({}).skins, card({ skins: named.skins }).parts]).toEqual([undefined, undefined]);
  expect([card({}).draft, card({ draft: true }).draft]).toEqual([undefined, true]);
});

it('reads the same colours as a browser in the style sheet, and stops on what it cannot read', () => {
  // The themes of the tests of the games are those of the page.
  const flat = ({ dark: _, fontFamily: __, titleFamily: ___, labelFamily: ____, pieces, vivid, ...colours }: Theme) => [...Object.values(colours), ...pieces, ...vivid].flat() as number[];
  for (const [read, expected] of [[light, testTheme], [dark, darkTestTheme]]) {
    expect(read.dark).toBe(expected.dark);
    expect(flat(read)).toHaveLength(flat(expected).length);
    flat(read).forEach((channel, index) => expect(Math.abs(channel - flat(expected)[index])).toBeLessThan(1 / 255));
  }
  // The sheet of the design system alone is written in another way: oklch(96% 0.005 250) and oklch(15% 0.012 250) are nearly white and nearly black.
  const alone = themeFromCss(design, true);
  expect(Math.min(...alone.text.slice(0, 3))).toBeGreaterThan(0.9);
  expect(Math.max(...alone.background.slice(0, 3))).toBeLessThan(0.1);
  // Outside sRGB: ways to bring it back differ by a few steps of 1/255.
  [0, 0x67 / 255, 0xa5 / 255].forEach((channel, index) => expect(Math.abs(themeFromCss(design, false).accent[index] - channel)).toBeLessThan(4 / 255));
  expect(() => themeFromCss(design.replace('--st-semantic-text-muted: #64748b', '--st-semantic-text-muted: lab(1 2 3)'), false)).toThrow('lab(1 2 3)');
  expect(() => themeFromCss('', false)).toThrow('surface-default');
  expect(() => themeFromCss('', true)).toThrow('No block');
});

/** What a call draws: its words and colours, then its numbers. The defaults are written. */
function read({ method, args }: DrawCall, theme: Theme): { words: string; numbers: number[] } {
  const numbers: number[] = [];
  const words: unknown[] = [method];
  const note = (part: unknown) => {
    if (typeof part === 'number') numbers.push(part);
    else if (!Array.isArray(part)) words.push(part);
    else if (part.length === 4 && part.every((value) => value >= 0 && value <= 1)) words.push(part.map((channel) => Math.round(channel * 255)).join());
    else numbers.push(...(part as number[]));
  };
  if (method === 'clear') note(args[0] ?? theme.background);
  else {
    const all = (args as readonly unknown[]).filter((part) => part !== undefined);
    const last = all.at(-1);
    const given = typeof last === 'object' && !Array.isArray(last) ? (all.pop() as Record<string, unknown> | undefined) : undefined;
    all.forEach(note);
    for (const [name, value] of Object.entries({ radius: 0, rotation: 0, stroke: 0, align: 'center', baseline: 'middle', weight: 'normal' })) note(given?.[name] ?? value);
  }
  return { words: words.join('|'), numbers };
}

/** The same call, up to the rounding of a picture. */
const same = (a: ReturnType<typeof read>, b: ReturnType<typeof read>) =>
  a.words === b.words && a.numbers.length === b.numbers.length && a.numbers.every((value, i) => Math.abs(value - b.numbers[i]) <= 0.0051);

/** What a halo was before it became one shape: the pictures of the catalogue still have these circles, with the same colours. */
const circlesOf = (r: Renderer, [x, y, radius, [red, green, blue, strength]]: Parameters<Renderer['circle']>) => {
  for (let i = 0; i < 26; i++) r.circle(x, y, radius * (1 - i / 26), [red, green, blue, (strength / 26) * (0.5 + (1.5 * i) / 26)]);
};
function callsOf(view: { width: number; height: number }, theme: Theme, draw: (r: Renderer) => void) {
  const recorder = createRecordingRenderer(view);
  const { circle } = recorder;
  recorder.circle = (...args) => (args[4]?.halo ? circlesOf(recorder, args) : circle(...args));
  draw(Object.assign(recorder, { theme, measureText: (text: string, size: number, options?: Pick<TextOptions, 'weight'>) => estimateWidth(text, size, options?.weight) }));
  return recorder.calls;
}

it.each(listed.map((game) => [game.meta.id, game] as const))('shows for %s what the game draws, in both themes', (id, game) => {
  const picture = drawings[id];
  const { game: round, area } = prepareCover(game);
  expect(picture.area).toEqual(area);
  for (const theme of [light, dark]) {
    const calls = callsOf(game.meta.view, theme, (r) => round.render(r));
    const visible = calls.slice(Math.max(0, calls.findLastIndex(({ method }) => method === 'clear')));
    const wanted = visible.map((call) => read(call, theme));
    const shown = callsOf(game.meta.view, theme, (r) => drawPicture(r, picture, theme.dark)).map((call) => read(call, theme));
    expect(shown.length).toBeGreaterThan(10);
    const kept = new Set<number>();
    let at = -1;
    for (const call of shown) {
      at = wanted.findIndex((other, index) => index > at && same(call, other));
      expect(at, `${call.words} ${call.numbers} is not drawn by the game at this place`).toBeGreaterThan(-1);
      kept.add(at);
    }
    // Nothing that has its centre in the shown square is missing.
    visible.forEach(({ method, args }, index) => {
      if (method !== 'circle' && method !== 'rect') return;
      const [a, b, c, d] = args as readonly unknown[] as number[];
      const [x, y] = method === 'circle' ? [a, b] : [a + c / 2, b + d / 2];
      if (x > area.x && x < area.x + area.size && y > area.y && y < area.y + area.size) expect(kept).toContain(index);
    });
  }
});

it('opens the halos of the stories into the circles of their pictures', () => {
  for (const id of ['avis-de-beau-temps', 'bac-endormi', 'gare-en-retard', 'station-muette', 'theatre-des-ombres']) {
    const { game: round, area } = prepareCover(modules[id]);
    const recorder = createRecordingRenderer(modules[id].meta.view);
    round.render(Object.assign(recorder, { theme: light }));
    const halos = recorder.calls.filter(({ method, args }) => method === 'circle' && (args[4] as { halo?: true } | undefined)?.halo);
    expect(halos.length, id).toBeGreaterThan(0);
    // One whose middle is shown: of the others, the picture keeps only the circles that reach its edge.
    const [x, y, radius] = halos.map(({ args }) => args as number[]).find(([left, top]) => left > area.x && left < area.x + area.size && top > area.y && top < area.y + area.size)!;
    const circles = drawings[id].marks.filter((mark) => mark[0] === 'o' && Math.abs(mark[1] - x) < 0.01 && Math.abs(mark[2] - y) < 0.01 && mark[3] <= radius + 0.01);
    expect(circles.length, id).toBeGreaterThanOrEqual(26);
  }
});

it('keeps two lists of shapes for a game that draws something else in the dark', () => {
  const [module] = games;
  const twoFaced: GameModule = {
    meta: { ...module.meta, id: 'two', options: [], view: { width: 10, height: 10 } },
    cover: { play: () => {} },
    create: (ctx) => ({
      ...module.create(ctx), input: () => {}, update: () => {}, dispose: () => {},
      render: (r) => (r.theme.dark ? r.circle(5, 5, 2, r.theme.text) : r.rect(1, 1, 3, 3, r.theme.text, { radius: 1 })),
    }),
  };
  const picture = recordPicture({ ...twoFaced, create: (ctx) => twoFaced.create({ ...ctx, options: { mode: 'duo' } }) }, light, dark);
  const methods = (theme: Theme) => callsOf(picture.view, theme, (r) => drawPicture(r, picture, theme.dark)).map((call) => read(call, theme));
  expect(methods(light)).toEqual([{ words: `rect|${light.text.map((channel) => Math.round(channel * 255)).join()}|center|middle|normal`, numbers: [1, 1, 3, 3, 1, 0, 0] }]);
  expect(methods(dark)).toEqual([{ words: expect.stringMatching(/^circle\|/), numbers: [5, 5, 2, 0, 0, 0] }]);
});
