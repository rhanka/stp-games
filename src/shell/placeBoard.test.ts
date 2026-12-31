import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { flatRatio, LARGE, lessonHeight, MESSAGE, placeBoard, placeForHands, placeUpright, placeWide, ROOM, TOAST, uprightFor } from './placeBoard';

// The boards of chess and of draughts, and the buttons of their view as round.css draws them.
const VIEWS = [{ width: 328, height: 428 }, { width: 360, height: 480 }];
const ROW = { width: 336, height: 52 };
const COLUMN = { width: 100, height: 220 };
it('asks the same questions of the screen as the sheet', () => {
  const css = readFileSync(new URL('./theme/round.css', import.meta.url), 'utf8');
  for (const query of Object.values(LARGE)) expect(css).toContain(`@media ${query} {`);
});
const largest = (stage: { width: number; height: number }, view: { width: number; height: number }) =>
  Math.min(stage.width / view.width, stage.height / view.height);
/** Stages from a small phone on its side to a large screen. */
const stages = [280, 320, 336, 366, 410, 616, 744, 1000, 1256].flatMap((width) =>
  [230, 330, 410, 460, 486, 494, 560, 650, 780, 1000].map((height) => ({ width, height })));

it('keeps the size of the board on a screen of 360 x 640', () => {
  // The bar and the margins leave 336 x 556, or a little less with the line of the educational mode.
  for (const height of [530, 556]) {
    const { scale, controls, top, message } = placeBoard({ width: 336, height }, VIEWS[0], ROW, COLUMN);
    expect(controls!.at).toBe('below');
    expect(scale * 328).toBeCloseTo(336, 6);
    expect(controls!.top).toBeGreaterThanOrEqual(top + 428 * scale);
    expect(message.top).toBeGreaterThanOrEqual(top + 428 * scale);
    expect(message.top + message.height).toBeLessThanOrEqual(controls!.top);
    if (height === 556) expect(message.height).toBeGreaterThanOrEqual(TOAST);
  }
});

it('keeps two lines for the message out of the box, on every phone held upright', () => {
  for (const view of [...VIEWS, { width: 360, height: 540 }, { width: 336, height: 494 }, { width: 336, height: 344 }, { width: 360, height: 640 }]) {
    for (const [width, height] of [[336, 530], [336, 556], [336, 696], [296, 556], [388, 831]]) {
      const { scale, top, message } = placeBoard({ width, height }, view);
      const about = JSON.stringify({ view, width, height });
      expect(message.height, about).toBeGreaterThanOrEqual(TOAST);
      expect(message.top + message.height, about).toBeLessThanOrEqual(top);
      expect(top + view.height * scale, about).toBeLessThanOrEqual(height + 1e-9);
    }
  }
  // Where nothing is said over the scene, the box takes all the stage.
  expect(placeBoard({ width: 336, height: 556 }, { width: 360, height: 640 }, null, null, false).scale).toBeCloseTo(556 / 640, 9);
});

it.each(VIEWS)('keeps the buttons off the board and on the stage, whatever the size: %o', (view) => {
  for (const stage of stages) {
    const { scale, left, top, controls } = placeBoard(stage, view, ROW, COLUMN);
    const { at, left: controlsLeft, top: controlsTop } = controls!;
    const size = at === 'below' ? ROW : COLUMN;
    const [right, bottom] = [left + view.width * scale, top + view.height * scale];
    const about = JSON.stringify(stage);
    expect(at === 'below' ? controlsTop - bottom : controlsLeft - right, about).toBeGreaterThanOrEqual(-1e-9);
    for (const value of [left, top, controlsTop, stage.width - right, stage.height - bottom, stage.height - controlsTop - size.height]) {
      expect(value, about).toBeGreaterThanOrEqual(-1e-9);
    }
    if (stage.width >= size.width) expect(controlsLeft + size.width, about).toBeLessThanOrEqual(stage.width + 1e-9);
    // Never smaller than with a row of its own under the stage, as large as without any button when there is room.
    expect(scale, about).toBeGreaterThanOrEqual(largest({ width: stage.width, height: stage.height - ROW.height - 8 }, view) - 1e-9);
    const full = largest(stage, view);
    expect(scale, about).toBeLessThanOrEqual(full + 1e-9);
    const free = Math.max(stage.height - view.height * full - ROW.height, stage.width - view.width * full - COLUMN.width - 8);
    if (free >= 0 && stage.height >= COLUMN.height) expect(scale, about).toBeCloseTo(full, 9);
  }
});

