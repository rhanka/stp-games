import type { GameModule, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { flatEye } from '../../tiles/eye';
import { upright, VIEW, WIDE } from '../../tiles/layout';
import { texts as common } from '../../tiles/texts';
import { tray } from './hand';
import { box } from './box';
import { create, readProgress, regions } from './round';
import { texts } from './texts';

const { title, summary, learning, rules } = texts;
const eye = flatEye(upright, 3, 3, tray);
const targets = [eye.around(0), eye.around(0), upright.buttons.hint, eye.around(1), eye.around(4)];
const tutorial: TutorialStep[] = ['single', 'double', 'hint', 'select', 'won'].map((action, i) => ({
  action, ...texts.tutorial[i], start: { prepared: 'lesson' + i }, target: targets[i],
}));

const game: GameModule = {
  meta: {
    id: 'ponts-et-ilots', title, summary, learning, rules, tutorial,
    players: 1, hands: 'one', categories: ['grilles'], educational: true, energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    parts: { option: 'region', only: regions.slice(1) },
    options: [
      { id: 'region', label: texts.region, default: regions[0],
        choices: regions.map((value, i) => ({ value, label: texts.chapters[i] })) },
      { id: 'niveau', label: common.level, default: '1', rungs: true,
        choices: Array.from({ length: 15 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) },
      { id: 'vue', label: common.view, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
    ],
  },
  scene: SceneRenderer,
  cover: { box, area: { x: 0, y: 75, size: 360 } },
  create,
  kept: progress => {
    const bits = readProgress(progress);
    return bits ? texts.kept([...bits].filter(c => c === '1').length) : '';
  },
};

export default game;
