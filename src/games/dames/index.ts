import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { DamesGame } from './game';
import { texts } from './texts';
import { VIEW } from './view';

const module: GameModule = {
  meta: {
    id: 'dames',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    players: '1-2',
    hands: 'one',
    view: VIEW,
    skins: { option: 'decor', only: ['salon'] },
    options: [
      {
        id: 'opponent',
        label: texts.opponent.label,
        choices: [
          { value: 'ordinateur', label: texts.opponent.computer },
          { value: 'duo', label: texts.opponent.two },
        ],
        default: 'ordinateur',
      },
      {
        id: 'level',
        label: texts.level.label,
        choices: [
          { value: 'facile', label: texts.level.easy },
          { value: 'moyen', label: texts.level.medium },
          { value: 'difficile', label: texts.level.hard },
        ],
        default: 'facile',
        when: { option: 'opponent', value: 'ordinateur' },
      },
      {
        id: 'side',
        label: texts.side.label,
        choices: [
          { value: 'blancs', label: texts.side.white },
          { value: 'noirs', label: texts.side.black },
        ],
        default: 'blancs',
        when: { option: 'opponent', value: 'ordinateur' },
      },
      {
        id: 'plateau',
        label: texts.board.label,
        choices: [
          { value: 'fixe', label: texts.board.still },
          { value: 'tourne', label: texts.board.turns },
        ],
        default: 'fixe',
        when: { option: 'opponent', value: 'duo' },
      },
      {
        id: 'decor',
        label: texts.set.label,
        choices: [{ value: 'classique', label: texts.set.classic }, { value: 'salon', label: texts.set.real, ages: ['15'] }],
        default: 'classique',
      },
      {
        id: 'vue',
        label: texts.view,
        choices: [
          { value: '2d', label: '2D' },
          { value: '3d', label: '3D' },
        ],
        default: '3d',
      },
    ],
  },
  create: (ctx) => new DamesGame(ctx),
  scene: SceneRenderer,
};

export default module;
