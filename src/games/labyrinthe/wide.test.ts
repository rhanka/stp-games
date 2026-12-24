// The round on a screen held flat: docs/WIDE_SCREENS.md.
import { describe, expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import { createRecordingRenderer, createTestContext, press, STEP } from '../../core/testing';
import { placeWide } from '../../shell/placeBoard';
import module from './index';
import { layoutFor, LIVES, PAD, padAt, padButton, VIEW } from './layout';

/** The stage of a tablet of 1280 x 800, 1280 x 720 and 1024 x 768, then of a phone, held flat. */
const STAGES = [[1256, 776], [1256, 696], [1000, 744], [616, 336]] as const;
const LEVELS = ['facile', 'moyen', 'difficile'];
const open = (vue: string, niveau = 'facile', seed = 3) => module.create(createTestContext({ seed, meta: module.meta, options: { vue, niveau } }));
/** Whether a convex outline and a box have a point in common: neither has a side with the other one wholly behind it. */
const touches = (outline: readonly number[], { x, y, width, height }: Rect): boolean => {
  const a = Array.from({ length: outline.length / 2 }, (_, i) => [outline[i * 2], outline[i * 2 + 1]]);
  const b = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  return [a, b].every((shape) => shape.every(([px, py], i) => {
    const [qx, qy] = shape[(i + 1) % shape.length];
    const side = ([u, v]: number[]) => (qx - px) * (v - py) - (qy - py) * (u - px);
    return !(shape === a ? b : a).every((point) => side(point) < 0);
  }));
};

describe.each(STAGES)('on a stage of %i x %i', (width, height) => {
  const { shape, scale, message } = placeWide({ width, height }, VIEW.height);
  const layout = layoutFor(shape);

  it.each(['2d', '3d'])('keeps the garden clear of the page, of the arrows and of the lives, in %s', (vue) => {
    // The pause and the capsule, then the message under them, then the help.
    const page = [{ x: 0, y: 0, width: 272 / scale, height: 108 / scale }, { x: 0, y: message.top / scale, width: message.width! / scale, height: message.height / scale },
      { x: shape.width - 48 / scale, y: 0, width: 48 / scale, height: 48 / scale }];
    for (const niveau of LEVELS) {
      const game = open(vue, niveau);
      game.fit!(shape);
      const garden = game.field!();
      for (const box of [...page, ...layout.buttons, { ...layout.hud, ...LIVES }]) expect(touches(garden, box), `${niveau} ${JSON.stringify(box)}`).toBe(false);
    }
    // The question itself has a meaning.
    expect(touches(open(vue).field!(), { x: 100, y: 200, width: 10, height: 10 })).toBe(true);
  });

  it.each(['2d', '3d'])('writes the wave and the sleep of the moths at 12 CSS px or more, clear of the arrows, in %s', (vue) => {
    const game = open(vue);
    game.fit!(shape);
    const r = Object.assign(createRecordingRenderer(shape), { pixels: scale });
    game.render(r);
    expect(r.texts()).toEqual(expect.arrayContaining(['Vague 1/2', 'z']));
    for (const call of r.calls) {
      if (call.method !== 'text') continue;
      const [text, x, , size, , options] = call.args;
      expect(size * scale, text).toBeGreaterThanOrEqual(12 - 1e-9);
      if (text.startsWith('Vague')) expect(Math.abs(x - layout.hud.x - LIVES.width / 2) + r.measureText(text, size, options) / 2).toBeLessThanOrEqual(LIVES.width / 2);
    }
  });

  it('has four arrows for one thumb, each large enough, clear of the page and found where it is drawn', () => {
    for (const way of PAD) {
      const { x, y, width: wide, height: tall } = padButton(way, layout);
      expect(Math.min(wide, tall) * scale).toBeGreaterThanOrEqual(44);
      expect(y).toBeGreaterThanOrEqual(shape.over.left);
      expect(y + tall).toBeLessThanOrEqual(shape.height);
      for (const [across, down] of [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9]]) expect(padAt(x + wide * across, y + tall * down, layout)).toBe(way);
    }
    for (const [x, y] of [[shape.width / 2, shape.height / 2], [10, shape.over.left - 20], [shape.width - 20, shape.height - 20]]) expect(padAt(x, y, layout)).toBeNull();
  });
});

it('is the same round, step by step, whichever way the tablet is held and turned', () => {
  const { shape } = placeWide({ width: 1256, height: 776 }, VIEW.height);
  for (const vue of ['2d', '3d']) {
    const [upright, turned] = [open(vue, 'moyen'), open(vue, 'moyen')];
    for (let i = 0; i < 40 / STEP && !upright.outcome.value; i++) {
      if (i % 700 === 0) turned.fit!(i % 1400 === 0 ? shape : { ...VIEW, wide: false, over: { left: 0, right: 0 } });
      for (const game of [upright, turned]) {
        if (i % 90 === 0) press(game, (['right', 'up', 'left', 'down'] as const)[(i / 90) % 4]);
        game.update(STEP);
      }
      if (i % 200 === 0) turned.render(createRecordingRenderer(shape));
      expect([turned.score.value, turned.status.value]).toEqual([upright.score.value, upright.status.value]);
    }
    expect(turned.outcome.value).toEqual(upright.outcome.value);
  }
});

it('turns with an arrow of the wide box, and with a swipe that starts on the garden', () => {
  const { shape } = placeWide({ width: 1256, height: 776 }, VIEW.height);
  const layout = layoutFor(shape);
  const kept = (act: (game: ReturnType<typeof open>) => void) => {
    const game = open('2d');
    game.fit!(shape);
    act(game);
    const r = createRecordingRenderer(shape);
    game.render(r);
    // The mark of the turn that is kept, under its arrow.
    return PAD.find((way) => r.calls.some((call) => call.method === 'circle' && call.args[2] === 3.5
      && Math.abs(call.args[0] - padButton(way, layout).x - layout.buttons[0].width / 2) < 1 && Math.abs(call.args[1] - padButton(way, layout).y - layout.buttons[0].width / 2) < 25));
  };
  for (const way of PAD) {
    const { x, y, width } = padButton(way, layout);
    expect(kept((game) => game.input({ type: 'pointer', phase: 'down', x: x + width / 2, y: y + width / 2 }))).toBe(way);
  }
  expect(kept((game) => {
    game.input({ type: 'pointer', phase: 'down', x: 500, y: 200 });
    game.input({ type: 'pointer', phase: 'move', x: 500, y: 260 });
  })).toBe('down');
});
