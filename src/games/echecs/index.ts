import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { ChessGame } from './game';
import { EARLIER_LEVELS, RUNGS } from './search';
import { VIEW } from './layout';
import { lessonNames } from './sentences';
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
    parts: { option: 'mode', only: ['apprendre'] },
    skins: { option: 'decor', only: ['salon', 'emo'] },
    view: VIEW,
    options: [
      {
        id: 'mode',
        label: texts.opponent.label,
        choices: [{ value: 'ordinateur', label: texts.opponent.computer }, { value: 'duo', label: texts.opponent.two }, { value: 'apprendre', label: texts.learn.mode }],
        default: 'ordinateur',
      },
      {
        id: 'niveau',
        label: texts.level.label,
        choices: Array.from({ length: RUNGS }, (_, index) => ({ value: `${index + 1}`, label: `${index + 1}` })),
        default: '1',
        rungs: true,
        was: EARLIER_LEVELS,
        when: { option: 'mode', value: 'ordinateur' },
      },
      {
        id: 'lecon',
        label: texts.learn.lesson,
        choices: [{ value: 'suite', label: texts.learn.next }, ...Object.entries(lessonNames).map(([value, label]) => ({ value, label }))],
        default: 'suite',
        when: { option: 'mode', value: 'apprendre' },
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
        id: 'decor',
        label: texts.set.label,
        choices: [{ value: 'classique', label: texts.set.classic }, { value: 'salon', label: texts.set.real, ages: ['11-14', '15'] }, { value: 'emo', label: texts.set.emo }],
        default: 'classique',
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
