import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { cellRect, UPRIGHT, VIEW } from '../../grids/layout';
import { texts as shared } from '../../grids/texts';
import { box } from './box';
import { boardFor } from './layout';
import { total } from './progress';
import { create } from './round';
import { texts as t } from './texts';

const board = boardFor(5);
const game: GameModule = {
  meta: {
    id: 'les-rubans', title: t.title, summary: t.summary, learning: t.learning, rules: t.rules,
    players: 1, hands: 'one', educational: true, energy: 'calm', categories: ['grilles'],
    view: VIEW, wide: { height: VIEW.height }, around: true,
    parts: { option: 'taille', first: '5' },
    options: [
      { id: 'taille', label: t.size, default: '5', choices: ['5', '6', '7', '8', '9'].map(value => ({ value, label: value + ' × ' + value })) },
      { id: 'vue', label: shared.view, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
    ],
    tutorial: [
      { ...t.tutorial[0], start: { prepared: 'begin' }, target: cellRect(board, 5), action: 'stretch' },
      { ...t.tutorial[1], start: { prepared: 'undo' }, target: UPRIGHT.buttons[0], action: 'undo' },
      { ...t.tutorial[2], target: UPRIGHT.buttons[1], action: 'hint' },
      { ...t.tutorial[3], start: { prepared: 'last' }, target: cellRect(board, 6), action: 'won' },
    ],
  },
  cover: { box, prepared: 'cover', area: { x: 4, y: 0, size: 352 }, play() {} },
  scene: SceneRenderer, create, clearEmptySave: true,
  kept: progress => total(progress) ? t.kept(total(progress)) : '',
};

export default game;
