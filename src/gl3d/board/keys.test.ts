import { describe, expect, it } from 'vitest';
import { seenStep } from './keys';

const degrees = (value: number) => (value * Math.PI) / 180;
const BOARD = { columns: 8, rows: 8 };
const ROW = { columns: 7, rows: 1 };
const ARROWS = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] } as const;
/** Columns then rows, for each arrow; `+ 0` makes one zero of the two. */
const steps = (yaw: number, size = BOARD) => Object.values(ARROWS).map(([across, down]) => {
  const { columns, rows } = seenStep(size, degrees(yaw), across, down);
  return [columns + 0, rows + 0];
});

describe('an arrow on a turned board', () => {
  const front = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const right = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const behind = [[-1, 0], [0, -1], [1, 0], [0, 1]];
  const left = [[0, 1], [-1, 0], [0, -1], [1, 0]];

  it.each([[0, front], [90, right], [180, behind], [270, left]])('follows the nearest of the four sides, at %i degrees', (yaw, expected) => {
    for (const away of [-44, -20, 0, 20, 44]) {
      for (const turns of [-360, 0, 360]) expect(steps(yaw + away + turns)).toEqual(expected);
    }
  });

  it('keeps the side nearer the front exactly between two, however the view came there', () => {
    for (const turns of [-360, 0, 360]) {
      expect([45, -45].map((yaw) => steps(yaw + turns))).toEqual([front, front]);
      expect([135, -135].map((yaw) => steps(yaw + turns))).toEqual([right, left]);
    }
  });

  it('has left and right only on one row: those of the screen, and those of the front from the side', () => {
    for (let yaw = -360; yaw <= 360; yaw += 15) {
      const [toRight, , toLeft] = steps(yaw, ROW);
      const way = Math.cos(degrees(yaw)) < -1e-9 ? -1 : 1;
      expect([yaw, toRight, toLeft]).toEqual([yaw, [way, 0], [-way, 0]]);
    }
  });
});