it('leaves the room of a tall phone over the board, where the lamp is, and puts the buttons on the side of a wide screen', () => {
  const tall = placeBoard({ width: 336, height: 700 }, VIEWS[0], ROW, COLUMN);
  expect(tall.top).toBeGreaterThan(150);
  expect(tall.controls!.top - tall.top - 428 * tall.scale).toBeCloseTo(MESSAGE, 6); // the message is between them
  const wide = placeBoard({ width: 1256, height: 650 }, VIEWS[0], ROW, COLUMN);
  expect(wide).toMatchObject({ controls: { at: 'beside' }, top: 0 });
  expect(wide.left).toBeCloseTo((1256 - 328 * wide.scale) / 2, 6);
});

it('keeps the message off a board that fills the height of a wide screen, at its left, without a smaller board', () => {
  for (const view of [...VIEWS, { width: 360, height: 484 }, { width: 360, height: 486 }]) {
    for (const [width, height] of [[1256, 716], [1342, 684], [1416, 816], [1896, 996]]) {
      const { scale, left, message, controls } = placeBoard({ width, height }, view, ROW, COLUMN);
      const about = JSON.stringify({ view, width, height });
      expect(controls!.at, about).toBe('beside');
      expect(scale, about).toBeCloseTo(largest({ width, height }, view), 9);
      expect([message.top, message.height], about).toEqual([0, TOAST]);
      expect(message.width!, about).toBeCloseTo(left - 8, 9);
      expect(message.width!, about).toBeGreaterThanOrEqual(296); // two lines, as on a phone of 320 px
    }
  }
  // Too narrow there: it stays over the box. With room above the box, it is there, as on a phone.
  expect(placeBoard({ width: 1000, height: 684 }, VIEWS[0], ROW, COLUMN).message.width).toBeUndefined();
  const square = placeBoard({ width: 744, height: 560 }, { width: 360, height: 300 }, ROW, COLUMN);
  expect(square.message.width).toBeUndefined();
});

it('leaves no empty band between the message and the game, on a phone of any height', () => {
  for (const view of [...VIEWS, { width: 360, height: 528 }, { width: 336, height: 344 }, { width: 360, height: 640 }]) {
    for (const height of [450, 556, 640, 760, 831, 900]) {
      const stage = { width: 388, height };
      const { scale, left, top, controls, message } = placeBoard(stage, view);
      const about = JSON.stringify({ view, height });
      expect(controls).toBeNull();
      expect(scale, about).toBeCloseTo(Math.min(largest(stage, view), (height - ROOM) / view.height), 9);
      expect(left, about).toBeCloseTo((388 - view.width * scale) / 2, 9);
      const [above, under] = [top, height - top - view.height * scale];
      expect(under, about).toBeGreaterThanOrEqual(-1e-9);
      // The message ends 8 px above the box, and the scene is shared above and below, but for what the message needs.
      expect(message.top + message.height, about).toBeCloseTo(top - (above >= MESSAGE ? 8 : above - TOAST), 9);
      expect(above - under, about).toBeLessThanOrEqual(above + under >= MESSAGE ? MESSAGE : above + under + 1e-9);
      expect(above, about).toBeGreaterThanOrEqual(under - 1e-9);
      if (above + under >= MESSAGE) expect(above, about).toBeGreaterThanOrEqual(MESSAGE - 1e-9);
    }
  }
});

it('leaves the near half of the game to the thumbs, on a phone and on a computer', () => {
  const [view, chip] = [{ width: 360, height: 592 }, { width: 48, height: 72 }];
  for (const [width, height] of [[336, 556], [388, 831], [744, 940], [1256, 716]]) {
    const { scale, left, top, controls, message } = placeForHands({ width, height }, view, chip, 12);
    const about = `${width} x ${height}`;
    expect(scale, about).toBeCloseTo(Math.min((width + 24) / 360, (height - ROOM) / 592), 9);
    expect(top + 592 * scale, about).toBeCloseTo(height, 9); // at the foot of the stage
    expect(left, about).toBeGreaterThanOrEqual(-12 - 1e-9);
    expect(controls, about).toEqual({ at: 'corner', left: width - 48, top: 0 });
    expect([message.top, message.height], about).toEqual([0, TOAST]);
    expect(top, about).toBeGreaterThanOrEqual(ROOM - 1e-9);
    expect(message.width!, about).toBeLessThanOrEqual(width - 48 - 8); // never over the button
    if (width > 1000) expect(message.width!, about).toBeLessThan(left); // nor over the table
  }
  expect(placeForHands({ width: 336, height: 556 }, view)).toMatchObject({ controls: null, message: { width: 336 } });
});

