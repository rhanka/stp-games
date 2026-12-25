import { expect, it } from 'vitest';
import type { InputEvent } from '../../core/contract';
import { createThumbs } from './thumbs';

const touch = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, finger: 0 | 1 = 0): InputEvent => ({ type: 'pointer', phase, x, y, finger });
const fresh = () => { const thumbs = createThumbs(); thumbs.fit(1, 360, 180); return thumbs; };

it('runs with a thumb on the left, from a walk to the whole speed, and turns back over a short way wherever the thumb is', () => {
  const thumbs = fresh();
  thumbs.input(touch('down', 60, 400));
  expect(thumbs.step().x).toBe(0);
  thumbs.input(touch('move', 72, 400));
  const walk = thumbs.step().x;
  expect(walk).toBeGreaterThan(0.2);
  expect(walk).toBeLessThan(0.9);
  thumbs.input(touch('move', 170, 400));
  expect(thumbs.step().x).toBe(1);
  // The pad has followed: less than two travels bring the whole speed the other way.
  thumbs.input(touch('move', 170 - 1.7 * thumbs.travel, 400));
  expect(thumbs.step().x).toBe(-1);
  for (let i = 0; i < 6; i++) thumbs.step();
  thumbs.input(touch('up', 100, 400));
  for (let i = 0; i < 6; i++) thumbs.step();
  expect(thumbs.step().x).toBe(0);
});

it('jumps as long as the right half is touched, with the other thumb running', () => {
  const thumbs = fresh();
  thumbs.input(touch('down', 60, 400));
  thumbs.input(touch('move', 110, 400));
  for (let i = 0; i < 8; i++) thumbs.step();
  thumbs.input(touch('down', 300, 200, 1));
  expect(thumbs.step()).toMatchObject({ x: 1, jump: true });
  for (let i = 0; i < 8; i++) expect(thumbs.step().jump).toBe(true);
  thumbs.input(touch('up', 300, 200, 1));
  expect(thumbs.step()).toMatchObject({ x: 1, jump: false });
});

it('jumps with one thumb alone, by a quick push upwards, and not by a slow climb of the thumb', () => {
  const quick = fresh();
  quick.input(touch('down', 60, 400));
  quick.step();
  quick.input(touch('move', 90, 365));
  expect(quick.step().jump).toBe(true);
  const slow = fresh();
  slow.input(touch('down', 60, 400));
  for (let i = 1; i <= 60; i++) { slow.input(touch('move', 90, 400 - i * 0.6)); expect(slow.step().jump).toBe(false); }
});

it('loses no tap, however short, and stops when a touch is taken away', () => {
  const thumbs = fresh();
  thumbs.input(touch('down', 300, 400));
  thumbs.input(touch('up', 300, 400));
  expect(thumbs.step().jump).toBe(true);
  for (let i = 0; i < 6; i++) thumbs.step();
  expect(thumbs.step().jump).toBe(false);
  thumbs.input(touch('down', 60, 400));
  thumbs.input(touch('move', 120, 400));
  thumbs.input(touch('cancel', 0, 0));
  expect(thumbs.step().x).toBe(0);
});

it('loses no flick of a thumb that had rested on a slow device, and runs for no thumb that only rolls', () => {
  // The game plays up to six steps in one frame, whatever the length of the frame, and the touches come between two frames.
  for (const frame of [80, 100, 160, 250]) for (const [far, way] of [[90, 1], [-90, -1], [12, 0], [-12, 0]] as const) {
    const thumbs = fresh();
    const play = () => { let x = 0; for (let i = 0; i < Math.min(6, Math.round(frame * 0.06)); i++) x = thumbs.step().x; return x; };
    thumbs.input(touch('down', 100, 400));
    play();
    play();
    for (const part of [0.25, 0.5, 0.75, 1]) thumbs.input(touch('move', 100 + far * part, 400));
    thumbs.input(touch('up', 100 + far, 400));
    expect(play(), `${far} px in a frame of ${frame} ms`).toBe(way);
    for (let i = 0; i < 6; i++) play();
    expect(play()).toBe(0);
  }
});

it('brings no tap, flick or held jump of a level into the next one, and keeps the thumb that runs', () => {
  const tap = fresh();
  tap.input(touch('down', 300, 400));
  tap.input(touch('up', 300, 400));
  tap.renew();
  expect(tap.step().jump).toBe(false);
  const flick = fresh();
  flick.input(touch('down', 60, 400));
  flick.input(touch('move', 120, 400));
  flick.input(touch('up', 120, 400));
  flick.renew();
  expect(flick.step().x).toBe(0);
  const both = fresh();
  both.input(touch('down', 60, 400));
  both.input(touch('move', 130, 400));
  both.input(touch('down', 300, 400, 1));
  both.renew();
  for (let i = 0; i < 9; i++) expect(both.step()).toMatchObject({ x: 1, jump: false });
  both.input(touch('up', 300, 400, 1));
  both.step();
  both.input(touch('down', 300, 400, 1));
  expect(both.step().jump).toBe(true);
});
