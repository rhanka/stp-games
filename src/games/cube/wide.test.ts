// The cube on a screen held flat: large in the middle, everything else at its sides. docs/WIDE_SCREENS.md
import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { placeWide } from '../../shell/placeBoard';
import module from './index';
import { type Box, CAPSULE, layoutOf } from './layout';
import { LESSONS } from './lessons';
import { STEPS } from './method';
import { SOLVED } from './rules';
import { en, fr, type Texts } from './texts';
import { drawOver, flatEye, type Shown } from './view';
import { createView3D } from './view3d';

const { meta } = module;
const TABLETS = [[1280, 800], [1280, 720], [1024, 768]] as const;
/** The last ones are held sideways. */
const PHONES = [[740, 360], [640, 360], [568, 320]] as const;
const SCREENS = [...TABLETS, ...PHONES];
const shapeOf = ([width, height]: readonly [number, number]) => placeWide({ width: width - 24, height: height - 24 }, meta.wide!.height);
const layoutsOf = (screen: readonly [number, number]) => {
  const { shape, scale } = shapeOf(screen);
  return [false, true].flatMap((flat) => [false, true].map((padded) => ({ shape, scale, flat, padded, layout: layoutOf({ x: 0, y: 0, ...shape }, padded, false, flat) })));
};
const eyeOf = (flat: boolean, cube: Box, shape: { width: number; height: number }) => {
  if (flat) return flatEye(() => cube);
  const view = createView3D();
  view.fit(cube, shape);
  return view;
};
const open = (options: Record<string, string> = {}, seed = 1) => module.create(createTestContext({ meta, seed, options }));
const apart = (a: Box, b: Box) => a.x >= b.x + b.width || a.x + a.width <= b.x || a.y >= b.y + b.height || a.y + a.height <= b.y;
/** Inside a convex outline given clockwise on the screen. */
const holds = (outline: readonly number[], x: number, y: number, by = 0) => {
  for (let i = 0; i < outline.length; i += 2) {
    const [ax, ay, bx, by1] = [outline[i], outline[i + 1], outline[(i + 2) % outline.length], outline[(i + 3) % outline.length]];
    const length = Math.hypot(bx - ax, by1 - ay);
    if (length > 0.001 && ((bx - ax) * (y - ay) - (by1 - ay) * (x - ax)) / length < -by) return false;
  }
  return true;
};
const textOf = (game: GameInstance, shape: { width: number; height: number }) => {
  const r = createRecordingRenderer(shape);
  game.render(r);
  return r.texts();
};

it.each(SCREENS)('puts nothing over the cube, and every button at 44 px, away from the pieces of the page: %i x %i', (...screen) => {
  for (const { shape, scale, flat, padded, layout } of layoutsOf(screen)) {
    const name = `${flat ? '2d' : '3d'} ${padded}`;
    const outline = eyeOf(flat, layout.cube, shape).outline();
    const page = [{ x: 0, y: 0, width: 272 / scale, height: shape.over.left * CAPSULE }, { x: shape.width - 48 / scale, y: 0, width: 48 / scale, height: 48 / scale }];
    for (const buttons of [layout.buttons, layout.pair]) {
      const pieces = [...buttons, ...layout.pad, layout.panel, ...(layout.clock ? [layout.clock] : []), ...(layout.net ? [layout.net] : [])];
      pieces.forEach((piece, i) => {
        const { x, y, width, height } = piece;
        if (buttons.includes(piece) || layout.pad.includes(piece)) expect(Math.min(width, height) * scale, `${name}: ${i}`).toBeGreaterThanOrEqual(43.9);
        expect(x >= 0 && y >= 0 && x + width <= shape.width && y + height <= shape.height, `${name}: ${i} in the box`).toBe(true);
        for (const other of [...pieces.slice(i + 1), ...page]) expect(apart(piece, other), `${name}: ${i} ${JSON.stringify([piece, other])}`).toBe(true);
        for (let u = 0; u <= 10; u++) for (let v = 0; v <= 10; v++) expect(holds(outline, x + (width * u) / 10, y + (height * v) / 10), `${name}: ${i} on the cube`).toBe(false);
      });
    }
  }
});

