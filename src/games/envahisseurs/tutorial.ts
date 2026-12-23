import type { TutorialStep } from '../../core/contract';
import { BUTTON, FLAT, flatX } from './layout';
import { laneX } from './rules';
import type { Texts } from './texts';

/** Square around a lane of the quay. The two views put the lanes within a few units of each other there. */
const spot = (lane: number) => ({ x: flatX(laneX(lane)) - 26, y: FLAT.quay - 18, width: 52, height: 52 });
/** Lanes that the steps ask for; `index.ts` marks the first one on the quay. */
export const MOVE_LANE = 5;

export const createSteps = ({ tutorial: t }: Texts): TutorialStep[] => [
  { text: t.move[0], keys: t.move[1], start: { prepared: 'glisse' }, target: spot(MOVE_LANE), action: 'move' },
  { text: t.shoot[0], keys: t.shoot[1], start: { prepared: 'tire' }, target: spot(1), action: 'shoot' },
  { text: t.dodge[0], keys: t.dodge[1], start: { prepared: 'esquive' }, target: spot(5), action: 'dodge' },
  { text: t.bouquet[0], keys: t.bouquet[1], start: { prepared: 'bouquet' }, target: { ...BUTTON }, action: 'bouquet' },
  { text: t.catch[0], keys: t.catch[1], start: { prepared: 'attrape' }, target: spot(1), action: 'catch' },
];
