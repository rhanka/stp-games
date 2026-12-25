import type { GameModule } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { boardOf, cellRect, UPRIGHT, VIEW } from '../../grids/layout';
import { texts as shared } from '../../grids/texts';
import { box } from './box';
import { create, groups } from './round';
import { texts } from './texts';

const board = boardOf(3, 3, 0.09, 0.09);
const [flower, spring, bend] = [0, 1, 2].map((at) => cellRect(board, at));
const lesson = { prepared: 'lesson' };
const game: GameModule = {
  meta: {
    id: 'l-arrosage', title: texts.title, summary: texts.summary, learning: texts.learning,
    rules: texts.rules, players: 1, hands: 'one', educational: true, energy: 'calm',
    view: VIEW, wide: { height: VIEW.height }, categories: ['grilles'],
    options: [
      { id: 'jardin', label: texts.group, choices: groups.map((value, i) => ({ value, label: texts.names[i] })), default: groups[0] },
      { id: 'vue', label: shared.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    parts: { option: 'jardin', first: groups[0] },
    tutorial: [
      { start: lesson, target: flower, action: 'turn' },
      { target: spring, action: 'fixed' },
      { target: bend, action: 'turn' },
      { target: UPRIGHT.buttons[1], action: 'hint' },
      { start: { prepared: 'bud' }, target: flower, action: 'won' },
    ].map((step, i) => ({ ...step, ...texts.tutorial[i] })),
  },
  create, scene: SceneRenderer,
  cover: { box, prepared: 'bud', area: { x: 6, y: 0, size: 348 }, play: ({ wait }) => wait(1) },
  kept(progress) {
    if (!/^[012]{64}$/.test(progress)) return '';
    const count = progress.replace(/[^12]/g, '').length;
    return count ? texts.kept(count) : '';
  },
};
export default game;