it('gives the whole stage to a wide box, and says how far the pieces of the page go down in its corners', () => {
  const stage = { width: 1256, height: 776 };
  const { scale, left, top, message, controls, shape } = placeWide(stage, 540, { width: 48, height: 76 });
  expect([left, top, shape.wide, shape.height]).toEqual([0, 0, true, 540]);
  expect(shape.width * scale).toBeCloseTo(stage.width, 9);
  expect(shape.pixels).toBeCloseTo(scale, 9);
  expect(controls).toEqual({ at: 'corner', left: 1208, top: 56 });
  // The pause of 48 px, the capsule of 52, then the message.
  expect(message).toEqual({ top: 116, height: TOAST, width: 296 });
  expect(shape.over.left * scale).toBeCloseTo(116 + MESSAGE, 9);
  expect(shape.over.right * scale).toBeCloseTo(140, 9);
  // In a lesson the bar stays above the stage: nothing lies over it.
  const lesson = placeWide(stage, 540, null, false);
  expect(lesson.shape.over).toEqual({ left: 0, right: 0 });
  expect(lesson.shape.pixels).toBeCloseTo(lesson.scale, 9);
});

it('narrows the message of a wide box for a game that asks for it, and changes nothing else', () => {
  const column = { width: 100, height: 228 };
  const usual = { 568: 240, 640: 240, 667: 240, 740: 240, 1280: 296 };
  const narrow = { 568: 162, 640: 162, 667: 162, 740: 162, 1280: 1256 * 0.165 };
  for (const [across, tall] of [[568, 320], [640, 360], [667, 375], [740, 360], [1280, 800]] as const) {
    const stage = { width: across - 24, height: tall - 24 };
    const placed = placeWide(stage, 436, column);
    expect(placed.message, String(across)).toEqual({ top: 116, height: TOAST, width: usual[across] });
    const asked = placeWide(stage, 436, column, true, 162);
    expect(asked.message.width, String(across)).toBeCloseTo(narrow[across], 9);
    expect({ ...asked, message: { ...asked.message, width: usual[across] } }, String(across)).toEqual(placed);
  }
});

it('gives a lesson a lower box on a phone held flat, when the game says how much of it the lesson uses', () => {
  for (const room of [150, 210, 600]) expect(lessonHeight({ height: 436 }, room)).toBe(436);
  expect([150, 210, 400, 600].map((room) => lessonHeight({ height: 436, lesson: 236 }, room))).toEqual([236, 236, 320, 436]);
});

