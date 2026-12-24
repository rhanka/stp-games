// A phone held flat: the name of the game, then the message or the paper of the voice, lie over the left of the stage and hide no piece.
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../core/testing';
import { modules } from '../shell/build/modules';
import { placeWide } from '../shell/placeBoard';
import round from '../shell/theme/round.css?raw';
import { boardGames } from './testing';

const PHONES = [[568, 320], [640, 360], [740, 360], [844, 390], [915, 412]] as const;
const MARGIN = 12;
/** `--g-aside` in theme/round.css, without a notch. */
const asideOf = (width: number, height: number) => width / 2 - height / 2 + 54 - MARGIN;
/** Foot of the name, then of a paper of six lines: from there on it may lie on the frame, and never on a piece. */
const [NAME, PAPER, FRAME] = [108, 242, 10];

it('has the width of the page', () => expect(round).toContain('--g-aside: calc(50vw - 50vh + 54px'));

describe.each(boardGames.map(({ id }) => id))('%s', (id) => {
  it.each(PHONES)('is whole beside the name on %i x %i', (width, height) => {
    for (const vue of ['2d', '3d']) {
      const { meta, create } = modules[id];
      const { shape, scale } = placeWide({ width: width - 2 * MARGIN, height: height - 2 * MARGIN }, meta.wide!.height, { width: 48, height: 160 });
      const game = create(createTestContext({ meta, options: { mode: 'duo', vue }, did: () => {} }));
      game.fit!(shape);
      const [farX, farY, , , nearRight, , nearX, nearY] = game.field!().map((value) => value * scale);
      const left = (y: number) => farX + ((nearX - farX) * (y - farY)) / (nearY - farY);
      expect(left(NAME), vue).toBeGreaterThanOrEqual(asideOf(width, height));
      expect(left(PAPER), vue).toBeGreaterThanOrEqual(asideOf(width, height) - FRAME);
      // The buttons of the page are on the other side.
      expect(nearRight, vue).toBeLessThanOrEqual(width - 2 * MARGIN - 48);
    }
  });
});
