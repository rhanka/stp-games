import type { GameModule, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { drawBox } from './box';
import { Rain } from './game';
import { VIEW, WIDE_HEIGHT, areaOf, centreOf, placeOf } from './scene';
import { texts } from './texts';
import { voice } from './voice';

const { tutorial: told, day, level, players } = texts;
const options = { enfants: '1', duree: 'averse', niveau: 'facile' };
const tutorial: TutorialStep[] = [
  { text: told.bring[0], keys: told.bring[1], start: { options, prepared: 'abcdefabcdef|0000||0' }, target: areaOf(5), action: 'bring' },
  { text: told.shake[0], keys: told.shake[1], start: { options, prepared: '.b..e.abc..f|1021|2|5' }, target: areaOf(6), action: 'under' },
  { text: told.last[0], keys: told.last[1], start: { options, prepared: '.....b......|2323|1|11' }, target: areaOf(5), action: 'won' },
];

export default {
  meta: {
    id: 'avant-la-pluie',
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: [...texts.rules],
    players: '1-4',
    hands: 'one',
    view: VIEW,
    wide: { height: WIDE_HEIGHT },
    around: true,
    categories: ['plateaux'],
    energy: 'calm',
    tutorial,
    options: [
      { id: 'enfants', label: players.label, choices: players.choices.map((label, i) => ({ value: String(i + 1), label })), default: '2' },
      { id: 'duree', label: day.label, choices: [{ value: 'averse', label: day.one }, { value: 'journee', label: day.whole }], default: 'journee' },
      { id: 'niveau', label: level.label, choices: [{ value: 'facile', label: level.easy }, { value: 'moyen', label: level.medium }, { value: 'difficile', label: level.hard }], default: 'facile' },
      { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
  },
  cover: {
    box: drawBox,
    options: { enfants: '2', duree: 'averse', niveau: 'facile' },
    prepared: 'abc.e.fbcdaf|1230|2|2',
    area: { x: 6, y: 8, size: 348 },
    play({ tap, wait }) {
      const { x, y } = centreOf(placeOf().layout, 2, 1);
      tap(x, y);
      wait(0.7);
    },
  },
  create: (ctx) => new Rain(ctx),
  scene: SceneRenderer,
  voice,
} satisfies GameModule;
