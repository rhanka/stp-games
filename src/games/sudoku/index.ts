/** Sudoku: options and creation of a round. See game.ts for the input model and view.ts for the drawing. */
import type { GameModule, GameOption } from '../../core/contract';
import { createSudoku } from './game';
import { drawPuzzle, levelsOf } from './grids';
import { VIEW } from './layout';
import { SIZES, type Size } from './rules';
import type { Level } from './techniques';
import { texts } from './texts';

const { options: labels } = texts;

/** One option for each size with several levels, so that only levels that exist are offered. */
const levelOptions: GameOption[] = SIZES.filter((size) => levelsOf(size).length > 1).map((size) => ({
  id: `level${size}`,
  label: labels.level,
  choices: levelsOf(size).map((level) => ({ value: level, label: labels.levels[level] })),
  default: 'easy',
  when: { option: 'size', value: String(size) },
}));

const module: GameModule = {
  meta: {
    id: 'sudoku',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: 1,
    hands: 'one',
    categories: ['reflexion'],
    // Nothing moves by itself: there is all the time needed.
    energy: 'calm',
    view: VIEW,
    // Every digit is deduced from the others, with all the time needed.
    educational: true,
    options: [
      {
        id: 'size',
        label: labels.size,
        choices: SIZES.map((size) => ({ value: String(size), label: `${size} × ${size}` })),
        default: '4',
      },
      ...levelOptions,
      {
        id: 'symbols',
        label: labels.symbols,
        choices: [
          { value: 'shapes', label: labels.symbolModes.shapes },
          { value: 'digits', label: labels.symbolModes.digits },
        ],
        default: 'shapes',
        when: { option: 'size', value: '4' },
      },
      {
        id: 'conflicts',
        label: labels.conflicts,
        choices: [
          { value: 'on', label: labels.shown },
          { value: 'off', label: labels.hidden },
        ],
        default: 'on',
      },
    ],
  },
  create({ random, options, sound }) {
    const size = Number(options.size) as Size;
    const level = (options[`level${size}`] ?? 'easy') as Level;
    return createSudoku({
      puzzle: drawPuzzle(random, size, level),
      mode: size === 4 && options.symbols === 'shapes' ? 'shapes' : 'digits',
      markConflicts: options.conflicts !== 'off',
      texts,
      sound,
    });
  },
  // Four boxes of the usual grid, with the equal digits of a chosen cell marked.
  cover: {
    seed: 23,
    options: { size: '9' },
    area: { x: 0, y: 0, size: 225 },
    play: ({ tap }) => tap(57, 131),
  },
};

export default module;
