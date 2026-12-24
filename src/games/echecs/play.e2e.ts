import { expect } from '@playwright/test';
import { answers, roundClock } from '../../../e2e/pace';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { columnX, createSeatedCamera, rowZ } from '../../gl3d/board/board';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { LESSON_BUTTONS, SEATED_AREA, SQUARE, squarePosition, VIEW } from './layout';
import { HEIGHTS } from './pieces3d';
import { ROOK, WHITE, squareFrom } from './rules';

/** The first lesson, whose four answers are known: a game against the computer has no end that a script can promise. */
const ANSWERS = ['d4g4', 'c4e4', 'a1e1', 'a4g4'] as const;
const SHOWN = 2;
/** What the status says first at each step, from the second one on. */
const STEPS = ['Ton pion l’arrête', 'Une des deux pièces', 'Prends une pièce', 'Donne échec', 'En pleine partie'] as const;
const BOARD_SIZE = { columns: 8, rows: 8 };

type Point = readonly [number, number];
const button = (index: number): Point => [LESSON_BUTTONS[index].x + LESSON_BUTTONS[index].width / 2, LESSON_BUTTONS[index].y + LESSON_BUTTONS[index].height / 2];

/** Where a square is seen; in 3D, at this height above it. */
function seen(name: string, solid: boolean, height: number): Point {
  const square = squareFrom(name);
  if (!solid) {
    const { x, y } = squarePosition(square, WHITE);
    return [x + SQUARE / 2, y + SQUARE / 2];
  }
  const out: MutableVec3 = [0, 0, 0];
  project(createSeatedCamera(VIEW, BOARD_SIZE, { fit: SEATED_AREA }), columnX(BOARD_SIZE, square & 7), height, rowZ(BOARD_SIZE, square >> 3), out);
  return [out[0], out[1]];
}

const begin = async ({ choose, start, status }: FullRound) => {
  await choose('Apprendre');
  await choose('La tour');
  await start();
  await expect(status).toContainText('La tour est en d4');
};
const COUNT = '.g-capsule-name';

/** Plays the first lesson by touch, until its end panel. */
const play: PlayFullRound = async (round) => {
  const { page, tap } = round;
  await begin(round);
  const solid = (await page.locator('.stage-controls button[aria-pressed="true"]').count()) > 0;
  // The page notes each touch and each answer: every touch is given once. Given again to a page that is only late, it would skip a step.
  const until = answers(await roundClock(page), (milliseconds) => page.waitForTimeout(milliseconds));
  const at = ([x, y]: Point) => until.touch(() => tap(x / VIEW.width, y / VIEW.height));
  const step = async (number: number) => {
    await at(button(1));
    await until.says((text) => text.startsWith(STEPS[number - 2]));
    await expect(page.locator(COUNT)).toHaveText(`La tour ${number}/6`);
  };
  for (let number = 2; number <= SHOWN + 1; number++) await step(number);
  for (const [index, move] of ANSWERS.entries()) {
    await at(seen(move.slice(0, 2), solid, HEIGHTS[ROOK] * 0.75));
    await at(seen(move.slice(2), solid, 0.1));
    await until.says((text) => text.includes('aucune prise ne rapporte'));
    if (index + 1 < ANSWERS.length) await step(SHOWN + 2 + index);
  }
  await at(button(1));
  await until.says((text) => text.includes('Leçon terminée'));
  await at(button(0));
  await until.ends();
  await expect(page.getByText('La suite t’attend dans Apprendre.').first()).toBeVisible();
};
export default play;

/** The same lesson with the keys: the status says on which square they are. */
export const byKeyboard: PlayFullRound = async (round) => {
  const { page, status } = round;
  await begin(round);
  const press = async (key: string) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(80);
  };
  const go = async (name: string) => {
    for (let guard = 0; guard < 20; guard++) {
      const here = /^([a-h][1-8]), /.exec((await status.textContent()) ?? '')?.[1];
      if (here === name) return press('Enter');
      if (!here) await press('ArrowUp');
      else if (here[1] !== name[1]) await press(here[1] < name[1] ? 'ArrowUp' : 'ArrowDown');
      else await press(here[0] < name[0] ? 'ArrowRight' : 'ArrowLeft');
    }
  };
  await press('ArrowUp');
  for (let number = 1; number <= SHOWN; number++) await press('Enter');
  for (const move of ANSWERS) {
    await go(move.slice(0, 2));
    await go(move.slice(2));
    await expect(status).toContainText('aucune prise ne rapporte');
    await press('Enter');
  }
  await expect(status).toContainText('Leçon terminée');
  await press('ArrowLeft');
  await press('Enter');
  await expect(page.getByText('La suite t’attend dans Apprendre.').first()).toBeVisible();
};
