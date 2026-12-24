import type { TutorialStep } from '../../core/contract';
import { VIEW } from './controls';
import type { Texts } from './texts';

export const createSteps = ({ tutorial: t }: Texts): TutorialStep[] => [
  { text: t.steer[0], keys: t.steer[1], start: { prepared: 'route' }, action: 'steer' },
  { text: t.slide[0], keys: t.slide[1], start: { prepared: 'virage' }, action: 'slide' },
  { text: t.release[0], keys: t.release[1], action: 'release' },
  { text: t.gadget[0], keys: t.gadget[1], start: { prepared: 'cube' }, target: { x: VIEW.width - 76, y: VIEW.height - 160, width: 60, height: 60 }, action: 'gadget' },
];