it.each(SCREENS)('has the whole cube in its place, also while a layer turns: %i x %i', (...screen) => {
  const at = { x: 0, y: 0 };
  for (const { shape, flat, layout } of layoutsOf(screen)) {
    const eye = eyeOf(flat, layout.cube, shape);
    const outline = eye.outline();
    for (let i = 0; i < outline.length; i += 2) {
      expect(outline[i]).toBeGreaterThanOrEqual(0);
      expect(outline[i]).toBeLessThanOrEqual(shape.width);
      expect(outline[i + 1]).toBeGreaterThanOrEqual(-0.001);
      expect(outline[i + 1]).toBeLessThanOrEqual(shape.height + 0.001);
    }
    if (flat) continue;
    // The corners of the upper layer, of the right one and of the front one, all the way round.
    for (let turn = 0; turn < 40; turn++) {
      const [u, v] = [Math.cos((turn / 20) * Math.PI), Math.sin((turn / 20) * Math.PI)].map((one) => one * 1.5 * Math.SQRT2);
      for (const corner of [[u, 1.5, v], [1.5, u, v], [u, v, 1.5]] as const) {
        eye.spot(0, corner, at);
        expect(holds(outline, at.x, at.y, 0.5)).toBe(true);
      }
    }
  }
});

/** What a round can say at once: two sentences of a kind, in one language. */
const sayings = (t: Texts): string[][] => [
  ...(Object.keys(t.see) as (keyof Texts['see'])[]).map((kind) => [t.see[kind], t.todo[kind]]),
  ...Object.keys(t.turn).flatMap((letter) => [0, 1, 2].flatMap((way) => [[t.look([t.colors[0], t.colors[1], t.colors[5]]), t.turn[letter][way]], [t.around, t.turn[letter][way]], [t.wrongWay, t.turn[letter][way]], [t.layer(t.turn[letter][way]).keys]])),
  ...STEPS.flatMap((step) => [0, 2].map((right) => [...t.where(step, right)])),
  ...[t.back, t.looking, t.looked, t.solved, t.done, t.puzzleOver, t.puzzleFar, t.daily, t.first.centres, t.first.edges, t.first.corners, t.first.find([0, 1, 2].map((i) => t.colors[i])), t.first.is([0, 1, 2].map((i) => t.colors[i])), [t.wrongLayer, t.takeBack]].map((say) => [...say]),
];

describe.each([['fr', fr], ['en', en]] as const)('%s', (_, t) => {
  it.each(SCREENS)('has room for every sentence in its column, large enough to be read: %i x %i', (...screen) => {
    const isPhone = screen[1] <= 360;
    let least = Infinity;
    for (const { shape, scale, flat, padded, layout } of layoutsOf(screen)) {
      const eye = eyeOf(flat, layout.cube, shape);
      const { panel } = layout;
      for (const lines of sayings(t)) for (const learns of [true, false]) {
        const r = createRecordingRenderer(shape);
        const s: Shown = {
          cube: SOLVED, spin: null, strong: false, lit: null, arrow: null, chosen: null, focus: null, pressed: null, joy: -1, time: 0,
          buttons: layout.buttons.map((box, i) => ({ id: String(i), label: [t.buttons.undo, t.buttons.help, t.buttons.ready][i], look: 'ready', box })),
          told: { name: LESSONS.map((id) => t.steps[id]).reduce((a, b) => (b.length > a.length ? b : a)), part: learns ? 4 : -1, lines, series: ['R', 'U', 'R\'', 'U\'', 'R', 'U', 'R\'', 'U\''], wrong: false },
          clock: learns ? null : { time: '12 min 05', turns: t.turns(128), best: t.best('10 min 05') },
        };
        drawOver(r, s, { ...layout, net: null }, eye, t.parts);
        const words = lines.join(' ').replaceAll(' ', ' ').split(' ').filter(Boolean);
        for (const call of r.calls) {
          if (call.method !== 'text') continue;
          const [text, x, y, size, , options] = call.args;
          const width = r.measureText(text, size, options);
          const left = options?.align === 'left' ? x : options?.align === 'right' ? x - width : x - width / 2;
          const own = [panel, ...(layout.clock ? [layout.clock] : []), ...layout.buttons].find((box) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height);
          expect(own, `${flat} ${padded}: ${text} at ${y}`).toBeDefined();
          expect(left, text).toBeGreaterThanOrEqual(own!.x);
          expect(left + width, text).toBeLessThanOrEqual(own!.x + own!.width);
          expect(y + size / 2, text).toBeLessThanOrEqual(own!.y + own!.height);
          if (words.some((word) => text.replaceAll(' ', ' ').split(' ').includes(word)) && text.length > 3) least = Math.min(least, size * scale);
        }
      }
    }
    expect(least).toBeGreaterThanOrEqual(isPhone ? 9 : 14);
  });
});

