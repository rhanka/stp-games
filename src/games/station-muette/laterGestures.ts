/** The bench and the wheels of the toolbox. The objects of each chapter come by themselves, when its bench opens. */
import { Dials } from '../../narrative/gestures/Dials';
import type { Gestures } from '../../narrative/parts';
import { benchOf } from './index';

const gestures: Gestures = { bench: benchOf({ etabli: () => import('./benches/inventory') }), dials: Dials };
export default gestures;