it('gives a game that asks for it the usable stage of a screen held upright, under the message: all the width, and the height that is left', () => {
  // A phone of 360 x 740: the stage leaves 336 x 656 below the bar (12 px of margin around, the bar and its gap).
  const stage = { width: 336, height: 656 };
  const row = { width: 300, height: 52 };
  const { scale, left, top, message, controls, shape } = placeUpright(stage, 360, row);
  expect([left, top]).toEqual([0, MESSAGE]);
  expect(message).toEqual({ top: 0, height: TOAST });
  expect(scale).toBeCloseTo(336 / 360, 9);
  expect(shape).toMatchObject({ width: 360, wide: false, upright: true });
  expect(shape.pixels).toBeCloseTo(scale, 9);
  // The buttons of the page are one row at the foot, their height taken off the box: the box ends over the row.
  expect(shape.height * scale + MESSAGE + row.height).toBeCloseTo(stage.height, 9);
  expect(shape.width * scale).toBeCloseTo(stage.width, 9);
  expect(controls).toEqual({ at: 'below', left: (stage.width - row.width) / 2, top: stage.height - row.height });
  expect(shape.over).toEqual({ left: 0, right: 0 });
  // Without buttons, the box ends at the foot of the stage, with no empty band.
  const bare = placeUpright(stage, { width: 360 });
  expect(bare.controls).toBeNull();
  expect(bare.shape.height * bare.scale).toBeCloseTo(stage.height - MESSAGE, 9);
  expect(bare.shape.over).toEqual({ left: 0, right: 0 });
  // Without a message to show (a lesson), the box has the whole stage over the row.
  const lesson = placeUpright(stage, 360, row, false);
  expect([lesson.top, lesson.shape.height * lesson.scale]).toEqual([0, stage.height - row.height]);
  expect(lesson.controls).toEqual({ at: 'below', left: (stage.width - row.width) / 2, top: stage.height - row.height });
  expect(lesson.shape.over).toEqual({ left: 0, right: 0 });
  // On a taller phone the width stays, the height follows, and one unit is more CSS pixels on a wider one.
  const tall = placeUpright({ width: 388, height: 808 }, 360);
  expect(tall.shape).toMatchObject({ width: 360, upright: true });
  expect(tall.shape.height).toBeCloseTo((808 - MESSAGE) / (388 / 360), 9);
  // A button of 52 CSS px is 52 / pixels units high here, inside the 48 to 56 of the rule.
  expect(52 / tall.shape.pixels!).toBeGreaterThanOrEqual(44);
  expect(52 / tall.shape.pixels!).toBeLessThanOrEqual(56);
  // Under the least logical height it declares, a game keeps `meta.view`: no upright placement is given at all.
  expect(uprightFor(stage, { upright: { width: 360, height: 500 } }, row)?.shape.height).toBeCloseTo((656 - MESSAGE - row.height) / scale, 9);
  expect(uprightFor(stage, { upright: { width: 360, height: 700 } }, row)).toBeNull();
  expect(uprightFor({ width: 336, height: 344 }, { upright: { width: 360, height: 440 } })).toBeNull();
  expect(uprightFor(stage, {})).toBeNull();
});

it('draws a flat picture of the whole screen with as many pixels as a slow tablet can fill, and never fewer than a plain screen has', () => {
  expect(flatRatio({ width: 1280, height: 800 }, 1)).toBe(1);
  expect(flatRatio({ width: 1280, height: 800 }, 2) ** 2 * 1280 * 800).toBeCloseTo(1_100_000, 0);
  expect(flatRatio({ width: 1920, height: 1200 }, 1.5)).toBe(1);
});

it('gives all the height of a large screen to a game of two thumbs, with nothing over it', () => {
  const [view, chip] = [{ width: 360, height: 592 }, { width: 48, height: 72 }];
  // Wide: the bar is beside the stage. The column at the left has the pause, the capsule, then the message.
  for (const [width, height] of [[1256, 776], [1256, 696], [1896, 1056], [1000, 744], [616, 336], [891, 388]]) {
    const { scale, left, top, controls, message } = placeForHands({ width, height }, view, chip, 12, 'wide');
    const about = `${width} x ${height}`;
    expect([scale, top], about).toEqual([height / 592, 0]);
    expect(controls, about).toEqual({ at: 'corner', left: width - 48, top: 56 });
    expect(message.top, about).toBeGreaterThanOrEqual(48 + 52);
    expect(message.width!, about).toBeLessThan(left);
    expect(scale, about).toBeGreaterThan(placeForHands({ width, height: height - 60 }, view, chip, 12).scale);
  }
  // Tall: the message is in the bar, 60 px over the stage, between the capsule and the button of the help.
  for (const [width, height] of [[776, 1196], [744, 940], [696, 1196]]) {
    const { scale, top, message } = placeForHands({ width, height }, view, chip, 12, 'tall');
    const about = `${width} x ${height}`;
    expect(scale, about).toBeCloseTo(Math.min((width + 24) / 360, height / 592), 9);
    expect(top, about).toBeGreaterThanOrEqual(-1e-9);
    expect(message.top + message.height, about).toBeLessThan(0);
    expect(message.left!, about).toBeGreaterThanOrEqual(48 + 272);
    expect(message.left! + message.width!, about).toBeLessThanOrEqual(width - 48);
    expect(message.width!, about).toBeGreaterThanOrEqual(296); // two lines, as on a phone of 320 px
  }
});
