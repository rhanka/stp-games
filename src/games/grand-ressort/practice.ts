/** Tiny common practice strip for the tutorial: works in every part (including the box without a K), with a real K and a safe floor socket. */
import { join } from './chunks';
import { runsOf, type ToyLevel } from './toy';

export const PRACTICE_SCENES = ['debut', 'cle', 'don'] as const;
export type PracticeScene = (typeof PRACTICE_SCENES)[number];

/** Required powered ticks on the floor socket to complete the `give` lesson action. */
export const GIVE_LESSON_TICKS = 24;

export const isPracticeScene = (prepared: string | undefined): prepared is PracticeScene =>
  prepared !== undefined && (PRACTICE_SCENES as readonly string[]).includes(prepared);

/** Safe 48 x 16 practice strip: A=(2,2), K=(14,2), recessed socket (22.5,2) w=3 driving a safe lift (26,1.6), exit Z=(45,2). Zero pits. */
export const PRACTICE_STRIP: ToyLevel = join('lecon', 16, [
  {
    rows: [
      '  A           K         ',
      '########################',
      '########################',
    ],
  },
  {
    rows: [
      '                     Z  ',
      '########################',
      '########################',
    ],
    winders: [{ x: -1.5, y: 2, w: 3, runs: runsOf(0) }],
    movers: [{ x: 2, y: 1.6, w: 4, h: 0.4, every: 6, path: [[0, 4]], runs: runsOf(0) }],
  },
]);
