import type { Rect, TutorialStep } from '../../core/contract';
import { VIEW } from './controls';
import type { Texts } from './texts';

/** The large button. The game says where it is on this screen: see target3d in index.ts. */
const slide: Rect = { x: VIEW.width - 94, y: VIEW.height - 102, width: 84, height: 84 };

export const createSteps = ({ tutorial: t }: Texts): TutorialStep[] => [
  { text: t.steer[0], keys: t.steer[1], start: { prepared: 'route' }, action: 'steer' },
  { text: t.slide[0], keys: t.slide[1], start: { prepared: 'virage' }, target: slide, action: 'slide' },
  { text: t.release[0], keys: t.release[1], start: { prepared: 'virage' }, target: slide, action: 'release' },
  { text: t.gadget[0], keys: t.gadget[1], start: { prepared: 'cube' }, target: { x: VIEW.width - 76, y: VIEW.height - 160, width: 60, height: 60 }, action: 'gadget' },
];