/** The sizes of the sentences of a lesson, with titles that are `wider` than the labels by this much, as in the font of the page. */
const sizesOf = (t: Texts, screen: readonly [number, number], wider: number): number[] =>
  layoutsOf(screen).flatMap(({ shape, flat, layout }) => sayings(t).map((lines) => {
    const r = createRecordingRenderer(shape);
    const { measureText } = r;
    r.measureText = (text, size, options) => measureText(text, size, options) * (options?.weight === 'title' ? wider : 1);
    const told = { name: '', part: 4, lines, series: [], wrong: false };
    drawOver(r, { cube: SOLVED, spin: null, strong: false, lit: null, arrow: null, chosen: null, focus: null, pressed: null, joy: -1, time: 0, buttons: [], told, clock: null }, { ...layout, net: null }, eyeOf(flat, layout.cube, shape), ['', '', '', '', 'A']);
    const first = lines[0].replaceAll('\u00a0', ' ').split(' ')[0];
    return r.calls.flatMap((call) => (call.method === 'text' && call.args[0].replaceAll('\u00a0', ' ').startsWith(first) ? [call.args[3]] : []))[0];
  }));

it.each([['fr', fr], ['en', en]] as const)('writes a sentence as large as its own letters allow, whatever the width of those of a title: %s', (_, t) => {
  for (const screen of SCREENS) {
    const sizes = sizesOf(t, screen, 1);
    expect(sizes.every((size) => size > 0)).toBe(true);
    expect(sizesOf(t, screen, 1.12), screen.join(' x ')).toEqual(sizes);
  }
});

it('is the same round whatever the shape of the screen, and says itself what the page says upright', () => {
  for (const vue of ['2d', '3d']) for (const more of [{ melange: 'difficile' }, { mode: 'defis' }, { mode: 'apprendre', lecon: 'cross' }] as Record<string, string>[]) {
    const [flat, upright] = [open({ vue, ...more }, 7), open({ vue, ...more }, 7)];
    SCREENS.forEach((screen, i) => {
      const { shape } = shapeOf(screen);
      flat.fit!(shape);
      for (const game of [flat, upright]) {
        press(game, 'right');
        press(game, i % 2 ? 'down' : 'up');
        press(game, i % 3 === 2 ? 'secondary' : 'left');
        advance(game, 1.4);
        game.input({ type: 'pointer', phase: 'down', x: 1, y: 1 });
        game.input({ type: 'pointer', phase: 'up', x: 1, y: 1 });
      }
      expect(flat.written!.value).toBe(true);
      const said = upright.written!.value ? upright.status.value : `${upright.status.value} ${upright.hint!.value}`.trim();
      expect(flat.status.value).toBe(said);
      expect(flat.hint!.value).toBe('');
      expect(textOf(flat, shape).join(' ').replaceAll(' ', ' ')).toContain(said.split(' ')[0]);
    });
  }
});

it.each(['2d', '3d'])('turns the row under the finger, the whole cube beside it, and answers to its buttons: %s', (vue) => {
  for (const screen of SCREENS) for (const boutons of ['non', 'oui']) {
    const { shape } = shapeOf(screen);
    const game = open({ vue, boutons });
    game.fit!(shape);
    const layout = layoutOf({ x: 0, y: 0, ...shape }, boutons === 'oui', false, vue === '2d');
    const { middle, side } = eyeOf(vue === '2d', layout.cube, shape);
    const slide = (x: number, y: number, dx: number, dy: number) => {
      game.input({ type: 'pointer', phase: 'down', x, y });
      for (let i = 1; i <= 6; i++) { game.input({ type: 'pointer', phase: 'move', x: x + (dx * i) / 6, y: y + (dy * i) / 6 }); advance(game, 1 / 60); }
      game.input({ type: 'pointer', phase: 'up', x: x + dx, y: y + dy });
      advance(game, 0.6);
    };
    slide(middle.x - side * 0.1, middle.y + side * 0.1, 0, -side * 0.4);
    expect(textOf(game, shape)).toContain(fr.turns(1));
    // The frame of the second step of the help is beside the cube: it turns, and that is not a turn.
    const at = game.target3d!(meta.tutorial![1].target!)!;
    slide(at.x + at.width / 2, at.y + at.height / 2, side * 0.4, 0);
    expect(textOf(game, shape)).toContain(fr.turns(1));
    const [undo, help] = layout.pair;
    expect([game.target3d!(meta.tutorial![2].target!), game.target3d!(meta.tutorial![3].target!)]).toEqual([undo, help]);
    const press = ({ x, y, width, height }: Box) => { tap(game, x + width / 2, y + height / 2); advance(game, 0.6); };
    press(undo);
    press(undo);
    expect(textOf(game, shape)).toContain(fr.turns(0));
    if (boutons === 'oui') {
      layout.pad.forEach(press);
      expect(textOf(game, shape)).toContain(fr.turns(12));
    }
  }
});
