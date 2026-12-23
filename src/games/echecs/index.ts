import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { ChessGame } from './game';
import { VIEW } from './layout';
import { texts } from './texts';

const module: GameModule = {
  meta: {
    id: 'echecs',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: '1-2',
    hands: 'one',
    view: VIEW,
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
        choices: [
          { value: 'facile', label: texts.level.easy },
          { value: 'moyen', label: texts.level.medium },
          { value: 'difficile', label: texts.level.hard },
        ],
        default: 'facile',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'camp',
        label: texts.side.label,
        choices: [
          { value: 'blancs', label: texts.side.white },
          { value: 'noirs', label: texts.side.black },
          { value: 'hasard', label: texts.side.chance },
        ],
        default: 'blancs',
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'plateau',
        label: texts.board.label,
        choices: [{ value: 'fixe', label: texts.board.still }, { value: 'tourne', label: texts.board.turns }],
        default: 'fixe',
        when: { option: 'mode', value: 'duo' },
      },
      {
        id: 'vue',
        label: texts.view,
        choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
        default: '3d',
      },
      {
        id: 'camera',
        label: texts.camera.label,
        choices: [{ value: 'assis', label: texts.camera.seated }, { value: 'haut', label: texts.camera.high }],
        default: 'assis',
        when: { option: 'vue', value: '3d' },
      },
    ],
  },
  create: (ctx) => new ChessGame(ctx),
  scene: SceneRenderer,
};

export default module;
