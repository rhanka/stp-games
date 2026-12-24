// A phone held flat: the name of the game, then the message or the paper of the voice, lie over the left of the stage and hide no piece.
import { describe, expect, it } from 'vitest';
import { createTestContext } from '../core/testing';
import { textWidth } from '../games/ecris-et-hop/layout';
import { modules } from '../shell/build/modules';
import { placeWide } from '../shell/placeBoard';
import buttons from '../shell/theme/games.css?raw';
import sheet from '../shell/theme/round.css?raw';
import { boardGames } from './testing';
import { placeOf } from './view';
import type { FamilyTexts } from './types';

const titles = import.meta.glob<Record<'fr' | 'en', FamilyTexts>>('../games/*/texts.ts');
/** As in src/shell/voice/paper.test.ts. */
const SPACE = 0.278;
const widthOf = (word: string, size: number) => {
  const letters = word.replace(/[’,.:!]/g, '');
  return textWidth(letters, size) + (word.length - letters.length) * SPACE * size;
};
const PHONES = [[568, 320], [640, 360], [740, 360], [844, 390], [915, 412]] as const;
const css = sheet.replace(/\/\*[^]*?\*\//g, '');
const LOW = css.slice(css.indexOf('@media (max-height: 430px)'), css.indexOf('\n}', css.indexOf('@media (max-height: 430px)')));
/** The value of a property in the only rule of this selector. */
function valueOf(selector: string, property: string, from = css): string {
  const at = from.indexOf(`${selector} {`);
  const found = at < 0 ? null : new RegExp(`[{;]\\s*${property}: ([^;]+);`).exec(from.slice(at, from.indexOf('}', at)));
  if (!found) throw new Error(`${selector}: no ${property}`);
  return found[1];
}
const SMALL = css.slice(css.indexOf('@media (max-height: 350px)'));
const px = (value: string) => parseFloat(value) * (value.endsWith('rem') ? 16 : 1);
const WIDE = '.play-body:not(.play-lesson):has(.stage-wide)';

const MARGIN = 12;
/** `--g-aside` in theme/round.css, without a notch. */
const asideOf = (width: number, height: number) => width / 2 - height / 2 + 54 - MARGIN;

const TOAST = `${WIDE}:has(.g-duel) .stage-message .g-toast`;
const COLUMN = '.play-body:has(.stage-wide):has(.g-duel) .stage-column';
/** The buttons of the page, at the right: the two that turn, the one that comes back, and the names of the view. */
const SWITCH = px(valueOf(`${COLUMN} .view-switch`, 'width', LOW));
const BUTTON = px(valueOf('.g-round', 'height', buttons.replace(/\/\*[^]*?\*\//g, '')));
const BUTTONS = 3 * (BUTTON + px(valueOf(`${COLUMN} .view-controls`, 'gap', LOW))) + px(valueOf(`${COLUMN} .view-switch`, 'height', LOW));

/** Foot of the name of the game, from the top of the stage, its edge included: as a browser lays it, between the two pawns. */
function footOf(title: string, aside: number): number {
  const [above, beside] = valueOf('.play-bar .g-duel', 'padding').split(' ').map(px);
  const [size, token] = [px(valueOf(`${WIDE} .g-duel .g-capsule-name`, 'font-size', LOW)), px(valueOf('.g-token', 'width'))];
  const room = aside - 2 * (beside + token + px(valueOf(`${WIDE} .g-duel`, 'gap', LOW)));
  let [lines, used] = [1, 0];
  for (const word of title.split(' ')) {
    const wide = widthOf(word, size);
    expect(wide, `"${word}" is cut`).toBeLessThanOrEqual(room);
    const next = used === 0 ? wide : used + SPACE * size + wide;
    [lines, used] = next > room ? [lines + 1, wide] : [lines, next];
  }
  return px(/\+ ([\d.]+rem)/.exec(valueOf(`${WIDE} .g-capsule`, 'top'))![1]) + Math.max(token, lines * size * 1.2) + 2 * above + 4;
}
/** Foot of a paper of six lines: down to there it may lie on the frame, and never on a piece. */
const [PAPER, FRAME] = [242, 10];

it('keeps the name, the message and the paper as narrow as the room beside the board', () => {
  expect(valueOf(`${WIDE}:has(.g-duel)`, '--g-aside', LOW)).toMatch(/^calc\(50vw - 50vh \+ 54px - \(max\(12px, .* \/ 2\)$/);
  expect(valueOf(`${WIDE} :is(.g-duel, .stage-message)`, 'max-width', LOW)).toBe('var(--g-aside)');
  expect(valueOf(`${WIDE} .g-duel .g-capsule-name`, 'font-size', LOW)).toBe('.75rem');
});

it('has room for the three buttons and the two names of the view, one over the other', () => {
  expect(BUTTON + 8 + BUTTONS).toBeLessThanOrEqual(320 - 2 * MARGIN);
});

describe.each(boardGames.map(({ id }) => id))('%s', (id) => {
  it.each(PHONES)('is whole beside the name on %i x %i', async (width, height) => {
    const { fr, en } = await titles[`../games/${id}/texts.ts`]();
    const aside = asideOf(width, height);
    const name = Math.max(footOf(fr.title, aside), footOf(en.title, aside));
    for (const vue of ['2d', '3d']) {
      const { meta, create } = modules[id];
      const { shape, scale, message } = placeWide({ width: width - 2 * MARGIN, height: height - 2 * MARGIN }, meta.wide!.height, { width: SWITCH, height: BUTTONS });
      expect(name).toBeLessThanOrEqual(message.top);
      const game = create(createTestContext({ meta, options: { mode: 'duo', vue }, did: () => {} }));
      game.fit!(shape);
      const [farX, farY, , , nearRight, , nearX, nearY] = game.field!().map((value) => value * scale);
      const left = (y: number) => farX + ((nearX - farX) * (y - farY)) / (nearY - farY);
      expect(left(name), vue).toBeGreaterThanOrEqual(aside);
      expect(left(PAPER), vue).toBeGreaterThanOrEqual(aside - FRAME);
      // The buttons of the page are on the other side.
      expect(nearRight, vue).toBeLessThanOrEqual(width - 2 * MARGIN - SWITCH);
      // Two lines of the message, and the edge of its piece, end above the plates.
      const [above] = valueOf(TOAST, 'padding', height <= 350 ? SMALL : LOW).split(' ').map(px);
      expect(message.top + 2 * (above + px(valueOf(TOAST, 'line-height', height <= 350 ? SMALL : LOW))) + 4).toBeLessThanOrEqual(placeOf(boardGames.find((game) => game.id === id)!.size, shape).plates[0].y * scale);
    }
  });
});
