/** The full round of the browser test, apart from Playwright so that a unit test can play it against the real game. */
import { createRandom } from '../../core/random';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { fitBoard, VIEW } from './board';
import { LAYOUT_SLOTS } from './layouts';
import { createLayout, deal } from './rules';
import { fr, nameOf } from './texts';
import { choosePairs } from './tiles';
import { createTableCamera, DEPTH, HEIGHT, LOOK_3D } from './view3d';

/** The smallest board in 3D, with pictures: each one is there twice. `planOf` deals this same board. */
export const CHOICES = ['Nid, 24 tuiles', 'Images faciles', '3D'];

export interface PlannedTap {
  /** Share of the canvas, from 0 to 1. */
  x: number;
  y: number;
  /** What the game says after this tap. */
  status: string;
}

/**
 * The taps that empty the table, for the seed of the round. The tiles are dealt again with the rules of the game, then each tap goes
 * where the camera draws the middle of a face: a finger that plays anything else than what is drawn there gives another status.
 */
export function planOf(seed: number): PlannedTap[] {
  const random = createRandom(seed);
  const layout = createLayout(LAYOUT_SLOTS.nid);
  const { slots } = layout;
  const board = deal(layout, choosePairs('images', slots.length / 2, random), random);
  const camera = createTableCamera(fitBoard(slots, LOOK_3D));
  const point: MutableVec3 = [0, 0, 0];
  const tapOn = (tile: number, status: string): PlannedTap => {
    const { x, y, z } = slots[board.slotOf[tile]];
    if (!project(camera, x / 2 + 0.5, (z + 1) * HEIGHT, (y / 2 + 0.5) * DEPTH, point)) throw new Error(`Tile ${tile} is out of sight`);
    return { x: point[0] / VIEW.width, y: point[1] / VIEW.height, status };
  };
  const pairs = board.plan!;
  return pairs.flatMap(([first, second], i) => {
    const left = pairs.length - i - 1;
    return [
      tapOn(first, fr.picked(nameOf(fr, board.kinds[first]))),
      tapOn(second, left === 0 ? fr.won : left === 1 ? fr.last : fr.left(left)),
    ];
  });
}

/** Shown at the end: every pair, without a hint or a shuffle. */
export const OUTCOME = fr.outcome(LAYOUT_SLOTS.nid.length / 2, 0, 0);
