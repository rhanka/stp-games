/** Makes a game of the family from what it says of itself. */
import type { GameModule, GameOption } from '../core/contract';
import { SceneRenderer } from '../gl3d/renderer';
import { BoardRound } from './game';
import { texts } from './texts';
import type { BoardGame, Position } from './types';
import { VIEW, WIDE_HEIGHT } from './view';

export const createBoardGame = <P extends Position>(game: BoardGame<P>): GameModule => ({
  meta: {
    id: game.id,
    title: game.texts.title,
    summary: game.texts.summary,
    learning: game.texts.learning,
    rules: [...game.texts.rules, ...texts.rules],
    players: '1-2',
    hands: 'one',
    view: VIEW,
    wide: { height: WIDE_HEIGHT },
    ...(game.ground && { around: true }),
    ...(game.decor && { skins: { option: 'decor', only: ['salon'] } }),
    categories: ['plateaux'],
    energy: 'calm',
    tutorial: game.tutorial,
    options: [
      {
        id: 'mode',
        label: texts.opponent.label,
        choices: [{ value: 'ordinateur', label: texts.opponent.computer }, { value: 'duo', label: texts.opponent.two }],
        default: 'ordinateur',
      },
      {
        id: 'niveau',
        label: texts.level.label,
        choices: [{ value: 'facile', label: texts.level.easy }, { value: 'moyen', label: texts.level.medium }, { value: 'difficile', label: texts.level.hard }],
        default: 'facile',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'debut',
        // Side 0 starts: who has it is who starts.
        label: game.texts.sides?.choose ?? texts.first.label,
        choices: [
          { value: 'tour', label: texts.first.turns },
          { value: 'toi', label: (game.texts.sides?.choose && game.texts.sides.names[0]) || texts.first.you },
          { value: 'ordinateur', label: (game.texts.sides?.choose && game.texts.sides.names[1]) || texts.first.computer },
        ],
        default: 'tour',
        when: { option: 'mode', value: 'ordinateur' },
      },
      ...(game.decor ? [{
        id: 'decor',
        label: game.decor.label,
        choices: [{ value: 'classique', label: game.decor.classic }, { value: 'salon', label: game.decor.real, ages: ['15'] }],
        default: 'classique',
      } satisfies GameOption] : []),
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
  },
  cover: game.cover,
  // The common part gives a position only to the game that made it.
  create: (ctx) => new BoardRound(game as unknown as BoardGame, ctx),
  scene: SceneRenderer,
});
