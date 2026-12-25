import type { GameModule } from '../../core/contract';
import { flatEye } from '../../tiles/eye';
import { createTileGame, type TileGame } from '../../tiles/game';
import { upright } from '../../tiles/layout';
import type { Board } from '../../tiles/rules';
import { drawBox } from './box';
import { controls } from './controls';
import { LEVELS } from './path';
import { texts } from './texts';
import { buoy, rim } from './view2d';
import { harbourView } from './view3d';

export const rulesOf = (board: Board) => controls(board, texts.names);
const lesson = '...../....b/..aab/...../.....|2';
const clear = lesson + '|20b';
const eye = flatEye(upright, 5, 5, { rim, high: 0 });
const { tutorial } = texts;

const game: TileGame = {
  meta: {
    id: 'la-barque-coincee',
    title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    educational: true, categories: ['pousser'],
    parts: { option: 'partie', only: ['jour'] },
    tutorial: [
      { ...tutorial[0], start: { prepared: lesson }, target: eye.around(12), action: 'choose' },
      { ...tutorial[1], start: { prepared: lesson }, target: eye.around(14), action: 'move' },
      { ...tutorial[2], start: { prepared: clear }, target: upright.buttons.undo, action: 'undo' },
      { ...tutorial[3], start: { prepared: lesson }, target: upright.buttons.hint, action: 'hint' },
      { ...tutorial[4], start: { prepared: clear }, target: eye.around(12), action: 'done' },
    ],
  },
  levels: LEVELS, days: LEVELS, fixed: true, cursor: true,
  chapters: texts.chapters, counted: texts.counted, aim: texts.aim, advice: texts.advice,
  rulesOf, viewOf: (_, rules) => harbourView(rules as ReturnType<typeof rulesOf>),
  reward: buoy,
  cover: { box: drawBox, prepared: LEVELS[10], area: { x: 0, y: 75, size: 360 }, play: ({ wait }) => wait(0.1) },
};

const path = createTileGame(game);
const module: GameModule = {
  ...path,
  create(ctx) {
    if (ctx.options.partie === 'jour' && Array.isArray(ctx.part)) {
      return createTileGame({ ...game, days: ctx.part }).create(ctx);
    }
    return path.create(ctx);
  },
};
export default module;
